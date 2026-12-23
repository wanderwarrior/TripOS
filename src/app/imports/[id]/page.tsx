import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { ImportReview } from "@/components/imports/import-review";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { draftFromExtraction, emptyExtraction, normalizeDraft } from "@/lib/supplier-import/model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review supplier quote", robots: { index: false } };

export default async function ImportReviewPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ contactId?: string }> }) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { agencyId } = await requireAgency();
  const row = await prisma.supplierImport.findFirst({
    where: { id, agencyId },
    include: { trip: { select: { id: true, destination: true, deletedAt: true } } },
  });
  if (!row) notFound();
  const draft = row.draft ? normalizeDraft(row.draft) : draftFromExtraction(emptyExtraction());
  const trip = row.trip && !row.trip.deletedAt ? { id: row.trip.id, destination: row.trip.destination } : null;
  return (
    <PageShell>
      <ImportReview
        id={row.id}
        status={row.status}
        sourceKind={row.sourceKind as "PDF" | "IMAGE" | "TEXT"}
        mimeType={row.mimeType}
        fileName={row.fileName}
        sourceText={row.sourceText}
        note={row.status === "FAILED" ? `We couldn't read this automatically (${row.error ?? "unknown error"}). Fill in the details from the original.` : row.error}
        method={row.method}
        initial={draft}
        version={row.updatedAt.toISOString()}
        trip={row.status === "CONVERTED" ? null : trip}
        contactId={sp.contactId ?? null}
        convertedTripId={row.status === "CONVERTED" ? row.tripId : null}
      />
    </PageShell>
  );
}
