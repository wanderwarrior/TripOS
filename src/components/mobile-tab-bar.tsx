"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, Compass, LayoutDashboard, Plus, Users } from "lucide-react";
import { isNavActive, type NavCounts } from "@/lib/nav";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/trips", label: "Trips", icon: Compass },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock, count: "followUpsDue" as const },
];

/**
 * Phone navigation: the four places agents go most, one thumb away, plus a
 * raised "New trip" button in the middle. Everything else stays in the menu
 * (MobileNav). Hidden from md up, where the sidebar takes over.
 */
export function MobileTabBar({
  counts,
  canCreate = true,
}: {
  counts?: NavCounts;
  canCreate?: boolean;
}) {
  const pathname = usePathname();
  // Full-screen flows (trip builder, preview) get the whole screen.
  if (pathname?.startsWith("/trips/new") || pathname?.endsWith("/preview")) return null;

  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);

  return (
    <nav
      aria-label="Quick navigation"
      className="mobile-tabs fixed inset-x-0 bottom-0 z-40 border-t border-line md:hidden print:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid h-[62px] max-w-md grid-cols-5 items-stretch px-1">
        {left.map((t) => (
          <Tab key={t.href} {...t} active={isNavActive(pathname, t.href)} />
        ))}
        <li className="flex items-start justify-center">
          {canCreate ? (
            <Link
              href="/trips/new"
              aria-label="New trip"
              className="-mt-4 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-ink text-canvas shadow-[0_8px_22px_-6px_rgba(12,22,32,.45)] ring-4 ring-canvas transition active:scale-95"
            >
              <Plus className="h-6 w-6" strokeWidth={2.4} />
            </Link>
          ) : null}
        </li>
        {right.map((t) => (
          <Tab
            key={t.href}
            {...t}
            active={isNavActive(pathname, t.href)}
            badge={t.count ? counts?.[t.count] ?? 0 : 0}
          />
        ))}
      </ul>
    </nav>
  );
}

function Tab({
  href,
  label,
  icon: Icon,
  active,
  badge = 0,
}: {
  href: string;
  label: string;
  icon: typeof Compass;
  active: boolean;
  badge?: number;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex h-full flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors",
          active ? "text-ink" : "text-muted"
        )}
      >
        <span className="relative">
          <Icon className={cn("h-[21px] w-[21px]", active && "text-gold-deep")} strokeWidth={active ? 2.2 : 1.8} />
          {badge > 0 ? (
            <span className="absolute -right-2.5 -top-1.5 min-w-[17px] rounded-full bg-bad px-1 text-center text-[10px] font-semibold leading-[17px] text-white tnum">
              {badge > 99 ? "99+" : badge}
            </span>
          ) : null}
        </span>
        {label}
      </Link>
    </li>
  );
}
