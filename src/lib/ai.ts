import { GoogleGenAI } from "@google/genai";
import { activitiesFor, findActivity, findCity, findRegion, normalize } from "@/lib/catalog";
import { briefFacts, partyIn, statedTerms } from "@/lib/brief-facts";
import { normalizeParty, type TravelParty } from "@/lib/travel-party";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

// A hung Gemini call would otherwise hold the agent's request (and spinner)
// open indefinitely: every caller already falls back (plain itinerary, text
// reader, library ideas) when the call fails, so cap it.
const GEMINI_TIMEOUT_MS = 120_000;

export const genai = apiKey ? new GoogleGenAI({ apiKey, httpOptions: { timeout: GEMINI_TIMEOUT_MS } }) : null;

/**
 * Per-day meal toggles. Independent booleans so an agent can mark, say,
 * "breakfast + dinner included" without forcing a string template.
 */
export type DayMeals = {
  breakfast?: boolean;
  lunch?: boolean;
  dinner?: boolean;
};

/**
 * A day on the itinerary.
 *
 * Layers:
 *   Agent-owned (structured facts) — `city`, `hotel`, `roomType`, `mealPlan`,
 *   `activities[]`, `inclusions[]`, `exclusions[]`, `transferNote`, `imageUrl`,
 *   `meals`, `foodNote`. The AI must NOT invent these — it uses them verbatim.
 *
 *   AI-written (prose) — `title`, `summary`, `notes`. Regenerate replaces
 *   these and only these.
 *
 * Legacy fields (`morning` / `afternoon` / `evening` / `food` / `sights`) are
 * kept optional so old itineraries continue to render. The `readDay()` helper
 * upgrades legacy days to the new shape on read.
 */
export type ItineraryDay = {
  // AI-written prose
  title: string;
  /** Single-paragraph day overview. Replaces morning/afternoon/evening. */
  summary?: string;
  notes?: string;

  // Agent-owned structured facts
  city?: string | null;
  hotel?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
  meals?: DayMeals;
  /** Free-text food highlights ("Try the duck at Mozaic"). */
  foodNote?: string | null;
  activities?: string[];
  inclusions?: string[];
  exclusions?: string[];
  transferNote?: string | null;
  imageUrl?: string | null;

  // --- Legacy fields ---
  // Existing trips still have these populated; new code reads via readDay()
  // which collapses them into `summary` + `activities` + `meals`.
  morning?: string;
  afternoon?: string;
  evening?: string;
  food?: string;
  sights?: string[];
};

export type ItineraryContent = {
  summary: string;
  days: ItineraryDay[];
  coverImageUrl?: string | null;
  heroSubtitle?: string | null;
  /**
   * Trip-wide inclusions / exclusions the agent fills once. The proposal's
   * "What's included" section prefers these; when empty it falls back to the
   * union of each day's `inclusions` / `exclusions`.
   */
  inclusions?: string[];
  exclusions?: string[];
  /** Design template chosen for this trip (see lib/templates). */
  template?: string | null;
  /**
   * Trip-specific terms the customer must see (usually from a supplier's
   * quote): cancellation, payment schedule, important notes. Shown with the
   * agency's own terms on every design and in the PDF.
   */
  policies?: TripPolicies | null;
  /** Adults, children (with ages), infants and rooms, when known (see lib/travel-party). */
  party?: TravelParty | null;
};

export type TripPolicies = {
  cancellation?: string[];
  payment?: string[];
  notes?: string[];
};

export type DayPlan = {
  city?: string | null;
  hotel?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
  activities?: string[];
  inclusions?: string[];
  exclusions?: string[];
  transferNote?: string | null;
};

export type GenerateInput = {
  destination: string;
  days: number;
  travelers: number;
  travelType: string;
  budget?: number | null;
  pace: string;
  interests: string[];
  hotelType: string;
  notes?: string | null;
  /**
   * Optional per-day structured plan from the agent. When present, the AI
   * must use these as ground truth — exact hotel name, exact activities, etc.
   * If absent or sparse, the AI may infer creatively.
   */
  dayPlans?: DayPlan[];
};

// ---------------------------------------------------------------------------
// Back-compat reader
// ---------------------------------------------------------------------------

/**
 * Returns a day in the canonical new shape, synthesizing missing fields from
 * legacy data. Idempotent — calling on an already-modern day is a no-op.
 *
 *   summary  ← summary OR concat(morning + afternoon + evening)
 *   activities ← activities OR sights
 *   meals    ← meals OR inferred from mealPlan text (BB / HB / AP / AI / CP)
 */
export function readDay(raw: ItineraryDay): ItineraryDay {
  const summary =
    raw.summary?.trim() ||
    [
      raw.morning?.trim() && `Morning — ${raw.morning.trim()}`,
      raw.afternoon?.trim() && `Afternoon — ${raw.afternoon.trim()}`,
      raw.evening?.trim() && `Evening — ${raw.evening.trim()}`,
    ]
      .filter(Boolean)
      .join("\n\n") ||
    "";

  const activities =
    raw.activities && raw.activities.length > 0
      ? raw.activities
      : raw.sights ?? [];

  const meals = raw.meals ?? inferMealsFromPlan(raw.mealPlan);

  return {
    ...raw,
    summary,
    activities,
    meals,
  };
}

/**
 * Cleans an in-memory day before persisting — drops legacy fields, normalizes
 * structured arrays, trims strings. Call this on save / regenerate so the DB
 * gradually heals to the new shape.
 */
export function writeDay(d: ItineraryDay): ItineraryDay {
  // Strip legacy fields from the persisted payload.
  // We keep the visible fields and drop the rest.
  const cleaned: ItineraryDay = {
    title: d.title,
    summary: d.summary?.trim() || "",
    notes: d.notes?.trim() || "",
    city: d.city?.trim() || null,
    hotel: d.hotel?.trim() || null,
    roomType: d.roomType?.trim() || null,
    mealPlan: d.mealPlan?.trim() || null,
    meals: d.meals ?? {},
    foodNote: d.foodNote?.trim() || null,
    activities: (d.activities ?? []).filter((s) => s.trim().length > 0),
    inclusions: (d.inclusions ?? []).filter((s) => s.trim().length > 0),
    exclusions: (d.exclusions ?? []).filter((s) => s.trim().length > 0),
    transferNote: d.transferNote?.trim() || null,
    imageUrl: d.imageUrl ?? null,
  };
  return cleaned;
}

