import { describe, expect, it } from "vitest";
import { amountInWordsINR, fiscalYearFor, formatInvoiceAmount, formatInvoiceNumber, gstinStateCode, invoiceDocumentLabel } from "./gst";

describe("gstinStateCode", () => {
  it("reads the state from a well-formed GSTIN", () => {
    expect(gstinStateCode("27AAPFU0939F1ZV")).toBe("27");
    expect(gstinStateCode(" 08aaaaa0000a1z5 ")).toBe("08");
  });
  it("ignores malformed GSTINs and unknown codes", () => {
    expect(gstinStateCode("27AAPFU0939F1Z")).toBeNull();
    expect(gstinStateCode("55AAPFU0939F1ZV")).toBeNull();
    expect(gstinStateCode(null)).toBeNull();
  });
});

describe("invoice amounts", () => {
  it("print to the paisa so tax rows add up", () => {
    // CGST 2.5% + SGST 2.5% of ₹1,05,501 = 2,637.53 + 2,637.52 = 5,275.05.
    expect(formatInvoiceAmount(2637.53)).toBe("2,637.53");
    expect(formatInvoiceAmount(105501)).toBe("1,05,501.00");
    expect(formatInvoiceAmount(-0.001)).toBe("0.00");
    expect(formatInvoiceAmount(-0.45)).toBe("-0.45");
  });
  it("names the document by GST status", () => {
    expect(invoiceDocumentLabel({ scheme: "GST_5_NO_ITC", supplierGstin: "08AAAAA0000A1Z5" })).toBe("Tax Invoice");
    expect(invoiceDocumentLabel({ scheme: "EXEMPT", supplierGstin: "08AAAAA0000A1Z5" })).toBe("Bill of Supply");
    expect(invoiceDocumentLabel({ scheme: "EXEMPT", supplierGstin: null })).toBe("Invoice");
  });
  it("words and numbering", () => {
    expect(amountInWordsINR(299880)).toBe("Indian Rupees Two Lakh Ninety Nine Thousand Eight Hundred Eighty Only");
    expect(formatInvoiceNumber({ prefix: "YA", fiscalYear: "26-27", sequence: 9 })).toBe("YA/26-27/0009");
    expect(fiscalYearFor(new Date(2027, 2, 31))).toBe("26-27");
    expect(fiscalYearFor(new Date(2027, 3, 1))).toBe("27-28");
  });
});
