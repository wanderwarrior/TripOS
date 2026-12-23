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