/**
 * Translate a meal-plan string into toggles. Handles both industry codes
 * (BB / CP / HB / MAP / AP / FB / AI / EP) AND free-form phrasings like
 * "BB+D", "Breakfast and dinner", "B+L+D" — the latter were silently
 * dropping meals before, because the first-match-wins regex would stop at
 * "BB" and never see the "+D".
 */
export function inferMealsFromPlan(plan?: string | null): DayMeals {
  if (!plan) return {};
  const t = plan.trim().toUpperCase();

  // Standard codes — each implies a fixed, well-defined set of meals.
  if (/\bAI\b|ALL.?INCLUSIVE/.test(t)) {
    return { breakfast: true, lunch: true, dinner: true };
  }
  if (/\bAP\b|FULL.?BOARD|\bFB\b/.test(t)) {
    return { breakfast: true, lunch: true, dinner: true };
  }
  if (/\bMAP\b|HALF.?BOARD|\bHB\b/.test(t)) {
    return { breakfast: true, dinner: true };
  }
  if (/\bEP\b|ROOM.?ONLY|EUROPEAN.?PLAN/.test(t)) {
    return {};
  }

  // Free-form / compound shorthand — detect each meal independently so
  // "BB+D" gets both breakfast AND dinner, not just breakfast.
  const meals: DayMeals = {};
  if (/BREAKFAST|\bBB\b|\bCP\b|B&B|BED.?AND.?BREAKFAST/.test(t)) {
    meals.breakfast = true;
  }
  if (/LUNCH|\+\s*L\b/.test(t)) {
    meals.lunch = true;
  }
  if (/DINNER|SUPPER|\+\s*D\b/.test(t)) {
    meals.dinner = true;
  }
  return meals;
}

/**
 * Meals by day from where the travellers sleep. `nightPlans[i]` is the meal
 * plan of the night after day i (null when there is none, as after check-out
 * on the last day). A night's plan gives lunch (full board) and dinner on its
 * own day and breakfast the next morning: so no hotel breakfast on arrival
 * day, and on departure day only the last night's breakfast.
 */
export function mealsByNight(nightPlans: (string | null | undefined)[]): DayMeals[] {
  return nightPlans.map((plan, i) => {
    const tonight = inferMealsFromPlan(plan);
    const lastNight = i > 0 ? inferMealsFromPlan(nightPlans[i - 1]) : {};
    const meals: DayMeals = {};
    if (lastNight.breakfast) meals.breakfast = true;
    if (tonight.lunch) meals.lunch = true;
    if (tonight.dinner) meals.dinner = true;
    return meals;
  });
}

/**
 * Each day's meals from the meal plans, by night (see mealsByNight). The last
 * of several days is the departure: no night of its own. Days with no plan
 * on either side keep the meals they have.
 */
export function withNightlyMeals<T extends { mealPlan?: string | null; meals?: DayMeals }>(days: T[]): T[] {
  const nights = days.map((d, i) => (i === days.length - 1 && days.length > 1 ? null : d.mealPlan ?? null));
  const meals = mealsByNight(nights);
  return days.map((d, i) => (nights[i] || (i > 0 && nights[i - 1]) ? { ...d, meals: meals[i] } : d));
}

/**
 * The departure day (the last of several) has no night of its own, but the
 * wizard gives it the last stop's plan: an all-meals houseboat would make the
 * day the travellers fly home read "breakfast, lunch and dinner". Its plan is
 * the last night's breakfast, if that included one.
 */
export function departureDayPlans<T extends { mealPlan?: string | null }>(plans: T[] | undefined): T[] | undefined {
  if (!plans || plans.length < 2) return plans;
  const breakfast = inferMealsFromPlan(plans[plans.length - 2].mealPlan).breakfast ? "Breakfast (CP)" : null;
  return [...plans.slice(0, -1), { ...plans[plans.length - 1], mealPlan: breakfast }];
}

/** The meals included on each day of the agent's plan (see mealsByNight). */
function planMeals(input: Pick<GenerateInput, "days" | "dayPlans">): DayMeals[] {
  const plans = input.dayPlans ?? [];
  return mealsByNight(
    Array.from({ length: input.days }, (_, i) => (i === input.days - 1 && input.days > 1 ? null : plans[i]?.mealPlan ?? null))
  );
}

/** "breakfast and dinner", "breakfast, lunch and dinner", or "none". */
function mealsText(m: DayMeals | undefined): string {
  const list = [m?.breakfast && "breakfast", m?.lunch && "lunch", m?.dinner && "dinner"].filter((x): x is string => !!x);
  if (!list.length) return "none";
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
}

const hasMealPlans = (input: Pick<GenerateInput, "dayPlans">) => Boolean(input.dayPlans?.some((p) => p?.mealPlan?.trim()));

// ---------------------------------------------------------------------------
// AI generation
// ---------------------------------------------------------------------------

const SYSTEM = `You are a senior travel designer at an Indian travel agency, writing the day-by-day itinerary the client will receive. Write warmly, specifically and calmly, so the traveller can picture each day and trust the plan. No clichés ("nestled", "tapestry", "hidden gem", "unforgettable", "breathtaking"), no exclamation marks, no filler. The agent's facts (cities, hotels, meal plans, activities, inclusions, transfers) are authoritative: use them exactly and never substitute, omit or invent them. Never add activities, sights, restaurants, bars, shops, operators, prices, opening hours or promises the agent did not give. You may use general knowledge of a city itself: its neighbourhoods, local dishes, climate, and approximate travel times between well-known places (say "about"). The "activities" array for a day contains only the agent's activities for that day, verbatim, and is empty when there are none. The agent's notes are private working notes: use them to shape the plan, but never quote them, and never mention prices, costs, margins, commission, suppliers or internal remarks (such as "do not book" or test entries) in anything the client reads.`;

function budgetTier(input: GenerateInput) {
  if (!input.budget) return "Mid-range to premium";
  const perPersonPerDay = input.budget / input.travelers / input.days;
  if (perPersonPerDay >= 25000) return "Ultra-luxury";
  if (perPersonPerDay >= 12000) return "Luxury";
  if (perPersonPerDay >= 6000) return "Premium";
  return "Mid-range";
}

