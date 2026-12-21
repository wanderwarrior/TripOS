// What we read from a supplier / DMC quotation, in one shape for both
// readers (Gemini and the plain-text fallback) and for the agent's review.
//
// Rules this module enforces:
//  - Nothing is invented. A price, date or hotel the document doesn't state
//    stays null and is reported as a "missing" issue for the agent.
//  - Everything coming in is untrusted: normalizeExtraction() keeps only the
//    fields below, with bounded types, lengths and counts.
//  - Supplier identity (name, phone, email...) lives in `supplier` and is
//    operator-only; nothing from it is ever copied to the customer.

import type { LineItemCategory } from "@/types";

export const IMPORT_CURRENCIES = [
  "INR", "USD", "EUR", "GBP", "AED", "SGD", "THB", "MYR", "IDR", "VND",
  "LKR", "NPR", "MVR", "AUD", "NZD", "JPY", "CHF", "TRY", "AZN", "KZT", "HKD", "CNY",
] as const;

export const PRICE_BASES = ["TOTAL", "PER_PERSON", "PER_ROOM", "PER_NIGHT", "PER_VEHICLE"] as const;
export type PriceBasis = (typeof PRICE_BASES)[number];

export const BASIS_LABEL: Record<PriceBasis, string> = {
  TOTAL: "Total",
  PER_PERSON: "Per person",
  PER_ROOM: "Per room",
  PER_NIGHT: "Per night",
  PER_VEHICLE: "Per vehicle",
};

const CATEGORIES: LineItemCategory[] = ["Hotel", "Transport", "Activities", "Flights", "Package", "Other"];

export type IssueSeverity = "missing" | "uncertain" | "conflict";
export type ImportIssue = {
  /** Dotted path of the field, e.g. "pricing.lines.2.amount". */
  path: string;
  severity: IssueSeverity;
  message: string;
};

export type SupplierInfo = {
  name: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  gstin: string | null;
  reference: string | null;
};

export type ImportDay = {
  day: number;
  date: string | null;
  city: string | null;
  title: string | null;
  description: string | null;
  activities: string[];
  transfers: string[];
  meals: string | null;
};

export type ImportHotel = {
  city: string | null;
  name: string | null;
  category: string | null;
  roomType: string | null;
  rooms: number | null;
  nights: number | null;
  checkIn: string | null;
  checkOut: string | null;
  mealPlan: string | null;
  /** Supplier option this stay belongs to ("Option A", "4 star"). Null = every option. */
  option: string | null;
};

export type ImportFlight = {
  airline: string | null;
  flightNumber: string | null;
  from: string | null;
  to: string | null;
  date: string | null;
  departTime: string | null;
  arriveTime: string | null;
  cabin: string | null;
  baggage: string | null;
  option: string | null;
};

export type ImportPriceLine = {
  label: string;
  category: LineItemCategory;
  /** Amount as written, in `currency`, for one `basis` unit. Null = not stated. */
  amount: number | null;
  currency: string;
  basis: PriceBasis;
  /** How many basis units (travellers, rooms, nights). Null = not stated. */
  units: number | null;
  option: string | null;
  /** Item-wise markup set during review. Null = the import's markup. */
  markupPct: number | null;
  /** The words this was read from, so the agent can check it. */
  sourceText: string | null;
};

export type ImportTax = {
  label: string;
  ratePct: number | null;
  amount: number | null;
  currency: string;
  /** Already inside the line amounts (true) or charged on top (false). */
  included: boolean;
};

export type SupplierExtraction = {
  supplier: SupplierInfo;
  trip: {
    destination: string | null;
    startDate: string | null;
    endDate: string | null;
    nights: number | null;
    days: number | null;
  };
  travellers: {
    adults: number | null;
    children: number | null;
    childAges: number[];
    infants: number | null;
    rooms: number | null;
  };
  currency: string;
  days: ImportDay[];
  hotels: ImportHotel[];
  flights: ImportFlight[];
  transfers: string[];
  inclusions: string[];
  exclusions: string[];
  cancellationPolicy: string[];
  paymentTerms: string[];
  importantNotes: string[];
  pricing: {
    lines: ImportPriceLine[];
    taxes: ImportTax[];
    /** Grand total as the document states it (for cross-checking). */
    statedTotal: number | null;
    statedTotalBasis: "TOTAL" | "PER_PERSON";
    validUntil: string | null;
  };
  /** Alternatives the supplier offered (hotel categories etc.). */
  options: SupplierOption[];
  issues: ImportIssue[];
};

