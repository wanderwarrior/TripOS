import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  voucher: { findFirst: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireAgency: async () => ({ agencyId: "agency-1" }),
  assertCan: async () => ({ id: "user-1" }),
}));
vi.mock("@/server/helpers/log-activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/server/helpers/ops-checklist", () => ({ autoCompleteOpsTasks: vi.fn() }));
vi.mock("@/server/services/vouchers", () => ({
  // A fresh build always mints a new number.
  buildVoucherSnapshot: vi.fn(async () => ({ voucherNumber: "TC-HOT-NEW999", vendor: { name: "Resort" }, service: { title: "3 nights" } })),
  shareTokenFromBytes: () => "token",
}));

import { regenerateVoucherAction } from "./vouchers";

beforeEach(() => vi.clearAllMocks());

describe("regenerating a voucher", () => {
  it("refreshes the details but keeps the number the supplier already has", async () => {
    db.voucher.findFirst.mockResolvedValue({
      id: "v1", voucherNumber: "TC-HOT-ABC123", assignmentId: "a1",
      assignment: { id: "a1", tripId: "t1", vendorId: "vd1", trip: { contactId: null } },
    });
    await regenerateVoucherAction("v1");
    const data = db.voucher.update.mock.calls[0][0].data;
    expect(data.content.voucherNumber).toBe("TC-HOT-ABC123");
    expect(data.title).toBe("Resort · 3 nights");
  });

  it("is scoped to the caller's agency", async () => {
    db.voucher.findFirst.mockResolvedValue(null);
    await expect(regenerateVoucherAction("foreign")).rejects.toThrow("Voucher not found");
    expect(db.voucher.findFirst.mock.calls[0][0].where).toEqual({ id: "foreign", assignment: { trip: { agencyId: "agency-1" } } });
    expect(db.voucher.update).not.toHaveBeenCalled();
  });
});