function isStructured(plan?: DayPlan): boolean {
  if (!plan) return false;
  return Boolean(
    plan.city?.trim() ||
      plan.hotel?.trim() ||
      plan.roomType?.trim() ||
      plan.mealPlan?.trim() ||
      plan.transferNote?.trim() ||
      (plan.activities && plan.activities.length > 0) ||
      (plan.inclusions && plan.inclusions.length > 0) ||
      (plan.exclusions && plan.exclusions.length > 0)
  );
}

export type DayRole =
  | { kind: "arrival" }
  | { kind: "transfer"; from: string; to: string }
  | { kind: "departure" }
  | { kind: "stay" };

/**
 * What each day is for, from the agent's route: day 1 is arrival, a change of
 * city is a transfer day, and a final day with no activities is departure.
 */
export function dayRoles(input: Pick<GenerateInput, "days" | "dayPlans">): DayRole[] {
  const plans = input.dayPlans ?? [];
  return Array.from({ length: input.days }, (_, i): DayRole => {
    const city = plans[i]?.city?.trim();
    const prev = plans[i - 1]?.city?.trim();
    if (i === 0) return { kind: "arrival" };
    if (i === input.days - 1 && !(plans[i]?.activities?.length)) return { kind: "departure" };
    if (city && prev && normalize(city) !== normalize(prev)) return { kind: "transfer", from: prev, to: city };
    return { kind: "stay" };
  });
}

function roleLine(role: DayRole): string {
  switch (role.kind) {
    case "arrival":
      return "Arrival day: welcome, transfer to the hotel, check-in, then an easy pace.";
    case "transfer":
      return `Transfer day: check out and travel from ${role.from} to ${role.to}, then check in.`;
    case "departure":
      return "Departure day: breakfast, check-out and the departure transfer for the onward journey.";
    default:
      return "";
  }
}

/** "Name (2–3 hrs, morning. Fact: …)" for library activities, else the name. */
function activityLine(city: string | null | undefined, name: string): string {
  const a = findActivity(city, name);
  if (!a) return name;
  const when = a.time === "any" || a.time === "full" ? "" : `, ${a.time}`;
  return `${name} (${a.duration}${when}. Fact: ${a.blurb})`;
}

function renderDayBriefs(input: GenerateInput): string {
  const plans = input.dayPlans ?? [];
  if (plans.every((p) => !isStructured(p))) return "";
  const roles = dayRoles(input);
  const meals = hasMealPlans(input) ? planMeals(input) : null;
  const lines = Array.from({ length: input.days }, (_, i) => {
    const plan = plans[i];
    const parts: string[] = [];
    const role = roleLine(roles[i]);
    if (role) parts.push(role);
    if (plan?.city?.trim()) parts.push(`City: ${plan.city.trim()}`);
    if (plan?.hotel?.trim()) {
      parts.push(
        plan.roomType?.trim()
          ? `Hotel: ${plan.hotel.trim()} (${plan.roomType.trim()})`
          : `Hotel: ${plan.hotel.trim()}`
      );
    } else if (plan?.roomType?.trim()) {
      parts.push(`Room type: ${plan.roomType.trim()}`);
    }
    if (plan?.mealPlan?.trim()) parts.push(`Meal plan: ${plan.mealPlan.trim()}`);
    if (meals) parts.push(`Meals included today: ${mealsText(meals[i])}`);
    if (plan?.activities && plan.activities.length > 0) {
      parts.push(
        `Activities, in this order: ${plan.activities.map((a) => activityLine(plan.city, a)).join("; ")}`
      );
    } else if (roles[i].kind === "stay") {
      parts.push("No activities: a free day at leisure.");
    }
    if (plan?.inclusions && plan.inclusions.length > 0) {
      parts.push(`Inclusions (mention naturally): ${plan.inclusions.join(", ")}`);
    }
    if (plan?.exclusions && plan.exclusions.length > 0) {
      parts.push(`Exclusions (only flag if relevant): ${plan.exclusions.join(", ")}`);
    }
    if (plan?.transferNote?.trim()) parts.push(`Transfer note: ${plan.transferNote.trim()}`);
    return `Day ${i + 1}:\n   - ${parts.join("\n   - ")}`;
  }).join("\n\n");

  return `

Day-by-day plan from the agent (AUTHORITATIVE: use exact names, do not substitute):

${lines}

Rules for the plan:
- Use the exact city and hotel names. Never invent or change them.
- Each listed activity appears in that day's "summary", in the order given; the "Fact" after an activity is reliable background, use it where it helps (a dress code or closing day belongs in "notes").
- On arrival, transfer and departure days, describe the travel plainly and keep the rest light.
- A day without activities is a free day: suggest the mood (a slow breakfast, a stroll, shopping, rest) without naming specific attractions.
- If a transfer note is given, put it in "notes".
- "foodNote" names exactly the day's "Meals included today" and no other meal. A night's meal plan gives dinner (and lunch on full board) that day and breakfast the next morning, so arrival day has no hotel breakfast and departure day only breakfast.`;
}

export function buildPrompt(input: GenerateInput) {
  const interests =
    input.interests.length > 0
      ? input.interests.join(", ")
      : "general sightseeing, food, and culture";
  const notes = input.notes?.trim() || "None";
  const travelersDesc = `${input.travelers} ${
    input.travelers === 1 ? "traveller" : "travellers"
  } (${input.travelType})`;

  return `Write the client itinerary for this trip.

Trip details:

* Destination: ${input.destination}
* Duration: ${input.days} days
* Travellers: ${travelersDesc}
* Budget level: ${budgetTier(input)}${
    input.budget ? ` (₹${input.budget.toLocaleString("en-IN")} total)` : ""
  }
* Pace: ${input.pace}
* Interests: ${interests}
* Hotel category: ${input.hotelType}
* Agent's private notes (to guide you; never quote them to the client): ${notes}${renderDayBriefs(input)}

Return JSON ONLY, no commentary:

{
  "summary": "2–3 sentences on the whole journey: the route, its rhythm and what makes it right for these travellers.",
  "days": [
    {
      "title": "Day 1: a short, specific headline for the day (at most 8 words after the colon)",
      "summary": "One paragraph of 3–5 sentences that walks through the day in order, morning to evening, naming the day's activities.",
      "activities": ["only the agent's activities for this day, verbatim; [] if none"],
      "foodNote": "One sentence: the meals included that day, exactly as listed, plus a local dish worth trying or how vegetarian and Jain travellers are catered for. No restaurant names.",
      "notes": "1–3 short practical tips for the day: timings, dress code, what to carry, approximate travel times."
    }
  ]
}

Produce exactly ${input.days} day(s).
Write for Indian travellers: mention vegetarian food where it helps, and keep advice practical.
Tone by travel type: Honeymoon → romantic and private; Family → easy pacing, kid-friendly; Luxury → refined and unhurried; Budget → good value, no upsell.`;
}

