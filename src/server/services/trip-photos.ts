import "server-only";
import type { ItineraryContent } from "@/lib/ai";
import { slugify } from "@/lib/catalog";
import { destinationPhoto } from "@/lib/destination-photos";
import {
  assignPhotos,
  dayQueries,
  destinationQueries,
  photoSlots,
  storedPhotoId,
  type PhotoHit,
  type PhotoSlot,
  type SlotKey,
} from "@/lib/photo-plan";
import { objectExists, objectUrl, putObject, readObject } from "@/lib/r2";

// Stock photos from Pixabay (free for commercial use, no attribution needed;
// https://pixabay.com/service/license-summary/). Pixabay's API rules: cache
// search results for 24 hours, and download images to our own storage rather
// than hotlinking them. So each search result is cached in our bucket for a
// day, and each chosen photo is copied once to photos/pixabay/<id>.jpg and
// reused by every trip after that.

const API = "https://pixabay.com/api/";
const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 6 * 1024 * 1024;
// Identify ourselves: some image hosts refuse the bare "node" user agent.
const HEADERS = { "User-Agent": "tripOS/1.0 (+https://thetripos.com)", Accept: "image/jpeg,image/png,application/json;q=0.9,*/*;q=0.5" };

let warnedNoKey = false;
function warnNoKey() {
  if (warnedNoKey) return;
  warnedNoKey = true;
  console.warn("[photos] PIXABAY_API_KEY is not set: trips get bundled photos only");
}

type Deps = {
  fetch: typeof fetch;
  apiKey: string | undefined;
  now: () => number;
};

const defaults = (): Deps => ({
  fetch: globalThis.fetch,
  apiKey: process.env.PIXABAY_API_KEY?.trim() || undefined,
  now: Date.now,
});

function timeout(deadline: number, now: number, cap: number): AbortSignal {
  return AbortSignal.timeout(Math.max(500, Math.min(cap, deadline - now)));
}

type RawHit = {
  id?: unknown;
  largeImageURL?: unknown;
  webformatURL?: unknown;
  imageWidth?: unknown;
  imageHeight?: unknown;
  pageURL?: unknown;
  user?: unknown;
};

function toHit(h: RawHit): PhotoHit | null {
  if (typeof h.id !== "number" || typeof h.largeImageURL !== "string") return null;
  if (!h.largeImageURL.startsWith("https://")) return null;
  // webformatURL is the 640 px copy; Pixabay documents "_960" for a larger one.
  const alt =
    typeof h.webformatURL === "string" && h.webformatURL.startsWith("https://") && h.webformatURL.includes("_640.")
      ? h.webformatURL.replace("_640.", "_960.")
      : undefined;
  return {
    id: h.id,
    url: h.largeImageURL,
    ...(alt ? { altUrl: alt } : {}),
    // largeImageURL is scaled to at most 1280 px wide.
    width: Math.min(1280, Number(h.imageWidth) || 0),
    height: Number(h.imageHeight) || 0,
    pageURL: typeof h.pageURL === "string" ? h.pageURL : "",
    user: typeof h.user === "string" ? h.user : "",
  };
}

/** Pixabay results for a query, from the 24-hour cache when fresh. */
export async function searchPhotos(
  query: string,
  deadline: number,
  deps: Deps = defaults()
): Promise<PhotoHit[]> {
  const slug = slugify(query).slice(0, 80);
  if (!slug) return [];
  const cacheKey = `photos/pixabay/q/${slug}.json`;
  const cached = await readObject(cacheKey);
  let stale: PhotoHit[] = [];
  if (cached) {
    try {
      const data = JSON.parse(cached.body.toString("utf8")) as { fetchedAt: number; hits: PhotoHit[] };
      if (deps.now() - data.fetchedAt < SEARCH_TTL_MS) return data.hits;
      stale = data.hits;
    } catch {
      // Unreadable cache: search again.
    }
  }
  if (!deps.apiKey) {
    warnNoKey();
    return stale;
  }
  if (deps.now() >= deadline) return stale;

  const params = new URLSearchParams({
    key: deps.apiKey,
    q: query.slice(0, 100),
    image_type: "photo",
    orientation: "horizontal",
    safesearch: "true",
    min_width: "1280",
    per_page: "20",
  });
  try {
    const res = await deps.fetch(`${API}?${params}`, {
      signal: timeout(deadline, deps.now(), 5000),
      cache: "no-store",
      headers: HEADERS,
    });
    // Never log the request URL: it carries the API key.
    if (!res.ok) {
      console.warn("[photos] search failed", res.status, slug);
      return stale;
    }
    const body = (await res.json()) as { hits?: RawHit[] };
    const hits = (body.hits ?? []).map(toHit).filter((h): h is PhotoHit => h !== null);
    await putObject(
      cacheKey,
      JSON.stringify({ fetchedAt: deps.now(), hits }),
      "application/json",
      "private, max-age=0"
    ).catch(() => undefined);
    return hits;
  } catch (err) {
    console.warn("[photos] search error", slug, err instanceof Error ? err.name : "unknown");
    return stale;
  }
}

