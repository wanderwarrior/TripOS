// The built-in travel catalog: destinations and cities for autocomplete, and
// a checked library of well-known activities per city.
//
// Library rules: only long-running, well-known sights and experiences; no
// prices; no restaurants, bars or tour operators by name; blurbs state facts
// an agent can rely on (dress codes, closing days, seasons). Anything we
// could not confirm is still running is left out. Agents can always type
// their own activities; the library only suggests.

import type { Activity, ActivityTag, City, Region } from "./types";
import { cities, regions } from "./places";
import { DURATIONS, TIMES, seasonMonths, type CityRows } from "./rows";
import { INDIA } from "./activities-india";
import { ASIA } from "./activities-asia";
import { WORLD } from "./activities-world";

export type { Activity, ActivityTag, City, Region } from "./types";
export { regions, cities };

export function slugify(s: string): string {
  return normalize(s).replace(/ /g, "-");
}

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const ACTIVITIES = new Map<string, Activity>();
const BY_CITY = new Map<string, Activity[]>();

for (const rows of [INDIA, ASIA, WORLD] as CityRows[]) {
  for (const [cityId, list] of Object.entries(rows)) {
    const out: Activity[] = [];
    for (const [name, kind, duration, time, tags, blurb, season] of list) {
      const id = `${cityId}--${slugify(name)}`;
      const activity: Activity = {
        id,
        city: cityId,
        name,
        kind,
        duration: DURATIONS[duration],
        time: TIMES[time],
        tags: tags.split(/\s+/).filter(Boolean) as ActivityTag[],
        blurb,
        ...(season ? { months: seasonMonths(season) } : {}),
      };
      ACTIVITIES.set(id, activity);
      out.push(activity);
    }
    BY_CITY.set(cityId, [...(BY_CITY.get(cityId) ?? []), ...out]);
  }
}

export const activities: ReadonlyMap<string, Activity> = ACTIVITIES;

// --- Lookup ---------------------------------------------------------------------

const REGION_BY_ID = new Map(regions.map((r) => [r.id, r]));

export function getRegion(id: string | null | undefined): Region | undefined {
  return id ? REGION_BY_ID.get(id) : undefined;
}

export function getCity(id: string | null | undefined): City | undefined {
  return id ? cities.get(id) : undefined;
}

function names(x: { name: string; aliases?: string[] }): string[] {
  return [x.name, ...(x.aliases ?? [])].map(normalize);
}

const CITY_INDEX = [...cities.values()].map((c) => ({ city: c, keys: names(c) }));
const REGION_INDEX = regions.map((r) => ({ region: r, keys: names(r) }));

/**
 * The library city for free text an agent typed: "Bangkok", "cochin",
 * "Bangkok, Thailand", "Day 3 · Bangkok" all resolve. Undefined when unknown.
 */
export function findCity(text: string | null | undefined): City | undefined {
  if (!text) return undefined;
  const parts = [text, ...text.split(/[,·|()/]/)].map(normalize).filter(Boolean);
  for (const part of parts) {
    const hit = CITY_INDEX.find((c) => c.keys.includes(part));
    if (hit) return hit.city;
  }
  return undefined;
}

/** The region for a destination name ("Thailand", "UAE", "Dubai" → its country). */
export function findRegion(text: string | null | undefined): Region | undefined {
  if (!text) return undefined;
  const key = normalize(text);
  if (!key) return undefined;
  const hit = REGION_INDEX.find((r) => r.keys.includes(key));
  if (hit) return hit.region;
  const city = findCity(text);
  return city ? REGION_BY_ID.get(city.region) : undefined;
}

// --- Search -----------------------------------------------------------------------

function score(keys: string[], q: string): number {
  let best = 0;
  keys.forEach((key, i) => {
    const alias = i > 0;
    let s = 0;
    if (key === q) s = 100;
    else if (key.startsWith(q)) s = 80;
    else if (key.split(" ").some((w) => w.startsWith(q))) s = 60;
    else if (q.length >= 3 && key.includes(q)) s = 30;
    if (alias) s = Math.round(s * 0.8);
    best = Math.max(best, s);
  });
  return best;
}

export type PlaceHit =
  | { kind: "region"; id: string; name: string; sub: string; region: Region }
  | { kind: "city"; id: string; name: string; sub: string; city: City };

const POPULAR_DESTINATIONS = [
  "thailand", "dubai", "bali", "singapore-malaysia", "vietnam", "europe",
  "kerala", "kashmir", "goa", "rajasthan", "maldives", "himachal",
];

function regionHit(r: Region): PlaceHit {
  const sub =
    r.kind === "multi"
      ? `${r.cities.length} cities`
      : r.kind === "india"
        ? "India"
        : r.country === r.name
          ? "Country"
          : r.country;
  return { kind: "region", id: r.id, name: r.name, sub, region: r };
}

function cityHit(c: City): PlaceHit {
  return { kind: "city", id: c.id, name: c.name, sub: c.label, city: c };
}

