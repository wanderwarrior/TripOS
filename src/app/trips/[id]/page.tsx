import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, Eye, FileUp, User, Users, Wand2 } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { freeProposalTripId, getOrCreateSubscription, isPreview } from "@/server/services/subscription";
import { billingReady, trialEligible } from "@/server/services/agency-billing";
import { TrialPaywall } from "@/components/billing/trial-paywall";
import { FreeProposalBanner } from "@/components/billing/free-proposal-banner";
import { TripStyles } from "@/components/trip-styles";
import { PageShell } from "@/components/page-shell";
import { FirstTripCelebration } from "@/components/onboarding/first-trip-celebration";
import { QuoteBuilder, type QuoteData } from "@/components/quotes/quote-builder";
import { BookingPanel } from "@/components/bookings/booking-panel";
import { bookingDue, snapshotTcsPct, type AmountDue } from "@/lib/proposal-taxes";
import { proposalTaxContext } from "@/server/services/proposal-options";
import { supplierRatesEnd } from "@/server/services/proposal-validity";
import { OperationsPanel } from "@/components/operations/operations-panel";
import { PlanEditorTabs } from "@/components/operations/plan-editor-tabs";
import { TripWorkflowStepper } from "@/components/operations/trip-workflow-stepper";
import { LinkLeadControl } from "@/components/crm/link-contact-control";
import { Button } from "@/components/ui/button";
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
import { loadProposalData } from "@/server/services/proposal-data";
import { TripDesignControl } from "@/components/proposals/trip-design-control";
import { can, requireAgency } from "@/lib/session";
import { getTripWorkflow } from "@/server/services/trip-workflow";
import { isRazorpayConfiguredForAgency } from "@/server/services/integrations";
import { readDay, type ItineraryContent } from "@/lib/ai";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";
import type { LineItemCategory, PricingItem } from "@/types";
import { TRIP_STATUS_LABEL } from "@/lib/crm";
import { destinationGradient, destinationPhoto } from "@/lib/destination-photos";
import { TRIP_NEXT_STEP, TRIP_STATUS_DOT } from "@/lib/trip-progress";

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
              recipientSnapshot: true,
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

  // What the customer owes on the booking, with GST and TCS, so collecting
  // payment asks for what the proposal and invoice say.
  const booked = trip.bookings[0];
  let due: AmountDue | undefined;
  // GST and TCS: what the customer pays on a booking, and on a quote (shown
  // next to the profit in the quote builder).
  const taxSettings = await prisma.agencySettings.findUnique({
    where: { agencyId },
    select: { gstin: true, defaultTaxScheme: true, defaultTaxableBasis: true },
  });
  if (booked) {
    const bookedQuote = trip.quotes.find((q) => q.id === booked.quoteId);
    due = bookingDue(
      {
        totalAmount: booked.totalAmount,
        paidAmount: booked.paidAmount,
        categories: bookedQuote?.items.map((i) => i.category) ?? [],
        invoice: booked.invoice
          ? { ...booked.invoice, tcsPct: snapshotTcsPct(booked.invoice.recipientSnapshot) }
          : null,
      },
      proposalTaxContext(taxSettings, trip.destination),
    );
  }

  const workflow = await getTripWorkflow(trip.id);

  const activeBooking = trip.bookings[0] ?? null;
  const segments = trip.travelSegments;

  const itineraryContent = (trip.itineraries[0]?.content ?? null) as
    | ItineraryContent
    | null;
  // The design picker shows this trip in every template, as the client sees it.
  const subscription = await getOrCreateSubscription(agencyId);
  const preview = isPreview(subscription);
  // A new agency's first proposal is free from start to finish: its free trip
  // opens like a paid one. Any other trip of a preview agency (only older
  // agencies can have one) keeps the teaser below.
  const freeTrip = preview && trip.id === (await freeProposalTripId(agencyId));
  if (preview && !freeTrip) {
    // Paywall: day 1 readable, later days blurred and trimmed server-side
    // (title, city, photo and a short opener only), plan choice → ₹0 autopay trial.
    // This returns before loadProposalData below, so the full itinerary is
    // never loaded for, or handed to, a preview agency's browser.
    // Allowlist: the preview gets only the fields it draws. Day 1 is whole;
    // later days are a title, a city, their photo and a short opener (notes,
    // food, hotels, transfers stay server-side). The photos are what make the
    // preview look like the finished proposal it is.
    const teaser: ItineraryContent | null = itineraryContent
      ? {
          summary: itineraryContent.summary,
          coverImageUrl: itineraryContent.coverImageUrl ?? null,
          days: itineraryContent.days.map((raw, i) => {
            // Older trips may have no day photo: use the bundled one for the place.
            const imageUrl = raw.imageUrl?.trim() || destinationPhoto(raw.city) || destinationPhoto(trip.destination);
            if (i > 0) {
              return { title: raw.title, city: raw.city ?? null, imageUrl,
                activities: [], summary: (raw.summary ?? "").slice(0, 90) + "…" };
            }
            const day = readDay(raw);
            return { title: day.title, city: day.city ?? null, imageUrl, summary: day.summary,
              activities: day.activities, hotel: day.hotel ?? null, roomType: day.roomType ?? null,
              meals: day.meals, transferNote: day.transferNote ?? null };
          }),
        }
      : null;
    const owner = user.activeAgencyRole === "OWNER";
    const eligible = trialEligible(subscription);
    const ready = billingReady();
    // The preview's call to action. Each case says only what is true for this agency.
    const unlock = !owner
      ? { label: "How to open it", note: "Your agency owner starts the plan.", when: "when your agency owner starts a plan" }
      : !ready
        ? { label: "How to get started", note: "Your itinerary stays saved.", when: "when your plan starts" }
        : eligible
          ? { label: `Start my ${TRIAL_MANDATE_DAYS}-day free trial`, note: "₹0 today · cancel anytime · your itinerary stays saved", when: "with your free trial" }
          : { label: "Choose a plan", note: "Your itinerary stays saved.", when: "when you choose a plan" };
    return (
      <PageShell>
        <TrialPaywall
          destination={trip.destination}
          days={trip.days}
          owner={owner}
          ready={ready}
          checkoutStarted={!!subscription.providerSubId}
          eligible={eligible}
        >
          <TripStyles
            tripId={trip.id}
            initial={trip.proposalStyle}
            editable={canEdit}
            locked
            unlock={unlock}
            preview={{
              agency: user.activeAgencyName,
              destination: trip.destination,
              days: trip.days,
              travelers: trip.travelers,
              itinerary: teaser,
              cover: itineraryContent?.coverImageUrl?.trim() || destinationPhoto(trip.destination),
            }}
          />
        </TrialPaywall>
      </PageShell>
    );
  }

  const proposal = itineraryContent ? await loadProposalData(trip.id, agencyId) : null;

  // When each imported quote's supplier rates end, for the pre-send check.
  const importIds = [...new Set(trip.quotes.map((q) => q.sourceImportId).filter((x): x is string => !!x))];
  const ratesEnd = new Map(await Promise.all(importIds.map(async (id) => [id, await supplierRatesEnd(id, agencyId)] as const)));

  const quotes: QuoteData[] = trip.quotes.map((q) => ({
    id: q.id,
    version: q.version,
    status: q.status,
    markupPct: q.markupPct,
    discountPct: q.discountPct,
    markupFixed: q.markupFixed,
    roundTo: q.roundTo,
    sellingPrice: q.sellingPrice,
    shareToken: q.shareToken,
    internalNotes: q.internalNotes,
    groupId: q.groupId,
    optionName: q.optionName,
    optionBadge: q.optionBadge,
    optionPosition: q.optionPosition,
    optionOverrides: q.optionOverrides,
    sourceImportId: q.sourceImportId,
    supplierRatesEnd: q.sourceImportId ? ratesEnd.get(q.sourceImportId) ?? null : null,
    items: q.items.map((it) => ({
      id: it.id,
      category: it.category as LineItemCategory,
      label: it.label,
      cost: it.cost,
      markupPct: it.markupPct,
      currency: it.currency,
      fxRate: it.fxRate,
      sourceAmount: it.sourceAmount,
      units: it.units,
      basis: it.basis,
    })) as PricingItem[],
  }));

  const headerPhoto =
    (itineraryContent as { coverImageUrl?: string | null } | null)?.coverImageUrl?.trim() ||
    destinationPhoto(trip.destination);

  // Guidance stays until this trip's proposal has gone out, then gets out of the way.
  const quoteShared = quotes.some((q) => q.shareToken || q.status !== "DRAFT");
  const freeStage = quotes.some((q) => q.status === "ACCEPTED") ? "accepted" : quoteShared ? "sent" : "draft";

  return (
    <PageShell>
      <Link
        href="/trips"
        className="tc-btn tc-btn-ghost tc-btn-sm mb-3.5 inline-flex w-fit md:hidden"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Trips
      </Link>

      {freeTrip ? (
        <FreeProposalBanner
          stage={freeStage}
          destination={trip.destination}
          owner={user.activeAgencyRole === "OWNER"}
          ready={billingReady()}
          eligible={trialEligible(subscription)}
        />
      ) : null}
      {welcome === "1" && canEdit ? (
        <FirstTripCelebration
          tripId={trip.id}
          destination={trip.destination}
          hasItinerary={Boolean(itineraryContent)}
          aiRewrite={!freeTrip}
          askLogo={
            can(user.activeAgencyRole, "agency:settings") &&
            !(await prisma.agencySettings.findUnique({ where: { agencyId }, select: { logoUrl: true } }))?.logoUrl
          }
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
      {/* Trip header: the destination as a photo banner, the facts on it, and
          the trip's actions underneath. The agent's own cover photo wins; then
          our destination library; then a warm gradient. */}
      <div id="trip-header" className="mb-5 scroll-mt-24">
        <div
          className="relative overflow-hidden rounded-[20px] shadow-soft"
          style={{ background: destinationGradient(trip.destination) }}
        >
          {headerPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- decorative banner
            <img
              src={headerPhoto}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
          <div className="relative flex min-h-[200px] flex-col justify-end gap-3 p-5 text-white md:min-h-[236px] md:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium text-[#16191d]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: TRIP_STATUS_DOT[trip.status] }} />
                {TRIP_STATUS_LABEL[trip.status]}
              </span>
              {trip.travelType ? (
                <span className="rounded-full bg-black/40 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur">
                  {trip.travelType}
                </span>
              ) : null}
              <WhatsappBadge scope={{ tripId: trip.id }} href="/communications" />
            </div>
            <h1 className="keep-serif font-display text-[40px] leading-[1.02] tracking-[-0.01em] [text-shadow:0_2px_18px_rgba(0,0,0,.35)] md:text-[52px]">
              {trip.destination}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] text-white/90">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-[15px] w-[15px] text-white/70" />
                {trip.startDate ? formatDate(trip.startDate) : "Dates not set"}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-[15px] w-[15px] text-white/70" />
                {trip.days} {trip.days === 1 ? "day" : "days"}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-[15px] w-[15px] text-white/70" />
                {trip.travelers} {trip.travelers === 1 ? "traveller" : "travellers"}
              </span>
              {trip.contact ? (
                <span className="flex items-center gap-1.5">
                  <User className="h-[15px] w-[15px] text-white/70" />
                  {trip.contact.name}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-muted">{TRIP_NEXT_STEP[trip.status]}</p>
          <div className="flex flex-wrap items-center gap-2">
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
            {proposal && (
              <TripDesignControl tripId={trip.id} data={proposal.data} value={proposal.template} canEdit={canEdit} />
            )}
            {canEdit && (
              <Link href={`/imports/new?tripId=${trip.id}`}>
                <Button variant="outline" size="sm">
                  <FileUp className="h-3.5 w-3.5" />
                  Import supplier quote
                </Button>
              </Link>
            )}
            {proposal?.data.itinerary && (
              <Link href={`/trips/${trip.id}/studio`}>
                <Button variant="outline" size="sm">
                  <Wand2 className="h-3.5 w-3.5" />
                  Customize
                </Button>
              </Link>
            )}
            <Link href={`/trips/${trip.id}/preview`}>
              <Button variant="accent" size="sm">
                <Eye className="h-3.5 w-3.5" />
                Preview proposal
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {canEdit && <TripStyles tripId={trip.id} initial={trip.proposalStyle} />}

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
          due={due}
          booking={{
            id: activeBooking.id,
            status: activeBooking.status,
            totalAmount: activeBooking.totalAmount,
            paidAmount: activeBooking.paidAmount,
            createdAt: activeBooking.createdAt,
            payments: activeBooking.payments,
            paymentLinks: activeBooking.paymentLinks,
            quoteVersion: activeBooking.quote.version,
            invoice: activeBooking.invoice
              ? {
                  id: activeBooking.invoice.id,
                  invoiceNumber: activeBooking.invoice.invoiceNumber,
                  status: activeBooking.invoice.status,
                  grandTotal: activeBooking.invoice.grandTotal,
                }
              : null,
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
                tax={proposalTaxContext(taxSettings, trip.destination)}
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

export const metadata: Metadata = { title: "Trip" };
