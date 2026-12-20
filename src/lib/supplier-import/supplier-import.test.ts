import { describe, expect, it } from "vitest";
import { computePricing } from "@/types";
import { BALI_DMC_QUOTE, DUBAI_DMC_QUOTE, KERALA_QUOTE } from "./fixtures";
import { checkExtraction, draftFromExtraction, money, normalizeDraft, normalizeExtraction, optionNames } from "./model";
import { findLeaks, scrubCustomerText } from "./sanitize";
import { readSupplierText } from "./text-reader";
import { planProposal } from "./to-proposal";

const BALI_SUPPLIER = { name: "ISLAND TRAILS DMC PVT LTD", phone: "+62 361 555 0199", email: "res@islandtrails.example", website: "www.islandtrails.example", reference: "ITD/BALI/2412" };

describe("text reader on real-world DMC formats", () => {
  it("reads a Bali quote with two hotel options", () => {
    const x = readSupplierText(BALI_DMC_QUOTE);
    expect(x.trip).toMatchObject({ destination: "Bali", startDate: "2027-02-14", nights: 5, days: 6 });
    expect(x.travellers).toMatchObject({ adults: 2, rooms: 1 });
    expect(x.supplier.email).toBe("res@islandtrails.example");
    expect(optionNames(x)).toEqual(["Option A", "Option B"]);
    expect(x.hotels.filter((h) => h.option === "Option B").map((h) => h.name)).toEqual(["The Samaya Seminyak", "Komaneka at Bisma"]);
    expect(x.days.map((d) => d.city)).toEqual(["Seminyak", "Seminyak", "Seminyak", "Ubud", "Ubud", null]);
    expect(x.pricing.lines.map((l) => [l.amount, l.basis, l.option, l.category])).toEqual([
      [42500, "PER_PERSON", "Option A", "Package"],
      [68900, "PER_PERSON", "Option B", "Package"],
    ]);
    expect(x.pricing.taxes[0]).toMatchObject({ ratePct: 5, included: false });
    expect(x.cancellationPolicy).toHaveLength(3);
    // The signature block is not an "important note".
    expect(x.importantNotes.join(" ")).not.toMatch(/Made Wirawan/);
  });

  it("reads a Dubai quote in USD with a child", () => {
    const x = readSupplierText(DUBAI_DMC_QUOTE);
    expect(x.trip).toMatchObject({ destination: "Dubai", startDate: "2027-03-22", nights: 4 });
    expect(x.travellers).toMatchObject({ adults: 2, children: 1, childAges: [8] });
    expect(x.currency).toBe("USD");
    const [adult, child] = x.pricing.lines;
    expect([adult.amount, adult.currency, adult.units]).toEqual([610, "USD", 2]);
    expect([child.amount, child.units]).toEqual([420, 1]);
    // Paid by the traveller at the hotel: a note, not part of the price.
    expect(x.pricing.lines).toHaveLength(2);
    expect(x.importantNotes.join(" ")).toMatch(/tourism dirham/i);
    const issues = checkExtraction(draftFromExtraction(x));
    expect(issues.filter((i) => i.path.endsWith(".currency"))).toHaveLength(2); // needs an FX rate
  });

  it("reads a domestic Kerala quote with a stated total and GST on top", () => {
    const x = readSupplierText(KERALA_QUOTE);
    expect(x.trip.destination).toBe("Kerala");
    expect(x.travellers).toMatchObject({ adults: 4, children: 2, childAges: [6, 9], rooms: 2 });
    expect(x.hotels.map((h) => [h.city, h.nights, h.mealPlan])).toEqual([
      ["Munnar", 2, "MAP"], ["Thekkady", 1, "MAP"], ["Alleppey", 1, "AP"], ["Kovalam", 2, "CP"],
    ]);
    expect(x.pricing.lines.map((l) => [l.category, l.amount])).toEqual([["Hotel", 118400], ["Transport", 34500]]);
    expect(x.pricing.statedTotal).toBe(152900);
    expect(x.pricing.taxes[0]).toMatchObject({ ratePct: 5, included: false });
    expect(x.transfers[0]).toMatch(/Innova Crysta/);
    expect(checkExtraction(x).some((i) => i.path === "pricing.statedTotal")).toBe(false); // lines tie out
  });
});

