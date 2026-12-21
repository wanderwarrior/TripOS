import "server-only";
// Referral programme. Every agency gets a code and a link
// (thetripos.com/?ref=CODE). A signup through the link is recorded as a
// Referral; it QUALIFIES only when the referred agency's first subscription
// payment is verified with Razorpay. Rewards are then given by the platform
// owner (owner console), never automatically, and only for qualified,
// reviewed referrals. Signals that suggest a self-referral are flagged.

import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notifyAdmin } from "@/lib/notify";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
const WEBMAIL = /^(?:gmail|googlemail|yahoo|outlook|hotmail|rediffmail|icloud|live|aol|proton(?:mail)?|zoho|ymail)\./;
const REWARD_KEY = "referrals.reward";
export const DEFAULT_REFERRAL_REWARD = "One month of your current plan free, after the agency you refer makes its first payment.";

function newCode() {
  return Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export async function getOrCreateReferralCode(agencyId: string): Promise<string> {
  const agency = await prisma.agency.findUnique({ where: { id: agencyId }, select: { referralCode: true } });
  if (agency?.referralCode) return agency.referralCode;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    try {
      const updated = await prisma.agency.updateMany({ where: { id: agencyId, referralCode: null }, data: { referralCode: code } });
      if (updated.count) return code;
      const again = await prisma.agency.findUnique({ where: { id: agencyId }, select: { referralCode: true } });
      if (again?.referralCode) return again.referralCode;
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    }
  }
  throw new Error("Couldn't create a referral code. Try again.");
}

export async function referralReward(): Promise<string> {
  const row = await prisma.platformSetting.findUnique({ where: { key: REWARD_KEY } }).catch(() => null);
  return row?.value?.trim() || DEFAULT_REFERRAL_REWARD;
}

export async function setReferralReward(text: string) {
  const value = text.trim().slice(0, 300);
  await prisma.platformSetting.upsert({ where: { key: REWARD_KEY }, update: { value }, create: { key: REWARD_KEY, value } });
}

const domainOf = (email: string) => email.toLowerCase().split("@")[1] ?? "";
const digits = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "").slice(-10);

/** At signup through a referral link. Never blocks signup. */
export async function recordReferralSignup(input: { code: string; agencyId: string; email: string; phone: string | null }) {
  const referrer = await prisma.agency.findUnique({
    where: { referralCode: input.code },
    select: {
      id: true,
      requestPhone: true,
      memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } },
    },
  });
  if (!referrer || referrer.id === input.agencyId) return;
  const flags: string[] = [];
  const domain = domainOf(input.email);
  if (domain && !WEBMAIL.test(domain) && referrer.memberships.some((m) => domainOf(m.user.email) === domain)) flags.push("same email domain");
  if (digits(input.phone).length === 10 && digits(input.phone) === digits(referrer.requestPhone)) flags.push("same phone");
  const recent = await prisma.referral.count({ where: { referrerAgencyId: referrer.id, createdAt: { gte: new Date(Date.now() - 86400000) } } });
  if (recent >= 5) flags.push("many signups in 24 hours");
  try {
    await prisma.referral.create({ data: { referrerAgencyId: referrer.id, referredAgencyId: input.agencyId, code: input.code, flags } });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
  }
}

/** On the referred agency's first verified payment. */
export async function qualifyReferral(referredAgencyId: string) {
  const updated = await prisma.referral.updateMany({
    where: { referredAgencyId, status: "SIGNED_UP" },
    data: { status: "QUALIFIED", qualifiedAt: new Date() },
  });
  if (updated.count) {
    await notifyAdmin("🎁 A referral qualified (first payment verified). Review it in Owner console → Growth → Referrals.").catch(() => {});
  }
}

export type ReferralSummary = { code: string; link: string; reward: string; signedUp: number; qualified: number; rewarded: number };

export async function referralSummary(agencyId: string, baseUrl: string): Promise<ReferralSummary> {
  const [code, reward, rows] = await Promise.all([
    getOrCreateReferralCode(agencyId),
    referralReward(),
    prisma.referral.groupBy({ by: ["status"], where: { referrerAgencyId: agencyId }, _count: true }),
  ]);
  const n = (s: string) => rows.find((r) => r.status === s)?._count ?? 0;
  return {
    code,
    link: `${baseUrl.replace(/\/$/, "")}/?ref=${code}`,
    reward,
    signedUp: rows.filter((r) => r.status !== "REJECTED").reduce((s, r) => s + r._count, 0),
    qualified: n("QUALIFIED") + n("REWARDED"),
    rewarded: n("REWARDED"),
  };
}
