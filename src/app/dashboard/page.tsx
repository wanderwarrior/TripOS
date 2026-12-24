import { WHATSAPP_API_ENABLED } from "@/lib/features";
import { getOrCreateSubscription, isPreview } from "@/server/services/subscription";
import { billingReady, trialEligible } from "@/server/services/agency-billing";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";
import { TripBriefForm } from "@/components/trip-brief-form";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ONBOARDED_COOKIE } from "@/lib/onboarding";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  LifeBuoy,
  MessageCircle,
  Palette,
  Plane,
  Plus,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  FileUp,
  Layers,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { formatDistanceToNow } from "date-fns";
import { PageShell } from "@/components/page-shell";
import { BrandIntro } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { ViewToggle } from "@/components/ui/view-toggle";
import { StatTile } from "@/components/crm/stat-tile";
import {
  ActivityFeed,
  type ActivityFeedItem,
} from "@/components/crm/activity-feed";
import { FollowUpRow, type FollowUpRowData } from "@/components/crm/follow-up-row";
import { NextBestActions } from "@/components/crm/next-best-actions";
import { NewLeadDialog } from "@/components/crm/contact-form-dialog";
import { OneTimeHint } from "@/components/ui/one-time-hint";
import { OnboardingPanel } from "@/components/onboarding-panel";
import { MonthInReview } from "@/components/dashboard/month-in-review";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { WelcomeWalkthrough } from "@/components/welcome-walkthrough";
import { formatINR } from "@/lib/utils";
import { LEAD_STATUS_LABEL, LEAD_STATUS_ORDER, TRIP_STATUS_LABEL } from "@/lib/crm";
import { TripThumb } from "@/components/trip-thumb";
import { TRIP_STATUS_DOT } from "@/lib/trip-progress";

