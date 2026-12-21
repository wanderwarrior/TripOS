// The no-AI reader: turns a supplier quote's plain text (pasted, or the
// text layer of a digital PDF) into a SupplierExtraction. Used when the AI
// reader isn't configured or fails. It only copies what the text says; every
// gap is left empty and reported by checkExtraction(), and the agent reviews
// everything before a proposal is made.
//
// Layouts it understands (all common in Indian DMC quotes):
// - a letterhead/footer with the supplier's address, phone, email and website,
//   often repeated on every page: never read as the trip's destination;
// - a summary table without colons ("Travel Dates 11th December to 15th
//   December 2026", "Meal Plan MAP (Breakfast and Dinner)");
// - "Day 01: …" itineraries, with meals in brackets "(B, D)" or in the prose
//   ("After breakfast …", "Dinner and overnight stay");
// - hotel lists ("Munnar | Tea Valley Resort (Deluxe Room) | 2N | MAP");
// - option blocks ("Option 1: Basic 3 Star Package – Total: Rs. 38,400")
//   with a hotel table under each, often several hotels to pick "any one" of.

import { activitiesFor, findCity, findRegion, getRegion, normalize } from "@/lib/catalog";
import { isoDate, money, normalizeCurrency, normalizeExtraction, type SupplierExtraction } from "./model";

type Section =
  | "none" | "itinerary" | "hotels" | "inclusions" | "exclusions" | "cancellation"
  | "payment" | "notes" | "cost" | "flights" | "transfers" | "option";

// A section heading is a whole, short line: "Tour Inclusions", "Hotels (Option
// A - 4 star):", "Package Options and Total Cost for 2 Persons". A line that
// only starts with the word ("Hotel Mar Villa") is not a heading.
const PREFIX = "(?:(?:tour|package|trip|holiday|our|the|your)\\s+)*";
const TAIL = "(?:\\s*\\([^)]*\\))?\\s*[:\\-–—]*\\s*$";
const heading = (body: string) => new RegExp(`^${PREFIX}(?:${body})${TAIL}`, "i");
const HEADERS: { re: RegExp; section: Section }[] = [
  { re: heading("(?:day[\\s-]*wise\\s+|detailed\\s+)?itinerary(?:\\s+details)?|plan|program(?:me)?|day[\\s-]*wise(?:\\s+(?:plan|program(?:me)?))?"), section: "itinerary" },
  { re: heading("hotels?|accommodations?|stay|hotel\\s+details|hotels?\\s+(?:used|proposed|envisaged|options?)|accommodation\\s+details"), section: "hotels" },
  { re: heading("inclusions?|includes?|what'?s\\s+included|cost\\s+includes?"), section: "inclusions" },
  { re: heading("exclusions?|excludes?|not\\s+included|what'?s\\s+not\\s+included|cost\\s+excludes?|does\\s+not\\s+include"), section: "exclusions" },
  { re: heading("cancell?ation(?:\\s+(?:policy|charges|terms))?"), section: "cancellation" },
  { re: heading("payment(?:\\s+(?:terms|policy|schedule))?"), section: "payment" },
  { re: heading("(?:important\\s+)?(?:notes?|remarks|information)|terms\\s*(?:&|and)\\s*conditions|please\\s+note|good\\s+to\\s+know"), section: "notes" },
  {
    re: heading(
      "(?:cost(?:ing)?|price|pricing|rates?|tariff|quotation|quote)(?:\\s+(?:details|summary|breakup|break-up))?(?:\\s+(?:per\\s+(?:person|pax|couple)|for\\s+.{1,30}))?" +
        "|options?(?:\\s+(?:and|&)\\s+(?:total\\s+)?(?:cost|price)s?)?(?:\\s+(?:per\\s+person|for\\s+.{1,30}))?"
    ),
    section: "cost",
  },
  { re: heading("flights?(?:\\s+details)?|air(?:fare)?\\s+details|flight\\s+itinerary"), section: "flights" },
  { re: heading("transfers?|transport(?:ation)?(?:\\s+details)?|vehicle(?:\\s+details)?|cab\\s+details"), section: "transfers" },
];

const CUR = "(INR|Rs\\.?|Rupees?|₹|USD|US\\$|\\$|AED|EUR|€|GBP|£|SGD|S\\$|THB|MYR|RM|IDR|VND|LKR|NPR|MVR|AUD|JPY|CHF|TRY|AZN|KZT|HKD|CNY)";
// A currency only counts as a word of its own: the "rs" in "Travellers 2" is not rupees.
const AMOUNT = new RegExp(
  `(?<![A-Za-z])${CUR}\\s*([\\d,]+(?:\\.\\d{1,2})?)(?:\\s*\\/-)?|(?<![\\d.,])([\\d,]{3,}(?:\\.\\d{1,2})?)\\s*(?:\\/-)?\\s*${CUR}(?![A-Za-z])`,
  "i"
);
const DAY_LINE = /^(?:day|d)\s*0?(\d{1,2})\s*[:.)\-–—]?\s*(.*)$/i;
// "Option 1: …", "Option A - 4 star: …"; not "Optional tours" or "Option to upgrade".
const OPTION_LINE = /^(?:[Oo]ption|OPTION)\s*(?:[-:#]\s*|\s+|(?=\d))(\d{1,2}|[A-Z])\b\s*[:.)\-–—]?\s*(.*)$/;
const BULLET = /^\s*(?:[-*•●▪◦·✓✔➤>]|\d{1,2}[.)]|[a-z][.)])\s+/i;
const MEAL_PLAN = /\b(EP|CP|MAP|AP|AI|BB|HB|FB|B\s*&\s*B|room\s+only|bed\s*(?:&|and)\s*breakfast|half\s+board|full\s+board|all[\s-]inclusive|breakfast(?:\s*(?:&|and|\+)\s*(?:lunch|dinner))*)\b/i;
const HOTEL_WORD = /\b(?:hotel|resort|villa|inn|suites?|lodge|camp|houseboat|retreat|palace|residency|homestay|haveli|cottages?)\b/i;
const ROOM_TYPE = /((?:super\s+)?(?:deluxe|superior|standard|premium|premier|executive|luxury|club|family|classic|economy|budget|garden|sea|ocean|pool|lake|mountain|valley)(?:\s+view)?\s+(?:rooms?|suites?|cottages?|villas?|tents?|chalets?))$/i;
// Customers should still see these: availability is never promised.
const AVAILABILITY = /\bsubject\s+to\s+(?:hotel\s+)?availability\b|\bpending\s+confirmation\b|\bnot\s+(?:yet\s+)?confirmed\b|\bon\s+request\b/i;

