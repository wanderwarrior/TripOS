import "server-only";
import type {
  PlanTier,
  Subscription,
  SubscriptionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PLANS, PREVIEW_SUPPLIER_IMPORTS, TRIAL_SUPPLIER_IMPORTS, type PlanFeatures } from "@/lib/plans";
import { UserError } from "@/lib/action-error";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;
// How long after a trial ends, or a paid period ends, we wait for the autopay
// charge to land before locking.
const CHARGE_WINDOW_MS = 36 * 60 * 60 * 1000;

/** Calendar days from today to `ends` in India time: 0 = ends today. */
function istDaysUntil(ends: Date, now: number) {
  const day = (ms: number) => Math.floor((ms + IST_OFFSET_MS) / DAY_MS);
  return Math.max(0, day(ends.getTime()) - day(now));
}

export type EffectivePlan = {
  /** The stored plan tier. */
  tier: PlanTier;
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  /** Whole days remaining on the trial (can be 0); null when not trialing. */
  trialDaysLeft: number | null;
  trialActive: boolean;
  /** Trial lapsed or subscription not active — surface an upgrade nudge. */
  needsUpgrade: boolean;
  /** Resolved feature access (trial = full; lapsed = graceful Starter). */
  features: PlanFeatures;
  /** Resolved seat allowance. */
  seats: number;
  /**
   * Delivery is blocked (PDFs, client links, new trips). Differs from
   * needsUpgrade only during the launch grace window for existing agencies.
   */
  locked: boolean;
  /** Existing agency inside the BILLING_GRACE_UNTIL window. */
  graceUntil: Date | null;
  /** The trial is backed by an approved autopay mandate (first charge at trial end). */
  mandate: boolean;
  /** Tier the mandate converts to at the end of the trial. */
  pendingPlan: PlanTier | null;
  /**
   * An autopay charge is due and not yet confirmed (the first charge after a
   * trial, or a renewal): access continues meanwhile, on the plan being charged.
   */
  chargePending: boolean;
};

type BasePlan = Omit<EffectivePlan, "locked" | "graceUntil" | "mandate" | "pendingPlan" | "chargePending">;

/**
 * Launch grace for agencies that existed before paid plans: until this date
 * (founder sets BILLING_GRACE_UNTIL at go-live, e.g. launch + 7 days) a lapsed
 * agency keeps delivering while it is told to pick a plan. New signups
 * (previews) never get it.
 */
export function billingGraceUntil(): Date | null {
  const raw = process.env.BILLING_GRACE_UNTIL;
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Returns the agency's subscription, lazily creating a fresh TRIAL the
 * first time we see an agency that doesn't have one (covers agencies that
 * existed before subscriptions shipped).
 */
export async function getOrCreateSubscription(
  agencyId: string
): Promise<Subscription> {
  const existing = await prisma.subscription.findUnique({
    where: { agencyId },
  });
  if (existing) return existing;
  return prisma.subscription.upsert({
    where: { agencyId }, update: {}, create: {
      agencyId,
      plan: "TRIAL",
      status: "TRIALING",
      trialEndsAt: null,
    },
  });
}

