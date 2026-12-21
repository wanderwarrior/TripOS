import "server-only";
// Payment ledger: every subscription charge Razorpay reports as paid, read
// back from Razorpay's API with our own keys (never from the browser or an
// unverified payload). This is the source of truth for revenue on the growth
// dashboard, for the owner's payment history, and for the purchase
// conversion sent to ad platforms (once per payment id).
//
// Read-only towards Razorpay: it never creates, charges, refunds or cancels.

import { Prisma, type PlanTier } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PLANS } from "@/lib/plans";
import { razorpayGet } from "./agency-billing";
import { trackServerEvent } from "./growth";
import { qualifyReferral } from "./referrals";
import { redeemPromoFor } from "./promos";

type RzInvoice = {
  id: string;
  subscription_id?: string | null;
  payment_id?: string | null;
  status: string;
  amount_paid?: number;
  currency?: string;
  paid_at?: number | null;
  short_url?: string | null;
};
type RzPayment = { id: string; status: string; amount: number; amount_refunded?: number; currency?: string };

/** The mandate's authentication charge (₹1–₹5, refunded) is not revenue. */
const MIN_CHARGE_PAISE = 10_000;

function tierForAmount(paise: number, fallback: PlanTier | null): PlanTier | null {
  for (const t of ["STARTER", "PRO"] as const) {
    if (paise === PLANS[t].priceMonthly * 100 || paise === PLANS[t].priceAnnual * 100) return t;
  }
  return fallback;
}

export type ReconcileResult = { added: number; refunds: number };

/**
 * Record paid invoices of one Razorpay subscription. New payments raise
 * subscription_first_payment (the agency's first ever) or subscription_renewed.
 * With checkRefunds, also re-reads recent payments for refunds.
 */
