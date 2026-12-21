import "server-only";
// Owner growth dashboard. Every number says what it is:
//   actual   — from the payment ledger (charges Razorpay confirmed) or live
//              subscription rows;
//   counted  — events we recorded (visits are sessions, not people);
//   estimate — derived (list-price MRR, churn, LTV, CAC): shown with the
//              inputs, and "not enough data" when the inputs are too thin.
// Nothing here is invented: an empty table shows zeros.

import { prisma } from "@/lib/prisma";
import type { PlanTier } from "@prisma/client";
import { PLANS } from "@/lib/plans";
import { EXPERIMENTS, controlOf } from "@/lib/experiments";
import { CANCEL_REASONS, type GrowthEventName } from "@/lib/growth-events";

const DAY = 86400000;
const PAID_MEDIA = new Set(["cpc", "ppc", "paid", "paid_social", "paidsocial", "display", "cpm"]);
const rupees = (paise: number) => Math.round(paise / 100);

export type Metric = { value: number | null; kind: "actual" | "counted" | "estimate"; note?: string };

function monthKey(d: Date) {
  // IST month, as the founder records ad spend.
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthsBetween(from: Date, to: Date): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  while (d <= to) {
    out.push(monthKey(new Date(d.getTime() + DAY)));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return [...new Set(out)];
}

export async function getGrowthDashboard(days = 30, now = new Date()) {
  const since = new Date(now.getTime() - days * DAY);
  const period = { gte: since, lte: now };

  const [payments, payingSubs, trials, pastDue, stopped, attributions, events, spend, cancelEvents] = await Promise.all([
    prisma.billingPayment.findMany({
      where: { paidAt: period },
      select: { agencyId: true, amount: true, amountRefunded: true, plan: true, sequence: true, paidAt: true },
    }),
    prisma.subscription.findMany({
      where: {
        status: "ACTIVE", plan: { in: ["STARTER", "PRO"] }, cancelAtPeriodEnd: false,
        firstPaidAt: { not: null }, providerSubId: { startsWith: "sub_" }, currentPeriodEnd: { gt: now },
      },
      select: { plan: true, agencyId: true },
    }),
    prisma.subscription.count({ where: { status: "TRIALING", pendingPlan: { not: null }, trialEndsAt: { gt: now } } }),
    prisma.subscription.count({ where: { status: "PAST_DUE" } }),
    prisma.subscription.count({ where: { renewalStoppedAt: period, firstPaidAt: { not: null } } }),
    prisma.marketingAttribution.findMany({
      where: { createdAt: period },
      select: {
        agencyId: true, firstSource: true, firstMedium: true, firstCampaign: true, lastSource: true, lastMedium: true,
        lastCampaign: true, experiments: true, agency: { select: { subscription: { select: { firstPaidAt: true } } } },
      },
    }),
    prisma.growthEvent.groupBy({ by: ["name"], where: { createdAt: period }, _count: { _all: true } }),
    prisma.adSpend.findMany({ where: { month: { in: monthsBetween(since, now) } } }),
    prisma.growthEvent.findMany({ where: { name: "subscription_cancelled", createdAt: period }, select: { props: true } }),
  ]);

  const count = (n: GrowthEventName) => events.find((e) => e.name === n)?._count._all ?? 0;

  // --- actual revenue (ledger) -------------------------------------------
  const gross = payments.reduce((s, p) => s + p.amount, 0);
  const refunded = payments.reduce((s, p) => s + p.amountRefunded, 0);
  const firstPayments = payments.filter((p) => p.sequence === 1);
  const byPlan = (["STARTER", "PRO"] as const).map((plan) => ({
    plan,
    revenue: rupees(payments.filter((p) => p.plan === plan).reduce((s, p) => s + p.amount - p.amountRefunded, 0)),
    payments: payments.filter((p) => p.plan === plan).length,
  }));

  // Revenue by the source that first brought the agency.
  const paidAgencyIds = [...new Set(payments.map((p) => p.agencyId))];
  const payerAttr = paidAgencyIds.length
    ? await prisma.marketingAttribution.findMany({
        where: { agencyId: { in: paidAgencyIds } },
        select: { agencyId: true, firstSource: true, firstMedium: true },
      })
    : [];
  const srcOf = new Map(payerAttr.map((a) => [a.agencyId, `${a.firstSource ?? "direct"} / ${a.firstMedium ?? "none"}`]));
  const revenueBySource = new Map<string, number>();
  for (const p of payments) {
    const k = srcOf.get(p.agencyId) ?? "unknown (before tracking)";
    revenueBySource.set(k, (revenueBySource.get(k) ?? 0) + p.amount - p.amountRefunded);
  }

  // --- registrations and paid conversions by source ------------------------
  type SourceRow = { key: string; signups: number; paid: number };
  const bySource = (pick: (a: (typeof attributions)[number]) => string) => {
    const m = new Map<string, SourceRow>();
    for (const a of attributions) {
      const key = pick(a);
      const row = m.get(key) ?? { key, signups: 0, paid: 0 };
      row.signups++;
      if (a.agency.subscription?.firstPaidAt) row.paid++;
      m.set(key, row);
    }
    return [...m.values()].sort((x, y) => y.signups - x.signups);
  };
  const firstTouch = bySource((a) => `${a.firstSource ?? "direct"} / ${a.firstMedium ?? "none"}`);
  const lastTouch = bySource((a) => `${a.lastSource ?? "direct"} / ${a.lastMedium ?? "none"}`);
  const campaigns = bySource((a) => a.lastCampaign ?? a.firstCampaign ?? "(none)").filter((r) => r.key !== "(none)");

  // --- estimates ------------------------------------------------------------
  const mrr = payingSubs.reduce((s, x) => s + PLANS[x.plan as PlanTier].priceMonthly, 0);
  const paying = payingSubs.length;
  const monthlyChurn = paying + stopped > 0 && paying >= 5 ? (stopped / (paying + stopped)) * (30 / days) : null;
  const netRevenue = rupees(gross - refunded);
  const arpa = paying ? mrr / paying : null;
  const ltv = arpa && monthlyChurn && monthlyChurn > 0 ? Math.round(arpa / monthlyChurn) : null;
  const spendTotal = spend.reduce((s, x) => s + x.amount, 0);
  const paidSignupsPaying = attributions.filter(
    (a) => PAID_MEDIA.has((a.firstMedium ?? "").toLowerCase()) && a.agency.subscription?.firstPaidAt,
  ).length;
  const newPaying = firstPayments.length;
  const cac = spendTotal > 0 && newPaying > 0 ? Math.round(spendTotal / newPaying) : null;
  const paidMediaRevenue = [...revenueBySource.entries()]
    .filter(([k]) => PAID_MEDIA.has(k.split(" / ")[1] ?? ""))
    .reduce((s, [, v]) => s + v, 0);
  const roi = spendTotal > 0 ? Math.round(((rupees(paidMediaRevenue) - spendTotal) / spendTotal) * 100) : null;
  const renewals = payments.filter((p) => (p.sequence ?? 0) > 1).length;
  const renewalRate = renewals + stopped >= 5 ? Math.round((renewals / (renewals + stopped)) * 100) : null;

  // --- cancellations ------------------------------------------------------
  const reasons = new Map<string, number>();
  for (const e of cancelEvents) {
    const id = (e.props as { reason?: string | null } | null)?.reason ?? null;
    const label = CANCEL_REASONS.find((r) => r.id === id)?.label ?? (id ? id : "No reason given / provider");
    reasons.set(label, (reasons.get(label) ?? 0) + 1);
  }

  // --- experiments: exposures (sessions) and outcomes (agencies) ----------
  const exposureRows = await prisma.growthEvent.findMany({
    where: { name: "experiment_exposure", createdAt: period },
    select: { props: true },
  });
  const experiments = EXPERIMENTS.map((exp) => ({
    id: exp.id,
    title: exp.title,
    variants: exp.variants.map((v) => {
      const exposures = exposureRows.filter((r) => {
        const p = r.props as { experiment?: string; variant?: string } | null;
        return p?.experiment === exp.id && p?.variant === v.id;
      }).length;
      const signedUp = attributions.filter((a) => {
        const x = (a.experiments ?? {}) as Record<string, string>;
        return (x[exp.id] ?? null) === v.id;
      });
      return {
        id: v.id,
        label: v.label,
        control: v.id === controlOf(exp.id),
        exposures,
        signups: signedUp.length,
        paid: signedUp.filter((a) => a.agency.subscription?.firstPaidAt).length,
      };
    }),
  }));

  return {
    days,
    since,
    funnel: [
      { label: "Visits (sessions)", value: count("landing_page_viewed") },
      { label: "Pricing viewed", value: count("pricing_viewed") },
      { label: "Sign-up started", value: count("registration_started") },
      { label: "Registered", value: count("registration_completed") },
      { label: "First itinerary", value: count("first_itinerary_generated") },
      { label: "Supplier PDF imported", value: count("supplier_pdf_imported") },
      { label: "Proposal shared", value: count("proposal_shared") },
      { label: "Trial started (autopay)", value: count("trial_started") },
      { label: "Checkout started", value: count("checkout_started") },
      { label: "First payment", value: count("subscription_first_payment") },
    ],
    actual: {
      netRevenue: { value: netRevenue, kind: "actual" } as Metric,
      grossRevenue: { value: rupees(gross), kind: "actual" } as Metric,
      refunded: { value: rupees(refunded), kind: "actual" } as Metric,
      newPaying: { value: newPaying, kind: "actual" } as Metric,
      renewals: { value: renewals, kind: "actual" } as Metric,
      paying: { value: paying, kind: "actual", note: "renewing now" } as Metric,
      activeTrials: { value: trials, kind: "actual", note: "autopay approved" } as Metric,
      pastDue: { value: pastDue, kind: "actual" } as Metric,
      failedPayments: { value: count("payment_failed"), kind: "counted" } as Metric,
      cancellations: { value: stopped, kind: "actual", note: "paid agencies that stopped renewal" } as Metric,
      registrations: { value: attributions.length, kind: "actual" } as Metric,
      paidSignupsPaying: { value: paidSignupsPaying, kind: "actual" } as Metric,
    },
    estimates: {
      mrr: { value: mrr, kind: "estimate", note: "list prices × renewing subscriptions" } as Metric,
      arr: { value: mrr * 12, kind: "estimate", note: "MRR × 12" } as Metric,
      monthlyChurn: {
        value: monthlyChurn == null ? null : Math.round(monthlyChurn * 1000) / 10,
        kind: "estimate",
        note: monthlyChurn == null ? "needs 5+ paying agencies" : `${stopped} stopped of ${paying + stopped}`,
      } as Metric,
      renewalRate: { value: renewalRate, kind: "estimate", note: renewalRate == null ? "needs 5+ renewals or stops" : undefined } as Metric,
      ltv: { value: ltv, kind: "estimate", note: ltv == null ? "needs churn data" : "ARPA ÷ monthly churn" } as Metric,
      cac: { value: cac, kind: "estimate", note: cac == null ? "enter ad spend; needs a first payment" : "ad spend you entered ÷ new paying agencies" } as Metric,
      ltvToCac: { value: ltv && cac ? Math.round((ltv / cac) * 10) / 10 : null, kind: "estimate" } as Metric,
      roi: { value: roi, kind: "estimate", note: roi == null ? "enter ad spend" : "paid-media revenue vs ad spend, %" } as Metric,
    },
    byPlan,
    revenueBySource: [...revenueBySource.entries()].map(([key, v]) => ({ key, revenue: rupees(v) })).sort((a, b) => b.revenue - a.revenue),
    firstTouch,
    lastTouch,
    campaigns,
    reasons: [...reasons.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    spend: { total: spendTotal, rows: spend.sort((a, b) => b.month.localeCompare(a.month)) },
    experiments,
  };
}

/** Monthly signup cohorts: how many ever paid, and how many are paying now (actual). */
export async function getCohorts(months = 6, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const agencies = await prisma.agency.findMany({
    where: { createdAt: { gte: start } },
    select: {
      createdAt: true,
      subscription: { select: { firstPaidAt: true, status: true, plan: true, currentPeriodEnd: true, providerSubId: true } },
    },
  });
  const rows = new Map<string, { month: string; signups: number; everPaid: number; payingNow: number }>();
  for (const a of agencies) {
    const k = monthKey(a.createdAt);
    const r = rows.get(k) ?? { month: k, signups: 0, everPaid: 0, payingNow: 0 };
    r.signups++;
    const s = a.subscription;
    if (s?.firstPaidAt) r.everPaid++;
    if (s?.firstPaidAt && s.status === "ACTIVE" && s.currentPeriodEnd && s.currentPeriodEnd > now) r.payingNow++;
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Agencies that went quiet: signed up 7+ days ago, nothing created in 14 days (actual). */
export async function getInactiveAgencies(limit = 20, now = new Date()) {
  const quietSince = new Date(now.getTime() - 14 * DAY);
  const agencies = await prisma.agency.findMany({
    where: {
      createdAt: { lte: new Date(now.getTime() - 7 * DAY) },
      trips: { none: { createdAt: { gte: quietSince } } },
    },
    select: {
      id: true,
      name: true,
      createdAt: true,
      subscription: { select: { plan: true, status: true, firstPaidAt: true } },
      _count: { select: { trips: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return agencies;
}