function resolveBase(sub: Subscription): BasePlan {
  const now = Date.now();

  if (sub.status === "ACTIVE" && ((!sub.providerSubId && !sub.cancelAtPeriodEnd) || (sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now))) {
    const def = PLANS[sub.plan] ?? PLANS.STARTER;
    return {
      tier: sub.plan,
      status: sub.status,
      trialEndsAt: null,
      trialDaysLeft: null,
      trialActive: false,
      needsUpgrade: false,
      features: def.features,
      seats: def.seats,
    };
  }

  if (sub.status === "TRIALING") {
    const ends = sub.trialEndsAt;
    if (!ends) return {
      tier: "TRIAL", status: sub.status, trialEndsAt: null, trialDaysLeft: null,
      trialActive: false, needsUpgrade: true, features: PLANS.STARTER.features, seats: 1,
    };
    const active = ends ? ends.getTime() > now : false;
    const daysLeft = ends ? istDaysUntil(ends, now) : 0;
    if (active) {
      return {
        tier: "TRIAL",
        status: sub.status,
        trialEndsAt: ends,
        trialDaysLeft: daysLeft,
        trialActive: true,
        needsUpgrade: false,
        features: PLANS.TRIAL.features,
        seats: PLANS.TRIAL.seats,
      };
    }
    // Trial lapsed — keep them working on Starter-level access, nudge upgrade.
    return {
      tier: "TRIAL",
      status: sub.status,
      trialEndsAt: ends,
      trialDaysLeft: 0,
      trialActive: false,
      needsUpgrade: true,
      features: PLANS.STARTER.features,
      seats: PLANS.STARTER.seats,
    };
  }

  // CANCELLED / EXPIRED / PAST_DUE — graceful Starter access + upgrade nudge.
  return {
    tier: sub.plan,
    status: sub.status,
    trialEndsAt: sub.trialEndsAt,
    trialDaysLeft: null,
    trialActive: false,
    needsUpgrade: true,
    features: PLANS.STARTER.features,
    seats: PLANS.STARTER.seats,
  };
}

function resolve(sub: Subscription): EffectivePlan {
  let base = resolveBase(sub);
  const grace = billingGraceUntil();
  const now = Date.now();
  // An autopay charge runs when the trial or the paid period ends, and its
  // webhook can take hours (UPI Autopay and card mandates debit after a bank
  // notice): don't lock a paying agency out while that charge is in flight. A
  // failed charge moves the subscription to PAST_DUE, which locks as usual.
  const autopay = !!sub.providerSubId?.startsWith("sub_");
  const inWindow = (end: Date | null) => !!end && end.getTime() <= now && now < end.getTime() + CHARGE_WINDOW_MS;
  const firstCharge = sub.status === "TRIALING" && !!sub.pendingPlan && autopay && inWindow(sub.trialEndsAt);
  const renewal = sub.status === "ACTIVE" && autopay && !sub.cancelAtPeriodEnd && inWindow(sub.currentPeriodEnd);
  const chargePending = firstCharge || renewal;
  if (chargePending) {
    // Access of the plan being charged, not the lapsed-trial fallback.
    const tier = firstCharge ? sub.pendingPlan! : sub.plan;
    const def = PLANS[tier] ?? PLANS.STARTER;
    base = { ...base, tier, needsUpgrade: false, features: def.features, seats: def.seats };
  }
  const inGrace =
    base.needsUpgrade && !isPreview(sub) && !!grace && grace.getTime() > now;
  return {
    ...base,
    chargePending,
    locked: base.needsUpgrade && !inGrace,
    graceUntil: inGrace ? grace : null,
    // pendingPlan is written only once Razorpay confirms the approved mandate,
    // so an opened but unapproved checkout never reads as autopay.
    mandate: base.trialActive && !!sub.providerSubId?.startsWith("sub_") && !!sub.pendingPlan,
    pendingPlan: sub.pendingPlan ?? null,
  };
}

export async function getEffectivePlan(
  agencyId: string
): Promise<EffectivePlan> {
  const sub = await getOrCreateSubscription(agencyId);
  return resolve(sub);
}

export async function hasFeature(
  agencyId: string,
  feature: keyof PlanFeatures
): Promise<boolean> {
  const plan = await getEffectivePlan(agencyId);
  return plan.features[feature];
}

/** Active (non-suspended) seats used vs the plan allowance. */
export async function seatUsage(agencyId: string): Promise<{
  used: number;
  max: number;
  atLimit: boolean;
}> {
  const [plan, used] = await Promise.all([
    getEffectivePlan(agencyId),
    prisma.membership.count({
      where: { agencyId, suspendedAt: null },
    }),
  ]);
  return { used, max: plan.seats, atLimit: used >= plan.seats };
}

/**
 * Throws when adding another seat would exceed the plan. Counts pending
 * invites too, so an agency can't overshoot by inviting past the cap.
 */
