import "server-only";
// Daily lifecycle emails (run from /api/cron/billing after billing emails).
//
// Rules, so this stays useful and never spammy or costly:
// - one email per kind per agency (or per billing period), via EmailLog's
//   unique dedupeKey, claimed before sending;
// - at most one product email per person every 3 days;
// - a daily cap (LIFECYCLE_DAILY_CAP, default 40) inside Resend's free 100/day,
//   leaving room for password resets, invites and billing emails;
// - product emails respect the unsubscribe; the failed-payment notice is a
//   billing email and is always sent;
// - only to active agency owners; nothing about their clients is included.
// WhatsApp is not used here: it needs approved templates (see docs).

import { prisma } from "@/lib/prisma";
import { brandedEmail, esc, sendEmail } from "@/lib/email";
import { PLANS } from "@/lib/plans";
import { oneClickUrl, unsubscribeUrl } from "@/lib/unsubscribe";
import { getOrCreateReferralCode, referralReward } from "@/server/services/referrals";

const DAY = 86400000;
const GAP_DAYS = 3;

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://thetripos.com").replace(/\/$/, "");
}

export type LifecycleKind =
  | "getting_started"
  | "first_itinerary_nudge"
  | "supplier_pdf_intro"
  | "checkout_reminder"
  | "payment_failed"
  | "options_discovery"
  | "upgrade_seats"
  | "inactive_paying"
  | "cancel_feedback"
  | "referral_invite";

/** Billing emails go out even to people who unsubscribed from tips. */
const BILLING_KINDS = new Set<LifecycleKind>(["payment_failed"]);

type Candidate = { kind: LifecycleKind; agencyId: string; dedupeKey: string; vars?: Record<string, string> };

type Owner = { id: string; email: string; name: string | null; marketingOptOutAt: Date | null };

export function lifecycleContent(kind: LifecycleKind, v: { firstName: string; agencyName: string; base: string } & Record<string, string>) {
  const hi = v.firstName ? `Hi ${esc(v.firstName)},` : "Hi,";
  const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
  switch (kind) {
    case "getting_started":
      return {
        subject: "Your first tripOS proposal, in about a minute",
        heading: "Let's get your first proposal out",
        body: p(hi) + p("Three things most agencies do first:") +
          `<ol style="margin:0 0 12px;padding-left:18px"><li>Paste a client's WhatsApp enquiry to get a day-by-day draft.</li><li>Add your logo so every proposal carries your brand.</li><li>Have a supplier's PDF quote? Upload it and send it as your own proposal.</li></ol>`,
        cta: { label: "Open tripOS", url: `${v.base}/dashboard` },
      };
    case "first_itinerary_nudge":
      return {
        subject: "Your first itinerary is still free",
        heading: "Try it with a real enquiry",
        body: p(hi) + p("You haven't built an itinerary yet. Paste the next WhatsApp enquiry you get, or one of the samples, and tripOS drafts the days for you to edit and price."),
        cta: { label: "Build my first itinerary", url: `${v.base}/trips/new` },
      };
    case "supplier_pdf_intro":
      return {
        subject: "Send your supplier's package as your own proposal",
        heading: "Got a DMC quote as a PDF?",
        body: p(hi) + p("Upload it to tripOS. The days, hotels, meal plans and prices become a draft you check and mark up, and your client gets your branded proposal. Your supplier's name, contacts and net rates stay private."),
        cta: { label: "Import a supplier quote", url: `${v.base}/imports/new` },
      };
    case "checkout_reminder":
      return {
        subject: "Your trial is one step away",
        heading: "Finish setting up your plan",
        body: p(hi) + p(`You picked a plan for ${esc(v.agencyName)} but autopay wasn't approved on Razorpay, so nothing has started and nothing was charged. It takes a minute, and you can cancel from Billing at any time.`),
        cta: { label: "Go to Billing", url: `${v.base}/settings/billing` },
      };
    case "payment_failed":
      return {
        subject: "Your tripOS payment didn't go through",
        heading: "We couldn't collect your payment",
        body: p(hi) + p(`Razorpay couldn't collect the payment for ${esc(v.agencyName)}'s plan. Razorpay retries automatically; if your card or UPI mandate changed, please check it. Your trips and data are safe.`),
        cta: { label: "Check Billing", url: `${v.base}/settings/billing` },
      };
    case "options_discovery":
      return {
        subject: "Quote Budget, Standard and Premium on one link",
        heading: "Let clients pick their option",
        body: p(hi) + p("Instead of separate PDFs, put up to four package options on one proposal. Your client compares them side by side and presses Accept on the one they want."),
        cta: { label: "Open your trips", url: `${v.base}/trips` },
      };
    case "upgrade_seats":
      return {
        subject: "All your Starter seats are in use",
        heading: "Room for more of your team",
        body: p(hi) + p(`${esc(v.agencyName)} is using all ${PLANS.STARTER.seats} Starter seats. Pro has ${PLANS.PRO.seats} seats, unlimited AI itineraries, ${PLANS.PRO.supplierImportsPerMonth} supplier imports a month and reports. Only switch if you need it.`),
        cta: { label: "Compare plans", url: `${v.base}/pricing` },
      };
    case "inactive_paying":
      return {
        subject: "Anything we can help with?",
        heading: "It's been quiet in tripOS",
        body: p(hi) + p(`No new trips in ${esc(v.agencyName)} for a few weeks. If something got in the way, reply to this email and tell us; if you're just between seasons, your work is saved.`),
        cta: { label: "Open tripOS", url: `${v.base}/dashboard` },
      };
    case "cancel_feedback":
      return {
        subject: "One question about cancelling",
        heading: "Sorry to see you go",
        body: p(hi) + p("Your renewal is stopped and you keep access until the end of the paid period. If you have a minute, reply with the one thing that would have made tripOS worth keeping. We read every reply."),
        cta: { label: "Manage billing", url: `${v.base}/settings/billing` },
      };
    case "referral_invite":
      return {
        subject: "Know an agent who'd use tripOS?",
        heading: "Share tripOS with another agency",
        body: p(hi) + p(`Send another agency your link: <a href="${esc(v.link)}">${esc(v.link)}</a>`) + p(esc(v.reward)),
        cta: { label: "See your referrals", url: `${v.base}/settings/referrals` },
      };
  }
}