export async function reconcilePayments(
  subId: string,
  agencyId: string,
  opts: { checkRefunds?: boolean; plan?: PlanTier | null } = {},
): Promise<ReconcileResult> {
  if (!/^sub_[a-zA-Z0-9]+$/.test(subId)) return { added: 0, refunds: 0 };
  const res = await razorpayGet<{ items?: RzInvoice[] }>(`invoices?subscription_id=${subId}&count=100`);
  const paid = (res.items ?? [])
    .filter((i) => i.subscription_id === subId && i.status === "paid" && i.payment_id && (i.amount_paid ?? 0) >= MIN_CHARGE_PAISE)
    .sort((a, b) => (a.paid_at ?? 0) - (b.paid_at ?? 0));
  let added = 0;
  for (const inv of paid) {
    const paymentId = inv.payment_id!;
    if (!/^pay_[a-zA-Z0-9]+$/.test(paymentId)) continue;
    const exists = await prisma.billingPayment.findUnique({ where: { providerPaymentId: paymentId }, select: { id: true } });
    if (exists) continue;
    const amount = inv.amount_paid ?? 0;
    const paidAt = new Date((inv.paid_at ?? Math.floor(Date.now() / 1000)) * 1000);
    const plan = tierForAmount(amount, opts.plan ?? null);
    const interval = plan && amount === PLANS[plan].priceAnnual * 100 ? "annual" : "monthly";
    const before = await prisma.billingPayment.count({ where: { agencyId } });
    try {
      await prisma.billingPayment.create({
        data: {
          agencyId,
          providerPaymentId: paymentId,
          providerInvoiceId: inv.id,
          providerSubId: subId,
          plan,
          interval,
          amount,
          currency: inv.currency ?? "INR",
          status: "captured",
          paidAt,
          invoiceUrl: inv.short_url && /^https:\/\/(?:rzp\.io|razorpay\.com|[a-z0-9-]+\.razorpay\.com)\//.test(inv.short_url) ? inv.short_url : null,
          sequence: before + 1,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue; // a parallel sync stored it
      throw err;
    }
    added++;
    const first = before === 0;
    await trackServerEvent({
      name: first ? "subscription_first_payment" : "subscription_renewed",
      agencyId,
      dedupeKey: `pay_${paymentId}`,
      transactionId: paymentId,
      value: Math.round(amount / 100),
      currency: inv.currency ?? "INR",
      occurredAt: paidAt,
      props: { plan, interval, sequence: before + 1 },
    });
    if (first) {
      await qualifyReferral(agencyId).catch(() => {});
      await redeemPromoFor(agencyId).catch(() => {});
    }
  }
  let refunds = 0;
  if (opts.checkRefunds) {
    const recent = await prisma.billingPayment.findMany({
      where: { providerSubId: subId, paidAt: { gte: new Date(Date.now() - 60 * 86400000) }, status: { not: "refunded" } },
      select: { id: true, providerPaymentId: true, amountRefunded: true, amount: true, currency: true },
    });
    for (const p of recent) {
      const remote = await razorpayGet<RzPayment>(`payments/${p.providerPaymentId}`);
      const refunded = remote.amount_refunded ?? 0;
      const before = p.amountRefunded;
      if (remote.id !== p.providerPaymentId || refunded <= before) continue;
      const updated = await prisma.billingPayment.updateMany({
        where: { id: p.id, amountRefunded: before },
        data: { amountRefunded: refunded, status: refunded >= p.amount ? "refunded" : "partially_refunded" },
      });
      if (!updated.count) continue;
      refunds++;
      await trackServerEvent({
        name: "refund_completed",
        agencyId,
        dedupeKey: `refund_${p.providerPaymentId}_${refunded}`,
        transactionId: p.providerPaymentId,
        value: Math.round((refunded - before) / 100),
        currency: p.currency,
        props: { full: refunded >= p.amount },
      });
    }
  }
  return { added, refunds };
}

/** Never throws: for webhooks and owner actions, where billing state matters more. */
export async function reconcilePaymentsSafely(subId: string | null | undefined, agencyId: string, plan?: PlanTier | null) {
  if (!subId) return;
  try {
    await reconcilePayments(subId, agencyId, { plan });
  } catch (err) {
    console.warn("[ledger] not reconciled", subId, err instanceof Error ? err.message : "");
  }
}

/**
 * Daily: every subscription that is (or recently was) charging. Also picks up
 * refunds made in the Razorpay dashboard. Bounded, to fit the cron's time.
 */
export async function reconcileAllPayments(limit = 200) {
  const live = await prisma.subscription.findMany({
    where: { providerSubId: { startsWith: "sub_" }, OR: [{ firstPaidAt: { not: null } }, { pendingPlan: { not: null } }] },
    select: { agencyId: true, providerSubId: true, plan: true },
    orderBy: { updatedAt: "desc" },
    take: limit,
  });
  // Cancelled mandates drop off the subscription row; their recent payments
  // can still be refunded.
  const past = await prisma.billingPayment.findMany({
    where: { paidAt: { gte: new Date(Date.now() - 60 * 86400000) }, providerSubId: { not: null } },
    distinct: ["providerSubId"],
    select: { agencyId: true, providerSubId: true, plan: true },
    take: limit,
  });
  const seen = new Set<string>();
  const subs = [...live, ...past].filter((s) => s.providerSubId && !seen.has(s.providerSubId) && seen.add(s.providerSubId));
  let added = 0;
  let refunds = 0;
  let failed = 0;
  for (const s of subs) {
    try {
      const r = await reconcilePayments(s.providerSubId!, s.agencyId, { checkRefunds: true, plan: s.plan });
      added += r.added;
      refunds += r.refunds;
    } catch {
      failed++;
    }
  }
  return { checked: subs.length, added, refunds, failed };
}

export async function paymentHistory(agencyId: string) {
  return prisma.billingPayment.findMany({
    where: { agencyId },
    orderBy: { paidAt: "desc" },
    take: 24,
    select: { id: true, amount: true, currency: true, plan: true, interval: true, status: true, amountRefunded: true, paidAt: true, invoiceUrl: true },
  });
}
