// The validity date a proposal shows: see lib/proposal-validity.

import "server-only";
import { prisma } from "@/lib/prisma";
import { proposalValidUntil } from "@/lib/proposal-validity";

/** The supplier's "rates valid until" behind a quote made from a supplier import, if stated. */
export async function supplierRatesEnd(sourceImportId: string | null | undefined, agencyId: string): Promise<string | null> {
  if (!sourceImportId) return null;
  const row = await prisma.supplierImport.findFirst({
    where: { id: sourceImportId, agencyId },
    select: { draft: true },
  });
  const date = (row?.draft as { pricing?: { validUntil?: unknown } } | null)?.pricing?.validUntil;
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

/** When this quote's price holds until, as the customer is told (ISO time). */
export async function quoteValidUntil(
  quote: { updatedAt: Date; sourceImportId?: string | null },
  agencyId: string,
): Promise<string> {
  return proposalValidUntil(quote.updatedAt, await supplierRatesEnd(quote.sourceImportId, agencyId));
}
