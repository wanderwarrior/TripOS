import { describe, expect, it } from "vitest";
import { vendorOutstanding } from "./vendor-balance";

describe("vendorOutstanding", () => {
  it("nets payments per vendor, never across vendors", () => {
    // A was overpaid by 10k; B is owed 30k. Owed in all: 30k, not 20k.
    const r = vendorOutstanding(
      [{ vendorId: "A", amount: 40000 }, { vendorId: "B", amount: 30000 }],
      [{ vendorId: "A", amount: 50000 }],
    );
    expect(r.total).toBe(30000);
    expect(r.byVendor.get("A")).toEqual({ committed: 40000, paid: 50000, outstanding: 0 });
    expect(r.byVendor.get("B")).toEqual({ committed: 30000, paid: 0, outstanding: 30000 });
  });
  it("counts completed stays (still owed) once paid amounts are netted", () => {
    // The old vendors-page figure left completed assignments out of "owed"
    // but kept their payments in "paid", so 50k paid on a finished stay hid
    // 30k due on an open one.
    const r = vendorOutstanding(
      [{ vendorId: "A", amount: 50000 }, { vendorId: "A", amount: 30000 }],
      [{ vendorId: "A", amount: 50000 }],
    );
    expect(r.total).toBe(30000);
  });
  it("skips unassigned lines and handles nothing owed", () => {
    expect(vendorOutstanding([{ vendorId: null, amount: 9999 }], []).total).toBe(0);
    expect(vendorOutstanding([], []).total).toBe(0);
  });
});
