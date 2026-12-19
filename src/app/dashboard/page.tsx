import { WHATSAPP_API_ENABLED } from "@/lib/features";
import { getOrCreateSubscription, isPreview } from "@/server/services/subscription";
import { TripBriefForm } from "@/components/trip-brief-form";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ONBOARDED_COOKIE } from "@/lib/onboarding";
import {
  CalendarClock,
  MessageCircle,
  Plus,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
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
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { WelcomeWalkthrough } from "@/components/welcome-walkthrough";
import { formatINR } from "@/lib/utils";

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
    const saved = await prisma.trip.findFirst({
      where: { agencyId, deletedAt: null }, orderBy: {createdAt:"desc"},
      select: {id:true, destination:true, days:true},
    });
    if (!saved && !sub.previewUsedAt && user.activeAgencyRole === "OWNER" && !(await cookies()).has(ONBOARDED_COOKIE)) {
      redirect("/welcome");
    }
    return <PageShell><div className="mx-auto max-w-2xl">
      <p className="tc-eyebrow gold mb-4">{user.activeAgencyName} · Private workspace</p>
      {saved ? <section className="rounded-2xl bg-ink text-white p-7 md:p-10">
        <p className="text-sm text-amber-200">Your saved itinerary · {saved.days} days</p>
        <h1 className="font-display text-4xl my-4 break-words">{saved.destination}</h1>
        <p>Day 1 is ready to read. Start your 7-day free trial to open every day, edit it and send it. ₹0 today.</p>
        <Link className="inline-block rounded-lg mt-6 bg-amber-100 px-5 py-3 text-ink" href={`/trips/${saved.id}`}>Open my itinerary →</Link>
      </section> : sub.previewUsedAt ? <div className="rounded-xl border p-6">
        <p>{sub.previewReadyAt ? "Your free itinerary has been used." : "Your itinerary is being prepared. Refresh to check its progress."}</p>
        <Link className="underline" href={sub.previewReadyAt ? "/settings/billing" : "/dashboard"}>{sub.previewReadyAt ? "Start free trial" : "Check again"}</Link>
      </div> : <><TripBriefForm preview/><p className="mt-5 text-center text-sm">Prefer a guided form? <Link className="underline" href="/trips/new">Use the trip wizard</Link></p></>}
      <div className="mt-6 flex flex-wrap justify-center gap-5 text-sm underline">
        <Link href="/help#practice">Practise without using my free itinerary</Link>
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

  const [
    leadsTotal,
    leadsActive,
    leadsWonThisMonth,
    revenueAgg,
    overdueCount,
    customers,
    activitiesRaw,
    upcomingTasks,
    unreadInboundCount,
    tripsTotalAgency,
    contactsTotalAgency,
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
      where: { contact: { agencyId, deletedAt: null, ...leadFilter } },
      include: { contact: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.task.findMany({
      where: {
        completedAt: null,
        contact: { agencyId, deletedAt: null, ...leadFilter },
      },
      include: { contact: { select: { id: true, name: true } } },
      orderBy: { dueAt: "asc" },
      take: 5,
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
  ]);

  const conversionPct =
    leadsTotal > 0 ? Math.round((leadsWonThisMonth / leadsTotal) * 100) : 0;

  const monthLabel = now.toLocaleString("en-IN", { month: "long" });

  const activities = activitiesRaw as unknown as ActivityFeedItem[];
  const followUps: FollowUpRowData[] = upcomingTasks.map((t) => ({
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

  return (
    <PageShell>
      <BrandIntro />
      <WelcomeWalkthrough
        userId={user.id}
        firstName={user.name?.trim().split(/\s+/)[0] ?? null}
        forceOpen={searchParams.tour === "1"}
      />
      <OnboardingPanel />

      <OneTimeHint
        id="welcome-search"
        title="Press ⌘K (or Ctrl+K) to find anything fast"
        variant="accent"
        className="mb-8"
      >
        Search across leads, trips, vendors, and vouchers from anywhere in
        the app — even from inside a trip workspace.
      </OneTimeHint>

      <section className="flex flex-wrap items-end justify-between gap-6 mb-7">
        <div>
          <p className="tc-eyebrow gold">
            <Sparkles className="h-[13px] w-[13px]" />
            {monthLabel}, {now.getFullYear()}
          </p>
          <h1 className="tc-page-title mt-2.5 text-balance">
            {mine
              ? `${greeting(now)}${firstName ? `, ${firstName}` : ""}.`
              : "Agency pipeline."}
          </h1>
          <p className="tc-page-sub">
            {mine
              ? "Leads you own, follow-ups on your plate, and the revenue you're closing this month."
              : "Everything across the agency — every teammate's leads, follow-ups and revenue."}
          </p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <ViewToggle
            param="scope"
            defaultValue="mine"
            options={[
              { value: "mine", label: "You", icon: "user" },
              { value: "agency", label: "Agency", icon: "users" },
            ]}
          />
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <NewLeadDialog
                trigger={
                  <Button>
                    <UserPlus className="h-4 w-4" />
                    New contact
                  </Button>
                }
              />
              <Link href="/trips/new">
                <Button variant="outline">
                  <Plus className="h-4 w-4" />
                  New trip
                </Button>
              </Link>
            </div>
          ) : (
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Viewer access · read-only
            </p>
          )}
        </div>
      </section>

      <section className={`grid gap-4 sm:grid-cols-2 mb-8 ${WHATSAPP_API_ENABLED ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <StatTile
          icon={<Users className="h-3 w-3" />}
          label="Active leads"
          value={String(leadsActive)}
          hint={`${leadsTotal} total in pipeline`}
          href="/contacts"
          tone="accent"
        />
        <StatTile
          icon={<TrendingUp className="h-3 w-3" />}
          label="Won this month"
          value={`${leadsWonThisMonth}`}
          hint={`${conversionPct}% conversion`}
          href="/customers"
          tone="success"
        />
        <StatTile
          icon={<Wallet className="h-3 w-3" />}
          label="Collected this month"
          value={formatINR(revenueAgg._sum.amount ?? 0)}
          hint={`${customers} customers on the books`}
          href="/bookings"
          tone="navy"
        />
        <StatTile
          icon={<CalendarClock className="h-3 w-3" />}
          label="Overdue follow-up tasks"
          value={String(overdueCount)}
          hint={overdueCount > 0 ? "Triage first" : "All clear"}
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

      {/* Bento: what to do now + what happened (left), what's next (right). */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
        <div>
          <NextBestActions />
          <SectionHeading
            title="Recent activity"
            cta={{ label: "All leads", href: "/contacts" }}
          />
          <ActivityFeed activities={activities} />
        </div>

        <div>
          <SectionHeading
            title="Up next"
            cta={{ label: "All follow-ups", href: "/follow-ups" }}
          />
          {followUps.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-paper-2 p-8 text-center text-sm text-muted-foreground">
              Nothing scheduled. Add a follow-up from any contact.
            </div>
          ) : (
            <ul className="space-y-2">
              {followUps.map((t) => (
                <FollowUpRow key={t.id} task={t} />
              ))}
            </ul>
          )}
        </div>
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
