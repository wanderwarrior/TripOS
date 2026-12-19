import { dueContacts } from "@/lib/due-contacts";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  ListChecks,
  UserPlus,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";

// "Your next best actions" — a prioritised, always-correct nudge list derived
// from live pipeline state, so a user (especially a new one) always knows the
// most useful thing to do right now. Each row only appears when it has a count
// > 0; when everything's clear it shows a calm all-done state.

type Action = {
  key: string;
  icon: typeof BellRing;
  label: string;
  href: string;
  tone: "gold" | "danger" | "default";
};

export async function NextBestActions() {
  const { agencyId } = await requireAgency();

  const [newLeads, dueFollowUps, awaitingVendors, overdueTasks, quotedNoBook] =
    await Promise.all([
      prisma.contact.count({
        where: { agencyId, deletedAt: null, status: "NEW" },
      }),
      prisma.contact.count({
        where: dueContacts(agencyId),
      }),
      prisma.vendorAssignment.count({
        where: {
          status: { in: ["PENDING", "REQUESTED"] },
          trip: { agencyId, deletedAt: null },
        },
      }),
      prisma.operationTask.count({
        where: {
          status: { in: ["PENDING", "IN_PROGRESS", "BLOCKED"] },
          dueDate: { lt: new Date() },
          trip: { agencyId, deletedAt: null },
        },
      }),
      prisma.trip.count({
        where: {
          agencyId,
          deletedAt: null,
          status: "QUOTED",
          bookings: { none: { status: { not: "CANCELLED" } } },
        },
      }),
    ]);

  const actions: (Action & { count: number })[] = [
    {
      key: "followups",
      icon: BellRing,
      count: dueFollowUps,
      label: `Call or message ${dueFollowUps} contact${dueFollowUps === 1 ? "" : "s"} with a reminder due`,
      href: "/contacts?due=1",
      tone: "gold",
    },
    {
      key: "newleads",
      icon: UserPlus,
      count: newLeads,
      label: `Reply to ${newLeads} new lead${newLeads === 1 ? "" : "s"}`,
      href: "/contacts",
      tone: "gold",
    },
    {
      key: "vendors",
      icon: Clock,
      count: awaitingVendors,
      label: `Chase ${awaitingVendors} supplier${awaitingVendors === 1 ? "" : "s"} for confirmation`,
      href: "/operations",
      tone: "default",
    },
    {
      key: "quoted",
      icon: ListChecks,
      count: quotedNoBook,
      label: `Nudge ${quotedNoBook} client${quotedNoBook === 1 ? "" : "s"} with a quote but no booking`,
      href: "/trips?status=QUOTED",
      tone: "default",
    },
    {
      key: "tasks",
      icon: Wallet,
      count: overdueTasks,
      label: `Finish ${overdueTasks} overdue operations task${overdueTasks === 1 ? "" : "s"}`,
      href: "/operations",
      tone: "danger",
    },
  ];

  const live = actions.filter((a) => a.count > 0).slice(0, 5);

  return (
    <section className="tc-card px-5 pb-2 pt-4">
      <h2 className="text-[15px] font-semibold text-ink">Suggested next steps</h2>

      {live.length === 0 ? (
        <div className="mt-2 mb-3 flex items-center gap-2.5 text-sm text-muted">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
          Nothing waiting on you right now.
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line/70">
          {live.map((a) => {
            const Icon = a.icon;
            return (
              <li key={a.key}>
                <Link
                  href={a.href}
                  className="group flex items-center gap-3 py-2.5 transition-colors hover:text-ink"
                >
                  <span
                    className={
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border " +
                      (a.tone === "danger"
                        ? "border-bad/30 bg-bad-soft text-bad"
                        : a.tone === "gold"
                          ? "border-[var(--gold-line)] bg-gold-soft text-gold-deep"
                          : "border-line bg-paper-2 text-ink-2")
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1 text-[13.5px] leading-snug text-ink-2 group-hover:text-ink">
                    {a.label}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-gold-deep" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