describe("checks", () => {
  it("flags missing prices, conflicting totals and nights without fixing them", () => {
    const x = normalizeExtraction({
      trip: { destination: "Goa", nights: 3, startDate: "2027-01-10", endDate: "2027-01-14" },
      travellers: { adults: 2 },
      hotels: [{ name: "Beach Hotel", nights: 2, mealPlan: "CP" }],
      pricing: { lines: [{ label: "Hotel", amount: 30000 }, { label: "Transfers", amount: null }], statedTotal: 50000 },
    });
    const paths = checkExtraction(x).map((i) => `${i.severity}:${i.path}`);
    expect(paths).toContain("conflict:trip.nights"); // dates span 4 nights
    expect(paths).toContain("conflict:hotels"); // 2 hotel nights vs 3
    expect(paths).toContain("missing:pricing.lines.1.amount");
    expect(paths).toContain("missing:cancellationPolicy");
    expect(x.pricing.lines[1].amount).toBeNull(); // never invented
  });

  it("treats the input as untrusted", () => {
    const x = normalizeExtraction({
      trip: { destination: "<script>x</script>".repeat(50), nights: -3, days: "9999" },
      travellers: { adults: "2 adults", childAges: [5, 40, "x"] },
      pricing: { lines: Array.from({ length: 500 }, () => ({ label: "x", amount: "-100" })) },
      evil: { prototype: 1 },
    });
    expect(x.trip.destination!.length).toBeLessThanOrEqual(80);
    expect(x.trip.nights).toBeNull();
    expect(x.trip.days).toBe(60);
    expect(x.travellers.adults).toBe(2);
    expect(x.travellers.childAges).toEqual([5]);
    expect(x.pricing.lines.length).toBeLessThanOrEqual(80);
    expect(x.pricing.lines[0].amount).toBeNull();
    expect(x).not.toHaveProperty("evil");
    expect(money("₹ 1,02,000.50")).toBe(102000.5);
    expect(money(1e12)).toBeNull();
  });

  it("keeps review choices in bounds", () => {
    const d = normalizeDraft({ review: { fxRates: { usd: "84.2", INR: 1, XYZ: 5, EUR: -1 }, markupPct: 900, roundTo: 7 } });
    expect(d.review.fxRates).toEqual({ USD: 84.2 });
    expect(d.review.markupPct).toBe(500);
    expect(d.review.roundTo).toBe(0);
  });
});

describe("customer safety", () => {
  it("drops supplier contacts, bank details and B2B wording; keeps fulfilment details", () => {
    expect(scrubCustomerText("Greetings from Island Trails DMC! Arrive at Ngurah Rai airport, our representative will meet you.", BALI_SUPPLIER)).toBe(
      "Arrive at Ngurah Rai airport, our representative will meet you."
    );
    expect(scrubCustomerText("Payment to Island Trails DMC Pvt Ltd, A/C No 001234567890, IFSC HDFC0000123", BALI_SUPPLIER)).toBe("");
    expect(scrubCustomerText("Rates are net and B2B, not for direct distribution to clients.", BALI_SUPPLIER)).toBe("");
    expect(scrubCustomerText("Call +91 98290 12345 for changes. Hotel check-in 14:00, check-out 12:00.", BALI_SUPPLIER)).toBe("Hotel check-in 14:00, check-out 12:00.");
    expect(scrubCustomerText("Island Trails will arrange a private car (Toyota Innova).", { name: "Island Trails DMC" })).toBe("We will arrange a private car (Toyota Innova).");
  });

  it("finds leaks in finished text", () => {
    const leaks = findLeaks([{ where: "Day 1", text: "Contact res@islandtrails.example — net rate ₹85,000" }], BALI_SUPPLIER, [85000]);
    expect(new Set(leaks.map((l) => l.kind))).toEqual(new Set(["cost", "email", "trade", "supplier"]));
  });
});

