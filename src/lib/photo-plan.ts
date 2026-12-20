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

/** Search queries for one day, most specific first. */
export function dayQueries(
  day: { city?: string | null; activities?: string[] | null },
  destination: string
): string[] {
  const city = findCity(day.city);
  const cityName = city?.name ?? day.city?.trim() ?? "";
  // "Kerala, India" → "India"; "Thailand" → "Thailand".
  const country = city?.label.split(",").pop()?.trim() ?? "";
  const out: string[] = [];
  for (const name of day.activities ?? []) {
    if (findActivity(day.city, name)) {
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
  taken: Iterable<number> = []
): Map<SlotKey, PhotoHit> {
  const used = new Set(taken);
  const out = new Map<SlotKey, PhotoHit>();
  for (const slot of slots) {
    for (const q of slot.queries) {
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
