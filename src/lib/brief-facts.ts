// Reads the plain facts out of a client's enquiry as agents paste it from
// WhatsApp: where, how many nights, how many people, what kind of trip, and
// the budget. Used only when the AI can't run (no key, an error, a timeout or
// quota), so a new agency's first itinerary still says "Munnar & Alleppey,
// 5 days, 3 travellers" instead of the enquiry's first word ("Hi").
import { cities, normalize, regions } from "@/lib/catalog";

export type BriefTravelType = "Luxury" | "Honeymoon" | "Family" | "Budget";

export type BriefFacts = {
  /** "Bali", "Munnar & Alleppey"; null when no known place is named. */
  destination: string | null;
  /** Cities in the order the enquiry names them (for a day-by-day route). */
  route: string[];
  /** True when every place found is in India. */
  domestic: boolean;
  nights: number | null;
  travellers: number | null;
  travelType: BriefTravelType | null;
  /** Total budget in INR, when the enquiry states one. */
  budget: number | null;
};

// Catalog names that are also everyday words or first names in enquiries.
const AMBIGUOUS = new Set(["nice", "male", "neil", "ella", "mara", "nara", "puri", "gir", "mahe", "patan", "kuta"]);

type Key = { key: string; kind: "region" | "city"; name: string; india: boolean };

let INDEX: Key[] | null = null;
function index(): Key[] {
  if (INDEX) return INDEX;
  const indiaRegions = new Set(regions.filter((r) => r.kind === "india").map((r) => r.id));
  const out: Key[] = [];
  for (const r of regions) {
    for (const k of [r.name, ...(r.aliases ?? [])]) {
      out.push({ key: normalize(k), kind: "region", name: r.name, india: r.kind === "india" });
    }
  }
  for (const c of cities.values()) {
    for (const k of [c.name, ...(c.aliases ?? [])]) {
      out.push({ key: normalize(k), kind: "city", name: c.name, india: indiaRegions.has(c.region) });
    }
  }
  INDEX = out
    .filter((k) => k.key.length >= 3 && !AMBIGUOUS.has(k.key))
    // Longest first, so "north goa" or "new delhi" wins over a shorter key.
    .sort((a, b) => b.key.length - a.key.length);
  return INDEX;
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", fifteen: "15", twenty: "20",
};

function withDigits(text: string): string {
  return text.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/gi, (w) => NUMBER_WORDS[w.toLowerCase()]);
}

/** Known places named in the text, in order; origins ("from Jaipur", "ex Delhi") are skipped. */
export function placesIn(text: string): { name: string; kind: "region" | "city"; india: boolean }[] {
  const t = ` ${normalize(text)} `;
  const taken: [number, number][] = [];
  const hits: { name: string; kind: "region" | "city"; india: boolean; pos: number }[] = [];
  for (const k of index()) {
    let from = 0;
    for (;;) {
      const i = t.indexOf(` ${k.key} `, from);
      if (i < 0) break;
      from = i + 1;
      const start = i + 1;
      const end = start + k.key.length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      const before = t.slice(0, i).trim().split(" ").pop() ?? "";
      if (before === "from" || before === "ex") continue;
      taken.push([start, end]);
      hits.push({ name: k.name, kind: k.kind, india: k.india, pos: start });
    }
  }
  hits.sort((a, b) => a.pos - b.pos);
  const seen = new Set<string>();
  return hits.filter((h) => (seen.has(h.name) ? false : (seen.add(h.name), true))).map(({ name, kind, india }) => ({ name, kind, india }));
}

function nightsIn(text: string): number | null {
  const nd = text.match(/\b(\d{1,2})\s*n(?:ights?)?\s*[/&,-]?\s*(\d{1,2})\s*d(?:ays?)?\b/i);
  if (nd) return Number(nd[1]);
  const words = text.match(/\b(\d{1,2})\s*nights?\b/i);
  if (words) return Number(words[1]);
  // "2N Shimla / 2N Manali": compact nights per stop add up.
  const compact = [...text.matchAll(/\b(\d{1,2})\s*n\b/gi)].map((m) => Number(m[1]));
  if (compact.length) return compact.reduce((a, b) => a + b, 0);
  const days = text.match(/\b(\d{1,2})\s*days?\b/i);
  if (days) return Math.max(1, Number(days[1]) - 1);
  if (/\bweek\b/i.test(text) && !/\bweekend\b/i.test(text)) return 7;
  if (/\bweekend\b/i.test(text)) return 2;
  return null;
}

