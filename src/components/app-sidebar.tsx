"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { NAV_GROUPS, isNavActive, type NavCounts } from "@/lib/nav";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";

export type SidebarPlan = {
  tier: "TRIAL" | "STARTER" | "PRO";
  trialActive: boolean;
  trialDaysLeft: number | null;
  needsUpgrade: boolean;
  /** Trial backed by an approved autopay mandate. */
  mandate?: boolean;
};

const TRIAL_TOTAL_DAYS = 14;

// Desktop left rail: a light, quiet panel that follows the theme (paper in
// light mode, deep slate in dark). One clear primary action ("New trip") at
// the top, plain-language sections, and a live count where something needs
// attention today. Hidden below md, where MobileNav and MobileTabBar take over.
export function AppSidebar({
  agencyName,
  userName,
  plan,
  counts,
  canCreate = true,
}: {
  agencyName: string;
  userName?: string;
  plan?: SidebarPlan;
  counts?: NavCounts;
  canCreate?: boolean;
}) {
  const pathname = usePathname();
  const initials = (userName ?? agencyName)
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <aside
      className="app-side relative hidden md:flex sticky top-0 h-screen shrink-0 flex-col border-r border-line print:hidden"
      style={{ width: "var(--side-w)" }}
    >
      <Link
        href="/dashboard"
        className="flex items-center px-[18px]"
        style={{ height: "var(--top-h)" }}
        aria-label="tripOS home"
      >
        <Logo size={28} wordClassName="text-[19px] text-ink" />
      </Link>

      {canCreate ? (
        <div className="px-3 pb-3">
          <Link
            href="/trips/new"
            className="group flex items-center gap-2.5 rounded-[12px] bg-ink px-3 py-2.5 text-[13.5px] font-medium text-canvas shadow-[0_1px_2px_rgba(12,22,32,.12),0_8px_20px_-8px_rgba(12,22,32,.35)] transition hover:bg-ink/90 active:scale-[.99]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-gold text-[#1b1406] transition group-hover:rotate-90">
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </span>
            New trip
          </Link>
        </div>
      ) : null}

      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-5" aria-label="Main">
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.label ?? `g${gi}`}>
            {group.label ? (
              <p className="px-2.5 pb-1 text-[11.5px] font-medium text-muted">
                {group.label}
              </p>
            ) : null}
            <ul className="space-y-px">
              {group.items.map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                const count = item.count ? counts?.[item.count] ?? 0 : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={item.desc}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[13.5px] transition-colors",
                        active
                          ? "bg-ink/[0.065] font-medium text-ink"
                          : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-[17px] w-[17px] shrink-0 transition-colors",
                          active ? "text-gold-deep" : "text-muted group-hover:text-ink-2"
                        )}
                        strokeWidth={active ? 2.1 : 1.8}
                      />
                      {item.label}
                      {count > 0 ? (
                        <span
                          className="ml-auto min-w-[20px] rounded-full bg-bad px-1.5 text-center text-[11px] font-semibold leading-5 text-white tnum"
                          aria-label={`${count} due`}
                        >
                          {count > 99 ? "99+" : count}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {plan ? <PlanChip plan={plan} /> : null}

      <div className="flex items-center gap-2.5 border-t border-line px-3.5 py-3">
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-gold-soft text-xs font-semibold text-gold-deep ring-1 ring-[var(--gold-line)]">
          {initials || "TC"}
        </span>
        <div className="min-w-0">
          {userName ? (
            <div className="truncate text-[13px] font-medium leading-tight text-ink">
              {userName}
            </div>
          ) : null}
          <div className="truncate text-[11.5px] leading-tight text-muted">
            {agencyName}
          </div>
        </div>
      </div>
    </aside>
  );
}

// Plan/trial status, always one glance away (like the best SaaS sidebars).
function PlanChip({ plan }: { plan: SidebarPlan }) {
  const pct = Math.min(
    100,
    Math.max(6, Math.round(((plan.trialDaysLeft ?? 0) / (plan.mandate ? TRIAL_MANDATE_DAYS : TRIAL_TOTAL_DAYS)) * 100))
  );
  const paidLabel = plan.tier === "PRO" ? "Pro" : "Starter";

  if (!plan.needsUpgrade && !plan.trialActive) {
    return (
      <div className="px-3 pb-2">
        <Link
          href="/settings/billing"
          className="flex items-center justify-between rounded-[9px] px-2.5 py-2 text-[12.5px] text-muted hover:bg-ink/[0.04] hover:text-ink"
        >
          <span>
            <span className="font-medium text-ink">{paidLabel}</span> plan
          </span>
          <span>Manage</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="px-3 pb-3">
      <div className="rounded-[12px] border border-line bg-paper p-3 shadow-[0_1px_2px_rgba(12,22,32,.04)]">
        {plan.needsUpgrade ? (
          <>
            <p className="text-[13px] font-medium text-ink">{plan.tier === "TRIAL" && plan.trialDaysLeft === null ? "Free trial" : "Plan inactive"}</p>
            <p className="mt-0.5 text-[12px] leading-snug text-muted">
              {plan.tier === "TRIAL" && plan.trialDaysLeft === null ? `${TRIAL_MANDATE_DAYS} days free, ₹0 today.` : "Unlock sharing and PDFs."}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-ink">Free trial</span>
              <span className="text-[12px] text-muted tnum">
                {plan.trialDaysLeft === 0
                  ? "Ends today"
                  : `${plan.trialDaysLeft} day${plan.trialDaysLeft === 1 ? "" : "s"} left`}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
              <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
        <Link
          href="/settings/billing"
          className="mt-2.5 flex items-center justify-center rounded-[9px] border border-[var(--gold-line)] bg-gold-soft px-3 py-1.5 text-[12.5px] font-medium text-gold-deep transition hover:bg-gold hover:text-[#1b1406]"
        >
          {plan.mandate
            ? "Manage plan"
            : plan.needsUpgrade && plan.tier === "TRIAL" && plan.trialDaysLeft === null
              ? "Start free trial"
              : "Choose a plan"}
        </Link>
      </div>
    </div>
  );
}
