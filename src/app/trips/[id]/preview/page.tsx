import Link from "next/link";
import { checkDelivery } from "@/server/services/subscription";
import { redirect, notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PreviewRenderer } from "@/components/preview-renderer";
import { PreviewActions } from "@/components/preview-actions";
import { requireAgency } from "@/lib/session";
import { trackMilestone } from "@/server/services/growth";
import { getGoogleConnection, hasScope } from "@/lib/google/connection";
import { loadProposalData } from "@/server/services/proposal-data";
import { TripDesignControl } from "@/components/proposals/trip-design-control";
import { OptionComparison } from "@/components/proposals/option-comparison";
import { isOfferable } from "@/lib/package-options";
import { proposalChecks } from "@/lib/proposal-checks";
import { pricingStateOf } from "@/lib/quote-pricing";
import { hasYoungTravellers, partyFor } from "@/lib/travel-party";
import { supplierRatesEnd } from "@/server/services/proposal-validity";
import { computePricing } from "@/types";

export const dynamic = "force-dynamic";

export default async function PreviewPage(
  props: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ option?: string }>;
  }
) {
  const params = await props.params;
  const { option } = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  // A locked agency (trial over, no plan) cannot deliver proposals; a free
  // preview may open its free trip's proposal, and sees the teaser otherwise.
  const access = await checkDelivery(agencyId, { tripId: params.id });
  if (!access.ok) redirect(access.preview ? `/trips/${params.id}` : "/settings/billing");
  const loaded = await loadProposalData(params.id, agencyId, { option });
  if (!loaded) notFound();
  const { trip, quote, data, template } = loaded;
  await trackMilestone("proposal_previewed", agencyId, user.id);
  const canEdit = user.activeAgencyRole !== "VIEWER";

  // Google capabilities — drive the optional "Save to Drive" / "Email via
  // Gmail" actions. Null/false when the agency hasn't connected Google.
  const google = await getGoogleConnection(agencyId);
  const canSaveToDrive =
    !!google && google.saveToDrive && hasScope(google.scope, "drive.file");
  const canEmailViaGmail =
    !!google && google.sendFromGmail && hasScope(google.scope, "gmail.send");

  const pricing = data.pricing;
  const proposalAgency = data.agency;
  const group = data.options;
  // With options, the message quotes the lowest per-person price; none when
  // children travel (their prices differ, so a per-head figure would mislead).
  const party = partyFor(data.itinerary, trip.travelers);
  const perHead = !hasYoungTravellers(party);
  const fromPerPerson = group
    ? Math.min(...group.options.map((o) => o.pricing?.perPerson ?? Infinity))
    : null;

  // Before you send: prices, margin, look-alike options, inclusions, the
  // supplier's dates and team notes (agent-only; never on the proposal).
  const offered = quote
    ? quote.groupId
      ? trip.quotes.filter((q) => q.groupId === quote.groupId && isOfferable(q.status)).sort((a, b) => a.optionPosition - b.optionPosition)
      : [quote]
    : [];
  const checks = quote
    ? proposalChecks({
        quotes: offered.map((q) => {
          const s = computePricing(pricingStateOf(q));
          return { name: q.optionName, items: q.items.map((i) => ({ label: i.label, cost: i.cost })), totalCost: s.totalCost, sellingPrice: s.sellingPrice };
        }),
        options: group?.options ?? null,
        itinerary: data.itinerary,
        supplierRatesEnd: await supplierRatesEnd(quote.sourceImportId, agencyId),
      })
    : undefined;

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
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
          {data.itinerary && (
            <TripDesignControl tripId={trip.id} data={data} value={template} canEdit={canEdit} onPreviewPage />
          )}
          <PreviewActions
            tripId={trip.id}
            quoteId={quote?.id ?? null}
            quoteStatus={quote?.status ?? null}
            recipientPhone={trip.contact?.phone ?? null}
            recipientName={trip.contact?.name ?? null}
            recipientEmail={trip.contact?.email ?? null}
            canSaveToDrive={canSaveToDrive}
            canEmailViaGmail={canEmailViaGmail}
            destination={trip.destination}
            agencyName={proposalAgency.name}
            total={pricing?.total ?? null}
            perPerson={!perHead ? null : fromPerPerson !== null && Number.isFinite(fromPerPerson) ? fromPerPerson : pricing?.perPerson ?? null}
            checks={checks}
            optionCount={group?.options.length ?? 0}
            version={quote?.version ?? null}
            validityDays={14}
            validUntil={data.meta.validUntil}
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

      <main className="mx-auto max-w-5xl py-8 md:py-12 px-4 md:px-6 space-y-8">
        {!quote && canEdit ? (
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--gold-line)] bg-gold-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <p className="text-sm text-ink">
              <span className="font-medium">No price yet.</span> Add your hotel and transfer costs and a markup, press
              Save, and the link, PDF and WhatsApp buttons appear here.
            </p>
            <Link
              href={`/trips/${trip.id}#quote-editor`}
              className="tc-btn tc-btn-primary tc-btn-sm shrink-0 self-start sm:self-auto"
            >
              Add your price
            </Link>
          </div>
        ) : null}
        {group ? (
          <div className="print:hidden">
            <OptionComparison
              options={group.options}
              selectedId={quote?.id ?? group.selectedId}
              acceptedId={group.acceptedId}
              travelers={data.trip.travelers}
              party={party}
              hrefFor={(id) => `/trips/${trip.id}/preview?option=${encodeURIComponent(id)}`}
            />
          </div>
        ) : null}
        <div className="overflow-hidden rounded-xl border border-line shadow-lift print:border-0 print:shadow-none print:rounded-none">
          <PreviewRenderer
            template={template}
            trip={data.trip}
            itinerary={data.itinerary}
            pricing={data.pricing}
            segments={data.segments}
            agency={data.agency}
            branding={data.branding}
            recipientName={data.recipientName}
            meta={data.meta}
          />
        </div>
      </main>
    </div>
  );
}
