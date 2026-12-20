// Everything the customer-facing proposal needs for one trip, in the shape
// the renderers take. Shared by the in-app preview and the design picker so
// both show exactly what the client will see.

import "server-only";
import { prisma } from "@/lib/prisma";
import type { ItineraryContent } from "@/lib/ai";
import { buildProposalPricing, type LineItemCategory } from "@/types";
import {
  PROPOSAL_SETTINGS_SELECT,
  buildProposalAgency,
  buildProposalBranding,
  tripStyleTheme,
} from "@/lib/proposal-branding";
import { resolveTemplate } from "@/lib/templates";

export async function loadProposalData(tripId: string, agencyId: string) {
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

  const itinerary = (trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  const accepted = trip.quotes.find((q) => q.status === "ACCEPTED");
  const nonRejected = trip.quotes.find((q) => q.status !== "REJECTED");
  const quote = accepted ?? nonRejected ?? trip.quotes[0] ?? null;

  // Customer-safe pricing — selling amounts only, never cost or markup.
  const pricing =
    quote && quote.items.length > 0
      ? buildProposalPricing({
          items: quote.items.map((it) => ({
            id: it.id,
            category: it.category as LineItemCategory,
            label: it.label,
            cost: it.cost,
          })),
          markupPct: quote.markupPct,
          discountPct: quote.discountPct,
          travelers: trip.travelers,
        })
      : null;

  const settings = trip.agency.settings;
  const preparedAt = (quote?.updatedAt ?? trip.updatedAt).toISOString();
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
      agency: buildProposalAgency(settings, trip.agency.name),
      branding: buildProposalBranding(settings, trip.proposalStyle),
      recipientName: trip.contact?.name ?? null,
      meta: { version: quote?.version, preparedAt, validityDays: 14 },
    },
  };
}
