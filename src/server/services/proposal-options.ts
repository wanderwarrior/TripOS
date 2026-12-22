// Customer-safe view of a quote and its package options. Selling prices only:
// cost, markup, profit, supplier names and internal notes never leave here.

import "server-only";
import type { Quote, QuoteItem } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ItineraryContent } from "@/lib/ai";
import { applyOverrides, buildCustomerOption, isOfferable, normalizeOverrides, type CustomerOption } from "@/lib/package-options";
import { pricingStateOf } from "@/lib/quote-pricing";
import { buildProposalPricing, type ProposalPricing } from "@/types";
import { isOverseasDestination } from "@/lib/destination-region";
import { proposalTaxes, type ProposalTaxContext, type TaxBasis, type TaxScheme } from "@/lib/proposal-taxes";

type QuoteWithItems = Quote & { items: QuoteItem[] };

/** What decides the taxes on a proposal: the agency's GST setup and where the trip goes. */
export function proposalTaxContext(
  settings: { gstin?: string | null; defaultTaxScheme?: TaxScheme | null; defaultTaxableBasis?: TaxBasis | null } | null | undefined,
  destination: string | null | undefined,
): ProposalTaxContext {
  return {
    gstin: settings?.gstin ?? null,
    scheme: settings?.defaultTaxScheme ?? null,
    basis: settings?.defaultTaxableBasis ?? null,
    overseas: isOverseasDestination(destination),
  };
}

export function customerPricing(
  quote: QuoteWithItems | null | undefined,
  travelers: number,
  tax?: ProposalTaxContext,
): ProposalPricing | null {
  if (!quote || !quote.items.length) return null;
  const pricing = buildProposalPricing({ ...pricingStateOf(quote), travelers });
  if (!tax) return pricing;
  // A flights-only quote isn't a tour package (no TCS).
  const packageLike = quote.items.some((i) => i.category !== "Flights");
  return { ...pricing, taxes: proposalTaxes(pricing.total, { ...tax, packageLike }) };
}

/** The itinerary as this quote's option sees it (its hotels, meals, inclusions). */
export function itineraryFor(quote: Pick<Quote, "optionOverrides"> | null | undefined, itinerary: ItineraryContent | null): ItineraryContent | null {
  if (!quote?.optionOverrides) return itinerary;
  return applyOverrides(itinerary, normalizeOverrides(quote.optionOverrides));
}

export type OptionGroupView = {
  options: CustomerOption[];
  /** The option whose day-by-day is shown. */
  selectedId: string;
  acceptedId: string | null;
};

/**
 * All offerable options in the quote's group, in the agent's order.
 * Null for a single-option proposal (renders exactly as before).
 */
export async function loadOptionGroup(
  quote: Pick<Quote, "id" | "groupId" | "tripId">,
  itinerary: ItineraryContent | null,
  travelers: number,
  wanted?: string | null,
  tax?: ProposalTaxContext,
): Promise<OptionGroupView | null> {
  if (!quote.groupId) return null;
  const members = await prisma.quote.findMany({
    where: { groupId: quote.groupId, tripId: quote.tripId },
    orderBy: [{ optionPosition: "asc" }, { version: "asc" }],
    include: { items: { orderBy: { position: "asc" } } },
  });
  const accepted = members.find((m) => m.status === "ACCEPTED") ?? null;
  // Once one is accepted, the customer sees just their choice.
  const shown = accepted ? [accepted] : members.filter((m) => isOfferable(m.status));
  if (shown.length < 2 && !accepted) return null;
  const options = shown.map((m) =>
    buildCustomerOption({
      id: m.id,
      name: m.optionName,
      position: m.optionPosition,
      badge: m.optionBadge,
      status: m.status,
      pricing: customerPricing(m, travelers, tax),
      itinerary,
      overrides: m.optionOverrides,
    }),
  );
  const selectedId =
    accepted?.id ??
    (wanted && options.some((o) => o.id === wanted) ? wanted : null) ??
    options.find((o) => o.badge === "RECOMMENDED")?.id ??
    options[0].id;
  return { options, selectedId, acceptedId: accepted?.id ?? null };
}

export async function quoteWithItems(id: string) {
  return prisma.quote.findUnique({ where: { id }, include: { items: { orderBy: { position: "asc" } } } });
}
