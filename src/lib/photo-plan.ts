// Which stock photo each part of a trip should get. Pure logic, no network:
// the search/storage side lives in server/services/trip-photos.ts.
//
// Every day without a photo gets a slot with search queries from most to
// least specific (its first well-known activity, the city with its country,
// the city, the destination). Photos are then handed out in trip order so
// no photo appears twice in one proposal.

import { findActivity, findCity, findRegion, getRegion, normalize } from "@/lib/catalog";
import type { ItineraryContent } from "@/lib/ai";

export type PhotoHit = {
  id: number;
  /** Full-size image URL at the source (downloaded once, then served from our storage). */
  url: string;
  /** A smaller (960 px) copy at the source, tried when the full-size download fails. */
  altUrl?: string;
  width: number;
  height: number;
  pageURL: string;
  user: string;
};

export type SlotKey = "cover" | number;
export type PhotoSlot = { key: SlotKey; queries: string[] };

const MIN_WIDTH = 1000;

// Words that make a search too narrow without describing the place.
const FILLER = new Set([
  "a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "the", "to", "via", "with",
  "tour", "tours", "ride", "trip", "day", "visit", "walk", "show", "dinner", "lunch", "cruise",
  "evening", "morning", "night", "sunset", "sunrise", "experience", "session", "class",
  "excursion", "drive", "stay",
]);

/** "Grand Palace & Wat Phra Kaew" → "Grand Palace"; "Taj Mahal at sunrise" → "Taj Mahal". */
export function activityKeywords(name: string): string {
  const head = name.replace(/\(.*?\)/g, " ").split(/\s(?:&|–|-|with|at|via)\s|[,:;/]/i)[0];
  return head
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w.toLowerCase()))
    .slice(0, 3)
    .join(" ");
}

function join(...parts: string[]): string {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const w of parts.join(" ").split(/\s+/)) {
    const key = normalize(w);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    words.push(w);
  }
  return words.join(" ").slice(0, 100);
}

