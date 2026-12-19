import { describe, expect, it } from "vitest";
import { suggestInvoicePrefix } from "./utils";

describe("suggestInvoicePrefix", () => {
  it("uses up to three initials of the agency name", () => {
    expect(suggestInvoicePrefix("Harbour Lights Travel LLP")).toBe("HLT");
    expect(suggestInvoicePrefix("coral coast")).toBe("CC");
    expect(suggestInvoicePrefix("  Wanderlust  & Co. ")).toBe("WC");
  });
  it("falls back to INV when there are not enough letters", () => {
    expect(suggestInvoicePrefix("Zest")).toBe("INV");
    expect(suggestInvoicePrefix("")).toBe("INV");
    expect(suggestInvoicePrefix(null)).toBe("INV");
  });
});