function clean(line: string): string {
  return line.replace(BULLET, "").replace(/\s+/g, " ").trim();
}

function headerOf(line: string): Section | null {
  if (AMOUNT.test(line)) return null;
  const t = line.replace(/^[#*_\s]+/, "").trim();
  if (t.length > 70) return null;
  for (const h of HEADERS) if (h.re.test(t)) return h.section;
  return null;
}

function amountIn(line: string): { amount: number; currency: string } | null {
  const m = line.match(AMOUNT);
  if (!m) return null;
  const cur = m[1] ?? m[4];
  const amount = money(m[2] ?? m[3]);
  if (amount === null || amount < 1) return null;
  return { amount, currency: normalizeCurrency(/^(?:rs\.?|rupees?)$/i.test(cur) ? "INR" : cur) };
}

function basisIn(line: string): string {
  const l = line.toLowerCase();
  if (/\b(?:per\s+(?:person|pax|adult|head)|pp\b|p\.p\.?|\/\s*(?:person|pax|adult))/.test(l)) return "PER_PERSON";
  if (/\bper\s+room\b|\/\s*room/.test(l)) return "PER_ROOM";
  if (/\bper\s+night\b|\/\s*night/.test(l)) return "PER_NIGHT";
  if (/\bper\s+(?:vehicle|car|cab)\b/.test(l)) return "PER_VEHICLE";
  return "TOTAL";
}

const MONTHS = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
const DATE_RE = new RegExp(`\\b(\\d{1,2}(?:st|nd|rd|th)?[\\s-]+${MONTHS}[\\s,'-]+\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4})\\b`, "i");
const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "11th December to 15th December 2026", "11th to 15th Dec 2026", "28 Dec - 3 Jan 2027".
const RANGE = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(${MONTHS})?\\.?[\\s,']*(\\d{4})?\\s*(?:to|till|until|-|–|—)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*(${MONTHS})\\.?[\\s,']*(\\d{4})?`,
  "i"
);

/** Start and end of a written date range; the year may be written once, or not at all. */
export function dateRange(text: string, fallbackYear?: number | null): { start: string | null; end: string | null } | null {
  const m = text.match(RANGE);
  if (!m) return null;
  const month = (s: string | undefined) => (s ? MONTH_KEYS.indexOf(s.slice(0, 3).toLowerCase()) + 1 : 0);
  const m2 = month(m[5]);
  const m1 = month(m[2]) || m2;
  const y2 = m[6] ? +m[6] : m[3] ? +m[3] : fallbackYear ?? null;
  if (!y2 || !m1 || !m2) return null;
  // "28 Dec to 3 Jan 2027" starts in the year before.
  const y1 = m[3] ? +m[3] : m1 > m2 ? y2 - 1 : y2;
  const iso = (y: number, mo: number, d: string) => isoDate(`${y}-${String(mo).padStart(2, "0")}-${d.padStart(2, "0")}`);
  return { start: iso(y1, m1, m[1]), end: iso(y2, m2, m[4]) };
}

// --- letterhead and footer ------------------------------------------------------------
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const WEB_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const PHONE_RE = /(?:\+\d{1,3}[\s-]?)?\(?\d{2,5}\)?[\s-]?\d{3,5}[\s-]?\d{4,6}/;
const ADDRESS_WORDS = /\b(?:floor|road|rd|street|lane|nagar|marg|sector|plot|building|bldg|tower|heights|complex|chowk|colony|near|opp|pin(?:code)?|jl|avenue|bazaar|block)\b/i;

/**
 * Lines of the supplier's letterhead or footer: contact details, and address
 * lines next to them. They identify the supplier (kept private) and are left
 * out of everything about the trip, so an office in Jodhpur doesn't turn a
 * Kashmir tour into "Rajasthan".
 */
export function letterheadLines(lines: string[]): Set<number> {
  const out = new Set<number>();
  lines.forEach((l, i) => {
    if (!l) return;
    if (EMAIL_RE.test(l) || WEB_RE.test(l)) out.add(i);
    else if (/^(?:ph(?:one)?|tel|mob(?:ile)?|call\s+us|whats\s*app|write\s+us|visit\s+us|e-?mail)\b/i.test(l)) out.add(i);
    else if (PHONE_RE.test(l) && l.replace(PHONE_RE, "").replace(/[\s|,+()/:.-]/g, "").length < 4) out.add(i);
  });
  const addressy = (l: string) => /\d/.test(l) && (l.match(/,/g) ?? []).length >= 2 && (ADDRESS_WORDS.test(l) || /\(\w{2,4}\)\s*india\b/i.test(l));
  lines.forEach((l, i) => {
    if (!l || out.has(i) || !addressy(l)) return;
    if (i === 0 || [i - 2, i - 1, i + 1, i + 2].some((j) => out.has(j))) out.add(i);
  });
  return out;
}

/** "desk@tharsands-holidays.example" → "Tharsands Holidays" (not for webmail). */
function nameFromDomain(address: string | null): string | null {
  const host = address?.toLowerCase().replace(/^.*@/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/:?#]/)[0];
  if (!host || /^(?:gmail|googlemail|yahoo|outlook|hotmail|rediffmail|icloud|live|aol|proton(?:mail)?|zoho)\./.test(host)) return null;
  const base = host.split(".")[0];
  if (base.length < 4) return null;
  return base.split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

// --- day details ----------------------------------------------------------------------

/** Meals a day's prose includes: "After breakfast …", "Dinner and overnight stay". */
export function mealsFromText(text: string): string | null {
  const s = text.toLowerCase();
  const own = (meal: string) => new RegExp(`${meal}[^.]{0,40}(?:own\\s+cost|not\\s+included|extra\\s+cost|on\\s+your\\s+own|direct\\s+payment)`).test(s);
  const all = /\ball\s+meals\b/.test(s) && !own("meals");
  const b = all || (/\b(?:after|post)\s+(?:a\s+|an\s+early\s+|an?\s+)?(?:early\s+)?breakfast\b|\bbreakfast\s+(?:at|in)\s+(?:the\s+)?(?:hotel|resort|camp|houseboat)\b|\b(?:with|including|includes)\s+breakfast\b/.test(s) && !own("breakfast"));
  const l = all || (/\blunch\s+(?:at\s+(?:the\s+)?(?:hotel|resort|camp|houseboat)|on\s+board|included|is\s+included)\b|\b(?:with|including|includes)\s+lunch\b/.test(s) && !own("lunch"));
  const d = all || (/\bdinner\s+(?:and|&)\s+overnight\b|\bovernight\s+(?:stay\s+)?(?:with|and|&)\s+dinner\b|\bdinner\s+(?:at|in)\s+(?:the\s+)?(?:hotel|resort|camp|houseboat)\b|\b(?:with|including|includes)\s+(?:a\s+)?(?:\w+\s+)?dinner\b/.test(s) && !own("dinner"));
  const parts = [b && "Breakfast", l && "Lunch", d && "Dinner"].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

const FILLER = new Set(["and", "the", "for", "from", "with", "ride", "tour", "visit", "stay", "trip", "walk", "show", "experience", "day"]);
const NOT_IN_PLAN = /\bown\s+cost\b|\boptional\b|\bnot\s+included\b|\bextra\s+cost\b|\bif\s+time\s+permits\b|\bat\s+(?:an\s+)?extra\b|\bdirect\s+payment\b/i;

/**
 * Library activities a day's text puts in the plan: each distinctive word of
 * the activity's name appears in one sentence, and that sentence isn't about
 * something optional or at the traveller's own cost.
 */
export function activitiesIn(text: string, places: string[]): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !NOT_IN_PLAN.test(s))
    .map((s) => new Set(normalize(s).split(" ")));
  const found: string[] = [];
  for (const place of places) {
    for (const a of activitiesFor(place)) {
      const words = normalize(a.name.replace(/\(.*?\)/g, " ")).split(" ").filter((w) => w.length > 2 && !FILLER.has(w));
      const said = (s: Set<string>) => words.every((w) => s.has(w) || s.has(w.replace(/s$/, "")) || s.has(`${w}s`));
      if (words.length && sentences.some(said) && !found.includes(a.name)) found.push(a.name);
    }
  }
  return found;
}

// --- the reader -----------------------------------------------------------------------

type Stay = { city: string | null; nights: number | null; names: string[]; roomType: string | null; mealPlan: string | null; option: string | null; category: string | null };

export function readSupplierText(input: string): SupplierExtraction {
  const text = input.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[\u2018\u2019]/g, "'");
  const allLines = text.split("\n").map((l) => l.trim());
  const allFlat = allLines.join(" ");

  // --- supplier identity (kept private) ---
  const email = allFlat.match(EMAIL_RE)?.[0] ?? null;
  const website = allFlat.match(/\b(?:https?:\/\/)?www\.[^\s,)|]+/i)?.[0] ?? null;
  const phone = allFlat.match(PHONE_RE)?.[0] ?? null;
  const gstin = allFlat.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/)?.[0] ?? null;
  const reference = allFlat.match(/\b(?:quote|quotation|ref(?:erence)?|file)\s*(?:no\.?|number|#|ref|id)?\s*[:#-]\s*([A-Z0-9][A-Z0-9/_-]{3,30})/i)?.[1] ?? null;
  const head = letterheadLines(allLines);
  const address = allLines.find((l, i) => head.has(i) && !EMAIL_RE.test(l) && !WEB_RE.test(l) && l.includes(","))?.slice(0, 200) ?? null;

  // Everything about the trip comes from the body: letterhead and footer lines are blanked.
  const lines = allLines.map((l, i) => (head.has(i) ? "" : l));
  const body = lines.join("\n");
  const flat = lines.filter(Boolean).join(" ");

  const COMPANY = /\b(?:dmc|holidays?|tours?|travels?|pvt|ltd|llc|llp|destination|cruises|journeys|trips|expeditions)\b/i;
  const firstLine = lines.find(Boolean) ?? "";
  const titleLike = /\b(?:tour|holiday|honeymoon|family)\s+(?:package|holiday|tour|trip)\b|\d+\s*n(?:ights?)?\b/i.test(firstLine);
  let supplierName: string | null =
    (COMPANY.test(firstLine) && !titleLike ? firstLine.split(/\s+[-–—|]\s+|\s{2,}/)[0].replace(/\b(?:quotation|quote)\b.*$/i, "").trim() : null) ||
    allFlat.match(/greetings\s+from\s+([A-Z][\w&.' -]{2,60}?)(?:[!.,]|\s{2}|$)/i)?.[1] ||
    null;
  if (!supplierName) {
    const regards = allLines.findIndex((l) => /^(?:warm\s+|best\s+|kind\s+)?regards|^thanks\s*(?:&|and)\s*regards/i.test(l));
    if (regards >= 0) supplierName = allLines.slice(regards + 1).filter(Boolean).find((l) => COMPANY.test(l))?.split(/\s*\|\s*/)[0].trim() ?? null;
  }
  supplierName ||= nameFromDomain(email) ?? nameFromDomain(website);

  // --- summary rows, with or without a colon: "Travel Dates 11th December to …" ---
  const KV: [RegExp, string][] = [
    [/^travel(?:ling)?\s+dates?\s*[:\-]?\s*(.+)$/i, "dates"],
    [/^(?:tour\s+)?duration\s*[:\-]?\s*(.+)$/i, "duration"],
    [/^(?:no\.?\s+of\s+)?(?:travell?ers|pax|guests|passengers)\s*[:\-]?\s*(.+)$/i, "pax"],
    [/^meal\s*plans?\s*[:\-]?\s*(.+)$/i, "meal"],
    [/^(?:transport(?:ation)?|vehicle|cab)\s*[:\-]?\s*(.+)$/i, "transport"],
    [/^destinations?\s*[:\-]\s*(.+)$/i, "destination"],
  ];
  const kvLine = (line: string): [string, string] | null => {
    if (AMOUNT.test(line) || DAY_LINE.test(line)) return null;
    for (const [re, key] of KV) {
      const m = line.match(re);
      if (m && m[1].trim().length >= 2) return [key, m[1].trim()];
    }
    return null;
  };
  const kv: Record<string, string> = {};
  for (const l of lines.filter(Boolean).slice(0, 40)) {
    const hit = kvLine(l);
    if (hit && !kv[hit[0]]) kv[hit[0]] = hit[1];
  }

  // --- trip basics ---
  const nn = flat.match(/(\d{1,2})\s*N(?:ights?)?\s*[\/&,-]?\s*(\d{1,2})\s*D(?:ays?)?\b/i);
  const nightsOnly = flat.match(/(\d{1,2})\s*nights?\b/i);
  const nights = nn ? +nn[1] : nightsOnly ? +nightsOnly[1] : null;
  const days = nn ? +nn[2] : null;
  const NUM = "(?<![\\d.,/-])(\\d{1,3})";
  const adults =
    flat.match(new RegExp(`${NUM}\\s*(?:adults?|adt)\\b`, "i"))?.[1] ??
    flat.match(/\bpax\s*[:\-]?\s*(\d{1,3})\b/i)?.[1] ??
    flat.match(new RegExp(`${NUM}\\s*(?:pax|persons?|people|travell?ers?|guests?)\\b`, "i"))?.[1] ??
    null;
  const children = flat.match(new RegExp(`${NUM}\\s*(?:child(?:ren)?|kids?|chd|cnb|cwb)\\b`, "i"))?.[1] ?? null;
  // Ages only from the travellers line ("2 children (ages 6 and 9)", "1 Child (CWB, age 8)").
  const paxLine = lines.find((l) => /\b(?:child(?:ren)?|kids?|cwb|cnb)\b/i.test(l) && /\bages?\b|\byrs?\b|\byears?\b/i.test(l) && !AMOUNT.test(l)) ?? "";
  const agesText = paxLine.match(/\bages?\s*[:\-]?\s*((?:\d{1,2}\s*(?:,|and|&|\/)?\s*)+)/i)?.[1] ?? paxLine.match(/((?:\d{1,2}\s*(?:,|and|&)?\s*)+)\s*(?:yrs?|years?)/i)?.[1] ?? "";
  const childAges = (agesText.match(/\d{1,2}/g) ?? []).map(Number).filter((a) => a < 18);
  const adultsN = adults ? +adults : null;
  const childrenN = children ? +children : null;
  const rooms = flat.match(/(\d{1,2})\s*(?:rooms?|dbl|double\s+rooms?|twin\s+rooms?)\b/i)?.[1] ?? null;
  const yearHint = Number(flat.match(/\b(20[2-9]\d)\b/)?.[1]) || null;
  const range =
    (kv.dates ? dateRange(kv.dates, yearHint) : null) ??
    dateRange(lines.filter(Boolean).slice(0, 40).filter((l) => /\btravel|\bdates?\b|\bfrom\b/i.test(l) && !AMOUNT.test(l)).join("\n"), yearHint);
  const travelDate =
    range?.start ??
    flat.match(new RegExp(`(?:travel(?:ling)?\\s+(?:dates?|on|from)|date\\s+of\\s+travel|arrival(?:\\s+date)?|check[\\s-]?in|departure\\s+date|from)\\s*[:\\-]?\\s*${DATE_RE.source}`, "i"))?.[1] ??
    flat.match(DATE_RE)?.[1] ??
    null;
  const tripMealPlan = kv.meal?.match(MEAL_PLAN)?.[1] ?? null;
  const destination =
    (kv.destination ? kv.destination.split(/\s*[|,(]\s*|\s+\d/)[0].trim() || null : null) ??
    titlePlace(lines) ??
    regionNear(lines) ??
    null;

  // --- walk the lines by section ---
  let section: Section = "none";
  const out = {
    days: [] as { day: number; title: string | null; description: string[]; meals: string | null }[],
    hotels: [] as Record<string, unknown>[],
    inclusions: [] as string[],
    exclusions: [] as string[],
    cancellation: [] as string[],
    payment: [] as string[],
    notes: [] as string[],
    priceLines: [] as Record<string, unknown>[],
    transfers: [] as string[],
    flights: [] as Record<string, unknown>[],
    options: [] as { name: string; title: string | null; statedTotal: number | null; basis: string }[],
    statedTotal: null as number | null,
    taxes: [] as Record<string, unknown>[],
  };
  let currentDay: (typeof out.days)[number] | null = null;
  let mainCurrency: string | null = null;
  let currentOption: string | null = null;
  let costBasis: string | null = null;
  let stay: Stay | null = null;
  const stays: Stay[] = [];
  const option = () => out.options.find((o) => o.name === currentOption) ?? null;

  const addNote = (line: string) => {
    for (const s of line.split(/(?<=[.!?])\s+/)) {
      const t = s.trim();
      if (AVAILABILITY.test(t) && !out.notes.includes(t)) out.notes.push(t);
    }
  };
  const addTransfer = (line: string) => {
    addNote(line);
    const t = line.split(/(?<=[.!?])\s+/).filter((s) => !AVAILABILITY.test(s)).join(" ").replace(/[.,;\s]+$/, "").trim();
    if (!t) return;
    const key = normalize(t);
    const same = out.transfers.findIndex((x) => normalize(x).startsWith(key) || key.startsWith(normalize(x)));
    if (same < 0) out.transfers.push(t);
    else if (t.length > out.transfers[same].length) out.transfers[same] = t;
  };
  const closeStay = () => {
    if (stay && (stay.names.length || stay.city)) stays.push(stay);
    stay = null;
  };
  const LISTS: Partial<Record<Section, string[]>> = {
    inclusions: out.inclusions, exclusions: out.exclusions, cancellation: out.cancellation, payment: out.payment, notes: out.notes,
  };

  for (const rawLine of lines) {
    if (!rawLine) continue;
    if (/^(?:warm\s+|best\s+|kind\s+)?regards\b|^thanks\s*(?:&|and)\s*regards|^yours\s+(?:sincerely|truly)/i.test(rawLine)) {
      closeStay();
      section = "none"; // the signature block is the supplier's, not the trip's
      currentDay = null;
      continue;
    }
    if (/^[—–\-*=\s]*(?:tour|trip|itinerary)\s+ends?[—–\-*=\s]*$/i.test(rawLine)) {
      section = "none";
      currentDay = null;
      continue;
    }
    const dayMatch = section === "option" ? null : rawLine.match(DAY_LINE);
    if (dayMatch && +dayMatch[1] >= 1 && +dayMatch[1] <= 40) {
      section = "itinerary";
      const title = clean(dayMatch[2]).replace(/^[:\-–—\s]+/, "") || null;
      currentDay = { day: +dayMatch[1], title, description: [], meals: null };
      out.days.push(currentDay);
      continue;
    }
    // "Option 1: Basic 3 Star Package – Total: Rs. 38,400" opens an option block.
    const opt = rawLine.match(OPTION_LINE);
    if (opt) {
      closeStay();
      const name = `Option ${opt[1].toUpperCase()}`;
      currentOption = name;
      section = "option";
      currentDay = null;
      if (!out.options.some((o) => o.name === name)) out.options.push({ name, title: optionTitle(opt[2]), statedTotal: null, basis: "TOTAL" });
      const amt = amountIn(rawLine);
      if (amt) optionPrice(rawLine, amt);
      continue;
    }
    const h = headerOf(rawLine);
    // Inside an option block a lone "Accommodation (any one)" is a table header.
    if (h && !(section === "option" && h === "hotels" && !optionIn(rawLine))) {
      closeStay();
      section = h;
      currentDay = null;
      currentOption = h === "hotels" ? optionIn(rawLine) : null;
      if (h === "cost") costBasis = /\bper\s+(?:person|pax|adult)\b/i.test(rawLine) ? "PER_PERSON" : /\btotal\b|\bfor\s+\d+\s+(?:persons?|pax|adults?|people)\b/i.test(rawLine) ? "TOTAL" : null;
      continue;
    }
    if (h) continue;
    const colon = /^[^:]{1,40}:/.test(rawLine);
    if ((section === "none" || section === "cost") && !colon) {
      const hit = kvLine(rawLine);
      if (hit) {
        if (hit[0] === "transport") addTransfer(hit[1]);
        continue; // read above
      }
    }
    const labelled = rawLine.match(/^([A-Za-z][A-Za-z &/]{1,40}):\s*(.+)$/);
    // "Transport: Innova for 7 days" opens a section; "Hotels: Rs 1,18,400" is a price.
    const lh = labelled && !AMOUNT.test(labelled[2]) ? headerOf(labelled[1]) ?? (/^(?:transport(?:ation)?|vehicle)\b/i.test(labelled[1]) ? "transfers" : null) : null;
    if (lh && lh !== "cost") {
      closeStay();
      if (section === "option" && lh === "transfers") {
        addTransfer(clean(labelled![2])); // "Transport for all options: …" ends no block
        continue;
      }
      section = lh;
      currentDay = null;
      currentOption = null;
      handleLine(labelled![2]);
      continue;
    }
    handleLine(rawLine);
  }
  closeStay();

  function handleLine(rawLine: string) {
    const line = clean(rawLine);
    if (!line) return;
    const amt = amountIn(line);
    if (amt) mainCurrency ??= amt.currency;
    const list = LISTS[section];
    if (list) {
      // A wrapped line ("monuments") continues the item above it.
      if (list.length && !BULLET.test(rawLine) && /^[a-z(]/.test(line) && !/[.:;]$/.test(list[list.length - 1])) list[list.length - 1] += ` ${line}`;
      else list.push(line);
      return;
    }
    switch (section) {
      case "itinerary": {
        if (currentDay) {
          currentDay.description.push(line);
          const meals = line.match(/\((?:meals?\s*:?\s*)?((?:B|L|D|Breakfast|Lunch|Dinner)(?:\s*[,/&+]\s*(?:B|L|D|Breakfast|Lunch|Dinner))*)\)/i);
          if (meals) currentDay.meals = meals[1];
        }
        return;
      }
      case "option": return optionLine(line, amt);
      case "hotels": {
        addNote(line);
        // "Bangkok – Novotel Sukhumvit (Superior Room) – 3N – BB" or a table row.
        const parts = line.split(/\s*[|–—]\s*|\s+-\s+|\t+/).map((p) => p.trim()).filter(Boolean);
        if (parts.length < 2 && !HOTEL_WORD.test(line)) return;
        const nightsM = line.match(/(\d{1,2})\s*(?:N\b|nights?\b|nts?\b)/i);
        const room = line.match(/\(([^)]*(?:room|suite|villa|deluxe|superior|standard|premier|executive|cottage|tent)[^)]*)\)/i)?.[1] ?? null;
        const mp = line.match(MEAL_PLAN)?.[1] ?? null;
        const star = line.match(/(\d)\s*(?:\*|★|star)/i)?.[0] ?? null;
        const opt = line.match(/\b(option\s*[A-Z0-9]+|[3-5]\s*(?:\*|★|star)\s*(?:option|category)?)\b/i)?.[1] ?? null;
        const textParts = parts.filter((p) => (!/^\d{1,2}\s*(?:N|nights?|nts?)$/i.test(p) && !MEAL_PLAN.test(p)) || p.length > 25);
        let city: string | null = null;
        let name: string | null = null;
        if (textParts.length >= 2) {
          city = textParts[0].replace(/^(?:at|in)\s+/i, "");
          name = textParts[1];
        } else name = textParts[0] ?? null;
        name = name?.replace(/\([^)]*\)/g, "").replace(MEAL_PLAN, "").replace(/\d{1,2}\s*(?:N|nights?)\b/i, "").replace(/[\s,;:–—-]+$/g, "").trim() || null;
        if (city && HOTEL_WORD.test(city) && name && !HOTEL_WORD.test(name)) [city, name] = [name, city];
        const optName = optionIn(opt ?? "") ?? currentOption;
        out.hotels.push({ city, name, roomType: room, nights: nightsM ? +nightsM[1] : null, mealPlan: mp, category: star, option: optName });
        if (amt) out.priceLines.push({ label: `${name ?? "Hotel"}${city ? `, ${city}` : ""}`, category: "Hotel", amount: amt.amount, currency: amt.currency, basis: basisIn(line), option: optName, sourceText: line });
        return;
      }
      case "transfers": addTransfer(line); return;
      case "flights": {
        const fl = line.match(/\b([A-Z0-9]{2})\s?-?(\d{2,4})\b/);
        const route = line.match(/\b([A-Z]{3})\s*[-–>]+\s*([A-Z]{3})\b/);
        out.flights.push({ flightNumber: fl ? `${fl[1]} ${fl[2]}` : null, from: route?.[1] ?? null, to: route?.[2] ?? null, date: line.match(DATE_RE)?.[1] ?? null, departTime: line.match(/\b(\d{1,2}:\d{2})\b/)?.[1] ?? null });
        if (amt) out.priceLines.push({ label: line.slice(0, 120), category: "Flights", amount: amt.amount, currency: amt.currency, basis: basisIn(line), sourceText: line });
        return;
      }
      default: {
        addNote(line);
        if (amt) priceLine(line, amt, optionIn(line));
      }
    }
  }

  /** The option's own price, from its heading line or the first amount under it. */
  function optionPrice(line: string, amt: { amount: number; currency: string }) {
    const o = option();
    if (!o) return;
    mainCurrency ??= amt.currency;
    const lineBasis = basisIn(line);
    const basis = lineBasis !== "TOTAL" ? lineBasis : costBasis ?? "TOTAL";
    o.statedTotal = amt.amount;
    o.basis = basis === "PER_PERSON" ? "PER_PERSON" : "TOTAL";
    out.priceLines.push({
      label: o.title ? `${o.title} package` : `Land package (${o.name})`,
      category: "Package",
      amount: amt.amount,
      currency: amt.currency,
      basis,
      option: o.name,
      sourceText: clean(line),
    });
  }

  /** A line inside an option block: its price, a stay row, hotel names or a room type. */
  function optionLine(line: string, amt: { amount: number; currency: string } | null) {
    if (tableHeader(line)) return;
    if (amt) {
      if (/\b(?:gst|tcs|tax)\b/i.test(line)) return priceLine(line, amt, null);
      if (option()?.statedTotal == null) return optionPrice(line, amt);
      return priceLine(line, amt, optionIn(line) ?? currentOption);
    }
    addNote(line);
    if (AVAILABILITY.test(line)) return;
    const nightsM = line.match(/\(?\b(\d{1,2})\s*(?:N\b|nights?\b|nts?\b)\)?/i);
    const places = citiesIn(line.replace(RANGE, " "));
    if (nightsM && (places.length || RANGE.test(line))) {
      // "11th to 15th Dec Srinagar (4 Nights) Hotel 5 Falcon": a stay row, maybe with its first hotel.
      closeStay();
      stay = {
        city: places[0] ?? null,
        nights: +nightsM[1],
        names: [],
        roomType: null,
        mealPlan: line.match(MEAL_PLAN)?.[1] ?? null,
        option: currentOption,
        category: starOf(option()?.title ?? null),
      };
      const rest = line.slice((nightsM.index ?? 0) + nightsM[0].length).trim();
      if (rest) addHotels(rest);
      return;
    }
    if (stay) addHotels(line);
  }

  function addHotels(text: string) {
    if (!stay) return;
    let t = text.trim();
    const room = t.match(ROOM_TYPE);
    if (room) {
      stay.roomType ??= room[1].replace(/\b([a-z])/g, (c) => c.toUpperCase());
      t = t.slice(0, room.index).trim();
    }
    const mp = t.match(MEAL_PLAN);
    if (mp && t.replace(MEAL_PLAN, "").replace(/[\s()/,-]+/g, "").length < 3) {
      stay.mealPlan ??= mp[1];
      return;
    }
    // "Hotel A / Hotel B", "Hotel A or Hotel B": several to pick from, kept together.
    for (const part of t.split(/\s+\/\s+|\s+or\s+|\s*;\s*/i)) {
      const name = part.replace(/^[\s,–—-]+|[\s,–—-]+$/g, "");
      if (name.length >= 3 && !stay.names.includes(name)) stay.names.push(name.slice(0, 80));
    }
  }

  function priceLine(line: string, amt: { amount: number; currency: string }, optionName: string | null) {
    const l = line.toLowerCase();
    if (!optionName && out.statedTotal === null && basisIn(line) === "TOTAL" && /\b(?:grand\s+total|total\s+(?:package\s+)?(?:cost|price|amount)|total\s+for|net\s+payable|total)\b/.test(l)) {
      out.statedTotal = amt.amount; // "+ 5% GST" on the same line is picked up below
      return;
    }
    if (/\b(?:gst|tcs|tax|service\s+charge)\b/.test(l)) {
      const rate = l.match(/(\d{1,2}(?:\.\d)?)\s*%/);
      out.taxes.push({ label: line.slice(0, 120), ratePct: rate ? +rate[1] : null, amount: amt.amount, currency: amt.currency, included: /\bincl/.test(l) });
      return;
    }
    if (/\b(?:payable|pay|paid)\s+(?:directly|direct|at\s+the\s+hotel|on\s+arrival)\b/i.test(line)) {
      out.notes.push(line); // charged to the traveller locally, not part of the package price
      return;
    }
    let label = line
      .replace(AMOUNT, "")
      .replace(/\b(?:per\s+(?:person|pax|adult|head|room|night|vehicle)|pp|p\.p\.?)\b/gi, "")
      .replace(/[:=]+/g, " ")
      .replace(/\(\s*\)/g, "")
      .replace(/\s{2,}/g, " ")
      .replace(/^[\s,;–—-]+|[\s,;:–—-]+$/g, "")
      .trim();
    if (!label || label.toLowerCase() === optionName?.toLowerCase()) label = optionName ? `Land package (${optionName})` : "Land package";
    out.priceLines.push({
      label: label.slice(0, 160),
      category: undefined,
      amount: amt.amount,
      currency: amt.currency,
      basis: basisIn(line),
      units: /\b(?:child|children|cwb|cnb|kid)\b/i.test(line) ? childrenN : /\badults?\b/i.test(line) && childrenN ? adultsN : null,
      option: optionName,
      sourceText: line,
    });
  }

  // Option tables: one stay per row; hotels to pick "any one" of stay together.
  for (const s of stays) {
    out.hotels.push({ city: s.city, name: s.names.join(" / ") || null, roomType: s.roomType, nights: s.nights, mealPlan: s.mealPlan, category: s.category, option: s.option });
  }
  // The trip's meal plan ("Meal Plan MAP") holds for every stay that states none.
  if (tripMealPlan) for (const h of out.hotels) h.mealPlan ??= tripMealPlan;

  // Taxes named without an amount: "GST 5% extra", "+ 5% GST", "TCS as applicable".
  const taxMentions = [
    ...[...body.matchAll(/\b(GST|TCS)\b[^.\n]{0,40}?(\d{1,2}(?:\.\d)?)\s*%([^.\n]{0,24})/gi)].map((m) => ({ kind: m[1], rate: m[2], tail: m[3] })),
    ...[...body.matchAll(/(\d{1,2}(?:\.\d)?)\s*%\s*(GST|TCS)\b([^.\n]{0,24})/gi)].map((m) => ({ kind: m[2], rate: m[1], tail: m[3] })),
  ];
  // "All rates are without GST", or GST listed under exclusions: charged on top.
  const gstOnTop = /\b(?:without|excluding|exclusive\s+of|plus)\s+gst\b/i.test(flat) || out.exclusions.some((e) => /\bgst\b/i.test(e));
  for (const m of taxMentions) {
    const kind = m.kind.toUpperCase();
    if (out.taxes.some((t) => String(t.label).toUpperCase().includes(kind))) continue;
    const included = /\bincl(?:uded|usive)?\b/i.test(m.tail) && !/\bextra\b/i.test(m.tail) && !(kind === "GST" && gstOnTop);
    out.taxes.push({ label: `${kind} ${m.rate}%`, ratePct: +m.rate, amount: null, included });
  }

  // Each day's city: a travel day ("Seminyak to Ubud", "Arrive Bangkok") ends
  // in the last place named; otherwise you're where you sleep that night.
  const stayByNight: (string | null)[] = [];
  const firstOption = out.hotels.find((h) => h.option)?.option ?? null;
  for (const h of out.hotels.filter((h) => !h.option || h.option === firstOption)) {
    for (let i = 0; i < ((h.nights as number | null) ?? 0); i++) stayByNight.push((h.city as string | null) ?? null);
  }
  const dayRows = out.days.map((d, i) => {
    const title = d.title ?? "";
    const named = citiesIn(title);
    const description = d.description.join(" ");
    const moving = /\bto\b|\barriv|\btransfer|\bdepart|\bfly\b|\bdrive\b/i.test(title);
    const city =
      (moving && named.length ? named[named.length - 1] : null) ??
      stayByNight[i] ??
      named[named.length - 1] ??
      citiesIn(description)[0] ??
      null;
    const places = [...new Set([...named, ...citiesIn(description), ...(city ? [city] : [])])];
    return {
      day: d.day,
      title: d.title,
      description,
      city,
      meals: d.meals ?? mealsFromText(description),
      activities: activitiesIn(description, places),
      transfers: [],
    };
  });

  return normalizeExtraction({
    supplier: { name: supplierName, phone, email, website, gstin, reference, address },
    trip: { destination, startDate: travelDate ? isoDate(travelDate) : null, endDate: range?.end ?? null, nights, days },
    travellers: { adults, children, childAges, rooms },
    currency: mainCurrency ?? "INR",
    days: dayRows,
    hotels: out.hotels,
    flights: out.flights,
    transfers: out.transfers,
    inclusions: out.inclusions,
    exclusions: out.exclusions,
    cancellationPolicy: out.cancellation,
    paymentTerms: out.payment,
    importantNotes: out.notes,
    pricing: { lines: out.priceLines, taxes: out.taxes, statedTotal: out.statedTotal, statedTotalBasis: "TOTAL" },
    options: out.options,
    issues: [{ path: "", severity: "uncertain", message: "Read without AI from the document's text. Check every field against the original." }],
  });
}

const TABLE_WORDS = ["check in / out", "check-in / out", "check in", "check out", "check-in", "check-out", "accommodation", "hotel name", "hotels", "hotel", "room type", "room category", "meal plan", "nights", "place", "city", "destination", "category", "dates", "date", "s. no", "sr. no", "no."];

/** A table header row ("Check In / Out  Place  Accommodation (any one)  Room Type"). */
function tableHeader(line: string): boolean {
  let l = line.toLowerCase().replace(/\([^)]*\)/g, " ");
  if (/\d{2,}/.test(l)) return false;
  for (const w of TABLE_WORDS) l = l.split(w).join(" ");
  return l.replace(/[\s/|:,.\-–—]+|\bout\b/g, "") === "";
}

/** "Basic 3 Star Package – Total: Rs. 38,400" → "Basic 3 Star"; "4 star: INR 42,500 per person" → "4 Star". */
export function optionTitle(rest: string | undefined): string | null {
  if (!rest) return null;
  const t = rest
    .replace(new RegExp(AMOUNT.source, "gi"), " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(?:grand\s+total|total|cost|price|rate|per\s+(?:person|pax|adult|couple|room)|pp|p\.p\.?|for\s+\d+\s+(?:persons?|pax|adults?|people)|twin\s+sharing|packages?)\b/gi, " ")
    .replace(/[:;,.–—-]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (t.length < 2 || !/[a-z]/i.test(t)) return null;
  return t.replace(/\b([a-z])/g, (c) => c.toUpperCase()).slice(0, 60);
}

/** The star category in an option's title ("Basic 3 Star" → "3 Star"). */
function starOf(title: string | null): string | null {
  const m = title?.match(/\b([1-7])\s*(?:\*|★|-?\s*star)/i);
  return m ? `${m[1]} Star` : null;
}

/** "Option A", "Option 2" or a hotel category ("4 star") named in a line. */
function optionIn(line: string): string | null {
  const opt = line.match(/\boption\s*[-:#]?\s*([A-Z0-9])\b/i);
  if (opt) return `Option ${opt[1].toUpperCase()}`;
  const star = line.match(/\b([3-5])\s*(?:\*|★|-?\s*star)/i);
  return star ? `${star[1]} star` : null;
}

/** Known catalogue cities named in a text, in order of appearance. */
function citiesIn(text: string): string[] {
  const words = text.replace(/[^A-Za-z\s'-]/g, " ").split(/\s+/).filter(Boolean);
  const found: { at: number; n: number; name: string }[] = [];
  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const phrase = words.slice(i, i + n).join(" ");
      if (!/^[A-Z]/.test(phrase)) continue;
      const c = findCity(phrase);
      const overlaps = found.some((f) => i < f.at + f.n && f.at < i + n);
      if (c && !overlaps) found.push({ at: i, n, name: c.name });
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.name);
}

/** "KASHMIR" → "Kashmir"; short acronyms ("UAE") stay as written. */
function asWritten(phrase: string): string {
  if (phrase.length <= 3 || phrase !== phrase.toUpperCase()) return phrase;
  return phrase.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/**
 * The place a quote is titled after ("KASHMIR TOUR PACKAGE", "Kerala Family
 * Holiday - 6 Nights / 7 Days"), else a line listing places ("Srinagar |
 * Pahalgam | Gulmarg"), named by their region when they share one.
 */
function titlePlace(lines: string[]): string | null {
  const top = lines.filter(Boolean).slice(0, 12);
  for (const line of top) {
    if (line.length > 80 || AMOUNT.test(line)) continue;
    const m = line.match(/^(.{3,40}?)\s+(?:(?:family|honeymoon|group|luxury|budget|deluxe|special|summer|winter)\s+)?(?:tour\s+package|holiday\s+package|package|tour|holiday|trip|itinerary|getaway|vacation|escape)s?\b/i);
    if (!m) continue;
    const phrase = m[1].replace(/[^A-Za-z&\s'-]/g, " ").replace(/\s+/g, " ").trim();
    if (findRegion(phrase) || findCity(phrase)) return asWritten(phrase);
  }
  for (const line of top) {
    if (AMOUNT.test(line)) continue;
    const parts = line.split(/\s*[|•·,–—]\s*|\s+-\s+/).filter(Boolean);
    if (parts.length < 2) continue;
    const found = parts.map((p) => findCity(p)).filter((c): c is NonNullable<typeof c> => !!c);
    if (found.length < 2 || found.length < parts.length - 1) continue;
    const region = getRegion(found[0].region);
    return region && found.every((c) => c.region === found[0].region) ? region.name : found.map((c) => c.name).join(" & ");
  }
  return null;
}

/** A destination (country / state / circuit) named near the top of the quote. */
function regionNear(lines: string[]): string | null {
  for (const line of lines.filter(Boolean).slice(0, 25)) {
    const words = line.replace(/[^A-Za-z\s'-]/g, " ").split(/\s+/).filter(Boolean);
    for (let n = 2; n >= 1; n--) {
      for (let i = 0; i + n <= words.length; i++) {
        const phrase = words.slice(i, i + n).join(" ");
        if (!/^[A-Z]/.test(phrase) || phrase.length < 3) continue;
        const r = findRegion(phrase);
        if (r) return r.name;
      }
    }
  }
  return null;
}