export async function assertSeatAvailable(agencyId: string): Promise<void> {
  const plan = await getEffectivePlan(agencyId);
  const [members, pendingInvites] = await Promise.all([
    prisma.membership.count({ where: { agencyId, suspendedAt: null } }),
    prisma.invite.count({ where: { agencyId, status: "PENDING" } }),
  ]);
  if (members + pendingInvites >= plan.seats) {
    throw new Error(
      `Your ${PLANS[plan.tier].name} plan includes ${plan.seats} seats. Upgrade to add more team members.`
    );
  }
}

export function isPreview(sub: Subscription) {
  return sub.status === "TRIALING" && sub.plan === "TRIAL" && !sub.trialEndsAt;
}

/**
 * The one trip a preview agency may finish and send for free: its first trip.
 * A preview has a single itinerary reservation (withGeneration), and both ways
 * of making a trip (AI brief, supplier import) spend it, so a new agency only
 * ever has this one. Older agencies that read as previews keep their first.
 */
export async function freeProposalTripId(agencyId: string): Promise<string | null> {
  const first = await prisma.trip.findFirst({
    where: { agencyId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return first?.id ?? null;
}

/**
 * What a delivery action touches. A preview agency may edit, price, share and
 * export its free trip; `ai` marks actions that call the AI (rewrite a day,
 * suggest activities), which stay part of the trial so the free proposal costs
 * no AI beyond the itinerary it already has.
 */
export type DeliveryTarget = { tripId?: string; quoteId?: string; ai?: boolean };

export type DeliveryCheck = { ok: true } | { ok: false; preview: boolean; message: string };

const LOCKED_MESSAGE = "Choose a plan in Billing to edit, share or export proposals.";
const NEXT_TRIP_MESSAGE = "Your first proposal is free. Start your 7-day free trial in Billing (₹0 today) to work on more trips.";
const AI_TRIAL_MESSAGE = "AI rewrites are part of the 7-day free trial. Start it in Billing (₹0 today), or edit the text yourself.";

export async function checkDelivery(agencyId: string, target?: DeliveryTarget): Promise<DeliveryCheck> {
  const sub = await getOrCreateSubscription(agencyId);
  if (!resolve(sub).locked) return { ok: true };
  if (!isPreview(sub)) return { ok: false, preview: false, message: LOCKED_MESSAGE };
  if (!target?.tripId && !target?.quoteId) return { ok: false, preview: true, message: NEXT_TRIP_MESSAGE };
  const tripId = target.tripId ?? (await prisma.quote.findFirst({
    where: { id: target.quoteId, trip: { agencyId } },
    select: { tripId: true },
  }))?.tripId;
  if (!tripId || tripId !== (await freeProposalTripId(agencyId))) {
    return { ok: false, preview: true, message: NEXT_TRIP_MESSAGE };
  }
  if (target.ai) return { ok: false, preview: true, message: AI_TRIAL_MESSAGE };
  return { ok: true };
}

/**
 * Throws unless the agency may deliver: a plan or trial, or (for a new
 * agency's free preview) work on its free trip. Pass the trip or quote the
 * action touches; without one a preview is refused.
 */
export async function requireDelivery(agencyId: string, target?: DeliveryTarget) {
  const check = await checkDelivery(agencyId, target);
  if (!check.ok) throw new UserError(check.message);
}

// Reserve before invoking AI. A failed generation or nested write returns the
// credit. Deleting a successful trip cannot reset the agency's allowance.
export async function withGeneration<T>(agencyId: string, run: () => Promise<T>): Promise<T> {
  const sub = await getOrCreateSubscription(agencyId);
  const plan = resolve(sub);
  const preview = isPreview(sub);
  if (!preview && plan.locked) throw new UserError("Choose a plan to create another trip.");
  // Free trials started under the autopay model (previewSignupAt) are capped at
  // Starter's allowance so a ₹0 mandate can't buy unlimited AI. Legacy dated
  // trials keep their unlimited allowance.
  const trialCap = plan.trialActive && sub.previewSignupAt ? PLANS.STARTER.aiItinerariesPerMonth : null;
  const limit = trialCap ?? PLANS[plan.tier].aiItinerariesPerMonth;
  if (!preview && limit === null) return run();
  const now = new Date();
  const month = new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 7);
  const base = { agencyId, plan: sub.plan, status: sub.status };
  if (!preview) {
    await prisma.subscription.updateMany({
      where: { ...base, OR: [{ generationMonth: null }, { generationMonth: { lt: month } }] },
      data: { generationMonth: month, generationCount: 0 },
    });
  }
  const reserved = await prisma.subscription.updateMany({
    where: preview ? { ...base, trialEndsAt: null, previewUsedAt: null }
      : { ...base, generationMonth: month, generationCount: { lt: limit! } },
    data: preview ? { previewUsedAt: now } : { generationCount: { increment: 1 } },
  });
  if (!reserved.count) throw new UserError(preview ? NEXT_TRIP_MESSAGE : "Monthly itinerary limit reached.");
  try {
    const result = await run();
    if (preview) {
      await prisma.subscription.updateMany({
        where: { agencyId, previewReadyAt: null },
        data: { previewReadyAt: new Date() },
      }).catch(() => console.warn("Preview milestone unavailable"));
    }
    return result;
  } catch (error) {
    await prisma.subscription.updateMany({
      where: preview ? { agencyId, previewUsedAt: now } : { agencyId, generationMonth: month, generationCount: { gt: 0 } },
      data: preview ? { previewUsedAt: null } : { generationCount: { decrement: 1 } },
    });
    throw error;
  }
}

function istMonth(now = new Date()) {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 7);
}

/** Supplier-quote imports allowed this month and used so far. */
export async function supplierImportUsage(agencyId: string): Promise<{ used: number; limit: number; preview: boolean }> {
  const sub = await getOrCreateSubscription(agencyId);
  const plan = resolve(sub);
  const preview = isPreview(sub);
  const limit = preview
    ? PREVIEW_SUPPLIER_IMPORTS
    : plan.trialActive && sub.previewSignupAt
      ? TRIAL_SUPPLIER_IMPORTS
      : PLANS[plan.tier].supplierImportsPerMonth;
  const key = preview ? "preview" : istMonth();
  return { used: sub.importMonth === key ? sub.importCount : 0, limit, preview };
}

/**
 * Meters AI reads of supplier quotes (the only part of the import that costs
 * money). Reserves one before `run`; returns it when `run` throws or reports
 * that no AI was used (`charged: false`), e.g. the plain-text reader.
 * Previews get a small lifetime allowance; locked agencies can't import.
 */
export async function withSupplierImport<T>(
  agencyId: string,
  run: () => Promise<{ value: T; charged: boolean }>,
): Promise<T> {
  const sub = await getOrCreateSubscription(agencyId);
  const plan = resolve(sub);
  const preview = isPreview(sub);
  if (!preview && plan.locked) throw new Error("Choose a plan in Billing to import supplier quotes.");
  const { limit } = await supplierImportUsage(agencyId);
  const key = preview ? "preview" : istMonth();
  const base = { agencyId, plan: sub.plan, status: sub.status };
  await prisma.subscription.updateMany({
    where: { ...base, OR: [{ importMonth: null }, { importMonth: { not: key } }] },
    data: { importMonth: key, importCount: 0 },
  });
  const reserved = await prisma.subscription.updateMany({
    where: { ...base, importMonth: key, importCount: { lt: limit } },
    data: { importCount: { increment: 1 } },
  });
  if (!reserved.count) {
    throw new Error(
      preview
        ? `Your ${PREVIEW_SUPPLIER_IMPORTS} free supplier imports are used. Start your free trial in Billing to import more.`
        : `You've used this month's ${limit} supplier quote imports. Paste the quote as text, or upgrade in Billing.`,
    );
  }
  const refund = () =>
    prisma.subscription.updateMany({
      where: { agencyId, importMonth: key, importCount: { gt: 0 } },
      data: { importCount: { decrement: 1 } },
    });
  try {
    const { value, charged } = await run();
    if (!charged) await refund();
    return value;
  } catch (error) {
    await refund();
    throw error;
  }
}
