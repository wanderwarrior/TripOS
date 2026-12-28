import { describe, expect, it } from "vitest";
import { computePricing } from "@/types";
import { MARKETING_FAQS, TOP_FAQ_COUNT } from "./faq-content";
import { DEMO_TRIPS, demoCustomerOptions, demoPrice, demoProposalPricing } from "./home-demo";

// The homepage demo shows these numbers, so they must be what tripOS itself
// would calculate, and the steps of the demo must agree with each other.

const trip = (id: string) => DEMO_TRIPS.find((t) => t.id === id)!;

describe("homepage demo trips", () => {
  it("prices the Kerala enquiry the app's way", () => {
    const k = trip("kerala");
    const p = demoPrice(46725, k.markupPct, k.roundTo, k.overseas);
    expect(p.sellingPrice).toBe(55500);
    expect(p.profit).toBe(8775);
    expect(p.taxes?.gst?.amount).toBe(2775);
    expect(p.taxes?.tcs).toBeNull();
    expect(p.taxes?.payable).toBe(58275);
  });

  it("gives each trip a Standard option that costs exactly its cost lines", () => {
    for (const t of DEMO_TRIPS) {
      const lines = t.costs.reduce((s, c) => s + c.cost, 0);
      expect(t.options.find((o) => o.id === "standard")?.cost, t.id).toBe(lines);
    }
  });

  it("shows the same Standard total in the price step and the proposal", () => {
    for (const t of DEMO_TRIPS) {
      const std = t.options.find((o) => o.id === "standard")!;
      const fromOption = demoPrice(std.cost, t.markupPct, t.roundTo, t.overseas).sellingPrice;
      const proposal = demoProposalPricing(t);
      expect(proposal.total, t.id).toBe(fromOption);
      expect(proposal.categories.reduce((s, c) => s + c.amount, 0), t.id).toBe(proposal.total);
    }
  });

  it("orders Budget < Standard < Premium with a profit on each", () => {
    for (const t of DEMO_TRIPS) {
      const totals = t.options.map((o) => demoPrice(o.cost, t.markupPct, t.roundTo, t.overseas));
      expect(totals.map((p) => p.sellingPrice), t.id).toEqual([...totals.map((p) => p.sellingPrice)].sort((a, b) => a - b));
      for (const p of totals) expect(p.profit, t.id).toBeGreaterThan(0);
    }
    const k = trip("kerala");
    expect(k.options.map((o) => demoPrice(o.cost, k.markupPct, k.roundTo, false).sellingPrice)).toEqual([43500, 55500, 78500]);
    expect(k.options.map((o) => demoPrice(o.cost, k.markupPct, k.roundTo, false).profit)).toEqual([7000, 8775, 12100]);
  });

  it("adds TCS only to the overseas trip", () => {
    const d = demoProposalPricing(trip("dubai"));
    expect(d.total).toBe(143000);
    expect(d.taxes?.gst?.amount).toBe(7150);
    expect(d.taxes?.tcs?.amount).toBe(3003);
    expect(d.taxes?.payable).toBe(153153);
    for (const id of ["kerala", "goa", "rajasthan"]) expect(demoProposalPricing(trip(id)).taxes?.tcs ?? null).toBeNull();
  });

  it("only overrides days that exist", () => {
    for (const t of DEMO_TRIPS) {
      for (const o of t.options) {
        for (const k of Object.keys(o.days ?? {})) expect(Number(k), `${t.id}/${o.id}`).toBeLessThan(t.itinerary.days.length);
      }
    }
  });

  it("builds the customer's options with selling prices and the option's own stays", () => {
    const opts = demoCustomerOptions(trip("kerala"));
    expect(opts.map((o) => o.pricing?.total)).toEqual([43500, 55500, 78500]);
    expect(opts[0].stays[0].hotel).toBe("Hill-side homestay (3★)");
    expect(opts[1].stays[0].hotel).toBe("Hill-view resort (4★)");
    expect(JSON.stringify(opts)).not.toMatch(/"cost"|markup|profit/i);
  });
});

describe("homepage profit calculator example", () => {
  it("turns ₹52,000 at 15% into ₹59,800 with ₹7,800 profit", () => {
    const p = computePricing({ items: [{ id: "c", category: "Package", label: "Package", cost: 52000 }], markupPct: 15 });
    expect(p.sellingPrice).toBe(59800);
    expect(p.profit).toBe(7800);
  });
});

describe("homepage FAQ", () => {
  it("leads with the questions agents ask before signing up", () => {
    const top = MARKETING_FAQS.slice(0, TOP_FAQ_COUNT).map((f) => f.q);
    for (const q of [
      "What exactly is free?",
      "Can my customer see my supplier rates?",
      "Can I use my own logo?",
      "Can I import supplier PDFs?",
      "Can I share quotations on WhatsApp?",
      "Can I use it on my phone?",
      "Can my staff use it?",
      "What happens when my subscription ends?",
      "Do I need technical knowledge?",
    ]) {
      expect(top).toContain(q);
    }
  });

  it("never promises white-label proposals", () => {
    expect(JSON.stringify(MARKETING_FAQS)).not.toMatch(/white[- ]?label/i);
  });
});
