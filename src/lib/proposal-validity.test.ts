import { describe, expect, it } from "vitest";
import { cappedBySupplier, proposalValidUntil, PROPOSAL_VALIDITY_DAYS, validUntilOf } from "./proposal-validity";

const prepared = "2026-12-24T10:00:00.000Z";

describe("how long a proposal's price holds", () => {
  it("is 14 days from when it was prepared", () => {
    expect(PROPOSAL_VALIDITY_DAYS).toBe(14);
    expect(proposalValidUntil(prepared)).toBe("2027-01-07T10:00:00.000Z");
    expect(cappedBySupplier(prepared, null)).toBe(false);
  });

  it("never runs past the supplier's own rates", () => {
    // Supplier rates end 31 Dec: the proposal says 31 Dec, not 7 Jan.
    expect(proposalValidUntil(prepared, "2026-12-31")).toBe("2026-12-31T12:00:00.000Z");
    expect(cappedBySupplier(prepared, "2026-12-31")).toBe(true);
    // A later supplier date doesn't extend it.
    expect(proposalValidUntil(prepared, "2027-03-31")).toBe("2027-01-07T10:00:00.000Z");
    expect(cappedBySupplier(prepared, "2027-03-31")).toBe(false);
  });

  it("ignores a supplier date it can't read", () => {
    expect(proposalValidUntil(prepared, "31/12/2026")).toBe("2027-01-07T10:00:00.000Z");
    expect(proposalValidUntil(prepared, "2026-13-45")).toBe("2027-01-07T10:00:00.000Z");
    expect(cappedBySupplier(prepared, "soon")).toBe(false);
  });

  it("renderers use the stored date, or work it out for older snapshots", () => {
    expect(validUntilOf({ preparedAt: prepared, validityDays: 14, validUntil: "2026-12-31T12:00:00.000Z" })?.toISOString()).toBe("2026-12-31T12:00:00.000Z");
    expect(validUntilOf({ preparedAt: prepared, validityDays: 10 })?.toISOString()).toBe("2027-01-03T10:00:00.000Z");
    expect(validUntilOf({ preparedAt: prepared })?.toISOString()).toBe("2027-01-07T10:00:00.000Z");
    expect(validUntilOf({ preparedAt: prepared, validUntil: "garbage" })?.toISOString()).toBe("2027-01-07T10:00:00.000Z");
    expect(validUntilOf(null)).toBeNull();
    expect(validUntilOf({})).toBeNull();
  });
});
