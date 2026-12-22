import Link from "next/link";
import { Sparkles } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { Logo } from "@/components/brand";
import { Breadcrumb } from "@/components/breadcrumb";
import { GlobalSearch } from "@/components/global-search";
import { MobileNav } from "@/components/mobile-nav";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { NotificationBell } from "@/components/notification-bell";
import { UserMenu } from "@/components/user-menu";
import { getSessionUser } from "@/lib/session";
import { isPlatformAdminEmail } from "@/lib/platform-admin";
import { getEffectivePlan } from "@/server/services/subscription";
import { prisma } from "@/lib/prisma";
import type { NavCounts } from "@/lib/nav";
import { cn, formatDate } from "@/lib/utils";
import { ThemeSync } from "@/components/theme/theme-sync";

export async function PageShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const user = await getSessionUser();
  const [plan, counts] = user
    ? await Promise.all([getEffectivePlan(user.activeAgencyId), navCounts(user.activeAgencyId)])
    : [null, undefined];
  const canCreate = user ? user.activeAgencyRole !== "VIEWER" : false;

  return (
    <div data-app-shell className={cn("min-h-screen bg-canvas text-ink flex", className)}>
      <ThemeSync />
      <div aria-hidden className="app-aurora print:hidden" />
      {user ? (
        <AppSidebar
          agencyName={user.activeAgencyName}
          userName={user.name ?? undefined}
          plan={
            plan
              ? {
                  tier: plan.tier,
                  trialActive: plan.trialActive,
                  trialDaysLeft: plan.trialDaysLeft,
                  needsUpgrade: plan.needsUpgrade,
                  mandate: plan.mandate,
                }
              : undefined
          }
          counts={counts}
          canCreate={canCreate}
        />
      ) : null}

      <div className="relative flex-1 flex flex-col min-w-0">
        <TopBar user={user} />
        {plan ? <PlanBanner plan={plan} /> : null}
        <main className="flex-1">
          <div className="page-in mx-auto w-full max-w-[1180px] px-4 sm:px-5 md:px-8 pt-6 md:pt-8 pb-28 md:pb-16">
            {children}
          </div>
        </main>
      </div>
      {user ? <MobileTabBar counts={counts} canCreate={canCreate} /> : null}
    </div>
  );
}

function PlanBanner({
  plan,
}: {
  plan: Awaited<ReturnType<typeof getEffectivePlan>>;
}) {
  // Lapsed trial / inactive subscription — strongest nudge.
  if (plan.needsUpgrade && plan.status === "TRIALING" && !plan.trialEndsAt) return null;
  // Existing agency inside the launch grace window: still working, told when plans start.
  if (plan.graceUntil) {
    return (
      <BannerBar tone="warn">
        From {formatDate(plan.graceUntil)}, client links, PDFs and new trips need a plan. Your work stays saved.
      </BannerBar>
    );
  }
  if (plan.needsUpgrade && plan.status === "PAST_DUE") {
    return (
      <BannerBar tone="danger" cta="Fix payment">
        Your last payment didn&rsquo;t go through. Client links, PDFs and new trips are paused; your work is saved.
      </BannerBar>
    );
  }
  if (plan.needsUpgrade) {
    return (
      <BannerBar tone="danger">
        Your saved work is here. Choose a plan to create and send proposals.
      </BannerBar>
    );
  }
  // Trial ending soon.
  if (plan.trialActive && plan.trialDaysLeft !== null && plan.trialDaysLeft <= 3) {
    return (
      <BannerBar tone="warn">
        {plan.trialDaysLeft === 0
          ? "Your trial ends today."
          : `${plan.trialDaysLeft} day${plan.trialDaysLeft === 1 ? "" : "s"} left in your free trial.`}{" "}
        {plan.mandate
          ? "Your plan starts automatically when it ends; manage or cancel it in Billing."
          : "Nothing is deleted when it ends — pick a plan to keep creating and sending proposals."}
      </BannerBar>
    );
  }
  return null;
}

function BannerBar({
  tone,
  cta = "View plans",
  children,
}: {
  tone: "warn" | "danger";
  cta?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "print:hidden border-b px-5 md:px-10 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm",
        tone === "danger"
          ? "bg-bad-soft border-bad/30 text-bad-ink"
          : "bg-warn-soft border-warn/30 text-warn-ink"
      )}
    >
      <span className="inline-flex items-center gap-2">
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        {children}
      </span>
      <Link
        href="/settings/billing"
        className="shrink-0 rounded-full bg-navy px-3.5 py-1 text-xs font-medium text-ivory hover:bg-navy/90 transition-colors"
      >
        {cta}
      </Link>
    </div>
  );
}

function TopBar({
  user,
}: {
  user: Awaited<ReturnType<typeof getSessionUser>>;
}) {
  return (
    <header
      className="sticky top-0 z-30 flex items-center gap-3.5 border-b border-line bg-canvas/75 px-5 md:px-[22px] backdrop-blur-xl backdrop-saturate-150 print:hidden"
      style={{ height: "var(--top-h)" }}
    >
      {/* Mobile: hamburger opens the nav drawer. Desktop: sidebar covers it. */}
      <div className="md:hidden">
        <MobileNav />
      </div>
      <Link href="/dashboard" className="md:hidden" aria-label="tripOS home">
        <Logo size={24} wordClassName="text-[17px] text-ink" />
      </Link>
      <Breadcrumb />
      <div className="flex-1" />
      <GlobalSearch />
      {user ? <NotificationBell /> : null}
      {user ? (
        <UserMenu
          name={user.name}
          email={user.email}
          agencyName={user.activeAgencyName}
          role={user.activeAgencyRole}
          isPlatformAdmin={isPlatformAdminEmail(user.email)}
        />
      ) : null}
    </header>
  );
}

/** Small live numbers for the nav. Cheap counts; failures never break a page. */
async function navCounts(agencyId: string): Promise<NavCounts> {
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const followUpsDue = await prisma.task
    .count({
      where: {
        completedAt: null,
        dueAt: { lte: endOfToday },
        contact: { agencyId, deletedAt: null },
      },
    })
    .catch(() => 0);
  return { followUpsDue };
}
