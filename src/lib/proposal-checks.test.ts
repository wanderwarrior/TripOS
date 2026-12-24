import { describe, expect, it } from "vitest";
import type { ItineraryContent } from "./ai";
import { buildCustomerOption } from "./package-options";
import { customerTexts, lowestMarginPct, proposalChecks, type CheckedQuote } from "./proposal-checks";

const itinerary = (over: Partial<ItineraryContent> = {}): ItineraryContent => ({
  summary: "Five easy days in Kerala.",
  days: [
    { title: "Day 1: Arrival in Munnar", summary: "Drive up to the tea hills.", city: "Munnar", hotel: "Tea Valley Resort", mealPlan: "Breakfast (CP)" },
    { title: "Day 2: Departure", summary: "Drop at Kochi airport.", city: "Kochi" },
  ],
  inclusions: ["Stay: 1 night in Munnar"],
  exclusions: ["Flights"],
  ...over,
});

const quote = (over: Partial<CheckedQuote> = {}): CheckedQuote => ({
  items: [
    { label: "Hotel", cost: 40000 },
    { label: "Cab", cost: 10000 },
  ],
  totalCost: 50000,
  sellingPrice: 57500,
  ...over,
});

const option = (id: string, name: string, total: number, hotel: string) =>
  buildCustomerOption({
    id,
    name,
    position: 0,
    badge: null,
    status: "DRAFT",
    pricing: { categories: [], total, perPerson: 0, travelers: 2 },
    itinerary: itinerary({ days: [{ title: "Day 1", city: "Munnar", hotel }, { title: "Day 2" }] }),
    overrides: null,
  });

describe("proposalChecks", () => {
  it("says nothing when the proposal is ready", () => {
    expect(proposalChecks({ quotes: [quote()], itinerary: itinerary() })).toEqual([]);
    expect(lowestMarginPct([quote()])).toBeCloseTo(13.04, 1);
  });

  it("flags lines without a cost, a loss and a thin margin", () => {
    const unpriced = proposalChecks({ quotes: [quote({ items: [{ label: "Hotel", cost: 40000 }, { label: "Houseboat", cost: 0 }] })], itinerary: itinerary() });
    expect(unpriced).toEqual([{ level: "bad", text: "1 line has no cost: Houseboat.", fix: "quote" }]);

    const loss = proposalChecks({ quotes: [quote({ sellingPrice: 48000 })], itinerary: itinerary() });
    expect(loss[0]).toMatchObject({ level: "bad", fix: "quote" });
    expect(loss[0].text).toMatch(/^You lose ₹2,000/);

    const atCost = proposalChecks({ quotes: [quote({ sellingPrice: 50000 })], itinerary: itinerary() });
    expect(atCost[0].text).toMatch(/No profit/);

    const thin = proposalChecks({ quotes: [quote({ sellingPrice: 52000 })], itinerary: itinerary() });
    expect(thin).toEqual([{ level: "warn", text: "Margin is only 3.8% (₹2,000).", fix: "quote" }]);
  });

  it("names the option when there are several", () => {
    const checks = proposalChecks({
      quotes: [quote({ name: "Standard" }), quote({ name: "Premium", sellingPrice: 49000 })],
      itinerary: itinerary(),
    });
    expect(checks).toHaveLength(1);
    expect(checks[0].text).toMatch(/^Premium: You lose/);
  });

  it("spots options a customer couldn't tell apart", () => {
    const same = proposalChecks({
      quotes: [quote()],
      options: [option("a", "Standard", 57500, "Tea Valley"), option("b", "Premium", 57500, "Tea Valley")],
      itinerary: itinerary(),
    });
    expect(same.map((c) => c.text)).toEqual(["“Standard” and “Premium” look the same: same price, hotels and inclusions."]);

    const priceOnly = proposalChecks({
      quotes: [quote()],
      options: [option("a", "Standard", 57500, "Tea Valley"), option("b", "Premium", 69000, "Tea Valley")],
      itinerary: itinerary(),
    });
    expect(priceOnly[0].text).toMatch(/differ only in price/);

    const different = proposalChecks({
      quotes: [quote()],
      options: [option("a", "Standard", 57500, "Tea Valley"), option("b", "Premium", 69000, "Blanket Hotel")],
      itinerary: itinerary(),
    });
    expect(different).toEqual([]);
  });

  it("asks for inclusions and exclusions (the trip's list, else each day's)", () => {
    const none = proposalChecks({ quotes: [quote()], itinerary: itinerary({ inclusions: [], exclusions: [] }) });
    expect(none.map((c) => c.fix)).toEqual(["itinerary", "itinerary"]);
    const byDay = proposalChecks({
      quotes: [quote()],
      itinerary: itinerary({
        inclusions: [],
        exclusions: [],
        days: [{ title: "Day 1", inclusions: ["Breakfast"], exclusions: ["Lunch"] }, { title: "Day 2" }],
      }),
    });
    expect(byDay).toEqual([]);
  });

  it("warns once the supplier's rates have ended (through that day in India)", () => {
    const base = { quotes: [quote()], itinerary: itinerary(), supplierRatesEnd: "2026-12-31" };
    expect(proposalChecks({ ...base, now: new Date("2026-12-31T18:00:00Z") })).toEqual([]);
    const after = proposalChecks({ ...base, now: new Date("2026-12-31T18:31:00Z") });
    expect(after).toEqual([{ level: "bad", text: "The supplier’s rates ended on 31 Dec 2026. Reconfirm the prices before sending.", fix: "quote" }]);
  });

  it("finds notes for the team in what the customer reads", () => {
    const content = itinerary({
      days: [
        { title: "Day 1: Arrival", summary: "TEST booking, do not send", notes: "Net rate ₹40,000" },
        { title: "Day 2: Departure" },
      ],
    });
    const checks = proposalChecks({ quotes: [quote()], itinerary: content });
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ level: "bad", fix: "itinerary" });
    expect(checks[0].text).toContain("Day 1 (“TEST”)");
    expect(checks[0].text).toContain("Day 1 tips (“Net rate”)");
  });

  it("lists every text the customer reads", () => {
    const texts = customerTexts(itinerary({ policies: { cancellation: ["50% within 15 days"], notes: ["Carry ID"] } }));
    expect(texts.map((t) => t.where)).toEqual([
      "Overview",
      "Day 1 title",
      "Day 1",
      "Day 1 hotel",
      "Day 2 title",
      "Day 2",
      "Inclusions",
      "Exclusions",
      "Terms",
      "Terms",
    ]);
  });
});