const COVERS_STAY = /accommodation|hotel|\bstay|resort|houseboat|\bnights?\b|\broom/i;
const COVERS_MEALS = /breakfast|lunch|dinner|meal|\bboard\b|\b(?:cp|map|ap)\b/i;
const COVERS_SIGHTS = /sightseeing|\btours?\b|excursion|\bvisits?\b|entry|entrance|ticket|activit/i;

/** "breakfast", "breakfast and dinner", "all meals", or null for room only. */
function mealWordsOf(plan: string | null | undefined): string | null {
  const m = inferMealsFromPlan(plan);
  const list = [m.breakfast && "breakfast", m.lunch && "lunch", m.dinner && "dinner"].filter((x): x is string => !!x);
  if (list.length === 3) return "all meals";
  return list.length ? list.join(" and ") : null;
}

const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * "What's included" lines from the plan itself: the nights in each city,
 * their meals and the sightseeing, each only when `listed` doesn't already
 * cover it, so the agent's own line wins. The last day is the departure,
 * with no night of its own.
 */
export function planInclusions(
  days: { city?: string | null; mealPlan?: string | null; activities?: string[] }[],
  listed: string[] = []
): string[] {
  const text = listed.join("\n");
  const nights = days.slice(0, Math.max(0, days.length - 1));
  const runs: { city: string; nights: number; meals: string | null }[] = [];
  for (const d of nights) {
    const city = d.city?.trim() ?? "";
    const meals = mealWordsOf(d.mealPlan);
    const last = runs[runs.length - 1];
    if (last && last.city === city && last.meals === meals) last.nights += 1;
    else runs.push({ city, nights: 1, meals });
  }
  const out: string[] = [];
  if (runs.length && runs.every((r) => r.city) && !COVERS_STAY.test(text)) {
    const stays: { city: string; nights: number }[] = [];
    for (const r of runs) {
      const last = stays[stays.length - 1];
      if (last && last.city === r.city) last.nights += r.nights;
      else stays.push({ city: r.city, nights: r.nights });
    }
    out.push(`Stay: ${stays.map((r) => `${r.nights} ${r.nights === 1 ? "night" : "nights"} in ${r.city}`).join(", ")}`);
  }
  if (runs.some((r) => r.meals) && !COVERS_MEALS.test(text)) {
    if (runs.every((r) => r.meals === runs[0].meals)) out.push(`Meals: ${runs[0].meals} at every stay`);
    else {
      const byWords = new Map<string, string[]>();
      for (const r of runs) {
        if (!r.meals) continue;
        const places = byWords.get(r.meals) ?? [];
        if (r.city && !places.includes(r.city)) places.push(r.city);
        byWords.set(r.meals, places);
      }
      out.push(`Meals: ${[...byWords].map(([words, places]) => (places.length ? `${words} in ${andList(places)}` : words)).join("; ")}`);
    }
  }
  if (days.some((d) => d.activities?.length) && !COVERS_SIGHTS.test(text)) out.push("Sightseeing as per the itinerary");
  return out;
}

/**
 * Keeps the model to the agent's facts: each day's activities are exactly
 * the agent's (never the model's), and the agent's city and meal plan win.
 */
export function enforcePlan(content: ItineraryContent, input: GenerateInput): ItineraryContent {
  const plans = departureDayPlans(input.dayPlans);
  if (!plans?.length) return { ...content, days: withNightlyMeals(content.days.map((d) => ({ ...d, activities: [] }))) };
  return {
    ...content,
    days: withNightlyMeals(
      content.days.map((day, i) => {
        const plan = plans[i];
        return {
          ...day,
          city: plan?.city ?? day.city ?? null,
          // The plan's own value, even when empty: a departure day has none.
          mealPlan: plan ? plan.mealPlan ?? null : day.mealPlan ?? null,
          activities: plan?.activities ?? [],
        };
      }),
    ),
  };
}

export async function generateItineraryAI(
  request: GenerateInput
): Promise<ItineraryContent> {
  // The prompt, the fallback and enforcePlan all read the fixed departure day.
  const input: GenerateInput = { ...request, dayPlans: departureDayPlans(request.dayPlans) };
  if (!genai) {
    return mockItinerary(input);
  }
  try {
    const response = await genai.models.generateContent({
      model,
      contents: buildPrompt(input),
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    });
    const raw = response.text ?? "{}";
    const parsed = JSON.parse(raw) as ItineraryContent;
    if (!parsed?.days?.length) throw new Error("Empty itinerary");
    return enforcePlan(parsed, input);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[gemini] falling back to mock itinerary —", msg);
    return mockItinerary(input);
  }
}

// ---------------------------------------------------------------------------
// Public landing "try it" generator (no auth) — powers the interactive hero.
// ---------------------------------------------------------------------------

export type SampleItinerary = {
  destination: string;
  days: { title: string; summary: string }[];
};

const SAMPLE_DAYS = 1;

