// Reviewed supplier quote → the agency's own proposal: trip fields, the
// shared day-by-day itinerary, and one priced option per supplier option.
// Pure (no database), so it's unit-tested and previewed before anything is
// written. Customer-facing text is scrubbed of supplier identity; supplier
// details go to operator-only internal notes.

import { inferMealsFromPlan, mealsByNight, type ItineraryContent, type ItineraryDay } from "@/lib/ai";
import { itemCostFromSource, type PricingItem } from "@/types";
import { MAX_OPTIONS, type OptionOverrides } from "@/lib/package-options";
import { normalizeMealPlan } from "@/lib/meal-plans";
import { normalizeParty } from "@/lib/travel-party";
import { optionNames, payingTravellers, unitsFor, type ImportDraft, type ImportHotel, type ImportIssue, type ImportPriceLine } from "./model";
import { findLeaks, scrubCustomerText, scrubList, type Leak } from "./sanitize";

/** Label of the cost line a supplier's "taxes extra" becomes (see planProposal). */
export const SUPPLIER_TAX_LABEL = "Taxes on ground services";
/** True for that line: a cost of the supplier's service, not a service of its own. */
export const isSupplierTaxLine = (label: string) => label.startsWith(SUPPLIER_TAX_LABEL);

export type PlannedOption = {
  name: string | null;
  items: PricingItem[];
  overrides: OptionOverrides | null;
  markupPct: number;
  markupFixed: number;
  roundTo: number;
};

export type ProposalPlan = {
  trip: {
    destination: string;
    days: number;
    travelers: number;
    startDate: string | null;
    notes: string | null;
    /** A supplier quote doesn't say what kind of trip it is: neutral, never "Luxury". */
    travelType: string;
  };
  itinerary: ItineraryContent;
  options: PlannedOption[];
  /** Operator-only: who supplied it, their reference and terms. */
  internalNotes: string;
  /** Problems that stop a proposal being made (fix them in the review). */
  blockers: string[];
  /** Supplier-only things still found in customer-facing text. */
  leaks: Leak[];
  /** Things to confirm that don't stop the proposal (e.g. meals after check-out). */
  checks: ImportIssue[];
  /** "What's included" lines added from the quote's stays, meals and transport. */
  addedInclusions: string[];
};

const DAY_MEALS: Record<string, "breakfast" | "lunch" | "dinner"> = { b: "breakfast", breakfast: "breakfast", l: "lunch", lunch: "lunch", d: "dinner", dinner: "dinner" };

function mealsFromDay(meals: string | null) {
  const out: { breakfast?: boolean; lunch?: boolean; dinner?: boolean } = {};
  for (const t of (meals ?? "").toLowerCase().split(/[^a-z]+/)) if (DAY_MEALS[t]) out[DAY_MEALS[t]] = true;
  return out;
}

/** A supplier option's rough price for the whole party, to order options by. */
function optionPrice(draft: ImportDraft, name: string, travellers: number | null): number | null {
  const lines = draft.pricing.lines.filter((l) => l.option === name && l.amount !== null);
  if (lines.length) return lines.reduce((s, l) => s + (l.amount ?? 0) * unitsFor(l, travellers), 0);
  const o = draft.options.find((o) => o.name === name);
  return o?.statedTotal != null ? o.statedTotal * (o.basis === "PER_PERSON" ? travellers ?? 1 : 1) : null;
}

export type OfferChoice = {
  /** Every option the supplier sent, in the quote's order. */
  all: { name: string; title: string | null; price: number | null }[];
  /** The ones that become customer options, in the quote's order. */
  offered: string[];
  /** true when the supplier sent more than a proposal holds and we chose. */
  suggested: boolean;
};

/**
 * Which supplier options the customer is offered. The agent's choice if they
 * made one; otherwise all of them, or, when there are more than a proposal
 * holds, a spread from the cheapest to the dearest.
 */
export function offerChoice(draft: ImportDraft): OfferChoice {
  const travellers = payingTravellers(draft);
  const all = optionNames(draft).map((name) => ({ name, title: draft.options.find((o) => o.name === name)?.title ?? null, price: optionPrice(draft, name, travellers) }));
  const names = all.map((o) => o.name);
  if (draft.review.offer) return { all, offered: names.filter((n) => draft.review.offer!.includes(n)), suggested: false };
  if (names.length <= MAX_OPTIONS) return { all, offered: names, suggested: false };
  const byPrice = [...all].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const pick = new Set<string>();
  for (let i = 0; i < MAX_OPTIONS; i++) pick.add(byPrice[Math.round((i * (byPrice.length - 1)) / (MAX_OPTIONS - 1))].name);
  for (const o of byPrice) if (pick.size < MAX_OPTIONS) pick.add(o.name);
  return { all, offered: names.filter((n) => pick.has(n)), suggested: true };
}

