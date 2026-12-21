// Freezes what the customer agreed to when a quote is accepted: the option,
// its price (total and per person), the line items, and the day-by-day with
// the option's hotels applied. Stored on the quote (operator-only); later
// edits to the trip don't change what was agreed.

import type { Prisma } from "@prisma/client";
import type { ItineraryContent } from "@/lib/ai";
import { applyOverrides, normalizeOverrides } from "@/lib/package-options";
import { pricingStateOf } from "@/lib/quote-pricing";
import { buildProposalPricing, computePricing } from "@/types";

export async function buildAcceptedSnapshot(tx: Prisma.TransactionClient, quoteId: string) {
  const quote = await tx.quote.findUniqueOrThrow({
    where: { id: quoteId },
    include: {
      items: { orderBy: { position: "asc" } },
      trip: { select: { travelers: true, itineraries: { where: { version: 1 }, select: { content: true }, take: 1 } } },
    },
  });
  const state = pricingStateOf(quote);
  const summary = computePricing(state);
  const travelers = quote.trip.travelers;
  const itinerary = (quote.trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  const view = applyOverrides(itinerary, normalizeOverrides(quote.optionOverrides));
  return {
    version: 1,
    at: new Date().toISOString(),
    quoteVersion: quote.version,
    optionName: quote.optionName,
    travelers,
    pricing: {
      ...summary,
      markupPct: quote.markupPct,
      markupFixed: quote.markupFixed,
      discountPct: quote.discountPct,
      roundTo: quote.roundTo,
      perPerson: Math.round(summary.sellingPrice / Math.max(1, travelers)),
    },
    customerPricing: buildProposalPricing({ ...state, travelers }),
    items: quote.items.map((it) => ({
      category: it.category,
      label: it.label,
      cost: it.cost,
      markupPct: it.markupPct,
      currency: it.currency,
      fxRate: it.fxRate,
      sourceAmount: it.sourceAmount,
      units: it.units,
      basis: it.basis,
    })),
    itinerary: view,
  };
}
