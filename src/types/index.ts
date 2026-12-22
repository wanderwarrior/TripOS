import type { ProposalTaxes } from "@/lib/proposal-taxes";

/** "Package" is a supplier's all-in land price (stays, transfers and tours together). */
export type LineItemCategory = "Hotel" | "Transport" | "Activities" | "Flights" | "Package" | "Other";

export type PricingItem = {
  id: string;
  category: LineItemCategory;
  label: string;
  /** Total cost in INR for this line. */
  cost: number;
  /** Item-wise markup (percent). Null/undefined = the quote's markupPct. */
  markupPct?: number | null;
  /** Provenance when the supplier priced it another way (see itemCostFromSource). */
  currency?: string | null;
  fxRate?: number | null;
  sourceAmount?: number | null;
  units?: number | null;
  basis?: string | null;
};

export type PricingState = {
  items: PricingItem[];
  markupPct: number;
  discountPct?: number;
  /** Flat INR markup added on top of the percentage markup. */
  markupFixed?: number;
  /** Round the selling price UP to a multiple of this (0 = exact). */
  roundTo?: number;
};

export type PricingSummary = {
  totalCost: number;
  /** Percentage + item-wise + fixed markup (before discount and rounding). */
  markupAmount: number;
  discountAmount: number;
  /** Added by rounding the selling price up (0 when roundTo is 0). */
  roundingAmount: number;
  sellingPrice: number;
  profit: number;
};

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** The markup percent that applies to one item. */
export function itemMarkupPct(item: Pick<PricingItem, "markupPct">, quoteMarkupPct: number): number {
  return item.markupPct === null || item.markupPct === undefined || !Number.isFinite(Number(item.markupPct))
    ? num(quoteMarkupPct)
    : num(item.markupPct);
}

/**
 * INR cost of a line priced in a supplier's terms: amount (in `currency`)
 * x units (travellers, rooms, nights...) x fxRate (INR per unit of
 * currency). INR lines need no rate. Rounded to the rupee.
 */
export function itemCostFromSource(src: {
  sourceAmount: number;
  units?: number | null;
  currency?: string | null;
  fxRate?: number | null;
}): number {
  const units = src.units && src.units > 0 ? src.units : 1;
  const inr = !src.currency || src.currency.toUpperCase() === "INR";
  const rate = inr ? 1 : num(src.fxRate);
  return Math.round(num(src.sourceAmount) * units * rate);
}

export function computePricing(state: PricingState): PricingSummary {
  const totalCost = state.items.reduce((sum, i) => sum + num(i.cost), 0);
  const markupPct = num(state.markupPct);
  const discountPct = num(state.discountPct);
  // One rounding step over the whole quote. With no item overrides this is
  // exactly the old round(totalCost x markup%), so existing quotes price
  // identically.
  const pctMarkup = Math.round(
    state.items.reduce((sum, i) => sum + num(i.cost) * (itemMarkupPct(i, markupPct) / 100), 0)
  );
  const markupAmount = pctMarkup + Math.round(Math.max(0, num(state.markupFixed)));
  const gross = totalCost + markupAmount;
  const discountAmount = Math.round(gross * (discountPct / 100));
  const exact = gross - discountAmount;
  const step = Math.max(0, Math.round(num(state.roundTo)));
  const sellingPrice = step > 0 && exact > 0 ? Math.ceil(exact / step) * step : exact;
  const roundingAmount = sellingPrice - exact;
  const profit = sellingPrice - totalCost;
  return { totalCost, markupAmount, discountAmount, roundingAmount, sellingPrice, profit };
}

// === Customer-facing pricing ===
//
// A proposal must NEVER expose the agency's cost, markup or profit. This
// builder distributes the final selling price pro-rata across each line
// item's cost and groups by category — so the customer sees clean,
// all-in selling amounts per category that sum exactly to the total, with
// the markup mathematically invisible.

export type ProposalCategoryLine = {
  category: LineItemCategory;
  /** Customer-friendly category name. */
  label: string;
  amount: number;
};

export type ProposalPricing = {
  categories: ProposalCategoryLine[];
  total: number;
  perPerson: number;
  travelers: number;
  /** GST and TCS the client will pay on top (see lib/proposal-taxes). */
  taxes?: ProposalTaxes | null;
};

const CATEGORY_DISPLAY: Record<LineItemCategory, string> = {
  Hotel: "Accommodation",
  Transport: "Transfers & transport",
  Activities: "Experiences & activities",
  Flights: "Flights",
  Package: "Land package",
  Other: "Other services",
};

const CATEGORY_ORDER: LineItemCategory[] = [
  "Flights",
  "Package",
  "Hotel",
  "Transport",
  "Activities",
  "Other",
];

/**
 * Each item's weight when the selling price is shared out across lines:
 * its cost grossed up by the markup that applies to it. With one markup
 * for every line this is proportional to cost (the original behaviour).
 */
export function sellingWeights(items: PricingItem[], markupPct: number): number[] {
  return items.map((it) => Math.max(0, num(it.cost)) * (1 + itemMarkupPct(it, markupPct) / 100));
}

export function buildProposalPricing(
  state: PricingState & { travelers: number }
): ProposalPricing {
  const { sellingPrice } = computePricing(state);
  const travelers = Math.max(1, Math.round(Number(state.travelers) || 1));

  // Pro-rata: each item's share of the selling price follows its grossed-up
  // cost, so a line with a bigger item-wise markup carries more of the price.
  const weights = sellingWeights(state.items, num(state.markupPct));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const byCat = new Map<LineItemCategory, number>();
  state.items.forEach((it, i) => {
    const share = totalWeight > 0 ? (weights[i] / totalWeight) * sellingPrice : 0;
    byCat.set(it.category, (byCat.get(it.category) ?? 0) + share);
  });

  const categories: ProposalCategoryLine[] = CATEGORY_ORDER.filter((c) =>
    byCat.has(c)
  ).map((category) => ({
    category,
    label: CATEGORY_DISPLAY[category],
    amount: Math.round(byCat.get(category) ?? 0),
  }));

  // Absorb any rounding residual into the largest category so the lines
  // sum *exactly* to the selling price — no "₹1 off" on a proposal.
  const summed = categories.reduce((s, c) => s + c.amount, 0);
  const residual = sellingPrice - summed;
  if (residual !== 0 && categories.length > 0) {
    const largest = categories.reduce((a, b) =>
      b.amount > a.amount ? b : a
    );
    largest.amount += residual;
  }

  return {
    categories,
    total: sellingPrice,
    perPerson: Math.round(sellingPrice / travelers),
    travelers,
  };
}