/** What the customer sees an option called: its title ("Basic 3 Star"), else the supplier's label. */
export function optionDisplayNames(draft: ImportDraft, names: string[]): Map<string, string> {
  const titles = names.map((n) => draft.options.find((o) => o.name === n)?.title ?? null);
  const unique = (t: string | null) => !!t && titles.filter((x) => x?.toLowerCase() === t.toLowerCase()).length === 1;
  return new Map(names.map((n, i) => [n, (unique(titles[i]) ? titles[i]! : titles[i] ? `${n}: ${titles[i]}` : n).slice(0, 40)]));
}

/** Hotel per night for one option (shared stays apply to every option). */
function nightlyStays(hotels: ImportHotel[], option: string | null, nights: number): (ImportHotel | null)[] {
  const stays = hotels.filter((h) => h.option === null || h.option === option);
  const out: (ImportHotel | null)[] = [];
  for (const h of stays) for (let i = 0; i < (h.nights ?? 0) && out.length < nights; i++) out.push(h);
  while (out.length < nights) out.push(null);
  return out;
}

/** The category carrying most of the cost (where supplier taxes are folded in). */
function mainCategory(items: PricingItem[]): PricingItem["category"] {
  const by = new Map<PricingItem["category"], number>();
  for (const i of items) by.set(i.category, (by.get(i.category) ?? 0) + i.cost);
  let best: PricingItem["category"] = "Package";
  let max = -1;
  for (const [c, v] of by) if (v > max) [best, max] = [c, v];
  return best;
}

/**
 * A supplier's meal shorthand in a day's text, "(B, D)" or "(Meals: B/L/D)".
 * The day's meal chips show its meals, so the code is left out of what the
 * customer reads: kept, it contradicts the chips once the meals are corrected.
 */
const MEAL_CODE = /\s*\((?:meals?\s*:?\s*)?(?:B|L|D|Breakfast|Lunch|Dinner)(?:\s*[,/&+]\s*(?:B|L|D|Breakfast|Lunch|Dinner))*\)/gi;
const withoutMealCodes = (text: string) => text.replace(MEAL_CODE, "").trim();

/** Consecutive nights at the same stay, in order. */
function stayRuns(stays: (ImportHotel | null)[]): { stay: ImportHotel; nights: number }[] {
  const runs: { stay: ImportHotel; nights: number }[] = [];
  for (const stay of stays) {
    if (!stay) continue;
    const last = runs[runs.length - 1];
    if (last && last.stay === stay) last.nights += 1;
    else runs.push({ stay, nights: 1 });
  }
  return runs;
}

const isHouseboat = (h: ImportHotel) => /houseboat/i.test([h.name, h.roomType, h.category].filter(Boolean).join(" "));

/** "breakfast", "breakfast and dinner", "all meals"…, or null for room only. */
function mealWords(plan: string | null): string | null {
  if (/all.?inclusive|\(AI\)/i.test(plan ?? "")) return "all meals and drinks";
  const m = inferMealsFromPlan(plan);
  const list = [m.breakfast && "breakfast", m.lunch && "lunch", m.dinner && "dinner"].filter((x): x is string => !!x);
  if (list.length === 3) return "all meals";
  return list.length ? list.join(" and ") : null;
}

/** "A", "A and B", "A, B and C". */
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Where a meal plan applies: "in Munnar and Thekkady", "on the houseboat in Alleppey". */
function mealPlaces(labels: string[]): string {
  const unique = [...new Set(labels.filter(Boolean))];
  const towns = unique.filter((l) => l.startsWith("in ")).map((l) => l.slice(3));
  return and([...(towns.length ? [`in ${and(towns)}`] : []), ...unique.filter((l) => !l.startsWith("in "))]);
}

const COVERS = {
  stay: /accommodation|hotel|\bstay|resort|houseboat|\bnights?\b|\broom/i,
  meals: /breakfast|lunch|dinner|meal|\bboard\b|\b(?:cp|map|ap)\b/i,
  transport: /transfer|vehicle|\bcar\b|\bcab\b|sedan|suv|innova|tempo|coach|\bbus\b|driver|chauffeur|pick.?up|\bdrop\b/i,
  sightseeing: /sightseeing|\btours?\b|excursion|\bvisits?\b|entry|entrance|ticket|activit/i,
};

