// Package options: one trip offered as Budget / Standard / Premium (or any
// names the agent picks). Each option is its own Quote (own items, markup,
// status) sharing a groupId; the itinerary is shared and an option can
// override the parts that differ (hotel, room, meal plan per day,
// inclusions, flights, transfers). This module is pure and safe for the
// browser: it only ever handles customer-safe numbers (selling prices).

import type { ItineraryContent, ItineraryDay } from "@/lib/ai";
import type { ProposalPricing } from "@/types";
import { normalizeMealPlan } from "@/lib/meal-plans";

export const OPTION_PRESETS = ["Budget", "Standard", "Premium"] as const;
export const MAX_OPTIONS = 4;

export const OPTION_BADGES = {
  RECOMMENDED: "Recommended",
  BEST_VALUE: "Best value",
} as const;
export type OptionBadge = keyof typeof OPTION_BADGES;

export function isOptionBadge(v: unknown): v is OptionBadge {
  return v === "RECOMMENDED" || v === "BEST_VALUE";
}

export type DayOverride = {
  hotel?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
};

export type OptionOverrides = {
  /** Keyed by 0-based day index ("0", "1", ...). */
  days?: Record<string, DayOverride>;
  /** Replaces the trip's inclusions / exclusions for this option when set. */
  inclusions?: string[];
  exclusions?: string[];
  /** Short "what you get" lines on the option card. */
  highlights?: string[];
  flightNote?: string | null;
  transferNote?: string | null;
};

const clip = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};
const list = (v: unknown, max = 30, len = 200): string[] | undefined =>
  Array.isArray(v)
    ? v.map((x) => clip(x, len)).filter((x): x is string => !!x).slice(0, max)
    : undefined;

/** Untrusted JSON (from the DB or a form) → safe overrides. */
export function normalizeOverrides(raw: unknown): OptionOverrides {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const days: Record<string, DayOverride> = {};
  const rd = r.days && typeof r.days === "object" && !Array.isArray(r.days) ? (r.days as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(rd)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i > 60 || !v || typeof v !== "object") continue;
    const d = v as Record<string, unknown>;
    const o: DayOverride = {};
    if ("hotel" in d) o.hotel = clip(d.hotel, 160);
    if ("roomType" in d) o.roomType = clip(d.roomType, 120);
    if ("mealPlan" in d) o.mealPlan = clip(d.mealPlan, 60);
    if (Object.keys(o).length) days[String(i)] = o;
  }
  const out: OptionOverrides = {};
  if (Object.keys(days).length) out.days = days;
  const inc = list(r.inclusions);
  const exc = list(r.exclusions);
  const hl = list(r.highlights, 6, 120);
  if (inc && inc.length) out.inclusions = inc;
  if (exc && exc.length) out.exclusions = exc;
  if (hl && hl.length) out.highlights = hl;
  const fl = clip(r.flightNote, 300);
  const tr = clip(r.transferNote, 300);
  if (fl) out.flightNote = fl;
  if (tr) out.transferNote = tr;
  return out;
}

/** The shared itinerary as one option sees it. */
export function applyOverrides(itinerary: ItineraryContent | null, overrides: OptionOverrides | null | undefined): ItineraryContent | null {
  if (!itinerary || !overrides) return itinerary;
  const days: ItineraryDay[] = itinerary.days.map((d, i) => {
    const o = overrides.days?.[String(i)];
    const next: ItineraryDay = { ...d };
    if (o) {
      if (o.hotel !== undefined) next.hotel = o.hotel;
      if (o.roomType !== undefined) next.roomType = o.roomType;
      if (o.mealPlan !== undefined) next.mealPlan = o.mealPlan;
    }
    if (overrides.transferNote && i === 0) next.transferNote = next.transferNote ?? overrides.transferNote;
    return next;
  });
  return {
    ...itinerary,
    days,
    inclusions: overrides.inclusions ?? itinerary.inclusions,
    exclusions: overrides.exclusions ?? itinerary.exclusions,
  };
}

export type OptionStay = {
  city: string | null;
  hotel: string | null;
  roomType: string | null;
  mealPlan: string | null;
  nights: number;
};

/**
 * Consecutive days at the same hotel collapse into one stay. A day's hotel
 * is where the traveller sleeps that night, so the last day (departure,
 * usually without a hotel) adds no night.
 */
export function staysOf(itinerary: ItineraryContent | null): OptionStay[] {
  if (!itinerary) return [];
  const stays: OptionStay[] = [];
  for (const d of itinerary.days) {
    const hotel = d.hotel?.trim() || null;
    if (!hotel) continue;
    const last = stays[stays.length - 1];
    if (last && last.hotel === hotel && (last.city ?? "") === (d.city ?? "")) last.nights += 1;
    else stays.push({ city: d.city?.trim() || null, hotel, roomType: d.roomType?.trim() || null, mealPlan: d.mealPlan?.trim() || null, nights: 1 });
  }
  return stays;
}

/** What the customer sees for one option. Selling numbers only. */
export type CustomerOption = {
  id: string;
  name: string;
  badge: OptionBadge | null;
  /** DRAFT / SENT / ACCEPTED / REJECTED / EXPIRED */
  status: string;
  pricing: ProposalPricing | null;
  stays: OptionStay[];
  highlights: string[];
  inclusions: string[];
  exclusions: string[];
  flightNote: string | null;
  transferNote: string | null;
};

