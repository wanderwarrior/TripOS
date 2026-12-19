import { describe, expect, it } from "vitest";
import { parseContactsCsv, parseCsv, phoneKey } from "./contacts-csv";
import { monogram } from "./utils";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and a BOM", () => {
    const rows = parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });

  it("keeps newlines inside quoted fields", () => {
    expect(parseCsv('n\n"line1\nline2"')).toEqual([["n"], ["line1\nline2"]]);
  });
});

describe("phoneKey", () => {
  it("matches the same Indian number written differently", () => {
    expect(phoneKey("+91 98765 43210")).toBe(phoneKey("098765-43210"));
    expect(phoneKey("12")).toBeNull();
  });
});

describe("parseContactsCsv", () => {
  it("maps common spreadsheet headers", () => {
    const r = parseContactsCsv(
      "Customer Name,Mobile Number,E-mail,Remarks\nAsha,+91 98765 43210,ASHA@x.com,Bali in June\n"
    );
    expect(r.error).toBeUndefined();
    expect(r.rows).toEqual([
      { name: "Asha", phone: "+91 98765 43210", email: "asha@x.com", destination: null, notes: "Bali in June" },
    ]);
    expect(r.columns.phone).toBe("Mobile Number");
  });

  it("joins first and last name", () => {
    const r = parseContactsCsv("First Name,Last Name\nRavi,Kumar\n");
    expect(r.rows[0].name).toBe("Ravi Kumar");
  });

  it("skips nameless rows and duplicates within the file", () => {
    const r = parseContactsCsv("Name,Phone\nA,9876543210\n,9999999999\nB,+91 98765 43210\n");
    expect(r.rows.map((x) => x.name)).toEqual(["A"]);
    expect(r.skipped).toEqual([
      { line: 3, reason: "No name" },
      { line: 4, reason: "Repeated in this file" },
    ]);
  });

  it("drops invalid emails but keeps the contact", () => {
    const r = parseContactsCsv("Name,Email\nA,not-an-email\n");
    expect(r.rows[0]).toMatchObject({ name: "A", email: null });
  });

  it("explains a missing name column", () => {
    expect(parseContactsCsv("Phone\n123\n").error).toMatch(/Name/);
    expect(parseContactsCsv("Name\n").error).toMatch(/header row/);
  });
});

describe("monogram", () => {
  it("takes up to two initials", () => {
    expect(monogram("Coral Coast Holidays")).toBe("CC");
    expect(monogram("tripOS")).toBe("T");
    expect(monogram("  & Co ")).toBe("C");
  });
});
