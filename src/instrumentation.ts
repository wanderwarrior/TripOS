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
