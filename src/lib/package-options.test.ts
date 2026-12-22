import { describe, expect, it } from "vitest";
import type { ItineraryContent } from "@/lib/ai";
import { buildProposalPricing } from "@/types";
import { applyOverrides, buildCustomerOption, comparisonRows, normalizeOverrides, optionLabel, stayBlocks, staysOf, upgradeDelta } from "./package-options";
import { normalizeMealPlan } from "./meal-plans";
import { composeTerms, hasTripPolicies } from "./proposal-terms";
import { pricingStateOf } from "./quote-pricing";
import { computePricing } from "@/types";

const itin: ItineraryContent = {
  summary: "",
  inclusions: ["Daily breakfast", "Airport transfers"],
  days: [
    { title: "Day 1: Arrive", city: "Bangkok", hotel: "Ibis Sukhumvit", roomType: "Standard", mealPlan: "CP" },
    { title: "Day 2", city: "Bangkok", hotel: "Ibis Sukhumvit", roomType: "Standard", mealPlan: "CP" },
    { title: "Day 3", city: "Pattaya", hotel: "Holiday Inn Pattaya", roomType: "Deluxe", mealPlan: "CP" },
    { title: "Day 4: Depart", city: "Pattaya", hotel: null },
  ],
};

const priced = (cost: number) => buildProposalPricing({ items: [{ id: "1", category: "Package", label: "x", cost }], markupPct: 10, travelers: 2 });

describe("package options", () => {
  it("collapses days into stays", () => {
    expect(staysOf(itin)).toEqual([
      { city: "Bangkok", hotel: "Ibis Sukhumvit", roomType: "Standard", mealPlan: "CP", nights: 2 },
      { city: "Pattaya", hotel: "Holiday Inn Pattaya", roomType: "Deluxe", mealPlan: "CP", nights: 1 },
    ]);
  });

  it("applies option overrides without touching the shared itinerary", () => {
    const premium = applyOverrides(itin, normalizeOverrides({ days: { 0: { hotel: "Siam Kempinski", roomType: "Deluxe" }, 1: { hotel: "Siam Kempinski", roomType: "Deluxe" } }, inclusions: ["Daily breakfast", "Airport transfers", "Chao Phraya dinner cruise"] }));
    expect(premium!.days[0].hotel).toBe("Siam Kempinski");
    expect(premium!.days[2].hotel).toBe("Holiday Inn Pattaya");
    expect(itin.days[0].hotel).toBe("Ibis Sukhumvit");
    expect(premium!.inclusions).toHaveLength(3);
  });

  it("rejects junk overrides", () => {
    expect(normalizeOverrides({ days: { "-1": { hotel: "x" }, abc: {}, 2: "nope", 3: { hotel: 5, evil: 1 } }, highlights: "x" })).toEqual({ days: { "3": { hotel: null } } });
    expect(normalizeOverrides(null)).toEqual({});
  });

  it("compares options and marks only real differences", () => {
    const standard = buildCustomerOption({ id: "s", name: "Standard", position: 0, badge: null, status: "SENT", pricing: priced(80000), itinerary: itin, overrides: null });
    const premium = buildCustomerOption({
      id: "p", name: "Premium", position: 1, badge: "RECOMMENDED", status: "SENT", pricing: priced(130000), itinerary: itin,
      overrides: { days: { 0: { hotel: "Siam Kempinski" }, 1: { hotel: "Siam Kempinski" } }, inclusions: ["Daily breakfast", "Airport transfers", "Dinner cruise"] },
    });
    const rows = comparisonRows([standard, premium]);
    const bangkok = rows.find((r) => r.label === "Stay in Bangkok")!;
    expect(bangkok.differs).toBe(true);
    expect(bangkok.values[1]).toMatch(/Siam Kempinski .*2 nights/);
    expect(rows.find((r) => r.label === "Stay in Pattaya")!.differs).toBe(false);
    expect(rows.find((r) => r.label === "Dinner cruise")!.values).toEqual(["Not included", "Included"]);
    expect(premium.badge).toBe("RECOMMENDED");
    expect(upgradeDelta([standard, premium], 1)!.total).toBe(premium.pricing!.total - standard.pricing!.total);
    expect(upgradeDelta([standard, premium], 0)).toBeNull();
    // Two options at the same price: no "+₹0" line.
    expect(upgradeDelta([standard, { ...standard, id: "twin" }], 1)).toBeNull();
    // Customer view carries selling numbers only.
    expect(JSON.stringify(premium)).not.toMatch(/cost|markup|profit/i);
  });
});

describe("editing an option's stays", () => {
  it("knows which days each stay covers", () => {
    expect(stayBlocks(itin).map((b) => b.dayIndexes)).toEqual([[0, 1], [2]]);
  });

  it("drops junk in overrides from the browser", () => {
    const o = normalizeOverrides({ days: { "-1": { hotel: "x" }, abc: { hotel: "y" }, 2: { hotel: "  Hilton\u0000  " } }, highlights: Array(20).fill("Pool villa"), evil: "<script>" });
    expect(Object.keys(o.days!)).toEqual(["2"]);
    expect(o.days!["2"].hotel).toBe("Hilton");
    expect(o.highlights!.length).toBeLessThanOrEqual(6);
    expect(JSON.stringify(o)).not.toContain("script");
  });
});

