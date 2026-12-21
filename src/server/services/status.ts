import "server-only";
// Public system status, from real checks: a database round trip, whether the
// services we depend on are configured, and heartbeats the daily job and the
// Razorpay webhook write when they succeed. No customer data, no secrets.

import { prisma } from "@/lib/prisma";
import { billingReady } from "@/server/services/agency-billing";

const CRON_KEY = "status.cron.daily";
const WEBHOOK_KEY = "status.webhook.razorpay";

export type CheckState = "operational" | "degraded" | "down" | "not_configured";
export type StatusCheck = { id: string; name: string; state: CheckState; detail: string };

/** Heartbeats: written by the daily job and the payment webhook on success. */
export async function heartbeat(which: "cron" | "webhook", ok = true) {
  const key = which === "cron" ? CRON_KEY : WEBHOOK_KEY;
  const value = JSON.stringify({ at: new Date().toISOString(), ok });
  await prisma.platformSetting
    .upsert({ where: { key }, update: { value }, create: { key, value } })
    .catch(() => {});
}

function readBeat(v: string | undefined): { at: Date; ok: boolean } | null {
  try {
    const j = v ? (JSON.parse(v) as { at?: string; ok?: boolean }) : null;
    return j?.at ? { at: new Date(j.at), ok: j.ok !== false } : null;
  } catch {
    return null;
  }
}

let cache: { at: number; checks: StatusCheck[] } | null = null;

export async function getStatus(now = new Date()): Promise<{ checkedAt: string; checks: StatusCheck[] }> {
  if (cache && now.getTime() - cache.at < 30_000) return { checkedAt: new Date(cache.at).toISOString(), checks: cache.checks };
  const checks: StatusCheck[] = [{ id: "app", name: "Website and app", state: "operational", detail: "Responding" }];

  let dbOk = false;
  const t = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
    const ms = Date.now() - t;
    checks.push({ id: "db", name: "Database", state: ms > 2000 ? "degraded" : "operational", detail: ms > 2000 ? "Slow responses" : "Responding" });
  } catch {
    checks.push({ id: "db", name: "Database", state: "down", detail: "Not responding" });
  }

  const beats = dbOk
    ? await prisma.platformSetting.findMany({ where: { key: { in: [CRON_KEY, WEBHOOK_KEY] } } }).catch(() => [])
    : [];
  const cron = readBeat(beats.find((b) => b.key === CRON_KEY)?.value);
  const hook = readBeat(beats.find((b) => b.key === WEBHOOK_KEY)?.value);

  checks.push(
    !billingReady()
      ? { id: "payments", name: "Subscriptions and payments", state: "not_configured", detail: "Online payments are not set up here" }
      : { id: "payments", name: "Subscriptions and payments", state: "operational", detail: hook ? `Last payment update processed ${hook.at.toISOString().slice(0, 10)}` : "Ready; no payment updates yet" },
  );
  checks.push(
    !process.env.RESEND_API_KEY
      ? { id: "email", name: "Email", state: "not_configured", detail: "Email sending is not set up here" }
      : { id: "email", name: "Email", state: "operational", detail: "Configured" },
  );
  checks.push(
    !process.env.GEMINI_API_KEY
      ? { id: "ai", name: "AI itineraries and supplier imports", state: "not_configured", detail: "AI is not set up here; supplier PDFs are read without AI" }
      : { id: "ai", name: "AI itineraries and supplier imports", state: "operational", detail: "Configured" },
  );
  const stale = !cron || now.getTime() - cron.at.getTime() > 36 * 3600_000;
  checks.push({
    id: "jobs",
    name: "Daily reminders and billing checks",
    state: !cron ? "not_configured" : stale || !cron.ok ? "degraded" : "operational",
    detail: !cron ? "No run recorded yet" : `Last run ${cron.at.toISOString().slice(0, 16).replace("T", " ")} UTC${cron.ok ? "" : " (with errors)"}`,
  });
  cache = { at: now.getTime(), checks };
  return { checkedAt: now.toISOString(), checks };
}

export function overall(checks: StatusCheck[]): CheckState {
  if (checks.some((c) => c.state === "down")) return "down";
  if (checks.some((c) => c.state === "degraded")) return "degraded";
  return "operational";
}
