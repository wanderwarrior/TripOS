import "server-only";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { PLANS } from "@/lib/plans";
import { getOrCreateSubscription, getEffectivePlan } from "./subscription";

type Tier = "STARTER" | "PRO";
type Remote = {
  id: string; status: string; plan_id: string; quantity: number;
  notes: { agencyId: string }; short_url?: string; current_end?: number;
  paid_count: number; customer_id?: string; has_scheduled_changes?: boolean;
};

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

export function validSignature(raw: string, signature: string) {
  const cfg = config();
  if (!cfg || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", cfg.webhook).update(raw).digest(), Buffer.from(signature, "hex"));
}

class RejectedRequest extends Error {}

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

export async function startCheckout(agencyId: string, tier: Tier) {
  const sub = await getOrCreateSubscription(agencyId);
  const access = await getEffectivePlan(agencyId);
  if (!billingReady() || sub.providerSubId || !access.needsUpgrade) throw new Error("Already subscribed or unavailable");
  const plan_id = await verifyPlan(tier);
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
    expire_by: Math.floor(Date.now()/1000) + 86400, notes: { agencyId, reference: claim },
  }).catch(async error => {
    if (error instanceof RejectedRequest) {
      await prisma.subscription.updateMany({where:{agencyId,providerSubId:claim},data:{providerSubId:null}});
    }
    throw error;
  });
  if (!/^sub_[a-zA-Z0-9]+$/.test(remote.id) || remote.plan_id !== plan_id ||
      remote.notes?.agencyId !== agencyId || remote.quantity !== 1) throw new Error("Incorrect subscription");
  await prisma.subscription.update({where:{agencyId,providerSubId:claim},data:{providerSubId:remote.id,cancelAtPeriodEnd:false,checkoutStartedAt:sub.checkoutStartedAt ?? new Date()}});
  return checkoutUrl(remote);
}

// Re-fetch on every webhook. Never grant on the checkout return, a signed
// stale event, a mandate authorization alone or a future unpaid period.
export async function syncSubscription(id: string, action: "refresh" | "cancel" | "resume" = "refresh") {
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
    await write({providerSubId:null, providerCustomerId:null, cancelAtPeriodEnd:false,
      ...(state === "cancelled" && sub.firstPaidAt && !sub.cancelAtPeriodEnd ? {renewalStoppedAt:new Date()} : {}),
      ...(sub.plan === "TRIAL" ? {status:"TRIALING"} : {status:paidThrough ? "ACTIVE" : "CANCELLED", cancelAtPeriodEnd:!!paidThrough})});
    return;
  }
  if (action === "cancel") {
    const scheduled = state === "active";
    if (scheduled && sub.cancelAtPeriodEnd) return;
    await api("subscriptions/" + id + "/cancel",{cancel_at_cycle_end:scheduled ? 1 : 0});
    if (scheduled) await prisma.subscription.updateMany({where:{providerSubId:id},data:{cancelAtPeriodEnd:true,renewalStoppedAt:new Date()}});
    else await syncSubscription(id);
    return;
  }
  if (state === "created" || state === "authenticated") {
    if (action === "resume" && state === "created") {
      await verifyPlan(tier);
      return checkoutUrl(remote);
    }
    return;
  }
  const end = new Date((remote.current_end || 0)*1000);
  if (state === "active" && remote.paid_count > 0 && end.getTime() > Date.now()) {
    await verifyPlan(tier);
    await write({plan:tier,status:"ACTIVE",trialEndsAt:null,currentPeriodEnd:end,
      firstPaidAt:sub.firstPaidAt ?? new Date(), providerCustomerId:remote.customer_id || null});
  } else if (["pending","halted","paused"].includes(state)) {
    if (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() <= Date.now()) await write({status:"PAST_DUE"});
  } else throw new Error("Awaiting confirmed paid period");
}
