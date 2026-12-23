// Reviewed supplier quote → the agency's own proposal: trip fields, the
// shared day-by-day itinerary, and one priced option per supplier option.
// Pure (no database), so it's unit-tested and previewed before anything is
// written. Customer-facing text is scrubbed of supplier identity; supplier
// details go to operator-only internal notes.

import { inferMealsFromPlan, type ItineraryContent, type ItineraryDay } from "@/lib/ai";
import { itemCostFromSource, type PricingItem } from "@/types";
import { MAX_OPTIONS, type OptionOverrides } from "@/lib/package-options";
import { normalizeMealPlan } from "@/lib/meal-plans";
import { optionNames, payingTravellers, unitsFor, type ImportDraft, type ImportHotel, type ImportPriceLine } from "./model";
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
  };
  itinerary: ItineraryContent;
  options: PlannedOption[];
  /** Operator-only: who supplied it, their reference and terms. */
  internalNotes: string;
  /** Problems that stop a proposal being made (fix them in the review). */
  blockers: string[];
  /** Supplier-only things still found in customer-facing text. */
  leaks: Leak[];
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

  // --- shared itinerary (customer-facing, scrubbed) ---
  const days: ItineraryDay[] = Array.from({ length: dayCount }, (_, i) => {
    const src = draft.days.find((d) => d.day === i + 1) ?? null;
    const stay = baseStays[i];
    const title = scrubCustomerText(src?.title, sup) || (i === 0 ? "Arrival" : i === dayCount - 1 ? "Departure" : `Day ${i + 1}`);
    const mealPlan = normalizeMealPlan(stay?.mealPlan);
    // The day's own meals when the quote states them (no breakfast on arrival
    // day, no dinner on departure day); otherwise what the stay's plan includes.
    const stated = mealsFromDay(src?.meals ?? null);
    const meals = Object.keys(stated).length ? stated : inferMealsFromPlan(mealPlan);
    return {
      title: `Day ${i + 1}: ${title}`,
      summary: scrubCustomerText(src?.description, sup),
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

  const itinerary: ItineraryContent = {
    summary: "",
    days,
    inclusions: scrubList(draft.inclusions, sup),
    exclusions: scrubList(draft.exclusions, sup),
    policies: policies && (policies.cancellation.length || policies.payment.length || policies.notes.length) ? policies : null,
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
    },
    itinerary,
    options,
    internalNotes,
    blockers: [...new Set(blockers)],
    leaks,
  };
}