function travellersIn(text: string): number | null {
  const n = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1]) : 0;
  };
  const adults = n(/\b(\d{1,2})\s*(?:adults?|adlts?)\b/i);
  const kids = n(/\b(\d{1,2})\s*(?:child(?:ren)?|kids?|cnb|cwb)\b/i);
  const infants = n(/\b(\d{1,2})\s*infants?\b/i);
  const family = n(/\bfamily of (\d{1,2})\b/i);
  const group = n(/\b(\d{1,2})\s*(?:pax|people|persons?|travell?ers|guests|friends|members|ppl|of us)\b/i);
  // "Family of 4 (2 adults, kids aged 8 and 12)": the largest stated count wins.
  const most = Math.max(adults ? adults + kids + infants : 0, family, group);
  if (most) return most;
  if (/\b(couple|honeymoon|anniversary|wife and i|husband and i|me and my (?:wife|husband))\b/i.test(text)) return 2 + kids + infants;
  return null;
}

function travelTypeIn(text: string): BriefTravelType | null {
  if (/\b(honeymoon|anniversary|newly ?wed)/i.test(text)) return "Honeymoon";
  if (/\b(luxury|5[ -]?star|five[ -]star|premium|private pool)/i.test(text)) return "Luxury";
  if (/\b(family|kids?|child(?:ren)?|parents)\b/i.test(text)) return "Family";
  if (/\b(budget trip|budget[- ]friendly|low budget|cheap|economical|backpack)/i.test(text)) return "Budget";
  return null;
}

function rupees(num: string, unit: string | undefined): number {
  const v = Number(num.replace(/,/g, ""));
  const u = (unit ?? "").toLowerCase();
  if (u.startsWith("l")) return Math.round(v * 100_000);
  if (u === "k") return Math.round(v * 1_000);
  return Math.round(v);
}

function budgetIn(text: string, travellers: number | null): number | null {
  const m =
    text.match(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d+)?)\s*(lakhs?|lacs?|l|k)?\b(.{0,24})/i) ??
    text.match(/\b(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|k)\b(.{0,24})/i);
  if (!m) return null;
  const amount = rupees(m[1], m[2]);
  if (!Number.isFinite(amount) || amount < 1000) return null;
  const perPerson = /\b(per person|per head|pp|each|\/\s*person)\b/i.test(m[3] ?? "");
  return perPerson && travellers ? amount * travellers : amount;
}

export function briefFacts(brief: string): BriefFacts {
  const text = withDigits(brief);
  const places = placesIn(text);
  const regionHits = places.filter((p) => p.kind === "region");
  const cityHits = places.filter((p) => p.kind === "city");
  let destination: string | null = null;
  if (regionHits.length) destination = regionHits.slice(0, 2).map((r) => r.name).join(" & ");
  else if (cityHits.length) destination = cityHits.slice(0, 3).map((c) => c.name).join(" & ");
  const travellers = travellersIn(text);
  return {
    destination,
    route: cityHits.map((c) => c.name),
    domestic: places.length > 0 && places.every((p) => p.india),
    nights: (() => {
      const n = nightsIn(text);
      return n === null ? null : Math.min(29, Math.max(1, n));
    })(),
    travellers: travellers === null ? null : Math.min(40, Math.max(1, travellers)),
    travelType: travelTypeIn(text),
    budget: budgetIn(text, travellers),
  };
}

// --- who is travelling ------------------------------------------------------

const AGE_LIST = String.raw`(\d{1,2}(?:\s*(?:,|&|and)\s*\d{1,2})*)`;

/**
 * Children's ages as an enquiry states them: "aged 8 and 12", "kids (5, 9)",
 * "a 7 year old" (which says it's a child even without the word).
 */
function agesIn(text: string): { ages: number[]; aChild: boolean } {
  const m =
    text.match(new RegExp(String.raw`\b(?:aged?|ages?)\s*:?\s*${AGE_LIST}`, "i")) ??
    text.match(new RegExp(String.raw`\b(?:child(?:ren)?|kids?)\s*\(\s*${AGE_LIST}\s*(?:y(?:ea)?rs?(?:\s*old)?)?\s*\)`, "i"));
  const old = m ? [] : [...text.matchAll(/\b(\d{1,2})\s*-?\s*y(?:ea)?rs?\s*-?\s*old\b/gi)].map((x) => x[1]);
  const list = m ? m[1].split(/\s*(?:,|&|and)\s*/i) : old;
  return { ages: list.map(Number).filter((a) => Number.isFinite(a) && a < 18), aChild: old.length > 0 };
}

/**
 * Adults, children (with ages) and infants, when the enquiry states them
 * ("2 adults + 1 kid (7)", "couple with kids aged 8 and 12"). Null when it
 * doesn't say how many adults.
 */
