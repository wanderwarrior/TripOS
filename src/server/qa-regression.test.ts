import { describe, expect, it, vi } from "vitest";
import { computeTripOpsStats, getTripOperations } from "./services/operations";
import { signupAction } from "./actions/auth";
import { dueContacts } from "@/lib/due-contacts";
import { standardProPrice, standardStarterPrice } from "@/lib/plans";
import { MARKETING_FAQS } from "@/lib/faq-content";
import { prisma } from "@/lib/prisma";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({ requireAgency: async () => ({ agencyId: "demo" }) }));
vi.mock("@/lib/auth", () => ({}));
vi.mock("@/lib/email", () => ({}));
vi.mock("@/lib/notify", () => ({ notifyAdmin: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    trip: { findFirst: vi.fn(async () => ({ bookings: [{ totalAmount: 56250 }] })) },
    vendorAssignment: { findMany: async () => [{
      status: "PENDING", totalCost: 50000, sellingPrice: null, _count: { vouchers: 0 }, vouchers: [],
    }] },
    vendor: { findMany: async () => [] },
    activity: { findMany: async () => [] },
    operationTask: { findMany: async () => [] },
    user: { findUnique: vi.fn(async () => ({ id: "existing", hashedPassword: null })) },
    $transaction: vi.fn(),
  },
}));

const row = { status: "PENDING" as const, totalCost: 50, sellingPrice: null, voucherSent: false };
describe("Operations", () => {
  it.each([[56250,50000,6250], [43750,35000,8750], [161595,133000,28595]])(
    "reconciles booking %i against costs %i", (amount, totalCost, profit) => {
      expect(computeTripOpsStats([{ ...row, totalCost }], amount).grossProfit).toBe(profit);
    });
  it("uses the latest non-cancelled booking snapshot", async () => {
    const snapshot = await getTripOperations("sample");
    expect(prisma.trip.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "sample", agencyId: "demo", deletedAt: null },
      select: expect.objectContaining({ bookings: {
        where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" },
        take: 1, select: { totalAmount: true },
      }}),
    }));
    expect(snapshot?.stats.grossProfit).toBe(6250);
  });
  it("honours explicit zero and ignores cancelled costs", () => {
    expect(computeTripOpsStats([{ ...row, sellingPrice: 85 }, { ...row, status: "CANCELLED" }], 0).grossProfit).toBe(-50);
  });
  it("uses complete assignment sales on unbooked trips", () => {
    expect(computeTripOpsStats([{ ...row, sellingPrice: 85 }]).grossProfit).toBe(35);
  });
  it("does not invent a loss or profit when inputs are incomplete", () => {
    expect(computeTripOpsStats([row]).grossProfit).toBeNull();
    expect(computeTripOpsStats([{ ...row, totalCost: null }], 100).grossProfit).toBeNull();
    expect(computeTripOpsStats([], 100).grossProfit).toBeNull();
  });
});
it("scopes reminders to open contacts through the end of today", () => {
  expect(dueContacts("demo", new Date(2026,11,31,23))).toEqual({
    agencyId: "demo", deletedAt: null, status: { notIn: ["WON","LOST"] },
    nextFollowUpAt: { lt: new Date(2027,0,1) },
  });
});
it("uses catalogue amounts in the public FAQ", () => {
  const faq = JSON.stringify(MARKETING_FAQS);
  expect(faq).toContain(standardStarterPrice);
  expect(faq).toContain(standardProPrice);
});
const sample = { name: "Demo", agencyName: "QA", email: "demo@example.invalid", phone: "0000000000", password: "fixture-only" };
it.each(["name","agencyName","email","phone","password"])("returns a validation response for empty %s", async field => {
  expect(await signupAction({ ...sample, [field]: "" })).toMatchObject({ ok: false, field });
});
it("leaves an existing identity unchanged", async () => {
  expect(await signupAction(sample)).toMatchObject({ ok: false });
  expect(prisma.$transaction).not.toHaveBeenCalled();
});