/** Who should get what today. Each query is small and indexed. */
async function candidates(now: Date): Promise<Candidate[]> {
  const ago = (d: number) => new Date(now.getTime() - d * DAY);
  const out: Candidate[] = [];
  const [fresh, noTrip, noImport, checkout, pastDue, manyTrips, starterFull, quiet, stopped, loyal] = await Promise.all([
    prisma.agency.findMany({ where: { createdAt: { gte: ago(2), lte: ago(0.02) } }, select: { id: true }, take: 100 }),
    prisma.agency.findMany({ where: { createdAt: { gte: ago(6), lte: ago(2) }, trips: { none: {} } }, select: { id: true }, take: 100 }),
    prisma.agency.findMany({
      where: { createdAt: { lte: ago(4) }, trips: { some: {} }, supplierImports: { none: {} }, subscription: { OR: [{ status: "TRIALING" }, { status: "ACTIVE" }] } },
      select: { id: true }, take: 100,
    }),
    prisma.subscription.findMany({
      where: { checkoutStartedAt: { gte: ago(7), lte: ago(1) }, firstPaidAt: null, pendingPlan: null, trialEndsAt: null },
      select: { agencyId: true, checkoutStartedAt: true }, take: 100,
    }),
    prisma.subscription.findMany({ where: { status: "PAST_DUE", pastDueAt: { gte: ago(10) } }, select: { agencyId: true, pastDueAt: true }, take: 100 }),
    prisma.agency.findMany({
      where: { trips: { some: { createdAt: { gte: ago(30) } } }, subscription: { status: { in: ["ACTIVE", "TRIALING"] } } },
      select: { id: true, _count: { select: { trips: true } } }, take: 200,
    }),
    prisma.subscription.findMany({ where: { plan: "STARTER", status: "ACTIVE", firstPaidAt: { not: null } }, select: { agencyId: true }, take: 200 }),
    prisma.subscription.findMany({
      where: { status: "ACTIVE", firstPaidAt: { not: null, lte: ago(21) }, agency: { trips: { none: { createdAt: { gte: ago(21) } } } } },
      select: { agencyId: true }, take: 100,
    }),
    prisma.subscription.findMany({ where: { renewalStoppedAt: { gte: ago(3) }, firstPaidAt: { not: null } }, select: { agencyId: true, renewalStoppedAt: true }, take: 100 }),
    prisma.subscription.findMany({ where: { status: "ACTIVE", firstPaidAt: { lte: ago(30) }, cancelAtPeriodEnd: false }, select: { agencyId: true }, take: 200 }),
  ]);
  for (const a of fresh) out.push({ kind: "getting_started", agencyId: a.id, dedupeKey: `getting_started:${a.id}` });
  for (const a of noTrip) out.push({ kind: "first_itinerary_nudge", agencyId: a.id, dedupeKey: `first_itinerary_nudge:${a.id}` });
  for (const a of noImport) out.push({ kind: "supplier_pdf_intro", agencyId: a.id, dedupeKey: `supplier_pdf_intro:${a.id}` });
  for (const s of checkout) out.push({ kind: "checkout_reminder", agencyId: s.agencyId, dedupeKey: `checkout_reminder:${s.agencyId}:${s.checkoutStartedAt!.toISOString().slice(0, 10)}` });
  for (const s of pastDue) out.push({ kind: "payment_failed", agencyId: s.agencyId, dedupeKey: `payment_failed:${s.agencyId}:${s.pastDueAt!.toISOString().slice(0, 10)}` });
  if (manyTrips.length) {
    const withOptions = new Set(
      (
        await prisma.trip.findMany({
          where: { agencyId: { in: manyTrips.map((a) => a.id) }, quotes: { some: { groupId: { not: null } } } },
          select: { agencyId: true },
          distinct: ["agencyId"],
        })
      ).map((t) => t.agencyId),
    );
    for (const a of manyTrips) {
      if (a._count.trips >= 3 && !withOptions.has(a.id)) out.push({ kind: "options_discovery", agencyId: a.id, dedupeKey: `options_discovery:${a.id}` });
    }
  }
  if (starterFull.length) {
    const seats = await prisma.membership.groupBy({ by: ["agencyId"], where: { agencyId: { in: starterFull.map((s) => s.agencyId) }, suspendedAt: null }, _count: true });
    for (const s of seats) {
      if (s._count >= PLANS.STARTER.seats) out.push({ kind: "upgrade_seats", agencyId: s.agencyId, dedupeKey: `upgrade_seats:${s.agencyId}:${now.toISOString().slice(0, 7)}` });
    }
  }
  for (const s of quiet) out.push({ kind: "inactive_paying", agencyId: s.agencyId, dedupeKey: `inactive_paying:${s.agencyId}:${now.toISOString().slice(0, 7)}` });
  for (const s of stopped) out.push({ kind: "cancel_feedback", agencyId: s.agencyId, dedupeKey: `cancel_feedback:${s.agencyId}:${s.renewalStoppedAt!.toISOString().slice(0, 10)}` });
  for (const s of loyal) out.push({ kind: "referral_invite", agencyId: s.agencyId, dedupeKey: `referral_invite:${s.agencyId}` });
  // Billing first, then the most time-sensitive.
  const order: LifecycleKind[] = ["payment_failed", "checkout_reminder", "getting_started", "first_itinerary_nudge", "cancel_feedback", "supplier_pdf_intro", "upgrade_seats", "options_discovery", "inactive_paying", "referral_invite"];
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

async function ownerOf(agencyId: string): Promise<(Owner & { agencyName: string }) | null> {
  const m = await prisma.membership.findFirst({
    where: { agencyId, role: "OWNER", suspendedAt: null },
    orderBy: { createdAt: "asc" },
    select: { agency: { select: { name: true } }, user: { select: { id: true, email: true, name: true, marketingOptOutAt: true } } },
  });
  return m?.user.email ? { ...m.user, agencyName: m.agency.name } : null;
}

export async function runLifecycleEmails(now = new Date(), opts: { cap?: number; send?: typeof sendEmail; pauseMs?: number } = {}) {
  const cap = opts.cap ?? Math.max(0, Number(process.env.LIFECYCLE_DAILY_CAP ?? 40) || 0);
  const send = opts.send ?? sendEmail;
  const pause = opts.pauseMs ?? 600; // Resend free tier: 2 requests a second
  const base = appUrl();
  const sentToday = await prisma.emailLog.count({ where: { status: "sent", sentAt: { gte: new Date(now.getTime() - DAY) } } });
  let budget = Math.max(0, cap - sentToday);
  const result = { sent: 0, skipped: 0, failed: 0, capped: 0 };
  const list = await candidates(now);
  // Retry yesterday's failures (max 3 attempts) before new ones.
  const retries = await prisma.emailLog.findMany({ where: { status: "failed", attempts: { lt: 3 }, createdAt: { gte: new Date(now.getTime() - 3 * DAY) } }, take: 20 });

  const work: (Candidate & { retryId?: string })[] = [
    ...retries.filter((r) => r.agencyId).map((r) => ({ kind: r.kind as LifecycleKind, agencyId: r.agencyId!, dedupeKey: r.dedupeKey, retryId: r.id })),
    ...list,
  ];
  const seen = new Set<string>();
  for (const c of work) {
    if (seen.has(c.dedupeKey)) continue;
    seen.add(c.dedupeKey);
    if (!c.retryId && (await prisma.emailLog.findUnique({ where: { dedupeKey: c.dedupeKey }, select: { id: true } }))) continue;
    if (budget <= 0) {
      result.capped++;
      continue;
    }
    const owner = await ownerOf(c.agencyId);
    const billing = BILLING_KINDS.has(c.kind);
    let skip: string | null = null;
    if (!owner) skip = "no owner";
    else if (!billing && owner.marketingOptOutAt) skip = "unsubscribed";
    else if (!billing) {
      const recent = await prisma.emailLog.count({
        where: { userId: owner.id, status: "sent", sentAt: { gte: new Date(now.getTime() - GAP_DAYS * DAY) }, kind: { notIn: [...BILLING_KINDS] } },
      });
      if (recent) {
        // Not now; it can go on a later day (no log row written).
        result.skipped++;
        continue;
      }
    }
    if (skip) {
      if (!c.retryId) await prisma.emailLog.create({ data: { kind: c.kind, dedupeKey: c.dedupeKey, agencyId: c.agencyId, userId: owner?.id, status: "skipped", error: skip } }).catch(() => {});
      result.skipped++;
      continue;
    }
    // Claim before sending, so overlapping runs never double-send.
    let logId = c.retryId;
    if (!logId) {
      try {
        logId = (await prisma.emailLog.create({ data: { kind: c.kind, dedupeKey: c.dedupeKey, agencyId: c.agencyId, userId: owner!.id, status: "sending", attempts: 0 } })).id;
      } catch {
        continue; // someone else claimed it
      }
    }
    const vars: Record<string, string> = { ...(c.vars ?? {}) };
    if (c.kind === "referral_invite") {
      vars.link = `${base}/?ref=${await getOrCreateReferralCode(c.agencyId)}`;
      vars.reward = await referralReward();
    }
    const content = lifecycleContent(c.kind, { firstName: (owner!.name ?? "").trim().split(/\s+/)[0] ?? "", agencyName: owner!.agencyName, base, ...vars });
    const footer = billing
      ? "You get this because you own a tripOS agency account."
      : `You get occasional tips because you own a tripOS agency account. <a href="${unsubscribeUrl(base, owner!.id)}" style="color:#8a8273">Unsubscribe</a>`;
    const res = await send({
      to: owner!.email,
      subject: content.subject,
      html: brandedEmail({ heading: content.heading, bodyHtml: content.body, cta: content.cta, footerHtml: footer }),
      text: `${content.heading}\n\n${content.body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}\n\n${content.cta.label}: ${content.cta.url}${billing ? "" : `\n\nUnsubscribe: ${unsubscribeUrl(base, owner!.id)}`}`,
      headers: billing ? undefined : { "List-Unsubscribe": `<${oneClickUrl(base, owner!.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    await prisma.emailLog.update({
      where: { id: logId },
      data: res.ok
        ? { status: "sent", sentAt: new Date(), providerId: res.id ?? null, attempts: { increment: 1 }, error: null }
        : { status: "failed", attempts: { increment: 1 }, error: `send failed${res.status ? ` (${res.status})` : ""}` },
    });
    if (res.ok) {
      result.sent++;
      budget--;
    } else result.failed++;
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  return result;
}