/** Best-effort destination guess from free text (mock fallback only). */
function guessDestination(text: string): string {
  // A place the catalog knows beats grammar: "Hi, we want Munnar and Alleppey".
  const known = briefFacts(text).destination;
  if (known) return known;
  const to = text.match(
    /\b(?:to|in|for|visit(?:ing)?|around)\s+([A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,2})/
  );
  if (to) return to[1].trim();
  // Skip greetings and pronouns so "Hi, we…" never becomes the destination.
  const caps = (text.match(/[A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,2}/g) ?? []).filter(
    (c) => !/^(hi|hii+|hello|hey|namaste|namaskar|dear|sir|madam|ma'?am|good|we|i|my|our|us|please|pls|thanks|thank|need|want|looking|planning)\b/i.test(c)
  );
  return caps[0] ?? "your destination";
}

/**
 * Free-text → a short teaser itinerary for the public landing hero. Uses
 * Gemini when configured; falls back to the deterministic mock so the widget
 * always returns something impressive even without an API key.
 */
export async function generateSampleItineraryAI(
  prompt: string
): Promise<SampleItinerary> {
  const clean = prompt.trim().slice(0, 300);
  if (genai) {
    try {
      const response = await genai.models.generateContent({
        model,
        contents: `A prospective traveller described their trip: "${clean}".
Infer the destination and craft a vivid, premium ${SAMPLE_DAYS}-day teaser itinerary.
Return JSON ONLY:
{"destination":"<destination>","days":[{"title":"Day 1: <short title>","summary":"3-4 vivid sentences describing the day"}]}
Exactly ${SAMPLE_DAYS} days. No commentary.`,
        config: { temperature: 0.7, responseMimeType: "application/json" },
      });
      const parsed = JSON.parse(response.text ?? "{}") as SampleItinerary;
      if (parsed?.days?.length) {
        return {
          destination: parsed.destination?.trim() || guessDestination(clean),
          days: parsed.days.slice(0, SAMPLE_DAYS).map((d) => ({
            title: String(d.title ?? "").slice(0, 120),
            summary: String(d.summary ?? "").slice(0, 600),
          })),
        };
      }
    } catch (err) {
      console.warn(
        "[gemini] sample itinerary fallback —",
        err instanceof Error ? err.message : err
      );
    }
  }
  const destination = guessDestination(clean);
  const mock = mockItinerary({
    destination,
    days: SAMPLE_DAYS,
    travelers: 2,
    travelType: "Leisure",
    pace: "Moderate",
    interests: [],
    hotelType: "Boutique",
    budget: null,
    notes: clean,
  });
  return {
    destination,
    days: mock.days.map((d) => ({ title: d.title, summary: d.summary ?? "" })),
  };
}

/**
 * Rewrite prose for a single day. Keeps surrounding days untouched. Returns
 * just the day object (caller merges back).
 */
export async function regenerateDayAI(
  input: GenerateInput,
  dayIndex: number,
  currentDay: ItineraryDay
): Promise<ItineraryDay> {
  input = { ...input, dayPlans: departureDayPlans(input.dayPlans) };
  const plan = input.dayPlans?.[dayIndex] ?? null;
  const fallback = (): ItineraryDay => {
    const mock = mockItinerary(input);
    const m = mock.days[dayIndex] ?? mock.days[0];
    return {
      ...currentDay,
      title: m.title,
      summary: m.summary,
      foodNote: m.foodNote ?? currentDay.foodNote,
      notes: m.notes,
    };
  };

  if (!genai) return fallback();

  const briefLines: string[] = [];
  if (plan?.city?.trim()) briefLines.push(`City: ${plan.city.trim()}`);
  if (plan?.hotel?.trim()) {
    briefLines.push(
      `Hotel: ${plan.hotel.trim()}${plan.roomType?.trim() ? ` (${plan.roomType.trim()})` : ""}`
    );
  }
  if (plan?.mealPlan?.trim()) briefLines.push(`Meal plan: ${plan.mealPlan.trim()}`);
  // The day's meal chips are what the proposal shows: the prose says the same.
  if (hasMealPlans(input)) briefLines.push(`Meals included today: ${mealsText(currentDay.meals ?? planMeals(input)[dayIndex])}`);
  const role = roleLine(dayRoles(input)[dayIndex] ?? { kind: "stay" });
  if (role) briefLines.unshift(role);
  if (plan?.activities && plan.activities.length > 0) {
    briefLines.push(
      `Activities, in this order: ${plan.activities.map((a) => activityLine(plan.city, a)).join("; ")}`
    );
  } else {
    briefLines.push("No activities: describe the travel or a free day without naming specific attractions.");
  }
  if (plan?.inclusions && plan.inclusions.length > 0) {
    briefLines.push(`Inclusions: ${plan.inclusions.join(", ")}`);
  }
  if (plan?.transferNote?.trim()) briefLines.push(`Transfer: ${plan.transferNote.trim()}`);

  const prompt = `Rewrite the prose for Day ${dayIndex + 1} of a ${input.days}-day trip to ${input.destination}.

Trip context:
- Travelers: ${input.travelers} (${input.travelType})
- Pace: ${input.pace}
- Interests: ${input.interests.join(", ") || "general sightseeing"}

Day ${dayIndex + 1} brief (USE THESE FACTS EXACTLY — do not substitute or invent):
${briefLines.length > 0 ? briefLines.join("\n") : "(no structured brief — use creative judgment based on trip context)"}

Return JSON ONLY in this exact shape (just this single day, no array):
{
  "title": "Day ${dayIndex + 1}: ...",
  "summary": "One paragraph of 3–5 sentences that walks through the day in order, naming the day's activities.",
  "foodNote": "One sentence: the meals included today, exactly as listed, plus a local dish worth trying or how vegetarian travellers are catered for. No restaurant names.",
  "notes": "1–3 short practical tips: timings, dress code, what to carry, approximate travel times."
}`;

  try {
    const response = await genai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    });
    const raw = response.text ?? "{}";
    const parsed = JSON.parse(raw) as Partial<ItineraryDay>;
    if (!parsed.summary?.trim()) throw new Error("Empty day");
    return {
      ...currentDay,
      title: parsed.title ?? currentDay.title,
      summary: parsed.summary ?? currentDay.summary,
      foodNote: parsed.foodNote ?? currentDay.foodNote,
      notes: parsed.notes ?? currentDay.notes,
      // Drop legacy fields when AI rewrites
      morning: undefined,
      afternoon: undefined,
      evening: undefined,
      food: undefined,
    };
  } catch (err) {
    console.warn(
      "[gemini] day rewrite failed, falling back —",
      err instanceof Error ? err.message : String(err)
    );
    return fallback();
  }
}

/**
 * Suggests 5–8 specific, well-known activities for the given city/day context.
 */
