import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { getStatus, overall, type CheckState } from "@/server/services/status";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "System status",
  description: "Live status of tripOS: the app, database, payments, email, AI and daily jobs.",
  path: "/status",
});

const STYLE: Record<CheckState, { label: string; dot: string }> = {
  operational: { label: "Operational", dot: "bg-[var(--ok)]" },
  degraded: { label: "Degraded", dot: "bg-amber-500" },
  down: { label: "Down", dot: "bg-red-600" },
  not_configured: { label: "Not set up", dot: "bg-stone-400" },
};

export default async function StatusPage() {
  const s = await getStatus();
  const state = overall(s.checks);
  return (
    <MarketingShell>
      <section className="mx-auto max-w-2xl px-5 pb-20 pt-14 md:px-10">
        <h1 className="font-display text-4xl text-ink">System status</h1>
        <p className="mt-3 flex items-center gap-2 text-lg text-ink">
          <span className={`h-3 w-3 rounded-full ${STYLE[state].dot}`} aria-hidden />
          {state === "operational" ? "All checks passing" : state === "degraded" ? "Some checks need attention" : "Part of tripOS is down"}
        </p>
        <ul className="mt-8 divide-y divide-line rounded-2xl border border-line bg-paper">
          {s.checks.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-medium text-ink">{c.name}</p>
                <p className="text-sm text-muted">{c.detail}</p>
              </div>
              <span className="flex shrink-0 items-center gap-2 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${STYLE[c.state].dot}`} aria-hidden />
                {STYLE[c.state].label}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">
          Checked {s.checkedAt.slice(0, 19).replace("T", " ")} UTC from live checks on our servers. Something not working
          for you? <Link href="/contact" className="underline">Tell us</Link>.
        </p>
      </section>
    </MarketingShell>
  );
}
