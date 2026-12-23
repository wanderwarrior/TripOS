// Runs once when a server instance starts (before any request).
//
// tripOS agencies work in India time, but Vercel runs functions in UTC. Left
// alone, every date the server renders (trip dates, invoice and payment dates,
// PDFs) and every "today" it works out (due follow-ups, departures, overdue
// tasks) is in UTC: up to 5½ hours behind, so a date can show as the day before
// and React reports a hydration mismatch when the browser re-renders it in IST.
// Setting TZ here makes the server's clock match the agencies'. Travel segment
// times are unaffected: they are stored as wall-clock values and always
// formatted with timeZone "UTC" (src/lib/segment-format.ts).
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.env.TZ = "Asia/Kolkata";
  }
}

// Every server error (page render, route handler, server action) in
// production is posted, throttled, to ADMIN_NOTIFY_WEBHOOK_URL (see
// src/lib/error-alerts.ts). No-op when the webhook isn't set or outside
// Vercel production, so previews and local runs stay quiet.
export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.VERCEL_ENV !== "production" || !process.env.ADMIN_NOTIFY_WEBHOOK_URL) return;
  try {
    const { alertKey, formatErrorAlert, shouldAlert } = await import("@/lib/error-alerts");
    const err = error as { message?: string; digest?: string };
    const input = {
      message: err?.message ?? String(error),
      digest: err?.digest,
      method: request?.method,
      routePath: context?.routePath,
      routeType: context?.routeType,
    };
    if (!shouldAlert(alertKey(input))) return;
    const { notifyAdmin } = await import("@/lib/notify");
    await notifyAdmin(formatErrorAlert(input));
  } catch {
    // Reporting must never throw.
  }
}
