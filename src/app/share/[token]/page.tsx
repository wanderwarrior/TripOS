import type { Metadata } from "next";
import Image from "next/image";
import { resolveTemplate } from "@/lib/templates";
import { clientLinkMetadata, proposalLinkDescription } from "@/lib/client-link-metadata";
import { destinationPhoto } from "@/lib/destination-photos";
import { notFound } from "next/navigation";
import { Compass, Download } from "lucide-react";
import { PreviewRenderer } from "@/components/preview-renderer";
import { AcceptQuoteButton } from "@/components/quotes/accept-quote-button";
import { StickyAcceptBar } from "@/components/quotes/sticky-accept-bar";
import { prisma } from "@/lib/prisma";
import type { ItineraryContent } from "@/lib/ai";
import { formatINR } from "@/lib/utils";
import { composeTerms } from "@/lib/proposal-terms";
import { OptionComparison } from "@/components/proposals/option-comparison";
import { customerPricing, itineraryFor, loadOptionGroup, proposalTaxContext, quoteWithItems } from "@/server/services/proposal-options";
import { quoteValidUntil } from "@/server/services/proposal-validity";
import { partyFor } from "@/lib/travel-party";
import {
  PROPOSAL_SETTINGS_SELECT,
  buildProposalAgency,
  buildProposalBranding,
  tripStyleTheme,
} from "@/lib/proposal-branding";

export const dynamic = "force-dynamic";

