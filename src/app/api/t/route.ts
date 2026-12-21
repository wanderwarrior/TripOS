// First-party event beacon for public pages (see lib/track.ts). Accepts only
// the browser events in lib/growth-events.ts, with a few short string props.
// No cookies are read or set here; a visitor id arrives only if the visitor
// gave analytics consent. Rate-limited per IP; bots are ignored.

import { NextResponse } from "next/server";
import { BROWSER_EVENTS, type GrowthEventName } from "@/lib/growth-events";
import { clientIpFrom, rateLimit } from "@/lib/rate-limit";
import { recordEvent } from "@/server/services/growth";

export const runtime = "nodejs";

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|uptime|monitor/i;
const ID = /^[a-zA-Z0-9-]{8,64}$/;

function cleanProps(raw: unknown): Record<string, string | number | boolean> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 6)) {
    if (!/^[a-z_]{1,30}$/.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 80);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

export async function POST(req: Request) {
  const ok = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (BOT.test(req.headers.get("user-agent") ?? "")) return ok;
  if (!rateLimit(`t:${clientIpFrom(req.headers)}`, 60, 60_000).ok) return ok;
  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 4000) return ok;
    body = JSON.parse(text);
  } catch {
    return ok;
  }
  const name = body.name as GrowthEventName;
  if (typeof name !== "string" || !BROWSER_EVENTS.has(name)) return ok;
  const path = typeof body.path === "string" ? body.path.split("?")[0].slice(0, 200) : null;
  const eventId = typeof body.eventId === "string" && ID.test(body.eventId) ? body.eventId : null;
  const anonId = typeof body.anonId === "string" && ID.test(body.anonId) ? body.anonId : null;
  await recordEvent({ name, path, anonId, props: cleanProps(body.props), dedupeKey: eventId ? `b:${eventId}` : null }).catch(() => {});
  return ok;
}
