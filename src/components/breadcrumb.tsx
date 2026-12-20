"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { NAV_GROUPS, isNavActive } from "@/lib/nav";

// Topbar breadcrumb: section › page. The section comes from the shared nav
// definition (so it always matches the active sidebar item) and links back;
// deeper pages get a plain-language second crumb ("Details", "New",
// "Proposal preview", "Billing").
export function Breadcrumb() {
  const pathname = usePathname() ?? "/dashboard";

  const items = NAV_GROUPS.flatMap((g) => g.items);
  const current =
    items.find((i) => i.href !== "/" && isNavActive(pathname, i.href)) ??
    items.find((i) => i.href === "/" && pathname === "/");

  const label = current?.label ?? "Dashboard";
  const sub = current ? subLabel(pathname.slice(current.href.length)) : null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="hidden md:flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground"
    >
      {sub && current ? (
        <>
          <Link href={current.href} className="rounded-md px-1.5 py-0.5 hover:bg-ink/[0.05] hover:text-ink">
            {label}
          </Link>
          <ChevronRight className="h-[13px] w-[13px] shrink-0 text-faint" />
          <b className="truncate px-1.5 font-semibold text-ink">{sub}</b>
        </>
      ) : (
        <b className="px-1.5 font-semibold text-ink">{label}</b>
      )}
    </nav>
  );
}

const NAMED: Record<string, string> = {
  new: "New",
  preview: "Proposal preview",
  edit: "Edit",
};

/** "/abc123/preview" → "Proposal preview"; "/billing" → "Billing"; "" → null. */
function subLabel(rest: string): string | null {
  const parts = rest.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const last = parts[parts.length - 1];
  if (NAMED[last]) return NAMED[last];
  // Record ids (cuid-like) read as "Details".
  if (/^[a-z0-9]{16,}$/i.test(last) || /\d/.test(last)) return "Details";
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/-/g, " ");
}