function unique(list: string[]): string[] {
  const seen = new Set<string>();
  return list.filter((q) => {
    const key = normalize(q);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Separators in multi-place destinations: "Shimla and Manali", "Bali & Lombok",
// "Delhi to Agra", "Munnar, Thekkady", "Paris / Rome", "Shimla – Manali".
const PLACE_SPLIT = /\s*(?:,|&|\+|\/|\band\b|\bto\b|\s[-–—]\s|[–—])\s*/i;

/**
 * The places in a destination the catalog doesn't know as a whole:
 * "Shimla and Manali" → ["Shimla", "Manali"]. "Shimla-Manali" splits only
 * when both sides are known places, so "Ho Chi Minh" or "Bosnia-Herzegovina"
 * style names aren't cut up blindly.
 */
export function placesIn(destination: string | null | undefined): string[] {
  const parts = (destination ?? "")
    .split(PLACE_SPLIT)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3)
    .flatMap((p) => {
      const bits = p.split("-").map((b) => b.trim());
      return bits.length > 1 && bits.every((b) => findCity(b) || findRegion(b)) ? bits : [p];
    })
    .map((p) => findCity(p)?.name ?? p);
  return unique(parts);
}

/**
 * The city a day happens in when the itinerary didn't say: the last of the
 * trip's places named in the day's title ("Day 4: Shimla to Manali" → Manali).
 */
export function cityFromTitle(title: string | null | undefined, destination: string): string | null {
  const text = ` ${normalize(title ?? "")} `;
  let best: { name: string; at: number } | null = null;
  for (const place of placesIn(destination)) {
    const at = text.lastIndexOf(` ${normalize(place)} `);
    if (at >= 0 && (!best || at > best.at)) best = { name: place, at };
  }
  return best?.name ?? null;
}

/**
 * The place a day trip goes to: "Srinagar to Pahalgam to Srinagar" →
 * "Pahalgam", "Excursion to Gulmarg" → "Gulmarg". You sleep in Srinagar, but
 * the day's picture should be of where you spend it.
 */
export function excursionFromTitle(title: string | null | undefined): string | null {
  const t = (title ?? "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const parts = t.split(/\s+(?:to|via)\s+|\s*(?:→|->|>|–|—)\s*|\s+-\s+/i).map((p) => p.trim()).filter(Boolean);
  const places = parts.map((p) => findCity(p)?.name ?? null);
  if (places.length >= 3 && places[0] && places[0] === places[places.length - 1]) {
    return places.slice(1, -1).find((p) => p && p !== places[0]) ?? null;
  }
  const named =
    t.match(/\b(?:excursion|day\s+(?:trip|tour|excursion)|day\s+visit)\s+to\s+([A-Za-z][A-Za-z' ]{2,40})/i)?.[1] ??
    t.match(/^([A-Za-z][A-Za-z' ]{2,40}?)\s+(?:day\s+(?:trip|tour|excursion)|excursion)\b/i)?.[1];
  return named ? findCity(named.trim())?.name ?? null : null;
}

/** Search queries for one day, most specific first. */
export function dayQueries(
  day: { city?: string | null; activities?: string[] | null; title?: string | null },
  destination: string
): string[] {
  const cityText = day.city?.trim() || cityFromTitle(day.title, destination) || "";
  const city = findCity(cityText);
  const cityName = city?.name ?? cityText;
  // "Kerala, India" → "India"; "Thailand" → "Thailand".
  const country = city?.label.split(",").pop()?.trim() ?? "";
  const out: string[] = [];
  const trip = excursionFromTitle(day.title);
  if (trip && normalize(trip) !== normalize(cityName)) {
    const tripCountry = findCity(trip)?.label.split(",").pop()?.trim() ?? "";
    if (tripCountry && normalize(tripCountry) !== normalize(trip)) out.push(join(trip, tripCountry));
    out.push(trip);
  }
  for (const name of day.activities ?? []) {
    if (findActivity(cityName, name)) {
      const words = activityKeywords(name);
      if (words) out.push(join(words, cityName));
      break;
    }
  }
  if (cityName && country && normalize(country) !== normalize(cityName)) out.push(join(cityName, country));
  if (cityName) out.push(cityName);
  out.push(...destinationQueries(destination));
  return unique(out);
}

/** Search queries for the cover. */
export function destinationQueries(destination: string): string[] {
  const region = findRegion(destination);
  // A destination typed as a city ("Agra", "Dubai") searches the city first.
  const city = findCity(destination);
  if (!region && !city) {
    // "Shimla and Manali" finds nothing as one search: try each place, then
    // the region of the first one the catalog knows, then the text as typed.
    const places = placesIn(destination);
    if (places.length > 1) {
      const area = places.map((p) => findRegion(p)?.name).find(Boolean) ?? "";
      return unique([...places, area, destination.trim()].filter(Boolean));
    }
  }
  const cityFirst = city && normalize(city.name) === normalize(destination) ? [city.name] : [];
  const name = region?.name ?? destination.trim();
  // Multi-country packages search better by their best-known city too.
  const lead = region?.kind === "multi" ? findCity(getRegion(region.id)?.cities[0])?.name : undefined;
  return unique([...cityFirst, name, lead ?? ""].filter(Boolean));
}

/** Slots for the cover and every day that has no photo yet. */
export function photoSlots(content: ItineraryContent, destination: string): PhotoSlot[] {
  const slots: PhotoSlot[] = [];
  if (!content.coverImageUrl?.trim()) slots.push({ key: "cover", queries: destinationQueries(destination) });
  content.days.forEach((day, i) => {
    if (!day.imageUrl?.trim()) slots.push({ key: i, queries: dayQueries(day, destination) });
  });
  return slots;
}

/**
 * Give each slot the first unused, wide-enough photo from its queries, in
 * slot order. `taken` are photo ids already on the trip.
 */
export function assignPhotos(
  slots: PhotoSlot[],
  hitsByQuery: ReadonlyMap<string, PhotoHit[]>,
  taken: Iterable<number> = [],
  opts: { waitForSearch?: boolean } = {}
): Map<SlotKey, PhotoHit> {
  const used = new Set(taken);
  const out = new Map<SlotKey, PhotoHit>();
  for (const slot of slots) {
    for (const q of slot.queries) {
      // While searches are still running, a slot waits for its more specific
      // query rather than settling for a broader one that happens to be done
      // (a Manali day shouldn't take a Shimla photo just because the cover
      // searched "Shimla" first).
      if (opts.waitForSearch && !hitsByQuery.has(q)) break;
      const hit = (hitsByQuery.get(q) ?? []).find((h) => !used.has(h.id) && h.width >= MIN_WIDTH);
      if (hit) {
        used.add(hit.id);
        out.set(slot.key, hit);
        break;
      }
    }
  }
  return out;
}

/** Stock photo id from one of our stored photo URLs, if it is one. */
export function storedPhotoId(url: string | null | undefined): number | null {
  const m = url?.match(/\/photos\/pixabay\/(\d+)\.(?:jpg|png)$/);
  return m ? Number(m[1]) : null;
}

/** Whether a URL is a stock photo we stored (for the "Photo: Pixabay" credit). */
export function isStockPhoto(url: string | null | undefined): boolean {
  return storedPhotoId(url) !== null;
}
