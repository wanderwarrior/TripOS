import { describe, expect, it } from "vitest";
import { MAX_VENDOR_IMPORT_ROWS, VENDORS_CSV_TEMPLATE, parseVendorsCsv, vendorNameKey, vendorTypeFrom } from "./vendors-csv";

describe("vendorTypeFrom", () => {
  it("accepts the enum value in any case", () => {
    expect(vendorTypeFrom("dmc")).toBe("DMC");
    expect(vendorTypeFrom("Hotel")).toBe("HOTEL");
  });

  it("infers the type from common words, plurals included", () => {
    expect(vendorTypeFrom("Seaview Resort")).toBe("HOTEL");
    expect(vendorTypeFrom("Coastal Cabs")).toBe("TRANSPORT");
    expect(vendorTypeFrom("Tempo Traveller")).toBe("TRANSPORT");
    expect(vendorTypeFrom("Chauffeur")).toBe("DRIVER");
    expect(vendorTypeFrom("Local guide")).toBe("GUIDE");
    expect(vendorTypeFrom("Scuba activities")).toBe("ACTIVITY");
    expect(vendorTypeFrom("Bali Ground Handler")).toBe("DMC");
  });

  it("falls back to Other", () => {
    expect(vendorTypeFrom("")).toBe("OTHER");
    expect(vendorTypeFrom(null)).toBe("OTHER");
    expect(vendorTypeFrom("Misc supplier")).toBe("OTHER");
    expect(vendorTypeFrom("Cartography Ltd")).toBe("OTHER"); // "car" only as a whole word
  });
});

describe("vendorNameKey", () => {
  it("ignores case and extra spaces", () => {
    expect(vendorNameKey(" Seaview  Resort ", "Goa")).toBe(vendorNameKey("seaview resort", "GOA"));
    expect(vendorNameKey("Seaview Resort", "Goa")).not.toBe(vendorNameKey("Seaview Resort", "Kochi"));
  });
});

describe("parseVendorsCsv", () => {
  it("parses the downloadable template", () => {
    const r = parseVendorsCsv(VENDORS_CSV_TEMPLATE);
    expect(r.error).toBeUndefined();
    expect(r.skipped).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({
      name: "Seaview Resort",
      type: "HOTEL",
      phone: "+91 98765 43210",
      email: "stay@seaview.example",
      city: "Goa",
      gstNumber: "30ABCDE1234F1Z5",
      paymentTerms: "50% advance",
      notes: "Sea-facing rooms, pool",
    });
    expect(r.rows[1]).toMatchObject({ name: "Coastal Cabs", type: "TRANSPORT", email: null });
  });

  it("maps common supplier headers and infers the type from the name", () => {
    const r = parseVendorsCsv(
      "Supplier Name,Mobile No.,E-mail,Location,GSTIN,Remarks\nHill View Homestay,98765 43210,BOOK@HILL.example,Manali,,Valley view\n"
    );
    expect(r.columns).toMatchObject({ name: "Supplier Name", phone: "Mobile No.", email: "E-mail", city: "Location" });
    expect(r.rows[0]).toMatchObject({
      name: "Hill View Homestay",
      type: "HOTEL",
      phone: "98765 43210",
      email: "book@hill.example",
      city: "Manali",
      gstNumber: null,
      notes: "Valley view",
    });
  });

  it("drops an invalid email but keeps the vendor", () => {
    const r = parseVendorsCsv("Name,Email\nRaju Driver,not-an-email\n");
    expect(r.rows[0]).toMatchObject({ name: "Raju Driver", type: "DRIVER", email: null });
  });

  it("skips rows without a name and repeats within the file", () => {
    const r = parseVendorsCsv(
      "Name,Phone,City\nA Cabs,+91 98765 43210,Goa\n,123,Goa\nB Cabs,098765-43210,Goa\na cabs,,goa\nA Cabs,,Kochi\n"
    );
    expect(r.rows.map((x) => x.name)).toEqual(["A Cabs", "A Cabs"]);
    expect(r.rows[1].city).toBe("Kochi");
    expect(r.skipped).toEqual([
      { line: 3, reason: "No name" },
      { line: 4, reason: "Repeated in this file" },
      { line: 5, reason: "Repeated in this file" },
    ]);
  });

  it("explains a missing Name column", () => {
    const r = parseVendorsCsv("Phone,City\n123,Goa\n");
    expect(r.rows).toEqual([]);
    expect(r.error).toMatch(/Name/);
  });

  it("needs at least one data row", () => {
    expect(parseVendorsCsv("Name\n").error).toBeDefined();
  });

  it("stops at the row limit", () => {
    const body = Array.from({ length: MAX_VENDOR_IMPORT_ROWS + 2 }, (_, i) => `Vendor ${i}`).join("\n");
    const r = parseVendorsCsv(`Name\n${body}\n`);
    expect(r.rows).toHaveLength(MAX_VENDOR_IMPORT_ROWS);
    expect(r.skipped).toHaveLength(2);
    expect(r.skipped[0].reason).toMatch(/limit/);
  });
});