function sniff(bytes: Buffer): { ext: "jpg" | "png"; type: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: "png", type: "image/png" };
  }
  return null;
}

/** Copy a photo into our storage once; returns its public URL. */
export async function storePhoto(
  hit: PhotoHit,
  deadline: number,
  deps: Deps = defaults()
): Promise<string | null> {
  for (const ext of ["jpg", "png"] as const) {
    const key = `photos/pixabay/${hit.id}.${ext}`;
    if (await objectExists(key)) return objectUrl(key);
  }
  for (const [i, url] of [hit.url, hit.altUrl].entries()) {
    if (!url || deps.now() >= deadline) continue;
    const size = i === 0 ? "large" : "960";
    let bytes: Buffer;
    try {
      const res = await deps.fetch(url, { signal: timeout(deadline, deps.now(), 8000), cache: "no-store", headers: HEADERS });
      if (!res.ok) {
        console.warn("[photos] download failed", res.status, hit.id, size);
        continue;
      }
      bytes = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      console.warn("[photos] download error", hit.id, size, err instanceof Error ? err.name : "unknown");
      continue;
    }
    // JPEG/PNG only: the PDF renderer can't embed anything else.
    const kind = bytes.length <= MAX_BYTES ? sniff(bytes) : null;
    if (!kind) {
      console.warn("[photos] download not a JPEG/PNG", hit.id, size, bytes.length);
      continue;
    }
    try {
      return await putObject(`photos/pixabay/${hit.id}.${kind.ext}`, bytes, kind.type);
    } catch (err) {
      // Storage, not the photo: the other size won't fare better.
      console.warn("[photos] storage error", hit.id, err instanceof Error ? err.name : "unknown");
      return null;
    }
  }
  return null;
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

/**
 * Find and store photos for `slots`, searching each slot's queries in rounds
 * (most specific first) until every slot has one or time runs out.
 */
async function fillSlots(
  slots: PhotoSlot[],
  taken: number[],
  deadline: number,
  deps: Deps
): Promise<Map<SlotKey, string>> {
  const hits = new Map<string, PhotoHit[]>();
  let assigned = new Map<SlotKey, PhotoHit>();
  for (let round = 0; round < 4; round++) {
    const pending = slots.filter((s) => !assigned.has(s.key));
    const queries = [
      ...new Set(pending.map((s) => s.queries.find((q) => !hits.has(q))).filter((q): q is string => Boolean(q))),
    ];
    if (queries.length === 0 || deps.now() >= deadline) break;
    const results = await pool(queries, 6, (q) => searchPhotos(q, deadline, deps));
    queries.forEach((q, i) => hits.set(q, results[i]));
    assigned = assignPhotos(slots, hits, taken, { waitForSearch: true });
    if (assigned.size === slots.length) break;
  }
  // Out of rounds or time: settle for any photo already found.
  if (assigned.size < slots.length) assigned = assignPhotos(slots, hits, taken);
  const entries = [...assigned.entries()];
  const urls = await pool(entries, 4, ([, hit]) => storePhoto(hit, deadline, deps));
  const out = new Map<SlotKey, string>();
  entries.forEach(([key], i) => {
    const url = urls[i];
    if (url) out.set(key, url);
  });
  return out;
}

/**
 * Give the cover and every day without a photo a stock photo. Days still
 * without one when time runs out (or with no Pixabay key) get the bundled
 * destination photo, so a proposal always has pictures. Photos the agent set
 * are never replaced.
 */
export async function attachTripPhotos(
  content: ItineraryContent,
  destination: string,
  opts: { budgetMs?: number; deps?: Deps } = {}
): Promise<ItineraryContent> {
  const deps = opts.deps ?? defaults();
  const deadline = deps.now() + (opts.budgetMs ?? 10000);
  const slots = photoSlots(content, destination);
  if (slots.length === 0) return content;
  const taken = [content.coverImageUrl, ...content.days.map((d) => d.imageUrl)]
    .map(storedPhotoId)
    .filter((id): id is number => id !== null);

  let found = new Map<SlotKey, string>();
  try {
    found = await fillSlots(slots, taken, deadline, deps);
  } catch (err) {
    console.warn("[photos] attach failed", err instanceof Error ? err.message : "unknown");
  }
  if (found.size < slots.length) {
    console.warn(
      "[photos] stock photos for",
      slugify(destination).slice(0, 60) || "trip",
      `${found.size}/${slots.length}`,
      deps.apiKey ? "(see warnings above)" : "(no key)"
    );
  }

  const coverImageUrl = content.coverImageUrl?.trim() || found.get("cover") || content.coverImageUrl || null;
  // A bundled photo is used at most once per trip. Shimla and Manali share one
  // Himachal photo: repeating it on the cover and every day looks broken, so a
  // day with no photo of its own is left without one (every design handles that).
  const shown = new Set<string>();
  // The cover already falls back to the bundled photo when rendered.
  const coverShown = coverImageUrl?.trim() || destinationPhoto(destination);
  if (coverShown) shown.add(coverShown);
  for (const day of content.days) if (day.imageUrl?.trim()) shown.add(day.imageUrl.trim());
  const fallback = (city: string | null | undefined): string | null => {
    for (const url of [destinationPhoto(city ?? ""), destinationPhoto(destination)]) {
      if (url && !shown.has(url)) {
        shown.add(url);
        return url;
      }
    }
    return null;
  };

  return {
    ...content,
    coverImageUrl,
    days: content.days.map((day, i) =>
      day.imageUrl?.trim() ? day : { ...day, imageUrl: found.get(i) ?? fallback(day.city) }
    ),
  };
}

export type PhotoCheck = {
  keySet: boolean;
  storage: "r2" | "local";
  search: { status: number | null; hits: number; error?: string };
  downloads: { size: "large" | "960"; status: number | null; image: boolean; bytes: number; error?: string }[];
};

/**
 * One live search and download, without caching or storing anything, so an
 * admin can see which step fails in production. Never returns URLs or the key.
 */
export async function checkStockPhotos(query = "Shimla", deps: Deps = defaults()): Promise<PhotoCheck> {
  const { isR2Configured } = await import("@/lib/r2");
  const out: PhotoCheck = {
    keySet: !!deps.apiKey,
    storage: isR2Configured ? "r2" : "local",
    search: { status: null, hits: 0 },
    downloads: [],
  };
  if (!deps.apiKey) return out;
  const params = new URLSearchParams({
    key: deps.apiKey,
    q: query,
    image_type: "photo",
    orientation: "horizontal",
    safesearch: "true",
    min_width: "1280",
    per_page: "3",
  });
  let first: PhotoHit | null = null;
  try {
    const res = await deps.fetch(`${API}?${params}`, { signal: AbortSignal.timeout(8000), cache: "no-store", headers: HEADERS });
    out.search.status = res.status;
    if (res.ok) {
      const body = (await res.json()) as { hits?: RawHit[] };
      const hits = (body.hits ?? []).map(toHit).filter((h): h is PhotoHit => h !== null);
      out.search.hits = hits.length;
      first = hits[0] ?? null;
    }
  } catch (err) {
    out.search.error = err instanceof Error ? err.name : "unknown";
  }
  if (!first) return out;
  for (const [size, url] of [["large", first.url], ["960", first.altUrl]] as const) {
    if (!url) continue;
    const row: PhotoCheck["downloads"][number] = { size, status: null, image: false, bytes: 0 };
    try {
      const res = await deps.fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store", headers: HEADERS });
      row.status = res.status;
      if (res.ok) {
        const bytes = Buffer.from(await res.arrayBuffer());
        row.bytes = bytes.length;
        row.image = sniff(bytes) !== null;
      }
    } catch (err) {
      row.error = err instanceof Error ? err.name : "unknown";
    }
    out.downloads.push(row);
  }
  return out;
}

/**
 * A different stock photo for the cover or one day: the next unused result
 * for its queries, skipping every photo in `taken` (URLs on the trip now).
 */
export async function anotherPhoto(
  target: { kind: "cover"; destination: string } | { kind: "day"; destination: string; city?: string | null; activities?: string[] | null },
  taken: (string | null | undefined)[],
  deps: Deps = defaults()
): Promise<string | null> {
  const deadline = deps.now() + 10000;
  const queries =
    target.kind === "cover"
      ? destinationQueries(target.destination)
      : dayQueries({ city: target.city, activities: target.activities }, target.destination);
  const takenIds = taken.map(storedPhotoId).filter((id): id is number => id !== null);
  const found = await fillSlots([{ key: 0, queries }], takenIds, deadline, deps);
  return found.get(0) ?? null;
}