describe("plan the proposal", () => {
  it("Bali: two priced options, shared days, scrubbed text, private supplier notes", () => {
    const draft = draftFromExtraction(readSupplierText(BALI_DMC_QUOTE), 12);
    const plan = planProposal(draft);
    expect(plan.blockers).toEqual([]);
    expect(plan.trip).toMatchObject({ destination: "Bali", days: 6, travelers: 2, startDate: "2027-02-14" });
    expect(plan.options.map((o) => o.name)).toEqual(["Option A", "Option B"]);
    // 42,500 × 2 travellers + 5% GST on top.
    const a = plan.options[0];
    // The supplier's tax joins the main category and takes the quote's markup,
    // so the customer cannot divide it back into the supplier's net rate.
    expect(a.items.map((i) => [i.category, i.cost])).toEqual([["Package", 85000], ["Package", 4250]]);
    expect(a.items[1].markupPct).toBeNull();
    const priced = computePricing({ items: a.items, markupPct: a.markupPct });
    expect(priced.sellingPrice).toBe(Math.round(89250 * 1.12));
    // Option B stays override the shared itinerary's hotels.
    expect(plan.options[1].overrides?.days?.["0"]).toMatchObject({ hotel: "The Samaya Seminyak", roomType: "One Bedroom Villa" });
    expect(plan.itinerary.days[0]).toMatchObject({ hotel: "The Akmani Legian", city: "Seminyak", mealPlan: "Breakfast (CP)" });
    expect(plan.itinerary.days[5].hotel).toBeNull(); // departure day
    expect(plan.itinerary.days[2].meals).toMatchObject({ breakfast: true, lunch: true });
    // Customer-facing text is clean; operator notes keep the supplier.
    const customer = JSON.stringify(plan.itinerary);
    expect(customer).not.toMatch(/island trails|islandtrails|HDFC|IFSC|B2B|ITD\/BALI|\+62/i);
    expect(plan.itinerary.policies?.cancellation).toHaveLength(3);
    expect(plan.itinerary.policies?.notes?.join(" ")).toMatch(/Passport must be valid/);
    expect(plan.internalNotes).toMatch(/ISLAND TRAILS DMC PVT LTD/);
    expect(plan.internalNotes).toMatch(/A\/C No 001234567890/);
    expect(plan.leaks).toEqual([]);
  });

  it("Dubai: blocks until an exchange rate is given, then converts USD per person", () => {
    const draft = draftFromExtraction(readSupplierText(DUBAI_DMC_QUOTE));
    expect(planProposal(draft).blockers.join(" ")).toMatch(/exchange rate for USD/);
    draft.review.fxRates = { USD: 84.5 };
    const plan = planProposal(draft);
    expect(plan.blockers).toEqual([]);
    expect(plan.options).toHaveLength(1);
    expect(plan.options[0].items.map((i) => i.cost)).toEqual([Math.round(610 * 2 * 84.5), Math.round(420 * 84.5)]);
    expect(plan.options[0].items[0]).toMatchObject({ currency: "USD", fxRate: 84.5, sourceAmount: 610, units: 2 });
    expect(plan.trip.travelers).toBe(3);
  });

  it("refuses to price a line whose amount is missing", () => {
    const x = readSupplierText(KERALA_QUOTE);
    x.pricing.lines[1].amount = null;
    const plan = planProposal(draftFromExtraction(x));
    expect(plan.blockers.join(" ")).toMatch(/Add a price for "Vehicle/);
  });
});
