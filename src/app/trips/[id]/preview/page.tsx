import Link from "next/link";
import { getEffectivePlan } from "@/server/services/subscription";
import { redirect, notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PreviewRenderer } from "@/components/preview-renderer";
import { PreviewActions } from "@/components/preview-actions";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { getGoogleConnection, hasScope } from "@/lib/google/connection";
import type { ItineraryContent } from "@/lib/ai";
import { buildProposalPricing, type LineItemCategory } from "@/types";
import {
  PROPOSAL_SETTINGS_SELECT,
  buildProposalAgency,
  buildProposalBranding,
} from "@/lib/proposal-branding";

export const dynamic = "force-dynamic";

export default async function PreviewPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const { agencyId } = await requireAgency();
  if ((await getEffectivePlan(agencyId)).needsUpgrade) redirect("/settings/billing");
  const trip = await prisma.trip.findFirst({
    // Tenant-scoped: a trip id from another agency resolves to notFound().
    where: { id: params.id, agencyId },
    include: {
      // Latest itinerary version, not v1 — operators iterate.
      itineraries: { orderBy: { version: "desc" }, take: 1 },
      quotes: {
        orderBy: { version: "desc" },
        include: { items: { orderBy: { position: "asc" } } },
      },
      travelSegments: {
        orderBy: [{ dayNumber: "asc" }, { departureTime: "asc" }],
      },
      contact: { select: { id: true, name: true, phone: true, email: true } },
      agency: {
        select: {
          name: true,
          settings: { select: PROPOSAL_SETTINGS_SELECT },
        },
      },
    },
  });
  if (!trip) notFound();

  // Google capabilities — drive the optional "Save to Drive" / "Email via
  // Gmail" actions. Null/false when the agency hasn't connected Google.
  const google = await getGoogleConnection(agencyId);
  const canSaveToDrive =
    !!google && google.saveToDrive && hasScope(google.scope, "drive.file");
  const canEmailViaGmail =
    !!google && google.sendFromGmail && hasScope(google.scope, "gmail.send");

  const itinerary = (trip.itineraries[0]?.content ?? null) as
    | ItineraryContent
    | null;

  const accepted = trip.quotes.find((q) => q.status === "ACCEPTED");
  const nonRejected = trip.quotes.find((q) => q.status !== "REJECTED");
  const quote = accepted ?? nonRejected ?? trip.quotes[0] ?? null;

  // Customer-safe pricing — selling amounts only, no cost / markup / profit
  // ever reaches the proposal. Mirrors the public /share page exactly.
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
  const proposalAgency = buildProposalAgency(settings, trip.agency.name);
  const proposalBranding = buildProposalBranding(settings, trip.proposalStyle);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-[rgba(244,242,236,.85)] backdrop-blur-md print:hidden">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2 md:h-16 md:flex-nowrap md:py-0 md:px-6">
          <Link
            href={`/trips/${trip.id}`}
            className="inline-flex shrink-0 items-center gap-2 text-sm text-muted hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back to workspace</span>
            <span className="sm:hidden">Back</span>
          </Link>
          <div className="min-w-0 max-w-full overflow-x-auto">
          <PreviewActions
            tripId={trip.id}
            quoteId={quote?.id ?? null}
            recipientPhone={trip.contact?.phone ?? null}
            recipientName={trip.contact?.name ?? null}
            recipientEmail={trip.contact?.email ?? null}
            canSaveToDrive={canSaveToDrive}
            canEmailViaGmail={canEmailViaGmail}
            destination={trip.destination}
            agencyName={proposalAgency.name}
            total={pricing?.total ?? null}
            perPerson={pricing?.perPerson ?? null}
            version={quote?.version ?? null}
            validityDays={14}
            preparedAt={(quote?.updatedAt ?? trip.updatedAt).toISOString()}
            dateRange={
              trip.startDate
                ? `${new Date(trip.startDate).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })} – ${new Date(
                    new Date(trip.startDate).getTime() +
                      (trip.days - 1) * 86400000
                  ).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : null
            }
          />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl py-8 md:py-12 px-4 md:px-6">
        <div className="overflow-hidden rounded-xl border border-line shadow-lift print:border-0 print:shadow-none print:rounded-none">
          <PreviewRenderer
            trip={{
              destination: trip.destination,
              days: trip.days,
              travelers: trip.travelers,
              startDate: trip.startDate,
              travelType: trip.travelType,
            }}
            itinerary={itinerary}
            pricing={pricing}
            segments={trip.travelSegments}
            agency={proposalAgency}
            branding={proposalBranding}
            recipientName={trip.contact?.name ?? null}
            meta={{
              version: quote?.version,
              preparedAt: (quote?.updatedAt ?? trip.updatedAt).toISOString(),
              validityDays: 14,
            }}
          />
        </div>
      </main>
    </div>
  );
}