// The client's link preview (WhatsApp, Gmail) shows the agency and the trip,
// not tripOS's own marketing title and image.
export async function generateMetadata(props: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await props.params;
  const q = await prisma.quote.findUnique({
    where: { shareToken: token },
    select: {
      trip: {
        select: {
          destination: true,
          days: true,
          travelers: true,
          itineraries: { orderBy: { version: "desc" }, take: 1, select: { content: true } },
          agency: { select: { name: true, settings: { select: PROPOSAL_SETTINGS_SELECT } } },
        },
      },
    },
  });
  if (!q) return { title: { absolute: "Travel proposal" }, robots: { index: false, follow: false } };
  const { trip } = q;
  const agencyName = buildProposalAgency(trip.agency.settings, trip.agency.name).name;
  const content = (trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  return clientLinkMetadata({
    title: `${trip.destination} trip proposal · ${agencyName}`,
    description: proposalLinkDescription({ destination: trip.destination, days: trip.days, travelers: trip.travelers, agencyName }),
    siteName: agencyName,
    // The trip's cover, else a library photo of the place, else the agency's logo.
    image: content?.coverImageUrl || destinationPhoto(trip.destination, "lg") || trip.agency.settings?.logoUrl,
  });
}

export default async function PublicQuotePage(
  props: {
    params: Promise<{ token: string }>;
    searchParams: Promise<{ option?: string }>;
  }
) {
  const params = await props.params;
  const { option: wantedOption } = await props.searchParams;
  const linked = await prisma.quote.findUnique({
    where: { shareToken: params.token },
    include: {
      items: { orderBy: { position: "asc" } },
      trip: {
        include: {
          // Latest itinerary version, not v1 — operators iterate.
          itineraries: { orderBy: { version: "desc" }, take: 1 },
          travelSegments: {
            orderBy: [{ dayNumber: "asc" }, { departureTime: "asc" }],
          },
          agency: {
            select: {
              name: true,
              settings: { select: PROPOSAL_SETTINGS_SELECT },
            },
          },
        },
      },
    },
  });
  if (!linked) notFound();

  const shared = (linked.trip.itineraries[0]?.content ?? null) as
    | ItineraryContent
    | null;
  const travelers = linked.trip.travelers;

  // Package options: the link opens the group; the customer picks one.
  const tax = proposalTaxContext(linked.trip.agency.settings, linked.trip.destination);
  const group = await loadOptionGroup(linked, shared, travelers, wantedOption, tax);
  const quote =
    group && group.selectedId !== linked.id
      ? (await quoteWithItems(group.selectedId)) ?? linked
      : linked;
  const selectedOption = group?.options.find((o) => o.id === quote.id) ?? null;
  const itinerary = itineraryFor(quote, shared);

  const settings = linked.trip.agency.settings;
  // Before Settings → Agency is saved, the signup name stands in.
  const baseAgency = buildProposalAgency(settings, linked.trip.agency.name);
  const baseBranding = buildProposalBranding(settings, linked.trip.proposalStyle);
  const terms = composeTerms(itinerary, baseBranding.showTerms ? baseAgency.terms : null);
  const proposalAgency = { ...baseAgency, terms };
  const proposalBranding = { ...baseBranding, showTerms: !!terms };
  const template = resolveTemplate(itinerary?.template, tripStyleTheme(linked.trip.proposalStyle) ?? settings?.proposalTheme);
  const agencyName = proposalAgency.name;

  // Customer-safe pricing — selling amounts only, no cost / markup / profit
  // ever reaches the client.
  const pricing = customerPricing(quote, travelers, tax);

  const canAccept =
    quote.status === "DRAFT" ||
    quote.status === "SENT" ||
    quote.status === "ACCEPTED";
  const pdfHref = `/api/share/${params.token}/pdf${group ? `?option=${encodeURIComponent(quote.id)}` : ""}`;

  return (
    <div className="min-h-screen bg-ivory">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-ivory/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 md:h-16 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {settings?.logoUrl ? (
              // The agency's branding takes priority on customer-facing pages.
              <Image
                src={settings.logoUrl}
                alt={agencyName}
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-full object-cover border border-line"
                unoptimized
              />
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-ivory">
                <Compass className="h-4 w-4" />
              </span>
            )}
            <span className="truncate font-display text-base tracking-tight text-navy md:text-xl">
              {agencyName}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 md:gap-3">
            <span className="hidden text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:inline">
              {selectedOption ? selectedOption.name : "Travel proposal"}
            </span>
            <a
              href={pdfHref}
              target="_blank"
              rel="noopener"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-navy hover:border-navy/40 hover:shadow-soft transition-all"
            >
              <Download className="h-3 w-3" />
              <span className="hidden sm:inline">Download PDF</span>
              <span className="sm:hidden">PDF</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl py-8 md:py-12 px-4 md:px-6 space-y-10">
        {group ? (
          <div className="print:hidden">
            <OptionComparison
              options={group.options}
              selectedId={quote.id}
              acceptedId={group.acceptedId}
              travelers={travelers}
              party={partyFor(shared, travelers)}
              hrefFor={(id) => `/share/${params.token}?option=${encodeURIComponent(id)}`}
            />
          </div>
        ) : null}
        <div className="overflow-hidden rounded-xl border border-line shadow-lift print:border-0 print:shadow-none print:rounded-none">
          <PreviewRenderer
            template={template}
            trip={{
              destination: linked.trip.destination,
              days: linked.trip.days,
              travelers,
              startDate: linked.trip.startDate,
              travelType: linked.trip.travelType,
            }}
            itinerary={itinerary}
            pricing={pricing}
            segments={linked.trip.travelSegments}
            agency={proposalAgency}
            branding={proposalBranding}
            meta={{
              version: quote.version,
              preparedAt: quote.updatedAt.toISOString(),
              validityDays: 14,
              validUntil: await quoteValidUntil(quote, linked.trip.agencyId),
            }}
          />
        </div>

        {canAccept ? (
          <div id="accept" className="scroll-mt-20 print:hidden">
            <AcceptQuoteButton
              token={params.token}
              alreadyAccepted={quote.status === "ACCEPTED"}
              agencyName={agencyName}
              optionId={selectedOption ? quote.id : null}
              optionName={selectedOption?.name ?? null}
              total={selectedOption && pricing ? formatINR(pricing.total) : null}
            />
          </div>
        ) : null}

        {canAccept && quote.status !== "ACCEPTED" ? (
          <StickyAcceptBar
            targetId="accept"
            label={selectedOption ? `Choose ${selectedOption.name}` : "Accept this proposal"}
          />
        ) : null}

        <footer className="text-center text-[11px] uppercase tracking-[0.2em] text-muted-foreground pt-6 pb-20 md:pb-0 print:hidden">
          Crafted with tripOS · for {agencyName}
        </footer>
      </main>
    </div>
  );
}
