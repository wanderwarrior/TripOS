import { TripStyles } from "@/components/trip-styles";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Eye, MapPin, Users } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { getOrCreateSubscription, isPreview } from "@/server/services/subscription";
import { billingReady, trialEligible } from "@/server/services/agency-billing";
import { TrialPaywall } from "@/components/billing/trial-paywall";
import { PageShell } from "@/components/page-shell";
import { FirstTripCelebration } from "@/components/onboarding/first-trip-celebration";
import { QuoteBuilder, type QuoteData } from "@/components/quotes/quote-builder";
import { BookingPanel } from "@/components/bookings/booking-panel";
import { OperationsPanel } from "@/components/operations/operations-panel";
import { PlanEditorTabs } from "@/components/operations/plan-editor-tabs";
import { TripWorkflowStepper } from "@/components/operations/trip-workflow-stepper";
import { LinkLeadControl } from "@/components/crm/link-contact-control";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OneTimeHint } from "@/components/ui/one-time-hint";
import { WhatsappBadge } from "@/components/whatsapp/whatsapp-badge";
import { WhatsappComposer } from "@/components/whatsapp/whatsapp-composer";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { getTripWorkflow } from "@/server/services/trip-workflow";
import { isRazorpayConfiguredForAgency } from "@/server/services/integrations";
import type { ItineraryContent } from "@/lib/ai";
import type { LineItemCategory, PricingItem } from "@/types";
import { TRIP_STATUS_LABEL, TRIP_STATUS_TONE } from "@/lib/crm";

export const dynamic = "force-dynamic";