/**
 * "What's included" lines the supplier's own list leaves out, from what the
 * quote shows: the stays, their meals, the transport and sightseeing. Only
 * for what the list doesn't already mention, so an agent's own line wins.
 */
function quoteInclusions(draft: ImportDraft, offered: string[], dayCount: number, days: ItineraryDay[], listed: string[]): string[] {
  const text = listed.join("\n");
  const out: string[] = [];
  const sup = draft.supplier;
  const base = offered[0] ?? null;
  const runs = stayRuns(nightlyStays(draft.hotels, base, Math.max(0, dayCount - 1)));
  const place = (h: ImportHotel) => scrubCustomerText(h.city, sup) || null;

  if (runs.length && !COVERS.stay.test(text)) {
    const parts = runs.map(({ stay, nights }) => {
      const where = place(stay);
      return `${nights} ${nights === 1 ? "night" : "nights"}${isHouseboat(stay) ? " on a houseboat" : ""}${where ? ` in ${where}` : ""}`;
    });
    out.push(`Stay: ${parts.join(", ")}`);
  }

  if (runs.length && !COVERS.meals.test(text)) {
    // Options with different meal plans: each option card shows its own.
    const planOf = (opt: string | null) => nightlyStays(draft.hotels, opt, Math.max(0, dayCount - 1)).map((h) => normalizeMealPlan(h?.mealPlan));
    const same = offered.length < 2 || offered.every((o) => JSON.stringify(planOf(o)) === JSON.stringify(planOf(base)));
    if (!same) out.push("Meals as per the option you choose");
    else {
      const byWords = new Map<string, string[]>();
      for (const { stay } of runs) {
        const words = mealWords(normalizeMealPlan(stay.mealPlan));
        if (!words) continue;
        const where = place(stay);
        const label = isHouseboat(stay) ? `on the houseboat${where ? ` in ${where}` : ""}` : where ? `in ${where}` : "";
        byWords.set(words, [...(byWords.get(words) ?? []), label]);
      }
      if (byWords.size === 1 && runs.every(({ stay }) => mealWords(normalizeMealPlan(stay.mealPlan)))) {
        const [words] = [...byWords.keys()];
        out.push(`Meals: ${words} at every stay`);
      } else if (byWords.size) {
        out.push(`Meals: ${[...byWords].map(([words, where]) => [words, mealPlaces(where)].filter(Boolean).join(" ")).join("; ")}`);
      }
    }
  }

  if (!COVERS.transport.test(text)) {
    const transfers = scrubList(draft.transfers, sup);
    const vehicles = draft.pricing.lines
      .filter((l) => l.category === "Transport" && (l.option === null || l.option === base))
      .map((l) => scrubCustomerText(l.label, sup))
      .filter(Boolean);
    if (transfers.length) out.push(...transfers);
    else if (vehicles.length) out.push(`Transport: ${[...new Set(vehicles)].join(", ")}`);
  }

  if (days.some((d) => d.activities?.length) && !COVERS.sightseeing.test(text)) out.push("Sightseeing as per the itinerary");
  return out;
}

