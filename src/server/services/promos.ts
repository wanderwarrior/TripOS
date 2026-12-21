import "server-only";
// Promo codes. A code only applies a discount that exists as a Razorpay offer
// (created by the founder in the Razorpay dashboard, "applicable on
// subscriptions"); tripOS passes its offer_id when the mandate is created, and
// Razorpay applies and enforces it. Start and end dates are real: an expired
// code is refused, never extended silently.

import { prisma } from "@/lib/prisma";

export type Promo = { code: string; providerOfferId: string; description: string; endsAt: Date | null };

export function normalizePromo(code: unknown): string | null {
  const c = typeof code === "string" ? code.trim().toUpperCase() : "";
  return /^[A-Z0-9_-]{3,24}$/.test(c) ? c : null;
}

export async function findPromo(raw: unknown, tier: "STARTER" | "PRO", now = new Date()): Promise<Promo | null> {
  const code = normalizePromo(raw);
  if (!code) return null;
  const p = await prisma.promoCode.findUnique({ where: { code } });
  if (!p || !p.active || !p.providerOfferId || !/^offer_[A-Za-z0-9]+$/.test(p.providerOfferId)) return null;
  if (p.startsAt && p.startsAt > now) return null;
  if (p.endsAt && p.endsAt <= now) return null;
  if (p.maxRedemptions != null && p.redemptions >= p.maxRedemptions) return null;
  if (p.plans.length && !p.plans.includes(tier)) return null;
  return { code: p.code, providerOfferId: p.providerOfferId, description: p.description, endsAt: p.endsAt };
}

export async function hasActivePromos(now = new Date()) {
  return (
    (await prisma.promoCode.count({
      where: { active: true, providerOfferId: { not: null }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    })) > 0
  );
}

/** On the first verified payment of a subscription that used a code. */
export async function redeemPromoFor(agencyId: string) {
  const sub = await prisma.subscription.findUnique({ where: { agencyId }, select: { promoCode: true } });
  if (sub?.promoCode) await prisma.promoCode.updateMany({ where: { code: sub.promoCode }, data: { redemptions: { increment: 1 } } });
}
