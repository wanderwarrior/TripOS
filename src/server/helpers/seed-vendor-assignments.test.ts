import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/helpers/ops-checklist", () => ({ ensureDefaultOpsChecklist: vi.fn() }));

import { seedVendorAssignmentsFromQuote } from "./seed-vendor-assignments";

function tx(items: { category: string; label: string; cost: number }[]) {
  return {
    vendorAssignment: { count: vi.fn(async () => 0), createMany: vi.fn() },
    quoteItem: { findMany: vi.fn(async () => items) },
  };
}

describe("seeding operations from an accepted quote", () => {
  it("folds a supplier's 'taxes extra' line into the service it is charged on", async () => {
    const t = tx([
      { category: "Package", label: "4 Star package", cost: 85000 },
      { category: "Package", label: "Taxes on ground services (GST 5%)", cost: 4250 },
      { category: "Flights", label: "Return flights", cost: 30000 },
    ]);
    const n = await seedVendorAssignmentsFromQuote(t as never, { tripId: "t", quoteId: "q", bookingId: "b" });
    const rows = t.vendorAssignment.createMany.mock.calls[0][0].data;
    expect(n).toBe(2);
    expect(rows.map((r: { title: string; totalCost: number }) => [r.title, r.totalCost])).toEqual([
      ["4 Star package", 89250],
      ["Return flights", 30000],
    ]);
  });

  it("keeps ordinary quotes line for line", async () => {
    const t = tx([
      { category: "Hotel", label: "Taj, 3 nights", cost: 60000 },
      { category: "Transport", label: "Airport transfers", cost: 4000 },
    ]);
    expect(await seedVendorAssignmentsFromQuote(t as never, { tripId: "t", quoteId: "q", bookingId: "b" })).toBe(2);
    expect(t.vendorAssignment.createMany.mock.calls[0][0].data.map((r: { category: string }) => r.category)).toEqual(["HOTEL", "TRANSFER"]);
  });
});
