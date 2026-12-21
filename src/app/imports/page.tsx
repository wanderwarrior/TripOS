import type { Metadata } from "next";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { supplierImportUsage } from "@/server/services/subscription";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Supplier quotes" };

const STATUS: Record<string, string> = {
  PROCESSING: "Reading…",
  READY: "Ready to review",
  FAILED: "Needs details",
  CONVERTED: "Proposal made",
};

type DraftSummary = { trip?: { destination?: string | null }; supplier?: { name?: string | null } } | null;

export default async function ImportsPage() {
  const { agencyId } = await requireAgency();
  const [rows, usage] = await Promise.all([
    prisma.supplierImport.findMany({
      where: { agencyId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, status: true, sourceKind: true, fileName: true, draft: true, tripId: true, createdAt: true, method: true },
    }),
    supplierImportUsage(agencyId),
  ]);

  return (
    <PageShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tc-eyebrow">Supplier quotes</p>
          <h1 className="font-display text-3xl text-ink">Imports</h1>
          <p className="mt-1 text-sm text-muted">
            {usage.used} of {usage.limit} AI reads used {usage.preview ? "on your free preview" : "this month"}. Originals are private to your agency.
          </p>
        </div>
        <Link href="/imports/new">
          <Button variant="accent" size="sm"><FileUp className="h-3.5 w-3.5" />Import a quote</Button>
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-paper p-10 text-center">
          <p className="font-display text-xl text-ink">No supplier quotes yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Upload a DMC’s PDF, a photo of a printed quote, or paste a WhatsApp quote. You’ll review every field before anything reaches a customer.
          </p>
          <Link href="/imports/new" className="mt-5 inline-block"><Button variant="accent">Import your first quote</Button></Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-paper">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                <th className="px-4 py-2.5 font-medium">Quote</th>
                <th className="px-4 py-2.5 font-medium">Destination</th>
                <th className="px-4 py-2.5 font-medium">Supplier (private)</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Added</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const d = r.draft as DraftSummary;
                return (
                  <tr key={r.id} className="border-b border-line/70 last:border-0 hover:bg-paper-2">
                    <td className="px-4 py-2.5">
                      <Link href={r.status === "CONVERTED" && r.tripId ? `/trips/${r.tripId}` : `/imports/${r.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                        {r.fileName ?? (r.sourceKind === "TEXT" ? "Pasted quote" : "Supplier quote")}
                      </Link>
                      <span className="ml-2 text-xs text-muted">{r.sourceKind === "TEXT" ? "text" : r.sourceKind.toLowerCase()}{r.method === "ai" ? " · AI" : ""}</span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">{d?.trip?.destination ?? "—"}</td>
                    <td className="px-4 py-2.5 text-ink-2">{d?.supplier?.name ?? "—"}</td>
                    <td className="px-4 py-2.5">{STATUS[r.status] ?? r.status}</td>
                    <td className="px-4 py-2.5 text-muted">{formatDate(r.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </PageShell>
  );
}
