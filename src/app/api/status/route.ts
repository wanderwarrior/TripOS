// Machine-readable status for uptime monitors (e.g. a free UptimeRobot
// keyword check on "operational"). 503 when something is down.

import { NextResponse } from "next/server";
import { getStatus, overall } from "@/server/services/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getStatus();
  const state = overall(s.checks);
  return NextResponse.json(
    { status: state, checkedAt: s.checkedAt, checks: s.checks.map(({ id, state }) => ({ id, state })) },
    { status: state === "down" ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