export function buildCustomerOption(args: {
  id: string;
  name: string | null;
  position: number;
  badge: string | null;
  status: string;
  pricing: ProposalPricing | null;
  itinerary: ItineraryContent | null;
  overrides: unknown;
}): CustomerOption {
  const overrides = normalizeOverrides(args.overrides);
  const view = applyOverrides(args.itinerary, overrides);
  return {
    id: args.id,
    name: args.name?.trim() || `Option ${args.position + 1}`,
    badge: isOptionBadge(args.badge) ? args.badge : null,
    status: args.status,
    pricing: args.pricing,
    stays: staysOf(view),
    highlights: overrides.highlights ?? [],
    inclusions: view?.inclusions ?? [],
    exclusions: view?.exclusions ?? [],
    flightNote: overrides.flightNote ?? null,
    transferNote: overrides.transferNote ?? null,
  };
}

export type ComparisonRow = {
  label: string;
  values: (string | null)[];
  /** False when every option says the same thing. */
  differs: boolean;
};

function stayText(s: OptionStay): string {
  return [s.hotel, s.roomType ? `(${s.roomType})` : null].filter(Boolean).join(" ");
}

/**
 * Rows for the side-by-side comparison: stays per city, meal plan, flights,
 * transfers and what's included, each marked when the options differ.
 */
export function comparisonRows(options: CustomerOption[]): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const push = (label: string, values: (string | null)[]) => {
    if (values.every((v) => !v)) return;
    const norm = values.map((v) => (v ?? "").trim().toLowerCase());
    rows.push({ label, values, differs: norm.some((v) => v !== norm[0]) });
  };
  // Stays: one row per city, in route order.
  const cities: string[] = [];
  for (const o of options) for (const s of o.stays) {
    const c = s.city ?? "Stay";
    if (!cities.includes(c)) cities.push(c);
  }
  for (const city of cities) {
    push(
      city === "Stay" ? "Hotel" : `Stay in ${city}`,
      options.map((o) => {
        const stays = o.stays.filter((s) => (s.city ?? "Stay") === city);
        if (!stays.length) return null;
        const nights = stays.reduce((n, s) => n + s.nights, 0);
        return `${stays.map(stayText).join(" + ")} · ${nights} ${nights === 1 ? "night" : "nights"}`;
      })
    );
  }
  push(
    "Meals",
    options.map((o) => {
      const plans = [...new Set(o.stays.map((s) => normalizeMealPlan(s.mealPlan)).filter(Boolean))];
      return plans.length ? plans.join(", ") : null;
    })
  );
  push("Flights", options.map((o) => o.flightNote));
  push("Transfers", options.map((o) => o.transferNote));
  // Inclusions that only some options have.
  const all = new Map<string, string>();
  for (const o of options) for (const i of o.inclusions) all.set(i.trim().toLowerCase(), i.trim());
  for (const [key, text] of all) {
    const has = options.map((o) => o.inclusions.some((i) => i.trim().toLowerCase() === key));
    if (has.every(Boolean)) continue;
    push(text, has.map((h) => (h ? "Included" : "Not included")));
  }
  return rows;
}

/** Price difference to the cheapest option, for "+ ₹18,000 per person" chips. */
export function upgradeDelta(options: CustomerOption[], i: number): { total: number; perPerson: number } | null {
  const priced = options.filter((o) => o.pricing);
  if (priced.length < 2 || !options[i]?.pricing) return null;
  const cheapest = priced.reduce((a, b) => (b.pricing!.total < a.pricing!.total ? b : a));
  if (cheapest.id === options[i].id) return null;
  const total = options[i].pricing!.total - cheapest.pricing!.total;
  // Same price as the cheapest: "+₹0 vs the lowest option" says nothing.
  if (total <= 0) return null;
  return { total, perPerson: options[i].pricing!.perPerson - cheapest.pricing!.perPerson };
}

/** Quotes that a customer can still choose from (not rejected / expired). */
export function isOfferable(status: string): boolean {
  return status === "DRAFT" || status === "SENT" || status === "ACCEPTED";
}

/** Stays with the day indexes they cover, for editing one option's hotels. */
export type StayBlock = OptionStay & { dayIndexes: number[] };

export function stayBlocks(itinerary: ItineraryContent | null): StayBlock[] {
  if (!itinerary) return [];
  const blocks: StayBlock[] = [];
  itinerary.days.forEach((d, i) => {
    const hotel = d.hotel?.trim() || null;
    if (!hotel) return;
    const last = blocks[blocks.length - 1];
    if (last && last.hotel === hotel && (last.city ?? "") === (d.city?.trim() ?? "") && last.dayIndexes[last.dayIndexes.length - 1] === i - 1) {
      last.nights += 1;
      last.dayIndexes.push(i);
    } else {
      blocks.push({ city: d.city?.trim() || null, hotel, roomType: d.roomType?.trim() || null, mealPlan: d.mealPlan?.trim() || null, nights: 1, dayIndexes: [i] });
    }
  });
  return blocks;
}

/** "Budget" → "Budget option"; "Option B" stays "Option B". */
export function optionLabel(name: string): string {
  return /\boptions?\b/i.test(name) ? name : `${name} option`;
}