export default async function TripWorkspacePage(
  props: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ welcome?: string }>;
  }
) {
  const params = await props.params;
  const { welcome } = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  const canEdit = user.activeAgencyRole !== "VIEWER";
  const paymentsConfigured = await isRazorpayConfiguredForAgency(agencyId);
  const [trip, leadOptions] = await Promise.all([
    prisma.trip.findFirst({
    // Tenant-scoped: a trip id from another agency resolves to notFound().
    where: { id: params.id, agencyId, deletedAt: null },
    include: {
      contact: { select: { id: true, name: true, phone: true } },
      itineraries: {
        where: { version: 1 },
        take: 1,
      },
      quotes: {
        orderBy: { version: "asc" },
        include: { items: { orderBy: { position: "asc" } } },
      },
      bookings: {
        where: { status: { not: "CANCELLED" } },
        include: {
          quote: { select: { version: true } },
          payments: { orderBy: { paidAt: "desc" } },
          paymentLinks: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              amount: true,
              status: true,
              shortUrl: true,
              createdAt: true,
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
              grandTotal: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      travelSegments: {
        orderBy: [{ dayNumber: "asc" }, { departureTime: "asc" }],
      },
    },
    }),
    // Picker options for linking this trip to a CRM contact.
    prisma.contact.findMany({
      where: { agencyId, deletedAt: null },
      select: { id: true, name: true, phone: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);
  if (!trip) notFound();

  const workflow = await getTripWorkflow(trip.id);

  const activeBooking = trip.bookings[0] ?? null;
  const segments = trip.travelSegments;

  const itineraryContent = (trip.itineraries[0]?.content ?? null) as
    | ItineraryContent
    | null;

  const subscription = await getOrCreateSubscription(agencyId);
  if (isPreview(subscription)) {
    // Paywall: day 1 readable, later days blurred and trimmed server-side
    // (title and a short summary only), plan choice → ₹0 autopay trial.
    const teaser: ItineraryContent | null = itineraryContent
      ? {
          ...itineraryContent,
          days: itineraryContent.days.map((day, i) =>
            i === 0
              ? day
              : // Allowlist: later days reach the browser as a title and a
                // short opener only (notes, food, hotels, transfers stay server-side).
                { title: day.title, city: day.city ?? null, imageUrl: day.imageUrl ?? null,
                  activities: [], summary: (day.summary ?? "").slice(0, 90) + "…" }
          ),
        }
      : null;
    return (
      <PageShell>
        <TrialPaywall
          destination={trip.destination}
          days={trip.days}
          owner={user.activeAgencyRole === "OWNER"}
          ready={billingReady()}
          checkoutStarted={!!subscription.providerSubId}
          eligible={trialEligible(subscription)}
        >
          <TripStyles
            tripId={trip.id}
            initial={trip.proposalStyle}
            editable={canEdit}
            locked
            preview={{ agency: user.activeAgencyName, destination: trip.destination, days: trip.days, travelers: trip.travelers, itinerary: teaser }}
          />
        </TrialPaywall>
      </PageShell>
    );
  }

  const quotes: QuoteData[] = trip.quotes.map((q) => ({
    id: q.id,
    version: q.version,
    status: q.status,
    markupPct: q.markupPct,
    discountPct: q.discountPct,
    sellingPrice: q.sellingPrice,
    shareToken: q.shareToken,
    internalNotes: q.internalNotes,
    items: q.items.map((it) => ({
      id: it.id,
      category: it.category as LineItemCategory,
      label: it.label,
      cost: it.cost,
    })) as PricingItem[],
  }));

  // Guidance stays until this trip's proposal has gone out, then gets out of the way.
  const quoteShared = quotes.some((q) => q.shareToken || q.status !== "DRAFT");

  return (
    <PageShell>
      <Link
        href="/trips"
        className="tc-btn tc-btn-ghost tc-btn-sm mb-3.5 inline-flex w-fit"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Trips
      </Link>

      {welcome === "1" && canEdit ? (
        <FirstTripCelebration
          tripId={trip.id}
          destination={trip.destination}
          hasItinerary={Boolean(itineraryContent)}
        />
      ) : null}
      {canEdit && !quoteShared && welcome !== "1" && <section id="first-quote" className="scroll-mt-24 mb-4 rounded-xl border p-4 bg-paper">
        <h2 className="font-medium">{quotes.length ? "Check your proposal before sharing" : "Next: price this trip"}</h2>
        <p className="text-sm mt-1 text-muted">{quotes.length ? "Check the itinerary, final price and terms. Copy the client link into WhatsApp or download a PDF from Preview." : "Enter hotel and transfer costs, add your markup and check the selling price. Press Save to enable the client link."}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm underline">
          <a href="#quote-editor">{quotes.length ? "Go to sharing options" : "Add prices"}</a>
          {quotes.length > 0 && <Link href={`/trips/${trip.id}/preview`}>Review proposal</Link>}
          <Link href="/help/first-proposal">Step-by-step guide</Link>
        </div>
      </section>}
      {canEdit && <TripStyles tripId={trip.id} initial={trip.proposalStyle}/>}
      <div
        id="trip-header"
        className="mb-5 flex flex-wrap items-start justify-between gap-4 scroll-mt-24"
      >
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant={TRIP_STATUS_TONE[trip.status]}>
              {TRIP_STATUS_LABEL[trip.status]}
            </Badge>
            {trip.travelType ? (
              <Badge variant="muted">{trip.travelType}</Badge>
            ) : null}
            <WhatsappBadge scope={{ tripId: trip.id }} href="/communications" />
          </div>
          <h1 className="tc-page-title">{trip.destination}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-[18px] gap-y-2 text-[13px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-[15px] w-[15px] text-gold-deep" />
              {trip.startDate ? formatDate(trip.startDate) : "Dates TBD"}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="font-mono tabular-nums">{trip.days}</span> days
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="h-[15px] w-[15px] text-gold-deep" />
              <span className="font-mono tabular-nums">{trip.travelers}</span>{" "}
              travelers
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="h-[15px] w-[15px] text-gold-deep" />
              {trip.destination}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LinkLeadControl
            tripId={trip.id}
            contact={trip.contact ? { id: trip.contact.id, name: trip.contact.name } : null}
            leads={leadOptions}
            canEdit={canEdit}
          />
          {trip.contact?.phone ? (
            <WhatsappComposer
              defaultPhone={trip.contact.phone}
              recipientName={trip.contact.name}
              link={{ contactId: trip.contact.id, tripId: trip.id }}
            />
          ) : null}
          <Link href={`/trips/${trip.id}/preview`}>
            <Button variant="accent" size="sm">
              <Eye className="h-3.5 w-3.5" />
              Preview proposal
            </Button>
          </Link>
        </div>
      </div>

      {workflow ? (
        <div className="mb-6 space-y-3">
          <OneTimeHint
            id="trip-lifecycle-bar"
            title="This bar is your guide for the whole trip"
            variant="accent"
          >
            It tracks the trip end to end — the gold step is where you are, and
            the button on the right always tells you the single next thing to
            do.
          </OneTimeHint>
          <TripWorkflowStepper
            workflow={workflow}
            contactId={trip.contact?.id ?? null}
          />
        </div>
      ) : null}

      {activeBooking && (
        <BookingPanel
          paymentsConfigured={paymentsConfigured}
          recipientPhone={trip.contact?.phone ?? null}
          recipientName={trip.contact?.name ?? null}
          destination={trip.destination}
          booking={{
            id: activeBooking.id,
            status: activeBooking.status,
            totalAmount: activeBooking.totalAmount,
            paidAmount: activeBooking.paidAmount,
            createdAt: activeBooking.createdAt,
            payments: activeBooking.payments,
            paymentLinks: activeBooking.paymentLinks,
            quoteVersion: activeBooking.quote.version,
            invoice: activeBooking.invoice,
          }}
        />
      )}

      <Tabs defaultValue="plan">
        <TabsList className="mb-6 scroll-mt-24" id="trip-tabs">
          <TabsTrigger value="plan" id="tab-plan">
            Plan & Quote
          </TabsTrigger>
          <TabsTrigger value="operations" id="tab-operations">
            Operations
          </TabsTrigger>
        </TabsList>

        <TabsContent value="plan">
          <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] items-start">
            <PlanEditorTabs
              tripId={trip.id}
              destination={trip.destination}
              tripDays={trip.days}
              itineraryContent={itineraryContent}
              segments={segments}
              tripStartDate={trip.startDate?.toISOString() ?? null}
            />
            <div id="quote-editor" className="scroll-mt-24 lg:sticky lg:top-24">
              <QuoteBuilder
                agencyName={user.activeAgencyName}
                tripId={trip.id}
                travelers={trip.travelers}
                quotes={quotes}
                itinerary={itineraryContent}
                segments={segments}
                destination={trip.destination}
                recipient={
                  trip.contact
                    ? { name: trip.contact.name, phone: trip.contact.phone }
                    : null
                }
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="operations">
          <OperationsPanel tripId={trip.id} />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
