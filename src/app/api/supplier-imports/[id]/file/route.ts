// Serves an imported supplier document back to members of the agency that
// uploaded it, for the side-by-side review. Never public, never cached.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { can, getSessionUser } from "@/lib/session";
import { readSupplierDoc } from "@/server/services/supplier-docs";

export const runtime = "nodejs";

const SERVABLE = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"]);

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Not found", { status: 404 });
  if (!can(user.activeAgencyRole, "quote:read")) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const row = await prisma.supplierImport.findFirst({
    where: { id, agencyId: user.activeAgencyId },
    select: { storageKey: true, mimeType: true, fileName: true },
  });
  if (!row?.storageKey || !row.mimeType || !SERVABLE.has(row.mimeType)) return new NextResponse("Not found", { status: 404 });
  const bytes = await readSupplierDoc(row.storageKey);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  const name = (row.fileName ?? "supplier-quote").replace(/["\\]/g, "");
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": row.mimeType,
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