/**
 * An alternative the supplier offered. `name` is the supplier's label that
 * hotels and prices refer to ("Option 1"); `title` its description
 * ("Basic 3 Star"), which is what the customer sees when there is one.
 */
export type SupplierOption = { name: string; title: string | null; statedTotal: number | null; basis: "TOTAL" | "PER_PERSON" };

/** The agent's review: the extraction plus pricing choices. */
export type ImportDraft = SupplierExtraction & {
  review: {
    /** INR per unit of each foreign currency. */
    fxRates: Record<string, number>;
    markupPct: number;
    markupFixed: number;
    roundTo: number;
    /** Show cancellation / payment terms / notes on the customer proposal. */
    showPolicies: boolean;
    /**
     * Which supplier options become customer options (by name), in order.
     * null = the default: all of them, or a spread across the price range
     * when the supplier sent more than a proposal can hold.
     */
    offer: string[] | null;
  };
};

// --- normalisation -------------------------------------------------------------------

const MAX_TEXT = 2000;
const MAX_LIST = 60;

function str(v: unknown, max = 300): string | null {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  if (typeof v !== "string") return null;
  // Strip control characters (keep newlines/tabs), collapse runs of spaces.
  const t = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

function strList(v: unknown, max = MAX_LIST, len = 400): string[] {
  if (!Array.isArray(v)) {
    const one = str(v, len);
    return one ? [one] : [];
  }
  const out: string[] = [];
  for (const x of v) {
    const s = str(x, len);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/** A positive count (travellers, nights, rooms). */
function count(v: unknown, max = 400): number | null {
  const n = typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(max, Math.round(n));
}

/**
 * A money amount. Accepts 42500, "42,500", "INR 42,500.00", "₹ 1,02,000".
 * Rejects negatives, absurd values and anything that isn't a number.
 */
export function money(v: unknown): number | null {
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    const m = v.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    n = m ? Number(m[0]) : NaN;
  } else return null;
  if (!Number.isFinite(n) || n < 0 || n > 1e9) return null;
  return Math.round(n * 100) / 100;
}

const CURRENCY_ALIASES: Record<string, string> = {
  "₹": "INR", RS: "INR", "RS.": "INR", INR: "INR", RUPEES: "INR", RUPEE: "INR",
  $: "USD", US$: "USD", USD: "USD", DOLLARS: "USD",
  "€": "EUR", EUR: "EUR", EURO: "EUR", EUROS: "EUR",
  "£": "GBP", GBP: "GBP",
  AED: "AED", DHS: "AED", DIRHAM: "AED", DIRHAMS: "AED",
  SGD: "SGD", S$: "SGD", THB: "THB", BAHT: "THB", MYR: "MYR", RM: "MYR",
  IDR: "IDR", VND: "VND", LKR: "LKR", NPR: "NPR", MVR: "MVR", AUD: "AUD", A$: "AUD",
  NZD: "NZD", JPY: "JPY", "¥": "JPY", CHF: "CHF", TRY: "TRY", AZN: "AZN", KZT: "KZT", HKD: "HKD", CNY: "CNY",
};

export function normalizeCurrency(v: unknown, fallback = "INR"): string {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (!s) return fallback;
  if (CURRENCY_ALIASES[s]) return CURRENCY_ALIASES[s];
  return (IMPORT_CURRENCIES as readonly string[]).includes(s) ? s : fallback;
}

function basisOf(v: unknown): PriceBasis {
  const s = typeof v === "string" ? v.toUpperCase().replace(/[\s-]+/g, "_") : "";
  if ((PRICE_BASES as readonly string[]).includes(s)) return s as PriceBasis;
  if (/PERSON|PAX|PP|ADULT|HEAD/.test(s)) return "PER_PERSON";
  if (/ROOM/.test(s)) return "PER_ROOM";
  if (/NIGHT/.test(s)) return "PER_NIGHT";
  if (/VEHICLE|CAR|CAB/.test(s)) return "PER_VEHICLE";
  return "TOTAL";
}

function categoryOf(v: unknown, label: string): LineItemCategory {
  if (typeof v === "string") {
    const hit = CATEGORIES.find((c) => c.toLowerCase() === v.trim().toLowerCase());
    if (hit) return hit;
  }
  const l = `${typeof v === "string" ? v : ""} ${label}`.toLowerCase();
  if (/\b(?:package|land\s+(?:cost|package|arrangements?)|tour\s+cost|per\s+person\s+(?:on\s+)?twin|twin\s+sharing|option\s+[a-z0-9]\b|adults?\b|child(?:ren)?\b|cwb|cnb|extra\s+bed|single\s+supplement)/.test(l) && !/\b(?:hotel|flight|transfer|visa)\b/.test(l)) return "Package";
  if (/flight|air ?fare|airline|ticket/.test(l)) return "Flights";
  if (/hotel|resort|villa|stay|accommodation|room|houseboat|camp/.test(l)) return "Hotel";
  if (/transfer|transport|cab|car|vehicle|coach|ferry|train|airport|innova|sedan|tempo/.test(l)) return "Transport";
  if (/tour|sightseeing|activity|activities|excursion|ticket|entry|cruise|safari|show|park|guide/.test(l)) return "Activities";
  return "Other";
}

/** YYYY-MM-DD, or null. Accepts ISO and a few common written forms. */
export function isoDate(v: unknown): string | null {
  const s = str(v, 40);
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return validDate(+iso[1], +iso[2], +iso[3]);
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmy) {
    const y = dmy[3].length === 2 ? 2000 + +dmy[3] : +dmy[3];
    return validDate(y, +dmy[2], +dmy[1]);
  }
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const named = s.toLowerCase().match(/(\d{1,2})(?:st|nd|rd|th)?[\s,-]+([a-z]{3,9})[\s,.'-]+(\d{2,4})/);
  if (named) {
    const m = months.indexOf(named[2].slice(0, 3));
    const y = named[3].length === 2 ? 2000 + +named[3] : +named[3];
    if (m >= 0) return validDate(y, m + 1, +named[1]);
  }
  return null;
}

function validDate(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function arr(v: unknown, max = MAX_LIST): Record<string, unknown>[] {
  return Array.isArray(v) ? v.slice(0, max).map(obj) : [];
}

function optionName(v: unknown): string | null {
  return str(v, 60);
}

/** Keep only known fields with safe types; never throws. */
export function normalizeExtraction(raw: unknown): SupplierExtraction {
  const r = obj(raw);
  const sup = obj(r.supplier);
  const trip = obj(r.trip);
  const tr = obj(r.travellers ?? r.travelers ?? r.pax);
  const pricing = obj(r.pricing);
  const currency = normalizeCurrency(r.currency ?? pricing.currency);

  const days: ImportDay[] = arr(r.days, 40).map((d, i) => ({
    day: count(d.day, 60) ?? i + 1,
    date: isoDate(d.date),
    city: str(d.city, 80),
    title: str(d.title, 160),
    description: str(d.description, MAX_TEXT),
    activities: strList(d.activities, 20, 200),
    transfers: strList(d.transfers, 10, 200),
    meals: str(d.meals, 60),
  }));

  const hotels: ImportHotel[] = arr(r.hotels, 40).map((h) => ({
    city: str(h.city, 80),
    name: str(h.name, 160),
    category: str(h.category, 40),
    roomType: str(h.roomType, 120),
    rooms: count(h.rooms, 50),
    nights: count(h.nights, 60),
    checkIn: isoDate(h.checkIn),
    checkOut: isoDate(h.checkOut),
    mealPlan: str(h.mealPlan, 60),
    option: optionName(h.option),
  }));

  const flights: ImportFlight[] = arr(r.flights, 20).map((f) => ({
    airline: str(f.airline, 80),
    flightNumber: str(f.flightNumber, 20),
    from: str(f.from, 80),
    to: str(f.to, 80),
    date: isoDate(f.date),
    departTime: str(f.departTime, 20),
    arriveTime: str(f.arriveTime, 20),
    cabin: str(f.cabin, 40),
    baggage: str(f.baggage, 80),
    option: optionName(f.option),
  }));

  const lines: ImportPriceLine[] = arr(pricing.lines, 80).map((l) => {
    const label = str(l.label, 200) ?? "Supplier line";
    const markup = Number(l.markupPct);
    return {
      label,
      category: categoryOf(l.category, label),
      amount: money(l.amount),
      currency: normalizeCurrency(l.currency, currency),
      basis: basisOf(l.basis),
      units: count(l.units, 500),
      option: optionName(l.option),
      markupPct: l.markupPct === null || l.markupPct === undefined || !Number.isFinite(markup) ? null : Math.min(500, Math.max(0, markup)),
      sourceText: str(l.sourceText, 300),
    };
  });

  const taxes: ImportTax[] = arr(pricing.taxes, 10).map((t) => {
    const rate = Number(t.ratePct);
    return {
      label: str(t.label, 120) ?? "Tax",
      ratePct: Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null,
      amount: money(t.amount),
      currency: normalizeCurrency(t.currency, currency),
      included: t.included === true,
    };
  });

  const issues: ImportIssue[] = arr(r.issues, 40)
    .map((i) => ({
      path: str(i.path, 120) ?? "",
      severity: (["missing", "uncertain", "conflict"].includes(String(i.severity)) ? i.severity : "uncertain") as IssueSeverity,
      message: str(i.message, 300) ?? "",
    }))
    .filter((i) => i.message);

  return {
    supplier: {
      name: str(sup.name, 120),
      contactPerson: str(sup.contactPerson, 120),
      phone: str(sup.phone, 60),
      email: str(sup.email, 120),
      website: str(sup.website, 160),
      address: str(sup.address, 300),
      gstin: str(sup.gstin, 20),
      reference: str(sup.reference, 80),
    },
    trip: {
      destination: str(trip.destination, 80),
      startDate: isoDate(trip.startDate),
      endDate: isoDate(trip.endDate),
      nights: count(trip.nights, 60),
      days: count(trip.days, 60),
    },
    travellers: {
      adults: count(tr.adults, 200),
      children: count(tr.children, 100),
      childAges: (Array.isArray(tr.childAges) ? tr.childAges : [])
        .map((a) => Number(a))
        .filter((a) => Number.isFinite(a) && a >= 0 && a < 18)
        .slice(0, 20),
      infants: count(tr.infants, 50),
      rooms: count(tr.rooms, 100),
    },
    currency,
    days: days.sort((a, b) => a.day - b.day),
    hotels,
    flights,
    transfers: strList(r.transfers, 30, 300),
    inclusions: strList(r.inclusions),
    exclusions: strList(r.exclusions),
    cancellationPolicy: strList(r.cancellationPolicy, 30, 500),
    paymentTerms: strList(r.paymentTerms, 30, 500),
    importantNotes: strList(r.importantNotes, 40, 500),
    pricing: {
      lines,
      taxes,
      statedTotal: money(pricing.statedTotal),
      statedTotalBasis: basisOf(pricing.statedTotalBasis) === "PER_PERSON" ? "PER_PERSON" : "TOTAL",
      validUntil: isoDate(pricing.validUntil),
    },
    options: arr(r.options, 12)
      .map((o) => ({
        name: optionName(o.name) ?? "",
        title: str(o.title, 60),
        statedTotal: money(o.statedTotal),
        basis: (basisOf(o.basis) === "PER_PERSON" ? "PER_PERSON" : "TOTAL") as "TOTAL" | "PER_PERSON",
      }))
      .filter((o) => o.name),
    issues,
  };
}

export function emptyExtraction(): SupplierExtraction {
  return normalizeExtraction({});
}

/** Start the agent's review from an extraction, with sensible pricing defaults. */
export function draftFromExtraction(x: SupplierExtraction, markupPct = 15): ImportDraft {
  return {
    ...x,
    review: { fxRates: {}, markupPct, markupFixed: 0, roundTo: 0, showPolicies: true, offer: null },
  };
}

export function normalizeDraft(raw: unknown): ImportDraft {
  const r = obj(raw);
  const x = normalizeExtraction(raw);
  const rv = obj(r.review);
  const fx: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(rv.fxRates))) {
    const code = normalizeCurrency(k, "");
    const n = Number(v);
    if (code && code !== "INR" && Number.isFinite(n) && n > 0 && n < 100000) fx[code] = n;
  }
  const pct = Number(rv.markupPct);
  const fixed = Number(rv.markupFixed);
  const round = Number(rv.roundTo);
  return {
    ...x,
    review: {
      fxRates: fx,
      markupPct: Number.isFinite(pct) ? Math.min(500, Math.max(0, pct)) : 15,
      markupFixed: Number.isFinite(fixed) ? Math.min(1e8, Math.max(0, Math.round(fixed))) : 0,
      roundTo: [0, 10, 50, 100, 500, 1000].includes(round) ? round : 0,
      showPolicies: rv.showPolicies !== false,
      offer: Array.isArray(rv.offer)
        ? [...new Set(rv.offer.map((n) => optionName(n)).filter((n): n is string => !!n))].slice(0, 12)
        : null,
    },
  };
}

// --- checks --------------------------------------------------------------------------

/** Travellers the per-person prices multiply by. */
export function payingTravellers(x: Pick<SupplierExtraction, "travellers">): number | null {
  const a = x.travellers.adults ?? 0;
  const c = x.travellers.children ?? 0;
  return a + c > 0 ? a + c : null;
}

/** Supplier option names, in the order they first appear. */
export function optionNames(x: Pick<SupplierExtraction, "options" | "hotels" | "pricing" | "flights">): string[] {
  const names: string[] = [];
  const add = (n: string | null) => {
    if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  };
  x.options.forEach((o) => add(o.name));
  x.hotels.forEach((h) => add(h.option));
  x.pricing.lines.forEach((l) => add(l.option));
  x.flights.forEach((f) => add(f.option));
  return names;
}

/**
 * Deterministic review checks: what is missing, uncertain or contradicts
 * itself. Merged with whatever the AI reader reported. Never "fixes" data.
 */
export function checkExtraction(x: SupplierExtraction | ImportDraft): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const add = (path: string, severity: IssueSeverity, message: string) => issues.push({ path, severity, message });

  if (!x.trip.destination) add("trip.destination", "missing", "Destination not found. Add where the trip goes.");
  if (!x.trip.startDate) add("trip.startDate", "missing", "Travel date not stated. Add it, or leave it blank and confirm with the customer.");
  if (!x.travellers.adults) add("travellers.adults", "missing", "Number of adults not stated. Per-person prices can't be totalled without it.");
  if ((x.travellers.children ?? 0) > 0 && x.travellers.childAges.length === 0)
    add("travellers.childAges", "uncertain", "Children are mentioned without ages. Child rates usually depend on age.");

  const nights = x.trip.nights;
  if (x.trip.startDate && x.trip.endDate) {
    const span = Math.round((Date.parse(x.trip.endDate) - Date.parse(x.trip.startDate)) / 86400000);
    if (span < 0) add("trip.endDate", "conflict", "The end date is before the start date.");
    else if (nights && span !== nights) add("trip.nights", "conflict", `Dates span ${span} nights but the quote says ${nights} nights.`);
  }
  if (nights && x.trip.days && x.trip.days !== nights + 1)
    add("trip.days", "uncertain", `${nights} nights usually means ${nights + 1} days, the quote says ${x.trip.days}.`);
  if (x.days.length === 0) add("days", "missing", "No day-by-day plan found. Add days, or the proposal will only show stays and prices.");
  const seen = new Set<number>();
  x.days.forEach((d, i) => {
    if (seen.has(d.day)) add(`days.${i}.day`, "conflict", `Day ${d.day} appears twice.`);
    seen.add(d.day);
  });

  // Stays: per option (null option = shared), nights should add up.
  const opts = optionNames(x);
  const groups = opts.length ? opts : [null];
  for (const opt of groups) {
    const stays = x.hotels.filter((h) => h.option === null || h.option === opt);
    const total = stays.reduce((s, h) => s + (h.nights ?? 0), 0);
    if (nights && stays.length && stays.every((h) => h.nights) && total !== nights)
      add("hotels", "conflict", `${opt ? `${opt}: ` : ""}hotel nights add up to ${total}, the trip is ${nights} nights.`);
  }
  x.hotels.forEach((h, i) => {
    if (!h.name) add(`hotels.${i}.name`, "missing", `Hotel name missing${h.city ? ` for ${h.city}` : ""}.`);
    if (!h.nights) add(`hotels.${i}.nights`, "missing", `Nights missing for ${h.name ?? "a hotel"}.`);
    if (!h.mealPlan) add(`hotels.${i}.mealPlan`, "uncertain", `Meal plan not stated for ${h.name ?? "a hotel"}.`);
  });

  // Prices: never invented.
  const lines = x.pricing.lines;
  if (lines.length === 0) add("pricing.lines", "missing", "No prices found. Add the supplier's cost lines before pricing the proposal.");
  const fx = "review" in x ? x.review.fxRates : {};
  const travellers = payingTravellers(x);
  lines.forEach((l, i) => {
    if (l.amount === null) add(`pricing.lines.${i}.amount`, "missing", `No price for "${l.label}". Ask the supplier; it won't be guessed.`);
    if (l.currency !== "INR" && !fx[l.currency]) add(`pricing.lines.${i}.currency`, "missing", `"${l.label}" is in ${l.currency}. Add an exchange rate to convert it to INR.`);
    if (l.basis === "PER_PERSON" && !l.units && !travellers) add(`pricing.lines.${i}.units`, "uncertain", `"${l.label}" is per person but the number of travellers is unknown.`);
    if ((l.basis === "PER_ROOM" || l.basis === "PER_NIGHT" || l.basis === "PER_VEHICLE") && !l.units)
      add(`pricing.lines.${i}.units`, "uncertain", `"${l.label}" is priced ${BASIS_LABEL[l.basis].toLowerCase()}: check how many.`);
    if (opts.length && l.option && !opts.some((o) => o.toLowerCase() === l.option!.toLowerCase()))
      add(`pricing.lines.${i}.option`, "uncertain", `"${l.label}" belongs to an unknown option "${l.option}".`);
  });
  const currencies = new Set(lines.map((l) => l.currency));
  if (currencies.size > 1) add("pricing.lines", "uncertain", `Prices are in ${[...currencies].join(" and ")}. Check each line's currency.`);

  // Stated total vs the lines (single-option, one currency only).
  if (x.pricing.statedTotal && opts.length <= 1 && currencies.size === 1 && lines.every((l) => l.amount !== null)) {
    const sum = sourceSubtotal(lines, travellers, null);
    const stated = x.pricing.statedTotalBasis === "PER_PERSON" && travellers ? x.pricing.statedTotal * travellers : x.pricing.statedTotal;
    const excludedTax = x.pricing.taxes.filter((t) => !t.included).reduce((s, t) => s + (t.amount ?? 0), 0);
    if (sum > 0 && Math.abs(sum - stated) > Math.max(1, stated * 0.01) && Math.abs(sum + excludedTax - stated) > Math.max(1, stated * 0.01))
      add("pricing.statedTotal", "conflict", `The lines add up to ${sum.toLocaleString("en-IN")} but the quote's total is ${stated.toLocaleString("en-IN")}.`);
  }
  x.pricing.taxes.forEach((t, i) => {
    if (!t.included && t.amount === null && t.ratePct === null) add(`pricing.taxes.${i}`, "uncertain", `"${t.label}" is mentioned without an amount or rate.`);
  });
  if (x.pricing.validUntil && x.pricing.validUntil < new Date().toISOString().slice(0, 10))
    add("pricing.validUntil", "uncertain", "The supplier's rates have expired. Reconfirm before sending.");
  if (x.cancellationPolicy.length === 0) add("cancellationPolicy", "missing", "No cancellation policy found. Add the supplier's terms before the customer pays.");

  // Merge AI-reported issues (deduplicated by path + message).
  const out = [...issues];
  for (const i of x.issues) {
    if (!out.some((o) => o.path === i.path && o.message === i.message)) out.push(i);
  }
  return out;
}

/** Sum of lines in their own currency (no FX), for cross-checks. */
function sourceSubtotal(lines: ImportPriceLine[], travellers: number | null, option: string | null): number {
  return lines
    .filter((l) => l.option === null || l.option === option)
    .reduce((s, l) => s + (l.amount ?? 0) * unitsFor(l, travellers), 0);
}

/** Units a line multiplies by: stated units, else travellers for per-person, else 1. */
export function unitsFor(l: Pick<ImportPriceLine, "units" | "basis">, travellers: number | null): number {
  if (l.units) return l.units;
  if (l.basis === "PER_PERSON" && travellers) return travellers;
  return 1;
}
