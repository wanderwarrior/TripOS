// Everything the customer-facing proposal needs for one trip, in the shape
// the renderers take. Shared by the in-app preview and the design picker so
// both show exactly what the client will see.

import "server-only";
import { prisma } from "@/lib/prisma";
import type { ItineraryContent } from "@/lib/ai";
import { composeTerms } from "@/lib/proposal-terms";
import { customerPricing, itineraryFor, loadOptionGroup, proposalTaxContext } from "@/server/services/proposal-options";
import {
  PROPOSAL_SETTINGS_SELECT,
  buildProposalAgency,
  buildProposalBranding,
  tripStyleTheme,
} from "@/lib/proposal-branding";
import { resolveTemplate } from "@/lib/templates";
import { proposalValidUntil } from "@/lib/proposal-validity";
import { supplierRatesEnd } from "@/server/services/proposal-validity";

export async function loadProposalData(
  tripId: string,
  agencyId: string,
  opts: {
    /** Package options: which option's day-by-day to show. */
    option?: string | null;
    /** False for the editor (studio): keep the shared itinerary untouched. */
    applyOption?: boolean;
  } = {},
) {
  const trip = await prisma.trip.findFirst({
    // Tenant-scoped: a trip id from another agency resolves to null.
    where: { id: tripId, agencyId },
    include: {
      itineraries: { orderBy: { version: "desc" }, take: 1 },
      quotes: {
        orderBy: { version: "desc" },
        include: { items: { orderBy: { position: "asc" } } },
      },
      travelSegments: { orderBy: [{ dayNumber: "asc" }, { departureTime: "asc" }] },
      contact: { select: { id: true, name: true, phone: true, email: true } },
      agency: { select: { name: true, settings: { select: PROPOSAL_SETTINGS_SELECT } } },
    },
  });
  if (!trip) return null;

  const shared = (trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  const accepted = trip.quotes.find((q) => q.status === "ACCEPTED");
  const nonRejected = trip.quotes.find((q) => q.status !== "REJECTED");
  let quote = accepted ?? nonRejected ?? trip.quotes[0] ?? null;

  // Package options: the group the proposal quote belongs to, with the
  // requested (or recommended) option's day-by-day.
  const tax = proposalTaxContext(trip.agency.settings, trip.destination);
  const options = quote ? await loadOptionGroup(quote, shared, trip.travelers, opts.option, tax) : null;
  if (options && quote && options.selectedId !== quote.id) {
    quote = trip.quotes.find((q) => q.id === options.selectedId) ?? quote;
  }
  const itinerary = opts.applyOption === false ? shared : itineraryFor(quote, shared);

  // Customer-safe pricing — selling amounts only, never cost or markup.
  const pricing = customerPricing(quote, trip.travelers, tax);

  const settings = trip.agency.settings;
  const agency = buildProposalAgency(settings, trip.agency.name);
  const branding = buildProposalBranding(settings, trip.proposalStyle);
  // Trip policies (e.g. the supplier's cancellation rules) lead the terms.
  const terms = composeTerms(itinerary, branding.showTerms ? agency.terms : null);
  const preparedAt = (quote?.updatedAt ?? trip.updatedAt).toISOString();
  // Never past the supplier's own rates when the quote came from an import.
  const validUntil = proposalValidUntil(preparedAt, await supplierRatesEnd(quote?.sourceImportId, agencyId));
  return {
    trip,
    quote,
    template: resolveTemplate(itinerary?.template, tripStyleTheme(trip.proposalStyle) ?? settings?.proposalTheme),
    data: {
      trip: {
        destination: trip.destination,
        days: trip.days,
        travelers: trip.travelers,
        startDate: trip.startDate,
        travelType: trip.travelType,
      },
      itinerary,
      pricing,
      segments: trip.travelSegments,
      agency: { ...agency, terms },
      branding: { ...branding, showTerms: !!terms },
      options,
      recipientName: trip.contact?.name ?? null,
      meta: { version: quote?.version, preparedAt, validityDays: 14, validUntil },
    },
  };
}