export async function suggestActivitiesAI(args: {
  city: string;
  destination: string;
  travelType: string;
  interests: string[];
  excluding?: string[];
}): Promise<string[]> {
  // Checked library first: real, well-known activities with no guesswork.
  const skip = new Set((args.excluding ?? []).map(normalize));
  const library = activitiesFor(args.city, { travelType: args.travelType })
    .filter((a) => !skip.has(normalize(a.name)))
    .map((a) => a.name);
  if (findCity(args.city)) return library.slice(0, 8);

  const fallback = [
    `${args.city} city walk`,
    `${args.city} signature museum`,
    `Local market`,
    `Sunset viewpoint`,
    `Iconic temple or landmark`,
  ];
  if (!genai) return fallback;

  const exclude =
    args.excluding && args.excluding.length > 0
      ? `\nDo NOT suggest any of these (already on the day): ${args.excluding.join(", ")}`
      : "";

  const prompt = `List 6–8 specific, well-known sights, experiences, or activities in ${args.city}${args.city.toLowerCase().includes(args.destination.toLowerCase()) ? "" : `, ${args.destination}`} that suit a ${args.travelType.toLowerCase()} traveler interested in ${args.interests.join(", ") || "general sightseeing"}.

Constraints:
- Return ONLY proper-noun place names or precisely-named experiences (e.g. "Sacred Monkey Forest", "Sunset cocktails at Rock Bar", not "a temple visit").
- Each item must be specific enough to Google.
- Mix sights, food experiences, and active experiences naturally.
- No commentary, no numbering.${exclude}

Return JSON ONLY in this exact shape:
{ "activities": ["...", "...", ...] }`;

  try {
    const response = await genai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.6,
        responseMimeType: "application/json",
      },
    });
    const raw = response.text ?? "{}";
    const parsed = JSON.parse(raw) as { activities?: string[]; sights?: string[] };
    const list = parsed.activities ?? parsed.sights ?? [];
    const out = list
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim())
      .slice(0, 8);
    return out.length > 0 ? out : fallback;
  } catch (err) {
    console.warn(
      "[gemini] activity suggestions failed —",
      err instanceof Error ? err.message : String(err)
    );
    return fallback;
  }
}

/** Back-compat alias. Kept for any callers that still import the old name. */
export const suggestSightsAI = suggestActivitiesAI;

export function blankDay(index: number): ItineraryDay {
  return {
    title: `Day ${index + 1}: New day`,
    summary: "",
    notes: "",
    meals: {},
    activities: [],
    inclusions: [],
    exclusions: [],
  };
}

function mealSentence(meals: DayMeals): string {
  const covered = [meals.breakfast && "breakfast", meals.lunch && "lunch", meals.dinner && "dinner"].filter(
    Boolean
  ) as string[];
  if (covered.length === 0) return "Meals are at your own pace today; vegetarian options are easy to find.";
  const list = covered.length > 1 ? `${covered.slice(0, -1).join(", ")} and ${covered[covered.length - 1]}` : covered[0];
  return `${list[0].toUpperCase()}${list.slice(1)} ${covered.length > 1 ? "are" : "is"} included today; vegetarian options are available.`;
}