export const dynamic = "force-dynamic";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage(
  props: {
    searchParams: Promise<{ scope?: string; tour?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // Auth-gated: requireAgency redirects to /login when there's no session.
  const { agencyId, user } = await requireAgency();
  const canEdit = user.activeAgencyRole !== "VIEWER";

  const sub = await getOrCreateSubscription(agencyId);
  if (isPreview(sub) && canEdit && searchParams.tour !== "1") {
    // The free trip: a preview agency's first (and normally only) trip.
    const saved = await prisma.trip.findFirst({
      where: { agencyId, deletedAt: null }, orderBy: {createdAt:"asc"},
      select: {id:true, destination:true, days:true, quotes: {select: {status:true, shareToken:true}}},
    });
    if (!saved && !sub.previewUsedAt && user.activeAgencyRole === "OWNER" && !(await cookies()).has(ONBOARDED_COOKIE)) {
      redirect("/welcome");
    }
    return <PageShell><div className="mx-auto max-w-2xl">
      <p className="tc-eyebrow gold mb-4">{user.activeAgencyName} · Private workspace</p>
      {saved ? (() => {
        const accepted = saved.quotes.some((q) => q.status === "ACCEPTED");
        const sent = accepted || saved.quotes.some((q) => q.shareToken || q.status !== "DRAFT");
        const eligible = trialEligible(sub);
        const offer = eligible ? `Start your ${TRIAL_MANDATE_DAYS}-day free trial` : "Choose a plan";
        const trialCta = user.activeAgencyRole === "OWNER" && billingReady();
        return <section className="rounded-2xl bg-ink text-white p-7 md:p-10">
          <p className="text-sm text-amber-200">Your free proposal · {saved.days} days</p>
          <h1 className="font-display text-4xl my-4 break-words">{saved.destination}</h1>
          <p>{accepted
            ? `Your client accepted. ${offer} to send the next one${eligible ? ": ₹0 today, cancel anytime" : ""}.`
            : sent
              ? `Sent to your client. We'll tell you when they accept. Ready for the next enquiry? ${offer}${eligible ? ": ₹0 today" : ""}.`
              : "Your first proposal is free: every day, your price, your logo, and a link or PDF for your client. Finish it and send it."}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {sent && trialCta
              ? <Link className="inline-block rounded-lg bg-amber-100 px-5 py-3 text-ink" href="/settings/billing">{eligible ? `Start ${TRIAL_MANDATE_DAYS}-day free trial →` : "Choose a plan →"}</Link>
              : null}
            <Link className={sent && trialCta ? "text-sm text-amber-100 underline" : "inline-block rounded-lg bg-amber-100 px-5 py-3 text-ink"} href={`/trips/${saved.id}`}>Open my proposal{sent && trialCta ? "" : " →"}</Link>
          </div>
        </section>;
      })() : sub.previewUsedAt ? <div className="rounded-xl border p-6">
        <p>{sub.previewReadyAt ? "Your free proposal has been used." : "Your itinerary is being prepared. Refresh to check its progress."}</p>
        <Link className="underline" href={sub.previewReadyAt ? "/settings/billing" : "/dashboard"}>{sub.previewReadyAt ? "Start free trial" : "Check again"}</Link>
      </div> : <><TripBriefForm preview/><p className="mt-5 text-center text-sm">Prefer a guided form? <Link className="underline" href="/trips/new">Use the trip wizard</Link></p></>}
      <div className="mt-6 flex flex-wrap justify-center gap-5 text-sm underline">
        <Link href="/help#practice">Practise without using my free proposal</Link>
        <Link href="/dashboard?tour=1">Tour the full dashboard</Link>
      </div>
    </div></PageShell>;
  }

  // Personal lens: "You" (default) shows only what this user owns; "Agency"
  // widens to everything. Multi-tenant teams want the personal view by
  // default — a salesperson's daily plate, not the whole agency's.
  const scope = searchParams.scope === "agency" ? "agency" : "mine";
  const mine = scope === "mine";

  // Scoped filter fragments. `leadFilter` is `{}` for agency view, so the
  // queries below collapse to plain agency scoping when not personal.
  const leadFilter: Prisma.ContactWhereInput = mine ? { ownerId: user.id } : {};
  const tripFilter: Prisma.TripWhereInput = mine ? { ownerId: user.id } : {};

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);
  const twoWeeksOut = new Date(startOfToday.getTime() + 15 * 24 * 60 * 60 * 1000);
  const readyWhere: Prisma.QuoteWhereInput = {
    status: "DRAFT",
    sellingPrice: { gt: 0 },
    updatedAt: { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
    trip: { agencyId, deletedAt: null, status: { notIn: ["CANCELLED", "COMPLETED"] }, ...tripFilter },
  };

  const [
    leadsTotal,
    leadsActive,
    leadsWonThisMonth,
    revenueAgg,
    overdueCount,
    customers,
    activitiesRaw,
    dueTasks,
    dueTaskCount,
    unreadInboundCount,
    tripsTotalAgency,
    contactsTotalAgency,
    departing,
    departingCount,
    awaitingQuotes,
    awaitingCount,
    pipelineRaw,
    readyQuotes,
    readyCount,
  ] = await Promise.all([
    prisma.contact.count({
      where: { agencyId, deletedAt: null, ...leadFilter },
    }),
    prisma.contact.count({
      where: {
        agencyId,
        deletedAt: null,
        status: { notIn: ["WON", "LOST"] },
        ...leadFilter,
      },
    }),
    prisma.contact.count({
      where: {
        agencyId,
        deletedAt: null,
        status: "WON",
        updatedAt: { gte: startOfMonth },
        ...leadFilter,
      },
    }),
    prisma.payment.aggregate({
      where: {
        booking: {
          trip: { agencyId, ...tripFilter },
          status: { not: "CANCELLED" },
        },
        paidAt: { gte: startOfMonth },
      },
      _sum: { amount: true },
    }),
    prisma.task.count({
      where: {
        completedAt: null,
        dueAt: { lt: now },
        contact: { agencyId, deletedAt: null, ...leadFilter },
      },
    }),
    prisma.contact.count({
      where: {
        agencyId,
        deletedAt: null,
        convertedAt: { not: null },
        ...leadFilter,
      },
    }),
    prisma.activity.findMany({
      where: {
        OR: [
          { contact: { agencyId, deletedAt: null, ...leadFilter } },
          // Trips without a linked contact (the default for a first trip)
          // still show what happened, e.g. a client accepting the proposal.
          { contactId: null, trip: { agencyId, deletedAt: null, ...tripFilter } },
        ],
      },
      include: {
        contact: { select: { id: true, name: true } },
        trip: { select: { id: true, destination: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    // Follow-ups that are overdue or due today — "needs you today".
    prisma.task.findMany({
      where: {
        completedAt: null,
        dueAt: { lte: endOfToday },
        contact: { agencyId, deletedAt: null, ...leadFilter },
      },
      include: { contact: { select: { id: true, name: true } } },
      orderBy: { dueAt: "asc" },
      take: 5,
    }),
    prisma.task.count({
      where: {
        completedAt: null,
        dueAt: { lte: endOfToday },
        contact: { agencyId, deletedAt: null, ...leadFilter },
      },
    }),
    // Inbound WhatsApp messages in the last 7 days — proxy for "needs reply".
    prisma.whatsappMessage.count({
      where: {
        agencyId,
        direction: "INBOUND",
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        ...(mine ? { contact: { ownerId: user.id } } : {}),
      },
    }),
    // Agency-wide totals (unscoped) — drives the first-run experience.
    prisma.trip.count({ where: { agencyId, deletedAt: null } }),
    prisma.contact.count({ where: { agencyId, deletedAt: null } }),
    // Trips leaving in the next two weeks.
    prisma.trip.findMany({
      where: {
        agencyId,
        deletedAt: null,
        startDate: { gte: startOfToday, lt: twoWeeksOut },
        status: { notIn: ["CANCELLED", "COMPLETED"] },
        ...tripFilter,
      },
      select: {
        id: true,
        destination: true,
        startDate: true,
        status: true,
        travelers: true,
        contact: { select: { name: true } },
      },
      orderBy: { startDate: "asc" },
      take: 4,
    }),
    prisma.trip.count({
      where: {
        agencyId,
        deletedAt: null,
        startDate: { gte: startOfToday, lt: twoWeeksOut },
        status: { notIn: ["CANCELLED", "COMPLETED"] },
        ...tripFilter,
      },
    }),
    // Proposals sent and still waiting for the client's answer.
    prisma.quote.findMany({
      where: {
        status: "SENT",
        trip: { agencyId, deletedAt: null, status: { notIn: ["CANCELLED", "COMPLETED"] }, ...tripFilter },
      },
      select: {
        id: true,
        version: true,
        updatedAt: true,
        sellingPrice: true,
        trip: { select: { id: true, destination: true, contact: { select: { name: true } } } },
      },
      distinct: ["tripId"],
      orderBy: { updatedAt: "asc" },
      take: 4,
    }),
    prisma.quote
      .groupBy({
        by: ["tripId"],
        where: {
          status: "SENT",
          trip: { agencyId, deletedAt: null, status: { notIn: ["CANCELLED", "COMPLETED"] }, ...tripFilter },
        },
      })
      .then((g) => g.length),
    prisma.contact.groupBy({
      by: ["status"],
      where: { agencyId, deletedAt: null, ...leadFilter },
      _count: { _all: true },
    }),
    // Priced proposals not sent yet (worked on in the last 30 days), so a
    // finished quote doesn't sit unsent while the dashboard says all clear.
    prisma.quote.findMany({
      where: readyWhere,
      select: {
        id: true,
        version: true,
        updatedAt: true,
        sellingPrice: true,
        trip: { select: { id: true, destination: true, contact: { select: { name: true } } } },
      },
      distinct: ["tripId"],
      orderBy: { updatedAt: "desc" },
      take: 4,
    }),
    prisma.quote.groupBy({ by: ["tripId"], where: readyWhere }).then((g) => g.length),
  ]);

  const conversionPct =
    leadsTotal > 0 ? Math.round((leadsWonThisMonth / leadsTotal) * 100) : 0;

  const monthLabel = now.toLocaleString("en-IN", { month: "long" });

  const activities = activitiesRaw as unknown as ActivityFeedItem[];
  const followUps: FollowUpRowData[] = dueTasks.map((t) => ({
    id: t.id,
    title: t.title,
    dueAt: t.dueAt,
    completedAt: t.completedAt,
    contact: t.contact ? { id: t.contact.id, name: t.contact.name } : null,
  }));

  const firstName = (user.name ?? "").trim().split(/\s+/)[0];

  // New owners get the full-screen onboarding (/welcome) until the agency's
  // first trip exists, or until they skip it on this device.
  if (
    tripsTotalAgency === 0 &&
    user.activeAgencyRole === "OWNER" &&
    searchParams.tour !== "1" &&
    !(await cookies()).has(ONBOARDED_COOKIE)
  ) {
    redirect("/welcome");
  }

  // Brand-new agency → a focused, single-action welcome instead of empty stats.
  const isFirstRun = tripsTotalAgency === 0 && contactsTotalAgency === 0;
  if (isFirstRun) {
    return (
      <PageShell>
        <BrandIntro />
        <WelcomeWalkthrough
          userId={user.id}
          firstName={firstName || null}
          forceOpen={searchParams.tour === "1"}
        />
        <FirstRunHero firstName={firstName} canEdit={canEdit} />
        <OnboardingPanel />
      </PageShell>
    );
  }

  const pipeline = new Map(pipelineRaw.map((g) => [g.status, g._count._all]));
  const summary = todaySummary({
    dueTaskCount,
    departingCount,
    readyCount,
    awaitingCount,
  });
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(now);
  const allClear =
    followUps.length === 0 && departing.length === 0 && awaitingQuotes.length === 0 && readyQuotes.length === 0;

  return (
    <PageShell>
      <BrandIntro />
      <WelcomeWalkthrough
        userId={user.id}
        firstName={user.name?.trim().split(/\s+/)[0] ?? null}
        forceOpen={searchParams.tour === "1"}
      />

      <section className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{dateLabel}</p>
          <h1 className="tc-page-title mt-1 text-balance">
            {mine ? `${greeting(now)}${firstName ? `, ${firstName}` : ""}` : "Agency overview"}
          </h1>
          <p className="tc-page-sub max-w-2xl">
            {mine ? summary : `Across the whole agency: ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewToggle
            param="scope"
            defaultValue="mine"
            options={[
              { value: "mine", label: "You", icon: "user" },
              { value: "agency", label: "Agency", icon: "users" },
            ]}
          />
          {canEdit ? (
            <>
              <NewLeadDialog
                trigger={
                  <Button variant="outline">
                    <UserPlus className="h-4 w-4" />
                    New contact
                  </Button>
                }
              />
              <Link href="/imports/new">
                <Button variant="outline">
                  <FileUp className="h-4 w-4" />
                  Supplier quote
                </Button>
              </Link>
              <Link href="/trips/new">
                <Button>
                  <Plus className="h-4 w-4" />
                  New trip
                </Button>
              </Link>
            </>
          ) : (
            <p className="text-sm text-muted">View-only access</p>
          )}
        </div>
      </section>

      <section className={`mb-6 grid grid-cols-2 gap-3 md:gap-4 ${WHATSAPP_API_ENABLED ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <StatTile
          icon={<Users className="h-3 w-3" />}
          label="Active leads"
          value={String(leadsActive)}
          hint={`${leadsTotal} in your pipeline`}
          href="/contacts"
          tone="accent"
        />
        <StatTile
          icon={<TrendingUp className="h-3 w-3" />}
          label="Won this month"
          value={`${leadsWonThisMonth}`}
          hint={`${conversionPct}% of leads`}
          href="/customers"
          tone="success"
        />
        <StatTile
          icon={<Wallet className="h-3 w-3" />}
          label={`Collected in ${monthLabel}`}
          value={formatINR(revenueAgg._sum.amount ?? 0)}
          hint={`${customers} customers so far`}
          href="/bookings"
          tone="navy"
        />
        <StatTile
          icon={<CalendarClock className="h-3 w-3" />}
          label="Overdue follow-ups"
          value={String(overdueCount)}
          hint={overdueCount > 0 ? "Clear these first" : "All clear"}
          href="/follow-ups"
          tone={overdueCount > 0 ? "danger" : "default"}
        />
        {WHATSAPP_API_ENABLED ? (
          <StatTile
            icon={<MessageCircle className="h-3 w-3" />}
            label="WhatsApp replies (7d)"
            value={String(unreadInboundCount)}
            hint={unreadInboundCount > 0 ? "Open and reply" : "No new replies"}
            href="/communications?direction=INBOUND"
            tone="default"
          />
        ) : null}
      </section>

      <MonthInReview agencyId={agencyId} owner={user.activeAgencyRole === "OWNER"} />

      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Needs you today: the things that lose a booking if left. */}
          <div className="tc-card overflow-hidden">
            <CardHead title="Needs you today" cta={{ label: "All follow-ups", href: "/follow-ups" }} />
            {allClear ? (
              <div className="flex items-center gap-3 px-5 py-8 text-sm text-muted">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ok-soft text-ok">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <span>
                  <span className="font-medium text-ink">You&apos;re all caught up.</span>{" "}
                  No follow-ups due, no trips leaving soon, no proposals to send and none waiting for an answer.
                </span>
              </div>
            ) : (
              <div className="divide-y divide-line-2">
                {followUps.length > 0 ? (
                  <TodayGroup
                    icon={<CalendarClock className="h-3.5 w-3.5" />}
                    title="Follow-ups due"
                    count={dueTaskCount}
                  >
                    <ul className="space-y-2">
                      {followUps.map((t) => (
                        <FollowUpRow key={t.id} task={t} />
                      ))}
                    </ul>
                  </TodayGroup>
                ) : null}

                {departing.length > 0 ? (
                  <TodayGroup
                    icon={<Plane className="h-3.5 w-3.5" />}
                    title="Leaving in the next 2 weeks"
                    count={departingCount}
                    more={departingCount > departing.length ? { label: "All trips", href: "/trips" } : undefined}
                  >
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {departing.map((t) => (
                        <li key={t.id}>
                          <Link
                            href={`/trips/${t.id}`}
                            className="group flex items-center gap-3 rounded-[12px] border border-line bg-paper p-2 pr-3 transition hover:border-[var(--gold-line)] hover:shadow-soft"
                          >
                            <TripThumb destination={t.destination} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-ink">{t.destination}</span>
                              <span className="block truncate text-[12.5px] text-muted">
                                {t.contact?.name ?? `${t.travelers} travellers`}
                              </span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-[12.5px] font-medium text-ink">{daysUntil(t.startDate!, startOfToday)}</span>
                              <span className="inline-flex items-center gap-1 text-[11.5px] text-muted">
                                <span className="h-1.5 w-1.5 rounded-full" style={{ background: TRIP_STATUS_DOT[t.status] }} />
                                {TRIP_STATUS_LABEL[t.status]}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </TodayGroup>
                ) : null}

                {readyQuotes.length > 0 ? (
                  <TodayGroup
                    icon={<Sparkles className="h-3.5 w-3.5" />}
                    title="Proposals ready to send"
                    count={readyCount}
                    more={readyCount > readyQuotes.length ? { label: "All trips", href: "/trips" } : undefined}
                  >
                    <ul className="divide-y divide-line-2 rounded-[12px] border border-line bg-paper">
                      {readyQuotes.map((q) => (
                        <li key={q.id}>
                          <Link
                            href={`/trips/${q.trip.id}/preview`}
                            className="group flex items-center gap-3 px-3 py-2.5 transition hover:bg-paper-2"
                          >
                            <TripThumb destination={q.trip.destination} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-ink">
                                {q.trip.destination}
                                {q.trip.contact?.name ? <span className="font-normal text-muted"> · {q.trip.contact.name}</span> : null}
                              </span>
                              <span className="block text-[12.5px] text-muted">
                                Priced {formatDistanceToNow(q.updatedAt, { addSuffix: true })}, not sent yet
                              </span>
                            </span>
                            <span className="hidden shrink-0 text-sm font-medium text-ink tnum sm:block">
                              {formatINR(q.sellingPrice)}
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-gold-deep" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </TodayGroup>
                ) : null}

                {awaitingQuotes.length > 0 ? (
                  <TodayGroup
                    icon={<Send className="h-3.5 w-3.5" />}
                    title="Proposals waiting for an answer"
                    count={awaitingCount}
                    more={awaitingCount > awaitingQuotes.length ? { label: "All quoted trips", href: "/trips?status=QUOTED" } : undefined}
                  >
                    <ul className="divide-y divide-line-2 rounded-[12px] border border-line bg-paper">
                      {awaitingQuotes.map((q) => (
                        <li key={q.id}>
                          <Link
                            href={`/trips/${q.trip.id}`}
                            className="group flex items-center gap-3 px-3 py-2.5 transition hover:bg-paper-2"
                          >
                            <TripThumb destination={q.trip.destination} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-ink">
                                {q.trip.destination}
                                {q.trip.contact?.name ? <span className="font-normal text-muted"> · {q.trip.contact.name}</span> : null}
                              </span>
                              <span className="block text-[12.5px] text-muted">
                                Version {q.version} sent {formatDistanceToNow(q.updatedAt, { addSuffix: true })}
                              </span>
                            </span>
                            {q.sellingPrice > 0 ? (
                              <span className="hidden shrink-0 text-sm font-medium text-ink tnum sm:block">
                                {formatINR(q.sellingPrice)}
                              </span>
                            ) : null}
                            <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-gold-deep" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </TodayGroup>
                ) : null}
              </div>
            )}
          </div>

          {/* Lead pipeline: where every enquiry stands. */}
          <div className="tc-card overflow-hidden">
            <CardHead title="Lead pipeline" cta={{ label: "Open the board", href: "/contacts" }} />
            <PipelineBars counts={pipeline} />
          </div>

          <div>
            <SectionHeading title="Recent activity" cta={{ label: "All contacts", href: "/contacts" }} />
            <ActivityFeed activities={activities} />
          </div>
        </div>

        <aside className="space-y-6">
          <OnboardingPanel />
          <NextBestActions />
          <div className="tc-card p-2">
            <QuickLink href="/imports/new" icon={<FileUp className="h-4 w-4" />} title="Supplier PDF to proposal" body="Upload a DMC quote, add markup, send branded" />
            <QuickLink href="/help/package-options" icon={<Layers className="h-4 w-4" />} title="Budget · Standard · Premium" body="Offer options on one link" />
            <QuickLink href="/settings/proposal" icon={<Palette className="h-4 w-4" />} title="Proposal design" body="Pick one of 8 designs and add your logo" />
            <QuickLink href="/help/first-proposal" icon={<Sparkles className="h-4 w-4" />} title="Your first proposal" body="Step by step, from enquiry to sent" />
            <QuickLink href="/help" icon={<LifeBuoy className="h-4 w-4" />} title="Help & guides" body="Answers to common questions" />
          </div>
        </aside>
      </section>
    </PageShell>
  );
}

function FirstRunHero({
  firstName,
  canEdit,
}: {
  firstName: string;
  canEdit: boolean;
}) {
  return (
    <section className="mb-8 rounded-2xl border border-line bg-paper p-8 md:p-12 text-center shadow-soft">
      <p className="tc-eyebrow gold inline-flex items-center gap-1.5">
        <Sparkles className="h-3 w-3" />
        Welcome to tripOS
      </p>
      <h1 className="mt-3 font-display text-3xl md:text-4xl text-ink text-balance">
        {firstName ? `Welcome, ${firstName} 👋` : "Welcome to tripOS 👋"}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-muted">
        The fastest way to feel the magic: generate your first AI itinerary. It
        takes about 10 seconds — then brand it, price it, and send it to a
        client.
      </p>
      {canEdit ? (
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link href="/trips/new">
            <Button className="px-6">
              <Sparkles className="h-4 w-4" />
              Generate your first AI itinerary
            </Button>
          </Link>
          <NewLeadDialog
            trigger={
              <Button variant="outline">
                <UserPlus className="h-4 w-4" />
                Add your first contact
              </Button>
            }
          />
        </div>
      ) : (
        <p className="mt-6 text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Viewer access · read-only
        </p>
      )}
    </section>
  );
}

// Time-of-day greeting in India time (the server runs in UTC).
function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now)
  );
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

function SectionHeading({
  title,
  cta,
}: {
  title: string;
  cta?: { label: string; href: string };
}) {
  return (
    <div className="tc-sec-head">
      <h2>{title}</h2>
      {cta && (
        <Link href={cta.href} className="lnk">
          {cta.label}
        </Link>
      )}
    </div>
  );
}

function todaySummary({
  dueTaskCount,
  departingCount,
  readyCount,
  awaitingCount,
}: {
  dueTaskCount: number;
  departingCount: number;
  readyCount: number;
  awaitingCount: number;
}) {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts: string[] = [];
  if (dueTaskCount > 0) parts.push(`${plural(dueTaskCount, "follow-up", "follow-ups")} due`);
  if (departingCount > 0) parts.push(`${plural(departingCount, "trip", "trips")} leaving in the next 2 weeks`);
  if (readyCount > 0) parts.push(`${plural(readyCount, "proposal", "proposals")} ready to send`);
  if (awaitingCount > 0) parts.push(`${plural(awaitingCount, "proposal", "proposals")} waiting for an answer`);
  if (parts.length === 0) return "Nothing urgent today. A good moment to send a new proposal.";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `You have ${list}.`;
}

function daysUntil(date: Date, startOfToday: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const n = Math.round((d.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000));
  if (n <= 0) return "Today";
  if (n === 1) return "Tomorrow";
  return `In ${n} days`;
}

function CardHead({ title, cta }: { title: string; cta?: { label: string; href: string } }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line-2 px-5 py-3.5">
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {cta ? (
        <Link href={cta.href} className="text-[13px] font-medium text-gold-deep hover:text-ink">
          {cta.label}
        </Link>
      ) : null}
    </div>
  );
}

function TodayGroup({
  icon,
  title,
  count,
  more,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  more?: { label: string; href: string };
  children: React.ReactNode;
}) {
  return (
    <div className="px-5 py-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-soft text-gold-deep">{icon}</span>
        <h3 className="text-[13.5px] font-medium text-ink">{title}</h3>
        <span className="rounded-full bg-ink/[0.06] px-2 text-[12px] font-medium text-ink-2 tnum">{count}</span>
        {more ? (
          <Link href={more.href} className="ml-auto text-[12.5px] text-muted hover:text-ink">
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
    </div>
  );
}

const PIPELINE_COLORS: Record<string, string> = {
  NEW: "var(--dv-slate)",
  CONTACTED: "var(--dv-plum)",
  REQUIREMENT_UNDERSTOOD: "var(--dv-clay)",
  QUOTED: "var(--dv-gold)",
  FOLLOW_UP: "#d4b67a",
  WON: "var(--dv-sage)",
};

function PipelineBars({ counts }: { counts: Map<string, number> }) {
  const stages = LEAD_STATUS_ORDER.filter((s) => s !== "LOST");
  const max = Math.max(1, ...stages.map((s) => counts.get(s) ?? 0));
  const lost = counts.get("LOST") ?? 0;
  const total = stages.reduce((n, s) => n + (counts.get(s) ?? 0), 0);
  if (total === 0 && lost === 0) {
    return (
      <p className="px-5 py-6 text-sm text-muted">
        No leads yet. Add your first enquiry with <span className="font-medium text-ink">New contact</span>.
      </p>
    );
  }
  return (
    <div className="px-5 py-4">
      <ul className="space-y-2.5">
        {stages.map((s) => {
          const n = counts.get(s) ?? 0;
          return (
            <li key={s} className="grid grid-cols-[96px_minmax(0,1fr)_32px] items-center gap-3 text-[13px]">
              <span className="text-ink-2">{LEAD_STATUS_LABEL[s]}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.05]">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${n === 0 ? 0 : Math.max(4, (n / max) * 100)}%`, background: PIPELINE_COLORS[s] }}
                />
              </span>
              <span className="text-right font-medium text-ink tnum">{n}</span>
            </li>
          );
        })}
      </ul>
      {lost > 0 ? <p className="mt-3 text-[12.5px] text-muted">{lost} marked lost</p> : null}
    </div>
  );
}

function QuickLink({
  href,
  icon,
  title,
  body,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-[12px] px-3 py-2.5 transition hover:bg-paper-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium text-ink">{title}</span>
        <span className="block truncate text-[12.5px] text-muted">{body}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-gold-deep" />
    </Link>
  );
}
