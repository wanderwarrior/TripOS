import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { computeInvoiceTaxes } from "./invoice-tax";
import { proposalTaxes } from "@/lib/proposal-taxes";
import { buildProposalPricing } from "@/types";

const line = (unitPrice: number, cost?: number) => ({ description: "x", sacCode: "998552", quantity: 1, unitPrice, cost: cost ?? null });

describe("computeInvoiceTaxes", () => {
  it("splits CGST/SGST within the state and IGST across states", () => {
    const intra = computeInvoiceTaxes({ scheme: "GST_5_NO_ITC", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: "08", lines: [line(105501)] });
    expect(intra.isIntraState).toBe(true);
    expect([intra.cgstAmount, intra.sgstAmount, intra.igstAmount]).toEqual([2637.53, 2637.52, 0]);
    expect(intra.taxTotal).toBe(5275.05);
    expect(intra.grandTotal).toBe(110776);
    expect(intra.roundOff).toBe(-0.05);
    const inter = computeInvoiceTaxes({ scheme: "GST_5_NO_ITC", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: "27", lines: [line(105501)] });
    expect([inter.cgstAmount, inter.sgstAmount, inter.igstAmount]).toEqual([0, 0, 5275.05]);
    // No state on record: IGST (never a guessed intra-state split).
    expect(computeInvoiceTaxes({ scheme: "GST_5_NO_ITC", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: null, lines: [line(1000)] }).igstAmount).toBe(50);
  });
  it("charges 18% on the regular scheme and nothing when exempt", () => {
    expect(computeInvoiceTaxes({ scheme: "GST_18_REGULAR", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: "08", lines: [line(1000)] }).taxTotal).toBe(180);
    const ex = computeInvoiceTaxes({ scheme: "EXEMPT", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: "08", lines: [line(1000)] });
    expect([ex.taxTotal, ex.grandTotal]).toEqual([0, 1000]);
  });
  it("taxes only the margin on a margin basis, but bills the full value", () => {
    const r = computeInvoiceTaxes({ scheme: "GST_18_REGULAR", basis: "MARGIN_ONLY", supplierStateCode: "08", placeOfSupplyStateCode: "27", lines: [line(112000, 100000), line(5000, 6000), line(3000)] });
    // Margins 12,000, -1,000 → 0 (never negative), no cost → 0.
    expect(r.subtotal).toBe(12000);
    expect(r.igstAmount).toBe(2160);
    expect(r.grandTotal).toBe(120000 + 2160);
  });
  it("adds up to the proposal's total with GST, to the rupee, for any total", () => {
    for (const total of [1, 99, 10010, 105500, 105501, 285600, 371841, 1234567]) {
      // The invoice spreads the total over the quote's lines like the proposal.
      const p = buildProposalPricing({ items: [
        { id: "h", category: "Hotel", label: "h", cost: Math.round(total * 0.6) },
        { id: "t", category: "Transport", label: "t", cost: Math.round(total * 0.3) },
        { id: "a", category: "Activities", label: "a", cost: total - Math.round(total * 0.6) - Math.round(total * 0.3) },
      ], markupPct: 0, travelers: 2 });
      const lines = p.categories.map((c) => line(c.amount));
      for (const pos of ["08", "27"]) {
        const inv = computeInvoiceTaxes({ scheme: "GST_5_NO_ITC", basis: "FULL_AMOUNT", supplierStateCode: "08", placeOfSupplyStateCode: pos, lines });
        expect(inv.grandTotal, `${total} ${pos}`).toBe(proposalTaxes(p.total, { gstin: "x" })!.totalWithGst);
      }
    }
  });
});