/** Offline itinerary (no Gemini key, or the model failed): plain, accurate prose. */
function mockItinerary(input: GenerateInput): ItineraryContent {
  const roles = dayRoles(input);
  const meals = planMeals(input);
  const cityNames = [
    ...new Set((input.dayPlans ?? []).map((p) => p.city?.trim()).filter((c): c is string => Boolean(c))),
  ];
  const route = cityNames.length > 0 ? cityNames.join(", ") : input.destination;
  const domestic =
    findRegion(input.destination)?.kind === "india" ||
    (cityNames.length > 0 && cityNames.every((c) => findRegion(c)?.kind === "india"));
  const travelNote = domestic
    ? "Carry a government photo ID (Aadhaar, passport or driving licence) for hotel check-in."
    : "Carry a copy of your passport and keep some local currency for small purchases.";
  return {
    summary: `A ${input.days}-day ${input.travelType.toLowerCase()} journey through ${route}, at a ${input.pace.toLowerCase()} pace.`,
    days: Array.from({ length: input.days }, (_, i) => {
      const plan = input.dayPlans?.[i];
      const role = roles[i];
      const city = plan?.city?.trim() || input.destination;
      const hotel = plan?.hotel?.trim() ? plan.hotel.trim() : "your hotel";
      const acts = plan?.activities ?? [];
      const facts = acts
        .map((a) => findActivity(plan?.city, a))
        .filter((a): a is NonNullable<typeof a> => Boolean(a));
      const plural = acts.length > 1;
      const actSentence = acts.length
        ? `The day is planned around ${acts.length > 1 ? `${acts.slice(0, -1).join(", ")} and ${acts[acts.length - 1]}` : acts[0]}.`
        : "";

      let title: string;
      let summary: string;
      if (role.kind === "arrival") {
        title = `Day ${i + 1}: Arrival in ${city}`;
        summary = `Welcome to ${city}. After arrival you transfer to ${hotel} and check in. ${actSentence || "The rest of the day is free to rest and settle in."}`;
      } else if (role.kind === "transfer") {
        title = `Day ${i + 1}: ${role.from} to ${role.to}`;
        summary = `After breakfast, check out and travel from ${role.from} to ${role.to}, then check in at ${hotel}. ${actSentence || "The rest of the day is at leisure."}`;
      } else if (role.kind === "departure") {
        title = `Day ${i + 1}: Departure`;
        summary = "Enjoy a last breakfast, then check out for your departure transfer and onward journey.";
      } else if (acts.length) {
        title = `Day ${i + 1}: ${acts[0].replace(/\s*\(.*\)$/, "")}${plural ? " and more" : ""}`;
        summary = `A day to explore ${city}. ${actSentence} Evenings are yours to enjoy at leisure.`;
      } else {
        title = `Day ${i + 1}: ${city} at leisure`;
        summary = `A free day in ${city}: a slow breakfast, time to wander and shop, and an evening at your own pace.`;
      }

      const tips = facts.map((f) => f.blurb).slice(0, 2);
      return {
        title,
        summary: summary.trim(),
        activities: acts,
        foodNote: mealSentence(meals[i]),
        notes: plan?.transferNote?.trim()
          ? [plan.transferNote.trim(), ...tips].join(" ")
          : tips.join(" ") || travelNote,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// "Build to spec" — generate a trip + itinerary from a freeform brief.
//
// Used by the "Detailed brief" tab on /trips/new. The agent dumps the
// requirements as natural prose; the model extracts the structured Trip
// columns AND writes the day-by-day in a single call.
// ---------------------------------------------------------------------------

export const BRIEF_TRAVEL_TYPES = [
  "Leisure",
  "Luxury",
  "Honeymoon",
  "Family",
  "Budget",
] as const;
export const BRIEF_PACES = ["Relaxed", "Moderate", "Packed"] as const;
export const BRIEF_HOTEL_TYPES = [
  "Boutique",
  "Luxury Resort",
  "Heritage",
  "Villa",
  "Standard",
] as const;

export type BriefTrip = {
  destination: string;
  days: number;
  travelers: number;
  startDate: string | null; // YYYY-MM-DD or null
  budget: number | null;
  travelType: (typeof BRIEF_TRAVEL_TYPES)[number];
  pace: (typeof BRIEF_PACES)[number];
  hotelType: (typeof BRIEF_HOTEL_TYPES)[number];
  interests: string[];
  /** Free-form catch-all for specifics not modelled on Trip — vehicles,
   *  pick-up/drop, meal-plan shorthand, special requests. */
  notes: string;
};

export type BriefResult = {
  trip: BriefTrip;
  itinerary: ItineraryContent;
};

const BRIEF_SYSTEM = `You are a senior travel operations specialist. Given a freeform brief from a travel agent, you extract the trip's structured details AND build a day-by-day itinerary that follows the brief EXACTLY. You never invent activities, hotels, vehicles, meal plans, or routes the agent did not mention. When the agent says something specific ("Swift Dzire ex-Delhi", "2N Shimla / 2N Manali", "BB+D"), you preserve it verbatim in the appropriate field — do not paraphrase it away. Tone is calm, premium, factual. The brief is the agent's private working note: anything meant for the agency itself (supplier names, net rates, costs, margins, commission, "do not book", test markers) goes only in trip.notes, never in the itinerary the client reads.`;

function buildBriefPrompt(brief: string): string {
  return `Read this agent brief and return BOTH the structured trip fields AND the full day-by-day itinerary.

Agent brief (verbatim):
"""
${brief.trim()}
"""

Output requirements — return JSON ONLY in this exact shape:

{
  "trip": {
    "destination": "string (2-80 chars). If multiple cities, combine like 'Shimla & Manali'.",
    "days": number (1-30, total trip days including arrival/departure),
    "travelers": number (1-40, default 2 if not stated),
    "startDate": "YYYY-MM-DD or null. Only set if the brief gives a concrete date — never guess.",
    "budget": "number in INR, or null if not stated",
    "travelType": "one of: Leisure | Luxury | Honeymoon | Family | Budget (Leisure unless the brief clearly says luxury, a honeymoon, a family with children or a budget trip)",
    "pace": "one of: Relaxed | Moderate | Packed (default Moderate)",
    "hotelType": "one of: Boutique | Luxury Resort | Heritage | Villa | Standard (default Standard)",
    "interests": ["array of broad interest tags inferred from the brief — e.g. Nature, Adventure, Culture"],
    "notes": "Capture EVERY specific the brief mentioned that doesn't map to other fields: pickup/drop city + vehicle, meal-plan shorthand, special requests. Concise sentences, NO marketing prose."
  },
  "itinerary": {
    "summary": "2-3 sentence overview that mirrors the brief — same destinations, same shape.",
    "inclusions": ["ONLY what the brief says the price includes, e.g. 'Airport transfers'; [] if it says nothing"],
    "exclusions": ["ONLY what the brief says is not included, e.g. 'Flights'; [] if it says nothing"],
    "days": [
      {
        "title": "Day 1: <short title that reflects the brief's day-1 plan>",
        "summary": "Single paragraph (3-5 sentences) describing the day's flow, anchored on what the brief said. No fabrication.",
        "city": "the city the day takes place in (e.g. 'Shimla')",
        "hotel": null,
        "mealPlan": "the meal plan as stated (e.g. 'BB+D' or 'Breakfast + Dinner') — null if not specified",
        "activities": ["EXACT named places/experiences from the brief for this day; no additions"],
        "transferNote": "any transfer/transport mentioned for this day (e.g. 'Pickup ex-Delhi by Swift Dzire to Shimla')",
        "foodNote": "ONLY a specific dining recommendation the brief explicitly mentions (e.g. 'Authentic Himachali thali at Manikaran gurudwara'). DO NOT restate which meals are included — meal chips already convey that. If the brief has no specific food recommendation, leave this null.",
        "notes": "logistics relevant to this day; null if none"
      }
    ]
  }
}

Rules — these are non-negotiable:
- Produce EXACTLY trip.days day objects in itinerary.days.
- Use destinations and activities VERBATIM from the brief. If the brief says "Jakhu temple", write "Jakhu temple" — don't substitute "a hilltop temple".
- If the brief assigns an activity to a specific day, that activity goes ONLY on that day.
- If the brief mentions transport (vehicle + route), record it on the relevant day's transferNote AND in trip.notes.
- Meal plans: keep the agent's shorthand (BB / BB+D / MAP / AP / AI) in mealPlan; expand naturally into foodNote.
- For days the brief does not detail, leave activities as an empty array — do NOT invent fillers.
- inclusions / exclusions: copy only what the brief states ("excluding flights" → exclusions ["Flights"]); never add the usual ones it doesn't mention.
- Pick the closest enum value for travelType / pace / hotelType; do not invent new values.
- startDate: ONLY set when an explicit date is in the brief. Otherwise null.`;
}

function coerceTravelType(v: unknown): BriefTrip["travelType"] {
  return BRIEF_TRAVEL_TYPES.includes(v as BriefTrip["travelType"])
    ? (v as BriefTrip["travelType"])
    : "Leisure";
}
function coercePace(v: unknown): BriefTrip["pace"] {
  return BRIEF_PACES.includes(v as BriefTrip["pace"])
    ? (v as BriefTrip["pace"])
    : "Moderate";
}
function coerceHotelType(v: unknown): BriefTrip["hotelType"] {
  return BRIEF_HOTEL_TYPES.includes(v as BriefTrip["hotelType"])
    ? (v as BriefTrip["hotelType"])
    : "Standard";
}

/** Normalize whatever the model returned into a safe BriefResult. */
function normalizeBriefResult(raw: unknown, brief: string): BriefResult {
  const r = (raw ?? {}) as { trip?: unknown; itinerary?: unknown };
  const t = (r.trip ?? {}) as Record<string, unknown>;
  const i = (r.itinerary ?? {}) as Record<string, unknown>;

  const days = Math.max(1, Math.min(30, Math.round(Number(t.days) || 1)));
  const travelers = Math.max(
    1,
    Math.min(40, Math.round(Number(t.travelers) || 2))
  );

  // Brief is short, so if the model misses a destination we fall back to a
  // first-line snippet rather than failing the whole flow.
  const destinationRaw = typeof t.destination === "string" ? t.destination.trim() : "";
  const destination =
    destinationRaw.slice(0, 80) ||
    brief.trim().split(/[.,\n]/)[0].slice(0, 80) ||
    "Custom trip";

  const startDate =
    typeof t.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.startDate)
      ? t.startDate
      : null;

  const budgetN = Number(t.budget);
  const budget = Number.isFinite(budgetN) && budgetN > 0 ? Math.round(budgetN) : null;

  const interests = Array.isArray(t.interests)
    ? (t.interests as unknown[])
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];

  const notes = typeof t.notes === "string" ? t.notes.trim() : "";

  const trip: BriefTrip = {
    destination,
    days,
    travelers,
    startDate,
    budget,
    travelType: coerceTravelType(t.travelType),
    pace: coercePace(t.pace),
    hotelType: coerceHotelType(t.hotelType),
    interests,
    notes,
  };

  const summary = typeof i.summary === "string" ? i.summary.trim() : "";
  const rawDays = Array.isArray(i.days) ? i.days : [];
  const itineraryDays: ItineraryDay[] = Array.from({ length: days }, (_, idx) => {
    const d = (rawDays[idx] ?? {}) as Record<string, unknown>;
    const str = (k: string): string =>
      typeof d[k] === "string" ? (d[k] as string).trim() : "";
    const arr = (k: string): string[] =>
      Array.isArray(d[k])
        ? (d[k] as unknown[])
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    const title = str("title") || `Day ${idx + 1}`;
    return {
      title,
      summary: str("summary"),
      city: str("city") || null,
      hotel: str("hotel") || null,
      roomType: str("roomType") || null,
      mealPlan: str("mealPlan") || null,
      meals: inferMealsFromPlan(str("mealPlan")),
      foodNote: str("foodNote") || null,
      activities: arr("activities"),
      inclusions: arr("inclusions"),
      exclusions: arr("exclusions"),
      transferNote: str("transferNote") || null,
      notes: str("notes") || undefined,
    };
  });

  const planned = withNightlyMeals(itineraryDays);
  return {
    trip,
    itinerary: { summary, days: planned, ...briefExtras(brief, i, planned, travelers, true) },
  };
}

/**
 * Trip-wide inclusions and exclusions (what the brief states, then lines for
 * the plan's stays, meals and sightseeing it doesn't cover) and the
 * travelling party when the brief gives it and it adds up.
 */
function briefExtras(
  brief: string,
  ai: { inclusions?: unknown; exclusions?: unknown },
  days: ItineraryDay[],
  travelers: number,
  fromPlan: boolean
): Pick<ItineraryContent, "inclusions" | "exclusions" | "party"> {
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 30) : [];
  const merge = (a: string[], b: string[]) => [...a, ...b].filter((x, k, all) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === k);
  const stated = statedTerms(brief);
  const listed = merge(list(ai.inclusions), stated.inclusions);
  const party = normalizeParty(partyIn(brief));
  const paying = party ? party.adults + party.children : 0;
  const fits = !!party && (paying === travelers || paying + party.infants === travelers);
  return {
    inclusions: [...listed, ...(fromPlan ? planInclusions(days, listed) : [])],
    exclusions: merge(list(ai.exclusions), stated.exclusions),
    ...(fits ? { party } : {}),
  };
}

/**
 * Fallback when Gemini isn't set or fails (error, timeout, quota). Reads the
 * enquiry's plain facts so the trip is named, sized and routed like the
 * brief, and writes the same plain day-by-day prose as the form fallback.
 */
function mockBriefResult(brief: string): BriefResult {
  const facts = briefFacts(brief);
  const nights = facts.nights ?? 4;
  const days = Math.min(30, nights + 1);
  const destination = (facts.destination ?? guessDestination(brief)).slice(0, 80) || "Custom trip";
  const travelType = facts.travelType ?? "Leisure";
  const travelers = facts.travellers ?? 2;
  // Several cities: split the nights across them in the order the client named them.
  const route = facts.route.slice(0, 4);
  const dayPlans =
    route.length > 1
      ? Array.from({ length: days }, (_, i) => {
          const per = Math.max(1, Math.floor(nights / route.length));
          const idx = Math.min(route.length - 1, Math.floor(Math.min(i, nights - 1) / per));
          return { city: route[idx] };
        })
      : undefined;
  const itinerary = mockItinerary({
    destination,
    days,
    travelers,
    travelType,
    pace: "Moderate",
    interests: [],
    hotelType: "Standard",
    budget: facts.budget,
    notes: brief,
    dayPlans,
  });
  return {
    trip: {
      destination,
      days,
      travelers,
      startDate: null,
      budget: facts.budget,
      travelType,
      pace: "Moderate",
      hotelType: "Standard",
      interests: [],
      notes: brief.trim(),
    },
    itinerary: {
      ...itinerary,
      days: itinerary.days.map((d, i) => ({ ...d, city: dayPlans?.[i]?.city ?? (route[0] || null) })),
      // The offline split of nights across cities is a guess: no stay lines from it.
      ...briefExtras(brief, {}, itinerary.days, travelers, false),
    },
  };
}

export async function generateTripFromBriefAI(
  brief: string
): Promise<BriefResult> {
  const trimmed = brief.trim();
  if (trimmed.length === 0) {
    throw new Error("Brief is empty.");
  }
  if (!genai) {
    return mockBriefResult(trimmed);
  }
  try {
    const response = await genai.models.generateContent({
      model,
      contents: buildBriefPrompt(trimmed),
      config: {
        systemInstruction: BRIEF_SYSTEM,
        // Lower temperature than the inspire flow — we want faithful
        // extraction, not creative reinterpretation.
        temperature: 0.3,
        responseMimeType: "application/json",
      },
    });
    const raw = response.text ?? "{}";
    const parsed = JSON.parse(raw);
    return normalizeBriefResult(parsed, trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[gemini] brief-to-trip falling back to mock —", msg);
    return mockBriefResult(trimmed);
  }
}
