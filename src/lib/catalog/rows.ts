import type { ActivityDuration, ActivityKind, ActivityTag, ActivityTime } from "./types";

// Compact row format for the activity library, so each entry fits on a line:
// [name, kind, duration, time of day, tags, blurb, season?]
//   duration: "1h" = 1–2 hrs, "2h" = 2–3 hrs, "half", "full", "eve"
//   time:     "am", "pm", "eve", "full", "any"
//   tags:     space-separated ActivityTag values
//   season:   "11-5" = runs November to May (inclusive, may wrap the year)
//
// Library rules (see docs in catalog/index.ts): long-running, well-known
// sights and experiences only; no prices; no named restaurants or operators
// that could close; the blurb states facts an agent can rely on.
export type Row = [
  name: string,
  kind: ActivityKind,
  duration: "1h" | "2h" | "half" | "full" | "eve",
  time: "am" | "pm" | "eve" | "full" | "any",
  tags: string,
  blurb: string,
  season?: string,
];

/** "11-5" → [11, 12, 1, 2, 3, 4, 5]. */
export function seasonMonths(season: string): number[] {
  const [from, to] = season.split("-").map(Number);
  if (!(from >= 1 && from <= 12 && to >= 1 && to <= 12)) throw new Error(`Bad season ${season}`);
  const out: number[] = [];
  for (let m = from; ; m = (m % 12) + 1) {
    out.push(m);
    if (m === to) return out;
  }
}

export type CityRows = Record<string, Row[]>;

export const DURATIONS: Record<Row[2], ActivityDuration> = {
  "1h": "1–2 hrs",
  "2h": "2–3 hrs",
  half: "Half day",
  full: "Full day",
  eve: "Evening",
};

export const TIMES: Record<Row[3], ActivityTime> = {
  am: "morning",
  pm: "afternoon",
  eve: "evening",
  full: "full",
  any: "any",
};

export const TAGS: readonly ActivityTag[] = [
  "family",
  "couples",
  "kids",
  "adventure",
  "culture",
  "luxury",
  "budget",
];
