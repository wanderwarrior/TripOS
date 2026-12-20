// The no-AI reader: turns a supplier quote's plain text (pasted, or the
// text layer of a digital PDF) into a SupplierExtraction. Used when the AI
// reader isn't configured or fails. It only copies what the text says; every
// gap is left empty and reported by checkExtraction(), and the agent reviews
// everything before a proposal is made.

import { findCity, findRegion } from "@/lib/catalog";
import { isoDate, money, normalizeCurrency, normalizeExtraction, type SupplierExtraction } from "./model";

type Section =
  | "none" | "itinerary" | "hotels" | "inclusions" | "exclusions" | "cancellation"
  | "payment" | "notes" | "cost" | "flights" | "transfers";

const HEADERS: { re: RegExp; section: Section }[] = [
  { re: /^(?:day[\s-]*wise\s+)?itinerary|^tour\s+(?:plan|program(?:me)?)|^day\s*wise\b/i, section: "itinerary" },
  { re: /^(?:hotels?|accommodation|stay|hotel\s+details|hotels?\s+(?:used|proposed|envisaged))\b/i, section: "hotels" },
  { re: /^(?:package\s+)?inclusions?\b|^(?:the\s+)?(?:package|tour|cost)\s+includes?\b|^what'?s\s+included/i, section: "inclusions" },
  { re: /^(?:package\s+)?exclusions?\b|^(?:the\s+)?(?:package|tour|cost)\s+(?:excludes?|does\s+not\s+include)|^not\s+included|^what'?s\s+not\s+included/i, section: "exclusions" },
  { re: /^cancell?ation(?:\s+(?:policy|charges|terms))?\b/i, section: "cancellation" },
  { re: /^payment(?:\s+(?:terms|policy|schedule))?\b/i, section: "payment" },
  { re: /^(?:important\s+)?(?:notes?|terms\s*(?:&|and)\s*conditions|remarks|please\s+note|important\s+information|good\s+to\s+know)\b/i, section: "notes" },
  { re: /^(?:package\s+)?(?:cost(?:ing)?|price|pricing|rates?|tariff|quotation|quote)(?:\s+(?:details|summary|breakup|break-up))?\b/i, section: "cost" },
  { re: /^flights?(?:\s+details)?\b|^air(?:fare)?\s+details/i, section: "flights" },
  { re: /^transfers?\b|^transport(?:ation)?\b|^vehicle\b/i, section: "transfers" },
];

const CUR = "(INR|Rs\\.?|₹|USD|US\\$|\\$|AED|EUR|€|GBP|£|SGD|S\\$|THB|MYR|RM|IDR|VND|LKR|NPR|MVR|AUD|JPY|CHF|TRY|AZN|KZT|HKD|CNY)";
const AMOUNT = new RegExp(`${CUR}\\s*([\\d,]+(?:\\.\\d{1,2})?)(?:\\s*\\/-)?|([\\d,]{3,}(?:\\.\\d{1,2})?)\\s*(?:\\/-)?\\s*${CUR}`, "i");
const DAY_LINE = /^(?:day|d)\s*0?(\d{1,2})\s*[:.)\-–—]?\s*(.*)$/i;
const BULLET = /^\s*(?:[-*•●▪◦·✓✔➤>]|\d{1,2}[.)]|[a-z][.)])\s+/i;
const MEAL_PLAN = /\b(EP|CP|MAP|AP|AI|BB|HB|FB|B\s*&\s*B|room\s+only|bed\s*(?:&|and)\s*breakfast|half\s+board|full\s+board|all[\s-]inclusive|breakfast(?:\s*(?:&|and|\+)\s*(?:lunch|dinner))*)\b/i;

function clean(line: string): string {
  return line.replace(BULLET, "").replace(/\s+/g, " ").trim();
}

