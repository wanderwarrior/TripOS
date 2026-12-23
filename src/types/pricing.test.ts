import { describe, it, expect } from "vitest";
import { computePricing, buildProposalPricing, itemCostFromSource, type PricingItem } from "./index";

const items: PricingItem[] = [
  { id: "1", category: "Hotel", label: "Hotel", cost: 60000 },
  { id: "2", category: "Flights", label: "Flights", cost: 30000 },
  { id: "3", category: "Activities", label: "Tour", cost: 10000 },
];

describe("computePricing", () => {
  it("applies markup then discount on the grossed-up total", () => {
    const r = computePricing({ items, markupPct: 20, discountPct: 10 });
    expect(r.totalCost).toBe(100000);
    expect(r.markupAmount).toBe(20000); // 20% of cost
    // gross = 120000, 10% discount = 12000
    expect(r.discountAmount).toBe(12000);
    expect(r.sellingPrice).toBe(108000);
    expect(r.profit).toBe(8000); // selling - cost
  });

  it("handles zero markup/discount and empty items", () => {
    expect(computePricing({ items: [], markupPct: 0 })).toEqual({
      totalCost: 0,
      markupAmount: 0,
      discountAmount: 0,
      roundingAmount: 0,
      sellingPrice: 0,
      profit: 0,
    });
  });
});

describe("buildProposalPricing (customer-safe)", () => {
  it("never leaks cost/markup/profit and sums exactly to the selling price", () => {
    const p = buildProposalPricing({ items, markupPct: 20, travelers: 2 });
    const summed = p.categories.reduce((s, c) => s + c.amount, 0);
    expect(summed).toBe(p.total); // residual absorbed — no rounding drift
    expect(p.perPerson).toBe(Math.round(p.total / 2));
    // shape must not expose internal economics
    expect(p).not.toHaveProperty("profit");
    expect(p).not.toHaveProperty("totalCost");
    expect(p).not.toHaveProperty("markupAmount");
  });

  it("defaults travellers to at least 1", () => {
    const p = buildProposalPricing({ items, markupPct: 0, travelers: 0 });
    expect(p.travelers).toBe(1);
    expect(p.perPerson).toBe(p.total);
  });
});

describe("markup modes, rounding and currency", () => {
  const base: PricingItem[] = [
    { id: "h", category: "Hotel", label: "Hotel", cost: 100000 },
    { id: "t", category: "Transport", label: "Transfers", cost: 20001 },
  ];

  it("prices old quotes exactly as before (one rounding step)", () => {
    // 15% of 120001 = 18000.15 → 18000, same as round(totalCost × pct).
    const r = computePricing({ items: base, markupPct: 15 });
    expect(r.markupAmount).toBe(Math.round(120001 * 0.15));
    expect(r.sellingPrice).toBe(120001 + 18000);
    expect(r.roundingAmount).toBe(0);
  });

  it("applies item-wise markup overrides", () => {
    const items = [{ ...base[0], markupPct: 10 }, { ...base[1], markupPct: 25 }];
    const r = computePricing({ items, markupPct: 15 });
    expect(r.markupAmount).toBe(Math.round(100000 * 0.1 + 20001 * 0.25));
    expect(r.profit).toBe(r.sellingPrice - r.totalCost);
  });

  it("adds a fixed markup on top of the percentage", () => {
    const r = computePricing({ items: base, markupPct: 0, markupFixed: 12500 });
    expect(r.markupAmount).toBe(12500);
    expect(r.sellingPrice).toBe(120001 + 12500);
    expect(r.profit).toBe(12500);
  });

  it("rounds the selling price up and counts it as profit", () => {
    const r = computePricing({ items: base, markupPct: 15, roundTo: 500 });
    expect(r.sellingPrice % 500).toBe(0);
    expect(r.sellingPrice).toBeGreaterThanOrEqual(138001);
    expect(r.roundingAmount).toBe(r.sellingPrice - 138001);
    expect(r.profit).toBe(r.sellingPrice - 120001);
  });

  it("never lets a negative fixed markup lower the price", () => {
    expect(computePricing({ items: base, markupPct: 0, markupFixed: -5000 }).sellingPrice).toBe(120001);
  });

  it("converts foreign-currency and per-person supplier prices", () => {
    expect(itemCostFromSource({ sourceAmount: 450, units: 2, currency: "USD", fxRate: 84.2 })).toBe(75780);
    expect(itemCostFromSource({ sourceAmount: 18500, units: 2, currency: "INR" })).toBe(37000);
    expect(itemCostFromSource({ sourceAmount: 1000, currency: "AED", fxRate: null })).toBe(0);
  });

  it("customer lines follow item-wise markup and still sum exactly", () => {
    const items = [{ ...base[0], markupPct: 5 }, { ...base[1], markupPct: 50 }];
    const p = buildProposalPricing({ items, markupPct: 15, markupFixed: 999, roundTo: 100, travelers: 3 });
    const total = computePricing({ items, markupPct: 15, markupFixed: 999, roundTo: 100 }).sellingPrice;
    expect(p.total).toBe(total);
    expect(p.categories.reduce((s, c) => s + c.amount, 0)).toBe(total);
    const hotel = p.categories.find((c) => c.category === "Hotel")!.amount;
    const transfers = p.categories.find((c) => c.category === "Transport")!.amount;
    // 105000 : 30001.5 weighting, not 100000 : 20001.
    expect(hotel / transfers).toBeCloseTo(105000 / 30001.5, 1);
  });
});

