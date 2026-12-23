"use server";
// Owner console → Growth: ad spend entry, experiments, referral review and
// promo codes. Platform admins only (env allowlist).

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { EXPERIMENTS } from "@/lib/experiments";
import { setActiveExperiments } from "@/server/experiments";
import { setReferralReward } from "@/server/services/referrals";

const PAGE = "/admin/growth";

const spendSchema = z.object({
  month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, "Month as YYYY-MM"),
  channel: z.enum(["google", "meta", "other"]),
  campaign: z.string().trim().max(120).optional(),
  amount: z.coerce.number().int().min(1).max(10_000_000),
  note: z.string().trim().max(300).optional(),
});

export async function addAdSpendAction(form: FormData) {
  const admin = await requirePlatformAdmin();
  const data = spendSchema.parse({
    month: form.get("month"),
    channel: form.get("channel"),
    campaign: form.get("campaign") || undefined,
    amount: form.get("amount"),
    note: form.get("note") || undefined,
  });
  await prisma.adSpend.create({ data: { ...data, source: "manual", createdBy: admin.email } });
  revalidatePath(PAGE);
}

export async function deleteAdSpendAction(form: FormData) {
  await requirePlatformAdmin();
  const id = z.string().min(1).max(40).parse(form.get("id"));
  await prisma.adSpend.delete({ where: { id } });
  revalidatePath(PAGE);
}

export async function setExperimentsAction(form: FormData) {
  await requirePlatformAdmin();
  const on = EXPERIMENTS.filter((e) => form.get(`exp_${e.id}`) === "on").map((e) => e.id);
  await setActiveExperiments(on);
  revalidateTag("platform-settings");
  revalidatePath(PAGE);
  revalidatePath("/");
  revalidatePath("/pricing");
}

export async function reviewReferralAction(form: FormData) {
  const admin = await requirePlatformAdmin();
  const id = z.string().min(1).max(40).parse(form.get("id"));
  const decision = z.enum(["reward", "reject"]).parse(form.get("decision"));
  const note = z.string().trim().max(300).optional().parse(form.get("note") || undefined);
  if (decision === "reward") {
    // Only a referral whose referred agency's first payment was verified.
    const updated = await prisma.referral.updateMany({
      where: { id, status: "QUALIFIED" },
      data: { status: "REWARDED", rewardedAt: new Date(), rewardNote: note ? `${note} (by ${admin.email})` : `by ${admin.email}` },
    });
    if (!updated.count) throw new Error("Only qualified referrals (first payment verified) can be rewarded.");
  } else {
    await prisma.referral.updateMany({
      where: { id, status: { in: ["SIGNED_UP", "QUALIFIED"] } },
      data: { status: "REJECTED", rewardNote: note ? `${note} (by ${admin.email})` : `by ${admin.email}` },
    });
  }
  revalidatePath(PAGE);
}

export async function setReferralRewardAction(form: FormData) {
  await requirePlatformAdmin();
  const text = z.string().trim().min(10).max(300).parse(form.get("reward"));
  await setReferralReward(text);
  revalidatePath(PAGE);
}

const promoSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/, "3–24 letters, numbers, - or _"),
  description: z.string().trim().min(3).max(200),
  providerOfferId: z.string().trim().regex(/^offer_[A-Za-z0-9]+$/, "Razorpay offer id (offer_…)"),
  plans: z.array(z.enum(["STARTER", "PRO"])),
  startsAt: z.string().optional(),
  endsAt: z.string().min(1, "Give the offer a real end date"),
  maxRedemptions: z.coerce.number().int().min(1).max(100000).optional(),
});

/** IST date (YYYY-MM-DD) → the start of that day, or of the next day for an end date. */
function istDay(v: string | undefined, end = false) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00+05:30`);
  return end ? new Date(d.getTime() + 86400000) : d;
}

export async function createPromoAction(form: FormData) {
  await requirePlatformAdmin();
  const data = promoSchema.parse({
    code: form.get("code"),
    description: form.get("description"),
    providerOfferId: form.get("providerOfferId"),
    plans: form.getAll("plans"),
    startsAt: form.get("startsAt") || undefined,
    endsAt: form.get("endsAt"),
    maxRedemptions: form.get("maxRedemptions") || undefined,
  });
  const endsAt = istDay(data.endsAt, true);
  if (!endsAt || endsAt <= new Date()) throw new Error("The end date must be in the future.");
  await prisma.promoCode.create({
    data: {
      code: data.code,
      description: data.description,
      providerOfferId: data.providerOfferId,
      plans: data.plans,
      startsAt: istDay(data.startsAt),
      endsAt,
      maxRedemptions: data.maxRedemptions ?? null,
    },
  });
  revalidatePath(PAGE);
}

export async function togglePromoAction(form: FormData) {
  await requirePlatformAdmin();
  const id = z.string().min(1).max(40).parse(form.get("id"));
  const active = form.get("active") === "true";
  await prisma.promoCode.update({ where: { id }, data: { active } });
  revalidatePath(PAGE);
}