export function planProposal(draft: ImportDraft): ProposalPlan {
  const sup = draft.supplier;
  const blockers: string[] = [];
  const travellers = payingTravellers(draft);
  if (!travellers) blockers.push("Add the number of travellers.");
  const destination = draft.trip.destination?.trim();
  if (!destination) blockers.push("Add the destination.");

  const nights = draft.trip.nights ?? Math.max(0, (draft.trip.days ?? draft.days.length) - 1);
  const dayCount = Math.min(30, Math.max(1, draft.trip.days ?? (nights ? nights + 1 : 0), draft.days.length, 1));
  const supplierOptions = optionNames(draft);
  const choice = offerChoice(draft);
  const names = choice.offered;
  if (supplierOptions.length && !names.length) blockers.push("Choose at least one option to offer the customer.");
  if (names.length > MAX_OPTIONS) blockers.push(`A proposal can offer up to ${MAX_OPTIONS} options. Untick ${names.length - MAX_OPTIONS} under "Offer to customer".`);
  const display = optionDisplayNames(draft, names);
  const baseOption = names[0] ?? null;
  const baseStays = nightlyStays(draft.hotels, baseOption, dayCount);
  // Meals by night from the stays: breakfast the morning after, lunch (full
  // board) and dinner on the night's own day. The last of several days is the
  // departure, with no night of its own.
  const departure = dayCount > 1 ? dayCount - 1 : -1;
  const nightMeals = mealsByNight(baseStays.map((stay, i) => (i === departure ? null : normalizeMealPlan(stay?.mealPlan))));
  const checks: ImportIssue[] = [];

  // --- shared itinerary (customer-facing, scrubbed) ---
  const days: ItineraryDay[] = Array.from({ length: dayCount }, (_, i) => {
    const src = draft.days.find((d) => d.day === i + 1) ?? null;
    const stay = baseStays[i];
    const title = withoutMealCodes(scrubCustomerText(src?.title, sup)) || (i === 0 ? "Arrival" : i === dayCount - 1 ? "Departure" : `Day ${i + 1}`);
    const mealPlan = i === departure ? null : normalizeMealPlan(stay?.mealPlan);
    // The stays' meals plus any the day's own text states: a meal the quote
    // names is never dropped, and one its text leaves out but its meal plan
    // includes ("dinner and overnight" on a full-board houseboat) is kept.
    const stated = mealsFromDay(src?.meals ?? null);
    const meals = { ...nightMeals[i], ...stated };
    if (i === departure && (stated.lunch || stated.dinner)) {
      const at = draft.days.findIndex((d) => d.day === i + 1);
      const which = [stated.lunch && "lunch", stated.dinner && "dinner"].filter(Boolean).join(" and ");
      checks.push({
        path: at >= 0 ? `days.${at}.meals` : "days",
        severity: "uncertain",
        message: `Day ${i + 1} is the departure day but lists ${which}. Remove ${stated.lunch && stated.dinner ? "them" : "it"} unless the supplier includes ${stated.lunch && stated.dinner ? "them" : "it"}.`,
      });
    }
    return {
      title: `Day ${i + 1}: ${title}`,
      summary: withoutMealCodes(scrubCustomerText(src?.description, sup)),
      city: src?.city ?? stay?.city ?? null,
      hotel: stay?.name ?? null,
      roomType: stay?.roomType ?? null,
      mealPlan,
      meals,
      activities: scrubList(src?.activities ?? [], sup),
      transferNote: scrubList(src?.transfers ?? [], sup).join(" · ") || null,
    };
  });

  const policies = draft.review.showPolicies
    ? {
        cancellation: scrubList(draft.cancellationPolicy, sup),
        // The supplier's payment terms are between the supplier and the agency
        // (they go to internal notes); the agency's own terms follow below.
        payment: [],
        notes: scrubList(draft.importantNotes, sup),
      }
    : null;

  const listed = scrubList(draft.inclusions, sup);
  const addedInclusions = quoteInclusions(draft, names, dayCount, days, listed);
  const itinerary: ItineraryContent = {
    summary: "",
    days,
    inclusions: [...listed, ...addedInclusions],
    exclusions: scrubList(draft.exclusions, sup),
    policies: policies && (policies.cancellation.length || policies.payment.length || policies.notes.length) ? policies : null,
    party: normalizeParty(draft.travellers),
  };

  // --- priced options ---
  const fx = draft.review.fxRates;
  const lineFor = (l: ImportPriceLine, idx: number): PricingItem | null => {
    if (l.amount === null) {
      blockers.push(`Add a price for "${l.label}", or remove the line.`);
      return null;
    }
    const foreign = l.currency !== "INR";
    if (foreign && !fx[l.currency]) {
      blockers.push(`Add the INR exchange rate for ${l.currency} ("${l.label}").`);
      return null;
    }
    const units = unitsFor(l, travellers);
    return {
      id: `imp-${idx}`,
      category: l.category,
      label: scrubCustomerText(l.label, sup) || l.category,
      cost: itemCostFromSource({ sourceAmount: l.amount, units, currency: l.currency, fxRate: foreign ? fx[l.currency] : null }),
      markupPct: l.markupPct,
      currency: l.currency,
      fxRate: foreign ? fx[l.currency] : null,
      sourceAmount: l.amount,
      units,
      basis: l.basis,
    };
  };

  // Options the agent didn't offer are left out entirely (their lines too).
  const groups = supplierOptions.length ? names : [null];
  const options: PlannedOption[] = groups.map((opt) => {
    const items: PricingItem[] = [];
    draft.pricing.lines.forEach((l, idx) => {
      if (l.option !== null && l.option !== opt) return;
      const item = lineFor(l, idx);
      if (item) items.push(item);
    });
    // Supplier taxes charged on top ("GST 5% extra"): added as a cost line.
    const subtotal = items.reduce((s, i) => s + i.cost, 0);
    draft.pricing.taxes.forEach((t, ti) => {
      if (t.included) return;
      const foreign = t.currency !== "INR";
      const cost =
        t.amount !== null
          ? itemCostFromSource({ sourceAmount: t.amount, currency: t.currency, fxRate: foreign ? fx[t.currency] : null })
          : t.ratePct !== null
            ? Math.round(subtotal * (t.ratePct / 100))
            : null;
      if (cost === null) return; // "as applicable" with no rate: flagged in review, never guessed
      // Worded as part of the service cost (it's the agency's cost, not the
      // agency's own GST, which the invoice works out separately). It takes
      // the quote's markup and sits in the option's main category: a tax line
      // passed through at cost would let the customer work back to the
      // supplier's net rate (tax ÷ rate).
      items.push({ id: `tax-${ti}`, category: mainCategory(items), label: `${SUPPLIER_TAX_LABEL} (${scrubCustomerText(t.label, sup) || "as quoted"})`, cost, markupPct: null, basis: "TOTAL" });
    });

    let overrides: OptionOverrides | null = null;
    if (opt !== null) {
      const stays = nightlyStays(draft.hotels, opt, dayCount);
      const dayOverrides: NonNullable<OptionOverrides["days"]> = {};
      stays.forEach((h, i) => {
        if (h) dayOverrides[String(i)] = { hotel: h.name, roomType: h.roomType, mealPlan: normalizeMealPlan(h.mealPlan) };
      });
      const categories = [...new Set(draft.hotels.filter((h) => h.option === opt).map((h) => h.category).filter(Boolean))];
      const flights = draft.flights.filter((f) => f.option === opt);
      overrides = {
        days: dayOverrides,
        highlights: categories.length ? [`${categories.join(" / ")} hotels`] : undefined,
        flightNote: flights.length ? flights.map((f) => [f.airline, f.flightNumber, f.from && f.to ? `${f.from}–${f.to}` : null].filter(Boolean).join(" ")).join(" · ") : undefined,
      };
    }
    return {
      name: opt === null ? null : display.get(opt) ?? opt,
      items,
      overrides,
      markupPct: draft.review.markupPct,
      markupFixed: draft.review.markupFixed,
      roundTo: draft.review.roundTo,
    };
  });

  // --- operator-only notes ---
  const contact = [sup.contactPerson, sup.phone, sup.email].filter(Boolean).join(", ");
  const internalNotes = [
    `Imported from ${sup.name ?? "a supplier"} quote${sup.reference ? ` ${sup.reference}` : ""}.`,
    contact ? `Supplier contact: ${contact}.` : null,
    draft.pricing.validUntil ? `Supplier rates valid until ${draft.pricing.validUntil}.` : null,
    draft.paymentTerms.length ? `Supplier payment terms: ${draft.paymentTerms.join(" ")}` : null,
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 2000);

  // --- leak check over everything the customer will see ---
  const costs = draft.pricing.lines.flatMap((l) => [l.amount ?? 0, ...options.flatMap((o) => o.items.map((i) => i.cost))]);
  const leaks = findLeaks(
    [
      ...days.flatMap((d, i) => [
        { where: `Day ${i + 1} title`, text: d.title },
        { where: `Day ${i + 1}`, text: d.summary },
        { where: `Day ${i + 1} transfers`, text: d.transferNote },
        ...(d.activities ?? []).map((a) => ({ where: `Day ${i + 1} activities`, text: a })),
      ]),
      ...(itinerary.inclusions ?? []).map((t) => ({ where: "Inclusions", text: t })),
      ...(itinerary.exclusions ?? []).map((t) => ({ where: "Exclusions", text: t })),
      ...(policies ? [...policies.cancellation, ...policies.payment, ...policies.notes].map((t) => ({ where: "Terms", text: t })) : []),
      ...options.flatMap((o) => o.items.map((i) => ({ where: "Invoice line", text: i.label }))),
    ],
    sup,
    costs
  );

  return {
    trip: {
      destination: destination ?? "",
      days: dayCount,
      travelers: travellers ?? 1,
      startDate: draft.trip.startDate,
      notes: null,
      travelType: "Leisure",
    },
    itinerary,
    options,
    internalNotes,
    blockers: [...new Set(blockers)],
    leaks,
    checks,
    addedInclusions,
  };
}
