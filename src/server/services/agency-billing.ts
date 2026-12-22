import "server-only";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { PLANS, TRIAL_MANDATE_DAYS } from "@/lib/plans";
import type { Subscription } from "@prisma/client";
import { getOrCreateSubscription, getEffectivePlan, isPreview } from "./subscription";
import { trackServerEvent } from "./growth";

const DAY_MS = 24 * 60 * 60 * 1000;

type Tier = "STARTER" | "PRO";
type Remote = {
  id: string; status: string; plan_id: string; quantity: number;
  notes: { agencyId: string }; short_url?: string; current_end?: number;
  paid_count: number; customer_id?: string; has_scheduled_changes?: boolean;
  start_at?: number;
};

/**
 * A new agency's first mandate starts a free trial: the first charge is
 * scheduled TRIAL_MANDATE_DAYS after checkout. One trial per agency; agencies
 * that already had a dated trial or a paid plan are charged at checkout.
 */
export function trialEligible(sub: Subscription) {
  return isPreview(sub) && !sub.firstPaidAt;
}

function config() {
  const env = process.env;
  const key = env.TRIPOS_RAZORPAY_KEY_ID;
  const secret = env.TRIPOS_RAZORPAY_KEY_SECRET;
  const webhook = env.TRIPOS_RAZORPAY_WEBHOOK_SECRET;
  const STARTER = env.TRIPOS_RAZORPAY_STARTER_PLAN_ID;
  const PRO = env.TRIPOS_RAZORPAY_PRO_PLAN_ID;
  const prefix = env.VERCEL_ENV === "production" ? "rzp_live_" : "rzp_test_";
  if (!key?.startsWith(prefix) || !secret || !webhook || !STARTER || !PRO ||
      STARTER === PRO || ![STARTER, PRO].every(id => /^plan_[a-zA-Z0-9]+$/.test(id))) return null;
  return { key, secret, webhook, STARTER, PRO };
}

export function billingReady() { return !!config(); }

/** Tier of a Razorpay plan id (null if it isn't one of ours). */
export function tierOfPlanId(planId: string | null | undefined): Tier | null {
  const cfg = config();
  if (!cfg || !planId) return null;
  return planId === cfg.STARTER ? "STARTER" : planId === cfg.PRO ? "PRO" : null;
}

/** Public key id for Razorpay's browser checkout (never the secret). */
export function checkoutKey() { return config()?.key ?? null; }

/**
 * Razorpay's in-page checkout only works on websites registered with the
 * merchant account: from any other host (Vercel previews, *.vercel.app) the
 * approval is declined and the account gets a risk alert (only the apex
 * thetripos.com is registered, not www). Elsewhere, send the
 * owner to Razorpay's hosted page instead.
 */
export function popupCheckoutHost(host: string | null | undefined) {
  const allowed = (process.env.TRIPOS_CHECKOUT_HOSTS || "thetripos.com")
    .split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
  return !!host && allowed.includes(host.toLowerCase().split(":")[0]);
}

