import { describe, expect, it } from "vitest";
import { isOverseasDestination } from "./destination-region";
import { OVERSEAS_TCS_PCT, amountDue, proposalTaxes, taxRows } from "./proposal-taxes";

describe("isOverseasDestination", () => {
  it("recognises overseas trips", () => {
    for (const d of ["Bali", "Dubai & Abu Dhabi", "Thailand (Phuket + Krabi)", "Kuala Lumpur", "Kailash Mansarovar", "Switzerland & Paris", "MALDIVES", "Sri Lanka", "Nepal"]) {
      expect(isOverseasDestination(d), d).toBe(true);
    }
  });
  it("never flags Indian destinations", () => {
    for (const d of ["Kashmir", "Kerala", "Rajasthan", "Goa", "Andaman", "Ladakh", "Shimla Manali", "Darjeeling & Gangtok", "Coorg", "Lakshadweep", "Malvan", "Puri", "", null]) {
      expect(isOverseasDestination(d), String(d)).toBe(false);
    }
  });
  it("matches whole words only", () => {
    expect(isOverseasDestination("Pushkar")).toBe(false); // contains no overseas word
    expect(isOverseasDestination("Ukhimath")).toBe(false); // not "uk"
    expect(isOverseasDestination("Mussoorie")).toBe(false);
  });
});

describe("proposalTaxes", () => {
  it("shows the GST the invoice will add, for a GST-registered agency", () => {
    expect(proposalTaxes(285600, { gstin: "08AAAAA0000A1Z5", scheme: "GST_5_NO_ITC", basis: "FULL_AMOUNT" })).toEqual({
      gst: { ratePct: 5, amount: 14280 }, tcs: null, totalWithGst: 299880, payable: 299880,
    });
  });
  it("shows no GST without a GSTIN, or when exempt", () => {
    expect(proposalTaxes(100000, { gstin: null, scheme: "GST_5_NO_ITC" })).toBeNull();
    expect(proposalTaxes(100000, { gstin: "x", scheme: "EXEMPT" })).toBeNull();
  });
  it("taxes the full amount on SERVICE_FEE_ONLY, as the invoice does today", () => {
    expect(proposalTaxes(1000, { gstin: "x", scheme: "GST_18_REGULAR", basis: "SERVICE_FEE_ONLY" })?.gst).toEqual({ ratePct: 18, amount: 180 });
  });
  it("hides the GST amount on a margin basis (it would reveal the margin)", () => {
    expect(proposalTaxes(100000, { gstin: "x", scheme: "GST_18_REGULAR", basis: "MARGIN_ONLY" })?.gst).toEqual({ ratePct: 18, amount: null });
  });
  it("adds 2% TCS on overseas packages, on the amount including GST", () => {
    const t = proposalTaxes(285600, { gstin: "x", scheme: "GST_5_NO_ITC", overseas: true, packageLike: true })!;
    expect(OVERSEAS_TCS_PCT).toBe(2);
    expect(t.tcs).toEqual({ ratePct: 2, amount: 5998 });
    expect(t.payable).toBe(299880 + 5998);
  });
  it("adds no TCS to a flights-only quote or a domestic trip", () => {
    expect(proposalTaxes(50000, { overseas: true, packageLike: false })).toBeNull();
    expect(proposalTaxes(50000, { overseas: false })).toBeNull();
  });
});

describe("taxRows", () => {
  const rs = (n: number) => `Rs ${n}`;
  it("lists GST and the total with GST", () => {
    const r = taxRows(proposalTaxes(1000, { gstin: "x" }), rs);
    expect(r.rows.map((x) => [x.label, x.amount])).toEqual([["GST (5%)", 50], ["Total with GST", 1050]]);
    expect(r.short).toBe("+ 5% GST · Rs 1050 payable");
    expect(r.footnote).toBeNull();
  });
  it("adds TCS with its footnote", () => {
    const r = taxRows(proposalTaxes(1000, { gstin: "x", overseas: true }), rs);
    expect(r.rows.map((x) => x.key)).toEqual(["gst", "tcs", "payable"]);
    expect(r.footnote).toMatch(/claim it back/);
  });
  it("gives no payable total when the GST amount isn't shown", () => {
    const r = taxRows(proposalTaxes(1000, { gstin: "x", scheme: "GST_18_REGULAR", basis: "MARGIN_ONLY", overseas: true }), rs);
    expect(r.rows.map((x) => [x.key, x.amount])).toEqual([["gst", null], ["tcs", 20]]);
  });
  it("is empty without taxes", () => {
    expect(taxRows(null)).toEqual({ rows: [], footnote: null, short: null, tag: null });
    expect(taxRows(proposalTaxes(1000, { gstin: "x", overseas: true })).tag).toBe("+ 5% GST + 2% TCS");
  });
});

describe("amountDue", () => {
  const overseas = proposalTaxes(285600, { gstin: "x", overseas: true });
  it("matches the proposal's total payable before an invoice exists", () => {
    expect(amountDue(285600, 0, overseas)).toEqual({ payable: 305878, pending: 305878, note: "incl. 5% GST + 2% TCS" });
    expect(amountDue(285600, 285600, overseas).pending).toBe(20278);
  });
  it("uses the invoice total once there is one", () => {
    const d = amountDue(285600, 100000, overseas, 299880);
    expect(d.payable).toBe(305878);
    expect(d.pending).toBe(205878);
    expect(d.note).toBe("incl. GST as invoiced + 2% TCS");
  });
  it("is the plain balance when no tax applies", () => {
    expect(amountDue(50000, 20000, null)).toEqual({ payable: 50000, pending: 30000, note: null });
    expect(amountDue(50000, 60000, null).pending).toBe(0);
  });
  it("leaves service-fee GST to the invoice", () => {
    const fee = proposalTaxes(100000, { gstin: "x", basis: "MARGIN_ONLY" });
    expect(amountDue(100000, 0, fee)).toEqual({ payable: 100000, pending: 100000, note: null });
  });
});