describe("discounts, travellers and odd inputs", () => {
  const items: PricingItem[] = [{ id: "p", category: "Package", label: "Package", cost: 89250 }];
  it("applies a flat discount exactly when stored at full precision", () => {
    // ₹5,000 off a ₹1,02,638 gross: the builder stores 5000/102638 as a %.
    const gross = computePricing({ items, markupPct: 15 }).sellingPrice;
    expect(gross).toBe(102638);
    const exact = computePricing({ items, markupPct: 15, discountPct: Math.round((5000 / gross) * 100 * 1e6) / 1e6 });
    expect(exact.discountAmount).toBe(5000);
    // The old 2-decimal rounding gave ₹4,998.
    expect(computePricing({ items, markupPct: 15, discountPct: Math.round((5000 / gross) * 100 * 100) / 100 }).discountAmount).toBe(4998);
  });
  it("discounts the fixed markup too, then rounds up", () => {
    const r = computePricing({ items, markupPct: 10, markupFixed: 1000, discountPct: 10, roundTo: 500 });
    // 89,250 + 8,925 + 1,000 = 99,175; −9,918 (10%, rounded) = 89,257 → 89,500.
    expect([r.markupAmount, r.discountAmount, r.sellingPrice, r.roundingAmount]).toEqual([9925, 9918, 89500, 243]);
    expect(r.profit).toBe(250);
  });
  it("a 100% discount is free, never negative, and rounding leaves zero alone", () => {
    expect(computePricing({ items, markupPct: 15, discountPct: 100, roundTo: 500 }).sellingPrice).toBe(0);
  });
  it("per person divides the total by every traveller and the lines still sum", () => {
    const p = buildProposalPricing({ items: [
      { id: "h", category: "Hotel", label: "h", cost: 33333 },
      { id: "f", category: "Flights", label: "f", cost: 33333 },
      { id: "a", category: "Activities", label: "a", cost: 33334 },
    ], markupPct: 7, travelers: 3 });
    expect(p.total).toBe(107000);
    expect(p.perPerson).toBe(35667);
    expect(p.categories.reduce((s, c) => s + c.amount, 0)).toBe(107000);
  });
  it("converts a USD hotel at the agency's rate before the markup", () => {
    const cost = itemCostFromSource({ sourceAmount: 180, units: 4, currency: "USD", fxRate: 86.35 });
    expect(cost).toBe(62172);
    expect(computePricing({ items: [{ id: "h", category: "Hotel", label: "h", cost }], markupPct: 12 }).sellingPrice).toBe(69633);
  });
});
