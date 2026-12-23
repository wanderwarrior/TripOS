// Production error alerts without a paid monitoring service.
//
// instrumentation.ts hands every server error (pages, route handlers, server
// actions) to `errorAlert`, which posts a short message to the founder's
// ADMIN_NOTIFY_WEBHOOK_URL. Vercel keeps runtime logs only briefly, so without
// this a customer could hit a broken page and nobody would know.
//
// Throttled per server instance: the same error alerts at most once every 30
// minutes, and no instance sends more than 20 alerts an hour. Alerts carry the
// route *pattern* (e.g. /share/[token]), never the real URL, so share tokens,
// ids and query strings don't end up in a chat channel.

export const ALERT_REPEAT_MS = 30 * 60_000;
export const ALERT_MAX_PER_HOUR = 20;

const lastSent = new Map<string, number>();
let hourStart = 0;
let sentThisHour = 0;

/** True when an alert with this key may be sent now (and records it). */
export function shouldAlert(key: string, now = Date.now()): boolean {
  if (now - hourStart >= 60 * 60_000) {
    hourStart = now;
    sentThisHour = 0;
  }
  const last = lastSent.get(key);
  if (last !== undefined && now - last < ALERT_REPEAT_MS) return false;
  if (sentThisHour >= ALERT_MAX_PER_HOUR) return false;
  if (lastSent.size > 500) lastSent.clear();
  lastSent.set(key, now);
  sentThisHour += 1;
  return true;
}

/** Test helper. */
export function resetAlertThrottle(): void {
  lastSent.clear();
  hourStart = 0;
  sentThisHour = 0;
}

export type ErrorAlertInput = {
  message: string;
  digest?: string;
  method?: string;
  routePath?: string;
  routeType?: string;
};

/** One-line-per-fact message, capped so a huge error can't flood the channel. */
export function formatErrorAlert(e: ErrorAlertInput): string {
  const msg = (e.message || "Unknown error").replace(/\s+/g, " ").trim().slice(0, 300);
  const where = [e.method, e.routePath || "(unknown route)"].filter(Boolean).join(" ");
  return [
    `⚠️ tripOS server error (${e.routeType ?? "request"})`,
    where,
    msg,
    e.digest ? `digest ${e.digest} (search Vercel logs for it)` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Key used for de-duplication: same route + same message = same alert. */
export function alertKey(e: ErrorAlertInput): string {
  return `${e.routePath ?? ""}|${(e.message || "").slice(0, 120)}`;
}
