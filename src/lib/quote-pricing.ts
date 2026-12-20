// One way to turn a stored quote into pricing input, so the builder, the
// customer views, PDFs, invoices and acceptance all price a quote the same.

import type { PricingItem, PricingState } from "@/types";

type StoredItem = {
  id?: string;
  category: string;
  label: string;
  cost: number;
  markupPct?: number | null;
  currency?: string | null;
  fxRate?: number | null;
  sourceAmount?: number | null;
  units?: number | null;
  basis?: string | null;
};

type StoredQuote = {
  markupPct: number;
  discountPct: number;
  markupFixed?: number | null;
  roundTo?: number | null;
  items: StoredItem[];
};

export function pricingItemOf(it: StoredItem, i = 0): PricingItem {
  return {
    id: it.id ?? `item-${i}`,
    category: it.category as PricingItem["category"],
    label: it.label,
    cost: it.cost,
    markupPct: it.markupPct ?? null,
    currency: it.currency ?? null,
    fxRate: it.fxRate ?? null,
    sourceAmount: it.sourceAmount ?? null,
    units: it.units ?? null,
    basis: it.basis ?? null,
  };
}

export function pricingStateOf(q: StoredQuote): PricingState {
  return {
    items: q.items.map(pricingItemOf),
    markupPct: q.markupPct,
    discountPct: q.discountPct,
    markupFixed: q.markupFixed ?? 0,
    roundTo: q.roundTo ?? 0,
  };
}
