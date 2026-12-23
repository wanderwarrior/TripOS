// How long a proposal's price holds, as the customer is told.
//
// 14 days from when the quote was last prepared, but never past the
// supplier's own "rates valid until" when the quote came from a supplier
// import: otherwise the agency promises a price its supplier may no longer
// honour.

export const PROPOSAL_VALIDITY_DAYS = 14;
const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A supplier date ("YYYY-MM-DD") as midday UTC: the same calendar day in India and on a UTC server. */
function supplierDay(date: string): number | null {
  if (!ISO_DATE.test(date)) return null;
  const t = Date.parse(`${date}T12:00:00.000Z`);
  return Number.isFinite(t) ? t : null;
}

/** When the customer's price holds until (ISO time). */
export function proposalValidUntil(preparedAt: Date | string, supplierRatesEnd?: string | null, days = PROPOSAL_VALIDITY_DAYS): string {
  const own = new Date(preparedAt).getTime() + days * DAY_MS;
  const supplier = supplierRatesEnd ? supplierDay(supplierRatesEnd) : null;
  return new Date(supplier !== null && supplier < own ? supplier : own).toISOString();
}

/** True when the supplier's date, not the usual 14 days, sets the validity. */
export function cappedBySupplier(preparedAt: Date | string, supplierRatesEnd?: string | null): boolean {
  const supplier = supplierRatesEnd ? supplierDay(supplierRatesEnd) : null;
  return supplier !== null && supplier < new Date(preparedAt).getTime() + PROPOSAL_VALIDITY_DAYS * DAY_MS;
}

type ValidityMeta = { preparedAt?: Date | string | null; validityDays?: number | null; validUntil?: string | null };

/**
 * For proposal renderers: the stored validity date, or for snapshots made
 * before it was stored, prepared date + validity days.
 */
export function validUntilOf(meta: ValidityMeta | null | undefined): Date | null {
  if (meta?.validUntil) {
    const d = new Date(meta.validUntil);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (!meta?.preparedAt) return null;
  return new Date(new Date(meta.preparedAt).getTime() + (meta.validityDays ?? PROPOSAL_VALIDITY_DAYS) * DAY_MS);
}