/** Destinations for the "Where to?" field: countries, states, packages and cities. */
export function searchDestinations(query: string, limit = 8): PlaceHit[] {
  const q = normalize(query);
  if (!q) {
    return POPULAR_DESTINATIONS.map((id) => {
      const r = REGION_BY_ID.get(id);
      if (r) return regionHit(r);
      const c = cities.get(id);
      return c ? cityHit(c) : null;
    })
      .filter((x): x is PlaceHit => x !== null)
      .slice(0, limit);
  }
  const hits: { hit: PlaceHit; s: number }[] = [];
  for (const { region, keys } of REGION_INDEX) {
    const s = score(keys, q);
    if (s > 0) hits.push({ hit: regionHit(region), s: s + 2 });
  }
  for (const { city, keys } of CITY_INDEX) {
    const s = score(keys, q);
    if (s > 0) hits.push({ hit: cityHit(city), s });
  }
  const regionNames = new Set(hits.filter((h) => h.hit.kind === "region").map((h) => h.hit.name));
  return hits
    .filter((h) => h.hit.kind === "region" || !regionNames.has(h.hit.name))
    .sort((a, b) => b.s - a.s || a.hit.name.localeCompare(b.hit.name))
    .slice(0, limit)
    .map((h) => h.hit);
}

/** Cities for a route stop. Cities of `regionId` come first. */
export function searchCities(query: string, regionId?: string | null, limit = 8): City[] {
  const q = normalize(query);
  const home = new Set(getRegion(regionId)?.cities ?? []);
  if (!q) {
    return [...home]
      .map((id) => cities.get(id))
      .filter((c): c is City => Boolean(c))
      .slice(0, limit);
  }
  return CITY_INDEX.map(({ city, keys }) => {
    const s = score(keys, q);
    return { city, s: s > 0 ? s + (home.has(city.id) ? 15 : 0) : 0 };
  })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.city.name.localeCompare(b.city.name))
    .slice(0, limit)
    .map((x) => x.city);
}

// --- Activities --------------------------------------------------------------------

const TYPE_TAGS: Record<string, ActivityTag[]> = {
  Honeymoon: ["couples", "luxury"],
  Luxury: ["luxury", "couples"],
  Family: ["family", "kids"],
  Budget: ["budget", "family"],
};

/**
 * Library activities for a city (id or the name an agent typed): those that
 * suit the travel type first, each group in curated order (most iconic first).
 */
export function activitiesFor(
  city: string | null | undefined,
  opts: { travelType?: string | null; kids?: boolean } = {}
): Activity[] {
  const id = city && cities.has(city) ? city : findCity(city)?.id;
  const list = id ? (BY_CITY.get(id) ?? []) : [];
  const want = [...(TYPE_TAGS[opts.travelType ?? ""] ?? [])];
  if (opts.kids && !want.includes("kids")) want.push("kids");
  if (want.length === 0) return [...list];
  // Matches first, each group kept in curated order.
  const fits = (a: Activity) => a.tags.some((t) => want.includes(t));
  return [...list.filter(fits), ...list.filter((a) => !fits(a))];
}

/** The library entry an agent's activity text refers to, if any. */
export function findActivity(
  city: string | null | undefined,
  name: string
): Activity | undefined {
  const key = normalize(name);
  const id = city && cities.has(city) ? city : findCity(city)?.id;
  const pool = id ? (BY_CITY.get(id) ?? []) : [];
  return pool.find((a) => normalize(a.name) === key);
}

// --- Day pre-fill ---------------------------------------------------------------------

export type DayShape = {
  city: string;
  /** Day index in the trip (0-based). */
  index: number;
  arrival: boolean;
  departure: boolean;
  /** First day in a new city after a transfer. */
  transfer: boolean;
};

const LOAD: Record<Activity["duration"], number> = {
  "Full day": 3,
  "Half day": 2,
  "2–3 hrs": 1,
  "1–2 hrs": 1,
  Evening: 1,
};
const ORDER: Record<Activity["time"], number> = {
  morning: 0,
  full: 0,
  any: 1,
  afternoon: 2,
  evening: 3,
};

/** Whether a seasonal activity runs in `month` (1–12); all-year ones always do. */
export function inSeason(a: Activity, month: number | null | undefined): boolean {
  return !a.months || !month || a.months.includes(month);
}

/**
 * Suggested library activities for each day: one short afternoon or evening
 * activity on arrival, up to half a day after a transfer, nothing on the
 * departure day, and up to a full day elsewhere, spreading a city's best fits
 * across its days without repeats. With a travel `month`, out-of-season
 * activities are left out; without one, seasonal ones are only used last.
 * `taken` are activities already on the trip (by name), skipped here.
 */
export function suggestDays(
  days: DayShape[],
  opts: { travelType?: string | null; kids?: boolean; taken?: string[]; month?: number | null } = {}
): Activity[][] {
  const used = new Set((opts.taken ?? []).map(normalize));
  return days.map((day) => {
    if (day.departure) return [];
    const budget = day.arrival ? 1 : day.transfer ? 2 : 3;
    let pool = activitiesFor(day.city, opts).filter(
      (a) => !used.has(normalize(a.name)) && inSeason(a, opts.month)
    );
    if (!opts.month) pool = [...pool.filter((a) => !a.months), ...pool.filter((a) => a.months)];
    if (day.arrival) {
      pool = pool.filter((a) => LOAD[a.duration] === 1 && a.time !== "morning" && a.time !== "full");
    } else if (day.transfer) {
      pool = pool.filter((a) => a.time !== "full");
    }
    const picks: Activity[] = [];
    let load = 0;
    for (const a of pool) {
      const l = LOAD[a.duration];
      if (load + l > budget || picks.length >= 3) continue;
      if (a.time === "evening" && picks.some((p) => p.time === "evening")) continue;
      if (a.time === "full" && picks.length > 0) continue;
      picks.push(a);
      load += l;
      if (load >= budget) break;
    }
    for (const p of picks) used.add(normalize(p.name));
    return picks.sort((x, y) => ORDER[x.time] - ORDER[y.time]);
  });
}