export function partyIn(brief: string): { adults: number; children: number; childAges: number[]; infants: number } | null {
  const text = withDigits(brief);
  const n = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1]) : 0;
  };
  let adults = n(/\b(\d{1,2})\s*(?:adults?|adlts?)\b/i);
  if (!adults && /\b(couple|wife and i|husband and i|me and my (?:wife|husband))\b/i.test(text)) adults = 2;
  if (!adults) return null;
  const { ages, aChild } = agesIn(text);
  let children = n(/\b(\d{1,2})\s*(?:child(?:ren)?|kids?|cnb|cwb)\b/i);
  // "kids aged 8 and 12", "with a 5 year old": as many children as ages.
  if (!children && ages.length && (aChild || /\b(?:child(?:ren)?|kids?|son|daughter)\b/i.test(text))) children = ages.length;
  const infants = n(/\b(\d{1,2})\s*infants?\b/i);
  return { adults, children, childAges: ages.length === children ? ages : [], infants };
}

// --- what the price covers ---------------------------------------------------

// Things enquiries say are or aren't wanted, with the label a proposal uses.
const TERMS: [RegExp, string][] = [
  [/flights?|air\s*fares?|air\s*tickets?|airline\s+tickets?/i, "Flights"],
  [/visas?/i, "Visa"],
  [/(?:travel\s+)?insurance/i, "Travel insurance"],
  [/lunch(?:es)?/i, "Lunch"],
  [/dinners?/i, "Dinner"],
  [/train\s+tickets?|trains?/i, "Train tickets"],
  [/entry\s+(?:fees?|tickets?)|entrance\s+fees?|monument\s+fees?/i, "Entry fees"],
  [/guides?(?:\s+charges)?/i, "Guide charges"],
  [/personal\s+expenses/i, "Personal expenses"],
];
const TERM = TERMS.map(([re]) => re.source).join("|");

function termLabel(words: string): string | null {
  return TERMS.find(([re]) => new RegExp(`^(?:${re.source})$`, "i").test(words.trim()))?.[1] ?? null;
}

/** "Hotel, breakfast & transfers" → ["Hotel", "Breakfast", "Transfers"]. */
function listItems(s: string): string[] {
  return s
    .split(/\s*(?:,|;|\/|\+|&|\band\b)\s*/i)
    .map((x) => x.replace(/^[\s•*-]+|[\s.]+$/g, ""))
    .filter((x) => x.length >= 3 && x.length <= 60)
    .map((x) => x[0].toUpperCase() + x.slice(1));
}

/**
 * Inclusions and exclusions an enquiry states: "Inclusions: …" and
 * "Exclusions: …" lines, plus "excluding flights", "without visa",
 * "flights not included", "land package only". Never guesses the usual ones.
 */
export function statedTerms(brief: string): { inclusions: string[]; exclusions: string[] } {
  const inclusions: string[] = [];
  const exclusions: string[] = [];
  for (const line of brief.split(/\n+/)) {
    const listed = line.match(/^\s*(inclusions?|includes?|included|incl\.?|exclusions?|excludes?|excluded|excl\.?|not\s+included)\s*[:–-]\s*(.+)$/i);
    if (listed) {
      (/^(?:ex|not)/i.test(listed[1]) ? exclusions : inclusions).push(...listItems(listed[2]));
      continue;
    }
    // Said in passing, kept in the order the enquiry says them.
    const out: { at: number; label: string }[] = [];
    const inc: { at: number; label: string }[] = [];
    const add = (to: { at: number; label: string }[], at: number, words: string) => {
      const label = termLabel(words);
      if (label) to.push({ at, label });
    };
    for (const m of line.matchAll(new RegExp(String.raw`\b(?:excluding|excl\.?|without|except)\s+(${TERM})\b`, "gi"))) add(out, m.index ?? 0, m[1]);
    for (const m of line.matchAll(new RegExp(String.raw`\b(${TERM})\s+(?:(?:is|are|will\s+be|to\s+be)\s+)?(?:not\s+included|excluded|extra|on\s+(?:own|self)|(?:booked\s+)?by\s+(?:the\s+)?(?:client|guest|self))\b`, "gi"))) add(out, m.index ?? 0, m[1]);
    for (const m of line.matchAll(/\bland\s+(?:package\s+|arrangements?\s+)?only\b/gi)) out.push({ at: m.index ?? 0, label: "Flights" });
    for (const m of line.matchAll(new RegExp(String.raw`\b(?:including|inclusive\s+of)\s+(${TERM})\b`, "gi"))) add(inc, m.index ?? 0, m[1]);
    exclusions.push(...out.sort((a, b) => a.at - b.at).map((x) => x.label));
    inclusions.push(...inc.sort((a, b) => a.at - b.at).map((x) => x.label));
  }
  const unique = (xs: string[]) => xs.filter((x, i) => xs.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
  const inc = unique(inclusions);
  return { inclusions: inc, exclusions: unique(exclusions).filter((x) => !inc.some((y) => y.toLowerCase() === x.toLowerCase())) };
}
