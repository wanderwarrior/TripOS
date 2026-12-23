// Upload a supplier quotation (PDF, photo/scan, or pasted text) and read it.
// The document is stored encrypted and private; the reading is saved as a
// draft the agent reviews before anything becomes a customer proposal.

import { trackMilestone } from "@/server/services/growth";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { genai } from "@/lib/ai";
import { can, getSessionUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { draftFromExtraction } from "@/lib/supplier-import/model";
import { MAX_DOC_BYTES, MAX_TEXT_CHARS, safeFileName, sniffDoc, storeSupplierDoc } from "@/server/services/supplier-docs";
import { extractSupplierQuote, pdfText, type ExtractResult } from "@/server/services/supplier-extract";
import { getEffectivePlan, supplierImportUsage, withSupplierImport } from "@/server/services/subscription";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_PDF_PAGES = 40;

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail("Sign in to import a quote.", 401);
  if (!can(user.activeAgencyRole, "trip:create")) return fail("Your role can't import supplier quotes.", 403);
  const agencyId = user.activeAgencyId;

  const rl = rateLimit(`supplier-import:${agencyId}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ error: `Too many imports. Try again in ${rl.retryAfter}s.` }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });

  const [plan, usage] = await Promise.all([getEffectivePlan(agencyId), supplierImportUsage(agencyId)]);
  if (plan.locked && !usage.preview) return fail("Choose a plan in Billing to import supplier quotes.", 402);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Couldn't read the upload. Try again with a PDF or photo under 4 MB.");
  }
  const file = form.get("file");
  const pasted = typeof form.get("text") === "string" ? String(form.get("text")).replace(/\r\n?/g, "\n").trim() : "";
  const tripIdRaw = form.get("tripId");
  const tripId = typeof tripIdRaw === "string" && tripIdRaw ? tripIdRaw : null;
  if (tripId) {
    const trip = await prisma.trip.findFirst({ where: { id: tripId, agencyId }, select: { id: true } });
    if (!trip) return fail("Trip not found.", 404);
  }

  let kind: "PDF" | "IMAGE" | "TEXT";
  let bytes: Buffer | undefined;
  let mime: string | undefined;
  let text = "";
  let pages: number | null = null;
  let fileName: string | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_DOC_BYTES) return fail("That file is over 4 MB. Export a smaller PDF, or send a photo of each page.");
    bytes = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffDoc(bytes);
    if (!sniffed) return fail("Upload a PDF or a photo (JPG, PNG, WEBP or HEIC). Word, Excel and other files: save as PDF first.");
    kind = sniffed.kind;
    mime = sniffed.mime;
    fileName = safeFileName(file.name);
    if (kind === "PDF") {
      const read = await pdfText(bytes);
      // Say so now, rather than opening an empty review that blames a scan.
      if (read.unreadable === "locked") return fail("This PDF is password-protected. Open it, save or print it as a new PDF without a password, and upload that.");
      // Gemini (when configured) may still read a PDF pdf.js can't open; without it nothing can.
      if (read.unreadable === "damaged" && !genai) return fail("We couldn't open this PDF; it may be damaged or incomplete. Download it again from the supplier's email, or paste the quotation's text instead.");
      if (read.pages > MAX_PDF_PAGES) return fail(`That PDF has ${read.pages} pages. Upload the quotation pages only (up to ${MAX_PDF_PAGES}).`);
      text = read.text.slice(0, MAX_TEXT_CHARS);
      pages = read.pages || null;
    }
  } else if (pasted) {
    if (pasted.length > MAX_TEXT_CHARS) return fail("That text is too long. Paste just the quotation.");
    if (pasted.length < 40) return fail("Paste the whole quotation: the itinerary, hotels and prices.");
    kind = "TEXT";
    text = pasted;
  } else {
    return fail("Choose a PDF or photo of the quote, or paste its text.");
  }

  const storageKey = bytes ? await storeSupplierDoc(agencyId, bytes) : null;
  const row = await prisma.supplierImport.create({
    data: {
      agencyId,
      tripId,
      createdById: user.id,
      status: "PROCESSING",
      sourceKind: kind,
      fileName,
      mimeType: mime ?? "text/plain",
      sizeBytes: bytes?.length ?? Buffer.byteLength(text),
      pageCount: pages,
      storageKey,
      sourceText: text || null,
    },
    select: { id: true },
  });

  try {
    const input = { kind, bytes, mime, text };
    const result: ExtractResult =
      usage.used < usage.limit
        ? await withSupplierImport(agencyId, async () => {
            const r = await extractSupplierQuote(input);
            return { value: r, charged: r.method === "ai" };
          })
        : await extractSupplierQuote({ ...input, allowAi: false });
    const draft = draftFromExtraction(result.extraction);
    await prisma.supplierImport.update({
      where: { id: row.id },
      data: {
        status: "READY",
        extraction: result.extraction as object,
        draft: draft as object,
        method: result.method,
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        error: result.note,
      },
    });
    await trackMilestone("supplier_pdf_imported", agencyId, user.id, { kind, method: result.method });
    return NextResponse.json({ id: row.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't read this quote.";
    await prisma.supplierImport.update({ where: { id: row.id }, data: { status: "FAILED", error: message.slice(0, 300) } });
    return NextResponse.json({ id: row.id, error: message }, { status: 422 });
  }
}
