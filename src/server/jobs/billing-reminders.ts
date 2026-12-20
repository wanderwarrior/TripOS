import "server-only";
import { prisma } from "@/lib/prisma";
import { billingNoticeEmail, sendEmail, trialReminderEmail } from "@/lib/email";
import { PLANS, TRIAL_REMINDER_DAYS_BEFORE, formatPlanPrice } from "@/lib/plans";
import { billingGraceUntil } from "@/server/services/subscription";

// Daily billing emails (see /api/cron/billing). Each row is claimed before
// sending so overlapping runs never double-send; a claim is released when no
// owner could be emailed, so the next run retries.

const HOUR = 60 * 60 * 1000;
const BATCH = 200;

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://thetripos.com").replace(/\/$/, "");
}

export function formatDay(d: Date) {
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

async function emailOwners(agencyId: string, mail: { subject: string; html: string; text: string }) {
  const owners = await prisma.membership.findMany({
    where: { agencyId, role: "OWNER", suspendedAt: null },
    select: { user: { select: { email: true } } },
  });
  let sent = 0;
  for (const o of owners) {
    if (o.user.email && (await sendEmail({ to: o.user.email, ...mail })).ok) sent++;
  }
  return sent;
}

/** ~TRIAL_REMINDER_DAYS_BEFORE days before an autopay trial's first charge. */
export async function sendTrialReminders(now = new Date()) {
  const due = await prisma.subscription.findMany({
    where: {
      status: "TRIALING",
      plan: "TRIAL",
      pendingPlan: { not: null },
      trialReminderAt: null,
      providerSubId: { startsWith: "sub_" },
      trialEndsAt: {
        gt: new Date(now.getTime() + 12 * HOUR),
        lte: new Date(now.getTime() + (TRIAL_REMINDER_DAYS_BEFORE * 24 + 12) * HOUR),
      },
    },
    select: { agencyId: true, trialEndsAt: true, pendingPlan: true, agency: { select: { name: true } } },
    take: BATCH,
  });
  let sent = 0;
  for (const s of due) {
    const claim = await prisma.subscription.updateMany({
      where: { agencyId: s.agencyId, trialReminderAt: null },
      data: { trialReminderAt: now },
    });
    if (!claim.count) continue;
    const plan = PLANS[s.pendingPlan!];
    const ok = await emailOwners(
      s.agencyId,
      trialReminderEmail({
        agencyName: s.agency.name,
        planName: plan.name,
        amount: formatPlanPrice(plan.priceMonthly),
        chargeDate: formatDay(s.trialEndsAt!),
        billingUrl: appUrl() + "/settings/billing",
      })
    );
    if (ok) sent++;
    else
      await prisma.subscription.updateMany({
        where: { agencyId: s.agencyId, trialReminderAt: now },
        data: { trialReminderAt: null },
      });
  }
  return { due: due.length, sent };
}

/**
 * One-time notice for agencies from before paid plans, while the launch grace
 * window (BILLING_GRACE_UNTIL) is open: dated trials without a mandate, and
 * lapsed or cancelled plans. Paid, manual and autopay agencies are skipped.
 */
export async function sendBillingNotices(now = new Date()) {
  const grace = billingGraceUntil();
  if (!grace || grace.getTime() <= now.getTime()) return { due: 0, sent: 0, skipped: "no grace window" };
  const due = await prisma.subscription.findMany({
    where: {
      billingNoticeAt: null,
      providerSubId: null,
      // Agencies that signed up under paid plans already saw the terms at
      // signup, even if they started and cancelled an autopay trial.
      previewSignupAt: null,
      OR: [
        { status: "TRIALING", trialEndsAt: { not: null } },
        { status: { in: ["CANCELLED", "EXPIRED", "PAST_DUE"] } },
      ],
    },
    select: { agencyId: true, trialEndsAt: true, status: true, agency: { select: { name: true } } },
    take: BATCH,
  });
  let sent = 0;
  for (const s of due) {
    const claim = await prisma.subscription.updateMany({
      where: { agencyId: s.agencyId, billingNoticeAt: null },
      data: { billingNoticeAt: now },
    });
    if (!claim.count) continue;
    const trialActive = s.status === "TRIALING" && !!s.trialEndsAt && s.trialEndsAt > now;
    const lock = trialActive && s.trialEndsAt! > grace ? s.trialEndsAt! : grace;
    const ok = await emailOwners(
      s.agencyId,
      billingNoticeEmail({
        agencyName: s.agency.name,
        lockDate: formatDay(lock),
        trialActive: trialActive && s.trialEndsAt! > grace,
        billingUrl: appUrl() + "/settings/billing",
      })
    );
    if (ok) sent++;
    else
      await prisma.subscription.updateMany({
        where: { agencyId: s.agencyId, billingNoticeAt: now },
        data: { billingNoticeAt: null },
      });
  }
  return { due: due.length, sent };
}
