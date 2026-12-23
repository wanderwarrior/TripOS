// Vendor payables. Pure, shared by the vendors page and the operations
// dashboard so both show the same "owed to vendors" figure.

/**
 * What the agency still owes its vendors: per vendor, the cost of every
 * non-cancelled assignment (completed ones too: a finished stay is still
 * owed) minus what that vendor was paid, never below zero, summed. Per
 * vendor, so an advance to one supplier never hides a balance due to another.
 * The vendor page and the operations dashboard use the same rule.
 */
export function vendorOutstanding(
  committed: { vendorId: string | null; amount: number }[],
  paid: { vendorId: string | null; amount: number }[],
): { byVendor: Map<string, { committed: number; paid: number; outstanding: number }>; total: number } {
  const byVendor = new Map<string, { committed: number; paid: number; outstanding: number }>();
  const row = (id: string) => {
    let r = byVendor.get(id);
    if (!r) byVendor.set(id, (r = { committed: 0, paid: 0, outstanding: 0 }));
    return r;
  };
  for (const c of committed) if (c.vendorId) row(c.vendorId).committed += c.amount;
  for (const p of paid) if (p.vendorId) row(p.vendorId).paid += p.amount;
  let total = 0;
  for (const r of byVendor.values()) {
    r.outstanding = Math.max(0, r.committed - r.paid);
    total += r.outstanding;
  }
  return { byVendor, total };
}
