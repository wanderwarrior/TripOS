import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { PLANS } from "@/lib/plans";
import { getEffectivePlan, supplierImportUsage } from "@/server/services/subscription";

// The agency's own month, from its real records, plus an upgrade hint only
// when a plan limit is close. Nothing is estimated.

function istMonthStart(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600000);
}

export async function MonthInReview({ agencyId, owner }: { agencyId: string; owner: boolean }) {
  const since = istMonthStart();
  const [trips, imports, accepted, usage, plan] = await Promise.all([
    prisma.trip.count({ where: { agencyId, deletedAt: null, createdAt: { gte: since } } }),
    prisma.supplierImport.count({ where: { agencyId, createdAt: { gte: since } } }),
    prisma.quote.count({ where: { trip: { agencyId }, acceptedAt: { gte: since } } }),
    supplierImportUsage(agencyId),
    getEffectivePlan(agencyId),
  ]);
  const nearImportLimit = owner && !usage.preview && plan.tier === "STARTER" && usage.limit > 0 && usage.used / usage.limit >= 0.8;
  if (!trips && !imports && !accepted && !nearImportLimit) return null;
  return (
    <section className="tc-card mb-6 p-5" aria-labelledby="month-h">
      <h2 id="month-h" className="text-sm font-medium text-ink">Your month in tripOS</h2>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
        {[
          ["Trips created", trips],
          ["Supplier quotes imported", imports],
          ["Proposals accepted", accepted],
        ].map(([label, n]) => (
          <div key={label as string}>
            <dt className="text-[11px] text-muted">{label}</dt>
            <dd className="tnum mt-0.5 font-display text-2xl text-ink">{n}</dd>
          </div>
        ))}
      </dl>
      {nearImportLimit && (
        <p className="mt-4 rounded-lg bg-gold-soft px-3 py-2 text-sm text-ink">
          You&rsquo;ve used {usage.used} of {usage.limit} AI supplier imports this month. Pro includes{" "}
          {PLANS.PRO.supplierImportsPerMonth}.{" "}
          <Link href="/settings/billing" className="underline">
            See plans
          </Link>
        </p>
      )}
    </section>
  );
}
