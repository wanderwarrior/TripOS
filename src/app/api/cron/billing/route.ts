// Daily job: billing emails (the trial reminder before the first autopay
// charge, the one-time plans notice), the payment ledger reconciliation and,
// when enabled, lifecycle emails. Scheduled in
// vercel.json; Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.

import { NextRequest, NextResponse } from "next/server";
import { sendBillingNotices, sendTrialReminders } from "@/server/jobs/billing-reminders";
import { reconcileAllPayments } from "@/server/services/billing-ledger";
import { resyncDueSubscriptions } from "@/server/services/agency-billing";
import { runLifecycleEmails } from "@/server/jobs/lifecycle-emails";
import { heartbeat } from "@/server/services/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorize(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${expected}`;
}

export async function GET(req: NextRequest) {
  if (!authorize(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // Subscription state first (missed webhooks), so reminders and the ledger
    // read the current state. Read-only towards Razorpay; never fails the run.
    const resync = await resyncDueSubscriptions().catch((err) => {
      console.error("[cron/billing] resync", err instanceof Error ? err.message : "");
      return null;
    });
    const reminders = await sendTrialReminders();
    const notices = await sendBillingNotices();
    // Payment ledger: charges and refunds, read back from Razorpay (read-only).
    const ledger = await reconcileAllPayments().catch((err) => {
      console.error("[cron/billing] ledger", err instanceof Error ? err.message : "");
      return null;
    });
    // Lifecycle emails: off until the founder sets LIFECYCLE_EMAILS_ENABLED=true.
    const lifecycle =
      process.env.LIFECYCLE_EMAILS_ENABLED === "true"
        ? await runLifecycleEmails().catch((err) => {
            console.error("[cron/billing] lifecycle", err instanceof Error ? err.message : "");
            return null;
          })
        : "off";
    await heartbeat("cron", resync !== null && ledger !== null && lifecycle !== null);
    return NextResponse.json({ ok: true, resync, reminders, notices, ledger, lifecycle });
  } catch (err) {
    console.error("[cron/billing] failed", err);
    await heartbeat("cron", false);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