export function validSignature(raw: string, signature: string) {
  const cfg = config();
  if (!cfg || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", cfg.webhook).update(raw).digest(), Buffer.from(signature, "hex"));
}

class RejectedRequest extends Error {}

/** Read-only Razorpay API call (for the payment ledger). */
export function razorpayGet<T>(path: string): Promise<T> {
  return api<T>(path);
}

async function api<T>(path: string, data?: object): Promise<T> {
  const cfg = config();
  if (!cfg) throw new Error("Billing unavailable");
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    method: data ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(9000),
    headers: { Authorization: "Basic " + Buffer.from(cfg.key + ":" + cfg.secret).toString("base64"),
      "Content-Type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  if ([400,401,403,404,422].includes(response.status)) throw new RejectedRequest();
  if (!response.ok) throw new Error("Billing provider error " + response.status);
  return response.json();
}

async function verifyPlan(tier: Tier) {
  const id = config()![tier];
  const p = await api<{id:string;period:string;interval:number;item:{amount:number;currency:string}}>("plans/" + id);
  if (p.id !== id || p.period !== "monthly" || p.interval !== 1 ||
      p.item.amount !== PLANS[tier].priceMonthly * 100 || p.item.currency !== "INR") {
    throw new Error("Provider plan mismatch");
  }
  return id;
}

function checkoutUrl(remote: Remote) {
  const url = new URL(remote.short_url || "");
  if (!["https://rzp.io", "https://razorpay.com", "https://pages.razorpay.com"].includes(url.origin)) {
    throw new Error("Unexpected checkout host");
  }
  return url.href;
}

export async function startCheckout(agencyId: string, tier: Tier, promo?: { code: string; providerOfferId: string } | null) {
  const sub = await getOrCreateSubscription(agencyId);
  const access = await getEffectivePlan(agencyId);
  // A dated trial without a mandate (a legacy trial, or one whose mandate was
  // cancelled) may subscribe early: the first charge stays at the trial's end.
  const keepTrial = access.trialActive && !!sub.trialEndsAt && !sub.firstPaidAt;
  if (!billingReady() || sub.providerSubId || !(access.needsUpgrade || keepTrial)) throw new Error("Already subscribed or unavailable");
  const plan_id = await verifyPlan(tier);
  const now = Date.now();
  let startAt = trialEligible(sub) ? now + TRIAL_MANDATE_DAYS * DAY_MS
    : keepTrial ? sub.trialEndsAt!.getTime() : null;
  if (startAt && startAt - now < 15 * 60 * 1000) startAt = null; // trial all but over
  const startSec = startAt ? Math.floor(startAt / 1000) : null;
  // Serialize owner clicks. Leave uncertain POST outcomes locked until
  // reconciled in the merchant dashboard instead of creating two mandates.
  const claim = "creating_" + randomUUID();
  const lock = await prisma.subscription.updateMany({
    where: { agencyId, providerSubId: null, updatedAt: sub.updatedAt },
    data: { providerSubId: claim },
  });
  if (!lock.count) throw new Error("Checkout already started");
  const remote = await api<Remote>("subscriptions", {
    plan_id, quantity: 1, total_count: 60, customer_notify: 1,
    expire_by: Math.min(Math.floor(now/1000) + 86400, startSec ?? Infinity),
    ...(startSec ? { start_at: startSec } : {}),
    // A Razorpay offer the founder created; Razorpay applies and enforces it.
    ...(promo ? { offer_id: promo.providerOfferId } : {}),
    notes: { agencyId, reference: claim, ...(promo ? { promo: promo.code } : {}) },
  }).catch(async error => {
    if (error instanceof RejectedRequest) {
      await prisma.subscription.updateMany({where:{agencyId,providerSubId:claim},data:{providerSubId:null}});
    }
    throw error;
  });
  if (!/^sub_[a-zA-Z0-9]+$/.test(remote.id) || remote.plan_id !== plan_id ||
      remote.notes?.agencyId !== agencyId || remote.quantity !== 1 ||
      (startSec !== null && remote.start_at !== startSec)) throw new Error("Incorrect subscription");
  // pendingPlan stays empty until the approved mandate is confirmed (see
  // syncSubscription): reminders, the trial banner and the day-7 hold rely on it.
  await prisma.subscription.update({where:{agencyId,providerSubId:claim},data:{providerSubId:remote.id,cancelAtPeriodEnd:false,pendingPlan:null,checkoutStartedAt:sub.checkoutStartedAt ?? new Date(),
    promoCode:promo?.code ?? null}});
  await trackServerEvent({name:"checkout_started",agencyId,dedupeKey:"checkout_started:"+remote.id,
    value:PLANS[tier].priceMonthly,props:{plan:tier,trial:!!startSec}});
  return checkoutUrl(remote);
}

// Re-fetch on every webhook. Never grant paid access on the checkout return,
// a signed stale event, a mandate authorization alone or a future unpaid
// period. An approved mandate whose first charge is in the future grants the
// free trial only, capped at the trial length.
export async function syncSubscription(id: string, action: "refresh" | "cancel" | "resume" = "refresh", opts: { reason?: string } = {}) {
  if (!/^sub_[a-zA-Z0-9]+$/.test(id)) throw new Error("Checkout reconciliation required");
  const sub = await prisma.subscription.findUnique({where:{providerSubId:id}});
  if (!sub) return;
  const remote = await api<Remote>("subscriptions/" + id);
  const cfg = config()!;
  const tier = remote.plan_id === cfg.STARTER ? "STARTER" : remote.plan_id === cfg.PRO ? "PRO" : null;
  if (!tier || remote.id !== id || remote.quantity !== 1 || remote.notes?.agencyId !== sub.agencyId) {
    throw new Error("Unmatched subscription");
  }
  const where = {agencyId:sub.agencyId,providerSubId:id,updatedAt:sub.updatedAt};
  const write = async (data: import("@prisma/client").Prisma.SubscriptionUpdateManyMutationInput) => {
    if (!(await prisma.subscription.updateMany({where,data})).count) throw new Error("Concurrent sync");
  };
  const state = remote.status;
  if (["expired","cancelled","completed"].includes(state)) {
    const paidThrough = sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > Date.now() && sub.status === "ACTIVE";
    await write({providerSubId:null, providerCustomerId:null, cancelAtPeriodEnd:false, pendingPlan:null,
      ...(state === "cancelled" && sub.firstPaidAt && !sub.cancelAtPeriodEnd ? {renewalStoppedAt:new Date()} : {}),
      ...(sub.plan === "TRIAL" ? {status:"TRIALING"} : {status:paidThrough ? "ACTIVE" : "CANCELLED", cancelAtPeriodEnd:!!paidThrough})});
    await trackServerEvent({name:"subscription_cancelled",agencyId:sub.agencyId,dedupeKey:"subscription_cancelled:"+id,
      props:{state,paid:!!sub.firstPaidAt,plan:sub.plan}});
    return;
  }
  if (action === "cancel") {
    const scheduled = state === "active";
    if (scheduled && sub.cancelAtPeriodEnd) return;
    await api("subscriptions/" + id + "/cancel",{cancel_at_cycle_end:scheduled ? 1 : 0});
    // The owner's own cancellation, with their reason (the provider's later
    // "cancelled" webhook then finds this event already stored).
    await trackServerEvent({name:"subscription_cancelled",agencyId:sub.agencyId,dedupeKey:"subscription_cancelled:"+id,
      props:{state:"owner",paid:!!sub.firstPaidAt,plan:sub.plan,reason:opts.reason?.slice(0,60) ?? null}});
    if (scheduled) await prisma.subscription.updateMany({where:{providerSubId:id},data:{cancelAtPeriodEnd:true,renewalStoppedAt:new Date()}});
    else await syncSubscription(id);
    return;
  }
  if (state === "created" || state === "authenticated") {
    if (action === "resume" && state === "created") {
      await verifyPlan(tier);
      return checkoutUrl(remote);
    }
    const startAt = (remote.start_at ?? 0) * 1000;
    if (state === "authenticated" && startAt > Date.now() &&
        sub.status === "TRIALING" && sub.plan === "TRIAL" && !sub.firstPaidAt) {
      const limit = sub.trialEndsAt ? sub.trialEndsAt.getTime() + 60_000
        : Date.now() + (TRIAL_MANDATE_DAYS + 1) * DAY_MS;
      if (startAt > limit) throw new Error("Unexpected trial length");
      const ends = sub.trialEndsAt ?? new Date(startAt);
      if (sub.trialEndsAt?.getTime() === ends.getTime() && sub.pendingPlan === tier) return;
      await write({trialEndsAt:ends, pendingPlan:tier});
      await trackServerEvent({name:"trial_started",agencyId:sub.agencyId,dedupeKey:"trial_started:"+sub.agencyId,
        props:{plan:tier}});
    }
    return;
  }
  const end = new Date((remote.current_end || 0)*1000);
  if (state === "active" && remote.paid_count > 0 && end.getTime() > Date.now()) {
    await verifyPlan(tier);
    if (sub.plan === tier && sub.status === "ACTIVE" && sub.currentPeriodEnd?.getTime() === end.getTime() &&
        !sub.trialEndsAt && !sub.pendingPlan && sub.firstPaidAt &&
        sub.providerCustomerId === (remote.customer_id || null)) return;
    await write({plan:tier,status:"ACTIVE",trialEndsAt:null,currentPeriodEnd:end,pendingPlan:null,pastDueAt:null,
      firstPaidAt:sub.firstPaidAt ?? new Date(), providerCustomerId:remote.customer_id || null});
  } else if (["pending","halted","paused"].includes(state)) {
    if (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() <= Date.now()) await write({status:"PAST_DUE",pastDueAt:sub.pastDueAt ?? new Date()});
    // A charge failed (pending = Razorpay is retrying; halted = retries used up).
    if (state !== "paused") {
      await trackServerEvent({name:"payment_failed",agencyId:sub.agencyId,
        dedupeKey:"payment_failed:"+id+":"+(remote.current_end ?? 0)+":"+state,props:{state,plan:tier}});
    }
  } else throw new Error("Awaiting confirmed paid period");
}

const CLAIM_RELEASE_MS = 25 * 60 * 60 * 1000;

/**
 * Daily safety net for missed webhooks (see /api/cron/billing). Re-reads from
 * Razorpay every autopay subscription whose trial or paid period has ended,
 * whose charge failed, or whose checkout was never confirmed, so a lost
 * webhook can't lock a paying agency out or leave a stale state. Read-only
 * towards Razorpay. Also releases checkout claims left by an uncertain create
 * response once Razorpay's 24-hour expire_by has passed: nobody ever got that
 * checkout link, so it can no longer be approved and the owner may retry.
 */
export async function resyncDueSubscriptions(limit = 100, now = new Date()) {
  if (!billingReady()) return { checked: 0, failed: 0, released: 0 };
  const released = (await prisma.subscription.updateMany({
    where: { providerSubId: { startsWith: "creating_" }, updatedAt: { lt: new Date(now.getTime() - CLAIM_RELEASE_MS) } },
    data: { providerSubId: null },
  })).count;
  const due = await prisma.subscription.findMany({
    where: {
      providerSubId: { startsWith: "sub_" },
      OR: [
        { status: "ACTIVE", currentPeriodEnd: { lte: now } },
        { status: "TRIALING", trialEndsAt: { lte: now } },
        { status: "TRIALING", pendingPlan: null },
        { status: "PAST_DUE" },
      ],
    },
    select: { providerSubId: true },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  let failed = 0;
  for (const s of due) {
    try {
      await syncSubscription(s.providerSubId!);
    } catch {
      failed++; // e.g. a renewal Razorpay hasn't charged yet; the next run retries
    }
  }
  return { checked: due.length, failed, released };
}