describe("trip policies in the proposal terms", () => {
  it("puts the cancellation policy above the agency's terms", () => {
    const t = composeTerms({ summary: "", days: [], policies: { cancellation: ["30+ days: 25% retained"], notes: ["Passport valid 6 months"] } }, "Payment: 50% advance.");
    expect(t).toBe("Cancellation policy\n• 30+ days: 25% retained\n\nGood to know\n• Passport valid 6 months\n\nPayment: 50% advance.");
    expect(hasTripPolicies({ summary: "", days: [], policies: { cancellation: [] } })).toBe(false);
  });

  it("keeps old proposals unchanged", () => {
    expect(composeTerms({ summary: "", days: [] }, "Agency terms")).toBe("Agency terms");
    expect(composeTerms(null, null)).toBeNull();
  });
});

describe("stored quote pricing", () => {
  it("prices an old quote exactly as before", () => {
    const old = { markupPct: 15, discountPct: 5, items: [{ category: "Hotel", label: "Stay", cost: 80000 }, { category: "Transport", label: "Car", cost: 12345 }] };
    const now = computePricing(pricingStateOf(old));
    const before = computePricing({ items: old.items.map((i, n) => ({ ...i, id: String(n), category: i.category as "Hotel" })), markupPct: 15, discountPct: 5 });
    expect(now).toEqual(before);
  });

  it("uses fixed markup, item markup and rounding when set", () => {
    const s = computePricing(pricingStateOf({ markupPct: 10, discountPct: 0, markupFixed: 2000, roundTo: 500, items: [
      { category: "Package", label: "Land", cost: 85000 },
      { category: "Other", label: "Taxes on ground services (GST 5%)", cost: 4250, markupPct: 0 },
    ] }));
    expect(s.totalCost).toBe(89250);
    expect(s.markupAmount).toBe(8500 + 2000);
    expect(s.sellingPrice).toBe(100000); // 99,750 rounded up to ₹500
    expect(s.roundingAmount).toBe(250);
    expect(s.profit).toBe(10750);
  });
});

describe("customer-facing labels", () => {
  it("reads supplier meal codes as the app's meal plans, and leaves unclear ones alone", () => {
    expect(normalizeMealPlan("BB")).toBe("Breakfast (CP)");
    expect(normalizeMealPlan("cp")).toBe("Breakfast (CP)");
    expect(normalizeMealPlan("Bed & Breakfast")).toBe("Breakfast (CP)");
    expect(normalizeMealPlan("HB")).toBe("Breakfast + dinner (MAP)");
    expect(normalizeMealPlan("MAP")).toBe("Breakfast + dinner (MAP)");
    expect(normalizeMealPlan("Full Board")).toBe("All meals (AP)");
    expect(normalizeMealPlan("AP")).toBe("All meals (AP)");
    expect(normalizeMealPlan("all-inclusive")).toBe("All-inclusive (AI)");
    expect(normalizeMealPlan("EP")).toBe("Room only (EP)");
    expect(normalizeMealPlan("Breakfast (CP)")).toBe("Breakfast (CP)");
    // Not a standard plan: keep what was sold.
    expect(normalizeMealPlan("BB + 1 dinner")).toBe("BB + 1 dinner");
    expect(normalizeMealPlan("Breakfast & lunch")).toBe("Breakfast & lunch");
    expect(normalizeMealPlan("  ")).toBeNull();
    expect(normalizeMealPlan(null)).toBeNull();
  });

  it("doesn't say 'Option B option'", () => {
    expect(optionLabel("Option B")).toBe("Option B");
    expect(optionLabel("Budget")).toBe("Budget option");
    expect(optionLabel("Premium Options")).toBe("Premium Options");
  });
});

describe("public options sample", () => {
  it("is a believable comparison: rising prices, real differences, one of each badge", async () => {
    const { SAMPLE_OPTIONS, SAMPLE_OPTION_TRAVELERS } = await import("./sample-options");
    const totals = SAMPLE_OPTIONS.map((o) => o.pricing!.total);
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
    for (const o of SAMPLE_OPTIONS) expect(o.pricing!.perPerson).toBe(o.pricing!.total / SAMPLE_OPTION_TRAVELERS);
    expect(SAMPLE_OPTIONS.map((o) => o.badge).filter(Boolean).sort()).toEqual(["BEST_VALUE", "RECOMMENDED"]);
    const rows = comparisonRows(SAMPLE_OPTIONS);
    expect(rows.find((r) => r.label === "Stay in Ubud")!.differs).toBe(true);
    expect(rows.find((r) => r.label === "Meals")!.differs).toBe(true);
    // No cost or margin can reach the page: the sample carries selling prices only.
    expect(JSON.stringify(SAMPLE_OPTIONS)).not.toMatch(/cost|margin|markup/i);
  });
});
