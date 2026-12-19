// Daily billing emails: the trial reminder before the first autopay charge,
// and the one-time plans notice during the launch grace window. Scheduled in
// vercel.json; Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.

import { NextRequest, NextResponse } from "next/server";
import { sendBillingNotices, sendTrialReminders } from "@/server/jobs/billing-reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorize(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${expected}`;
}

export async function GET(req: NextRequest) {
  if (!authorize(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const reminders = await sendTrialReminders();
    const notices = await sendBillingNotices();
    return NextResponse.json({ ok: true, reminders, notices });
  } catch (err) {
    console.error("[cron/billing] failed", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