function headerOf(line: string): Section | null {
  if (AMOUNT.test(line)) return null;
  const t = line.replace(/[:\-–—*#_=]+\s*$/, "").replace(/^[#*_\s]+/, "").trim();
  if (t.length > 60) return null;
  for (const h of HEADERS) if (h.re.test(t)) return h.section;
  return null;
}

function amountIn(line: string): { amount: number; currency: string } | null {
  const m = line.match(AMOUNT);
  if (!m) return null;
  const cur = m[1] ?? m[4];
  const val = m[2] ?? m[3];
  const amount = money(val);
  if (amount === null || amount < 1) return null;
  return { amount, currency: normalizeCurrency(cur === "Rs" || cur === "Rs." ? "INR" : cur) };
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

export function readSupplierText(input: string): SupplierExtraction {
  const text = input.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const lines = text.split("\n").map((l) => l.trim());
  const flat = lines.join(" ");

  // --- supplier identity (kept private) ---
  const email = flat.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? null;
  const website = flat.match(/\b(?:https?:\/\/)?www\.[^\s,)]+/i)?.[0] ?? null;
  const phone = flat.match(/(?:\+\d{1,3}[\s-]?)?\(?\d{2,5}\)?[\s-]?\d{3,5}[\s-]?\d{4,6}/)?.[0] ?? null;
  const gstin = flat.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/)?.[0] ?? null;
  const reference = flat.match(/\b(?:quote|quotation|ref(?:erence)?|file)\s*(?:no\.?|number|#|ref|id)?\s*[:#-]\s*([A-Z0-9][A-Z0-9/_-]{3,30})/i)?.[1] ?? null;
  const COMPANY = /\b(?:dmc|holidays?|tours?|travels?|pvt|ltd|llc|llp|destination|cruises|journeys|trips|expeditions)\b/i;
  const firstLine = lines.find(Boolean) ?? "";
  let supplierName: string | null =
    (COMPANY.test(firstLine) ? firstLine.split(/\s+[-–—|]\s+|\s{2,}/)[0].replace(/\b(?:quotation|quote)\b.*$/i, "").trim() : null) ||
    flat.match(/greetings\s+from\s+([A-Z][\w&.' -]{2,60}?)(?:[!.,]|\s{2}|$)/i)?.[1] ||
    null;
  if (!supplierName) {
    const regards = lines.findIndex((l) => /^(?:warm\s+|best\s+|kind\s+)?regards|^thanks\s*(?:&|and)\s*regards/i.test(l));
    if (regards >= 0) {
      const after = lines.slice(regards + 1).filter(Boolean);
      supplierName = after.find((l) => COMPANY.test(l))?.split(/\s*\|\s*/)[0].trim() ?? null;
    }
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
  const travelDate =
    flat.match(new RegExp(`(?:travel(?:ling)?\\s+(?:date|on|from)|date\\s+of\\s+travel|arrival(?:\\s+date)?|check[\\s-]?in|departure\\s+date|from)\\s*[:\\-]?\\s*${DATE_RE.source}`, "i"))?.[1] ??
    flat.match(DATE_RE)?.[1] ??
    null;
  const destination =
    flat.match(/\b(?:destination|package\s+for|tour\s+to|trip\s+to|holiday\s+to)\s*[:\-]\s*([A-Za-z][A-Za-z &,.'-]{1,50}?)(?:\s*[|,(\n]|\s+\d|\s{2}|$)/i)?.[1]?.trim() ??
    regionNear(lines) ??
    null;

  // --- walk the lines by section ---
  let section: Section = "none";
  const out = {
    days: [] as { day: number; title: string | null; description: string[]; city: string | null; meals: string | null }[],
    hotels: [] as Record<string, unknown>[],
    inclusions: [] as string[],
    exclusions: [] as string[],
    cancellation: [] as string[],
    payment: [] as string[],
    notes: [] as string[],
    priceLines: [] as Record<string, unknown>[],
    transfers: [] as string[],
    flights: [] as Record<string, unknown>[],
    statedTotal: null as number | null,
    statedBasis: "TOTAL",
    taxes: [] as Record<string, unknown>[],
  };
  let currentDay: (typeof out.days)[number] | null = null;
  let mainCurrency: string | null = null;
  let currentOption: string | null = null;

  for (const rawLine of lines) {
    if (!rawLine) continue;
    if (/^(?:warm\s+|best\s+|kind\s+)?regards\b|^thanks\s*(?:&|and)\s*regards|^yours\s+(?:sincerely|truly)/i.test(rawLine)) {
      section = "none"; // the signature block is the supplier's, not the trip's
      currentDay = null;
      continue;
    }
    const h = headerOf(rawLine);
    const dayMatch = rawLine.match(DAY_LINE);
    if (dayMatch && +dayMatch[1] >= 1 && +dayMatch[1] <= 40) {
      section = "itinerary";
      const title = clean(dayMatch[2]).replace(/^[:\-–—\s]+/, "") || null;
      currentDay = { day: +dayMatch[1], title, description: [], city: null, meals: null };
      out.days.push(currentDay);
      continue;
    }
    const labelled = h ? null : rawLine.match(/^([A-Za-z][A-Za-z &/]{1,28}):\s*(.+)$/);
    // "Transport: Innova for 7 days" opens a section; "Hotels: Rs 1,18,400" is a price.
    const lh = labelled && !AMOUNT.test(labelled[2]) ? headerOf(labelled[1]) : null;
    if (lh && lh !== "cost") {
      section = lh;
      currentDay = null;
      currentOption = null;
      handleLine(labelled![2]);
      continue;
    }
    if (h) {
      section = h;
      currentDay = null;
      currentOption = h === "hotels" ? optionIn(rawLine) : null;
      // "Inclusions: breakfast, transfers" on the header line itself.
      const rest = rawLine.replace(/^[^:]*:\s*/, "");
      if (rest !== rawLine && rest.length > 3 && !/^[:\-–—]+$/.test(rest)) handleLine(rest);
      continue;
    }
    handleLine(rawLine);
  }

  function handleLine(rawLine: string) {
    const line = clean(rawLine);
    if (!line) return;
    const amt = amountIn(line);
    if (amt) mainCurrency ??= amt.currency;
    switch (section) {
      case "itinerary": {
        if (currentDay) {
          currentDay.description.push(line);
          const meals = line.match(/\((?:meals?\s*:?\s*)?((?:B|L|D|Breakfast|Lunch|Dinner)(?:\s*[,/&+]\s*(?:B|L|D|Breakfast|Lunch|Dinner))*)\)/i);
          if (meals) currentDay.meals = meals[1];
        }
        return;
      }
      case "hotels": {
        // "Bangkok – Novotel Sukhumvit (Superior Room) – 3N – BB" or a table row.
        const parts = line.split(/\s*[|–—]\s*|\s+-\s+|\t+/).map((p) => p.trim()).filter(Boolean);
        if (parts.length < 2 && !/hotel|resort|villa|inn|suites?|lodge|camp|houseboat/i.test(line)) return;
        const nightsM = line.match(/(\d{1,2})\s*(?:N\b|nights?\b|nts?\b)/i);
        const room = line.match(/\(([^)]*(?:room|suite|villa|deluxe|superior|standard|premier|executive|cottage|tent)[^)]*)\)/i)?.[1] ?? null;
        const mp = line.match(MEAL_PLAN)?.[1] ?? null;
        const star = line.match(/(\d)\s*(?:\*|★|star)/i)?.[0] ?? null;
        const opt = line.match(/\b(option\s*[A-Z0-9]+|[3-5]\s*(?:\*|★|star)\s*(?:option|category)?)\b/i)?.[1] ?? null;
        const textParts = parts.filter((p) => !/^\d{1,2}\s*(?:N|nights?|nts?)$/i.test(p) && !MEAL_PLAN.test(p) || p.length > 25);
        let city: string | null = null;
        let name: string | null = null;
        if (textParts.length >= 2) {
          city = textParts[0].replace(/^(?:at|in)\s+/i, "");
          name = textParts[1];
        } else name = textParts[0] ?? null;
        name = name?.replace(/\([^)]*\)/g, "").replace(MEAL_PLAN, "").replace(/\d{1,2}\s*(?:N|nights?)\b/i, "").replace(/[\s,;:–—-]+$/g, "").trim() || null;
        if (city && /\b(?:hotel|resort|villa|inn|suites?)\b/i.test(city) && name && !/\b(?:hotel|resort|villa|inn|suites?)\b/i.test(name)) [city, name] = [name, city];
        out.hotels.push({ city, name, roomType: room, nights: nightsM ? +nightsM[1] : null, mealPlan: mp, category: star, option: optionIn(opt ?? "") ?? currentOption });
        if (amt) out.priceLines.push({ label: `${name ?? "Hotel"}${city ? `, ${city}` : ""}`, category: "Hotel", amount: amt.amount, currency: amt.currency, basis: basisIn(line), option: optionIn(opt ?? "") ?? currentOption, sourceText: line });
        return;
      }
      case "inclusions": out.inclusions.push(line); return;
      case "exclusions": out.exclusions.push(line); return;
      case "cancellation": out.cancellation.push(line); return;
      case "payment": out.payment.push(line); return;
      case "notes": out.notes.push(line); return;
      case "transfers": out.transfers.push(line); return;
      case "flights": {
        const fl = line.match(/\b([A-Z0-9]{2})\s?-?(\d{2,4})\b/);
        const route = line.match(/\b([A-Z]{3})\s*[-–>]+\s*([A-Z]{3})\b/);
        out.flights.push({ flightNumber: fl ? `${fl[1]} ${fl[2]}` : null, from: route?.[1] ?? null, to: route?.[2] ?? null, date: line.match(DATE_RE)?.[1] ?? null, departTime: line.match(/\b(\d{1,2}:\d{2})\b/)?.[1] ?? null });
        if (amt) out.priceLines.push({ label: line.slice(0, 120), category: "Flights", amount: amt.amount, currency: amt.currency, basis: basisIn(line), sourceText: line });
        return;
      }
      default: {
        if (!amt) return;
        const l = line.toLowerCase();
        if (/\b(?:grand\s+total|total\s+(?:package\s+)?(?:cost|price|amount)|total\s+for|net\s+payable|total)\b/.test(l) && out.statedTotal === null && basisIn(line) === "TOTAL") {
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
        const option = optionIn(line);
        let label = line
          .replace(AMOUNT, "")
          .replace(/\b(?:per\s+(?:person|pax|adult|head|room|night|vehicle)|pp|p\.p\.?)\b/gi, "")
          .replace(/[:=]+/g, " ")
          .replace(/\(\s*\)/g, "")
          .replace(/\s{2,}/g, " ")
          .replace(/^[\s,;–—-]+|[\s,;:–—-]+$/g, "")
          .trim();
        if (!label || label.toLowerCase() === option?.toLowerCase()) label = option ? `Land package (${option})` : "Land package";
        out.priceLines.push({
          label: label.slice(0, 160),
          category: undefined,
          amount: amt.amount,
          currency: amt.currency,
          basis: basisIn(line),
          units: /\b(?:child|children|cwb|cnb|kid)\b/i.test(line) ? childrenN : /\badults?\b/i.test(line) && childrenN ? adultsN : null,
          option,
          sourceText: line,
        });
      }
    }
  }

  // Taxes mentioned without an amount: "GST 5% extra", "+ 5% GST", "TCS as applicable".
  const taxMentions = [
    ...[...text.matchAll(/\b(GST|TCS)\b[^.\n]{0,40}?(\d{1,2}(?:\.\d)?)\s*%([^.\n]{0,24})/gi)].map((m) => ({ kind: m[1], rate: m[2], tail: m[3] })),
    ...[...text.matchAll(/(\d{1,2}(?:\.\d)?)\s*%\s*(GST|TCS)\b([^.\n]{0,24})/gi)].map((m) => ({ kind: m[2], rate: m[1], tail: m[3] })),
  ];
  for (const m of taxMentions) {
    if (!out.taxes.some((t) => String(t.label).toUpperCase().includes(m.kind.toUpperCase())))
      out.taxes.push({ label: `${m.kind.toUpperCase()} ${m.rate}%`, ratePct: +m.rate, amount: null, included: /\bincl(?:uded|usive)?\b/i.test(m.tail) && !/\bextra\b/i.test(m.tail) });
  }

  // Days: the city is the last known place named in the title ("Seminyak to
  // Ubud" → Ubud), else the stay that night (by the hotels' nights).
  const stayByNight: (string | null)[] = [];
  const firstOption = out.hotels.find((h) => h.option)?.option ?? null;
  for (const h of out.hotels.filter((h) => !h.option || h.option === firstOption)) {
    for (let i = 0; i < ((h.nights as number | null) ?? 0); i++) stayByNight.push((h.city as string | null) ?? null);
  }
  const dayRows = out.days.map((d, i) => {
    // A travel day ("Seminyak to Ubud", "Arrive Bangkok") ends in the last
    // place named; on other days you're where you sleep, even on a day trip.
    const title = d.title ?? "";
    const named = citiesIn(title);
    const moving = /\bto\b|\barriv|\btransfer|\bdepart|\bfly\b|\bdrive\b/i.test(title);
    const city =
      (moving && named.length ? named[named.length - 1] : null) ??
      stayByNight[i] ??
      named[named.length - 1] ??
      citiesIn(d.description.join(" "))[0] ??
      null;
    return {
      day: d.day,
      title: d.title,
      description: d.description.join(" "),
      city,
      meals: d.meals,
      activities: [],
      transfers: [],
    };
  });

  return normalizeExtraction({
    supplier: { name: supplierName, phone, email, website, gstin, reference },
    trip: { destination, startDate: travelDate ? isoDate(travelDate) : null, nights, days },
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
    pricing: { lines: out.priceLines, taxes: out.taxes, statedTotal: out.statedTotal, statedTotalBasis: out.statedBasis },
    issues: [{ path: "", severity: "uncertain", message: "Read without AI from the document's text. Check every field against the original." }],
  });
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

/** A destination (country / state / circuit) named near the top of the quote. */
function regionNear(lines: string[]): string | null {
  for (const line of lines.slice(0, 25)) {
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
