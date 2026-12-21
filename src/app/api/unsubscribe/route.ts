// One-click unsubscribe (RFC 8058): mail apps POST here from the
// List-Unsubscribe header. GET never changes anything (link scanners).

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validUnsubscribe } from "@/lib/unsubscribe";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u");
  const t = req.nextUrl.searchParams.get("t");
  if (!validUnsubscribe(u, t)) return new NextResponse(null, { status: 400 });
  await prisma.user.updateMany({ where: { id: u!, marketingOptOutAt: null }, data: { marketingOptOutAt: new Date() } });
  return new NextResponse(null, { status: 204 });
}

export function GET(req: NextRequest) {
  const url = new URL("/unsubscribe", req.nextUrl);
  url.search = req.nextUrl.search;
  return NextResponse.redirect(url, 303);
}
