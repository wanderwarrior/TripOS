import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findInvoice: vi.fn(),
  findBooking: vi.fn(),
  issue: vi.fn(async () => ({ id: "inv", invoiceNumber: "YA/26-27/0001", invoiceFy: "26-27" })),
  cancel: vi.fn(async () => null),
  update: vi.fn(async () => ({ id: "inv", grandTotal: 1 })),
  create: vi.fn(async () => ({ id: "inv", status: "DRAFT" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ assertCan: async () => ({ id: "u", activeAgencyId: "agency-B", activeAgencyRole: "OWNER" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { invoice: { findFirst: m.findInvoice }, booking: { findFirst: m.findBooking } },
}));
vi.mock("@/server/services/invoices", () => ({
  issueInvoice: m.issue, cancelInvoice: m.cancel, updateDraftInvoice: m.update, createOrRefreshDraftInvoice: m.create,
}));
import { cancelInvoiceAction, createDraftInvoiceAction, issueInvoiceAction, updateDraftInvoiceAction } from "./invoices";

describe("invoice actions are fenced to the caller's agency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Agency A's invoice / booking: not found when scoped to agency B.
    m.findInvoice.mockImplementation(async ({ where }: { where: { agencyId: string } }) => (where.agencyId === "agency-A" ? { id: "inv", booking: { tripId: "t" } } : null));
    m.findBooking.mockImplementation(async ({ where }: { where: { trip: { agencyId: string } } }) => (where.trip.agencyId === "agency-A" ? { id: "b" } : null));
  });
  it("refuses another agency's invoice or booking without touching it", async () => {
    expect(await issueInvoiceAction("inv")).toEqual({ ok: false, error: "Invoice not found" });
    expect(await cancelInvoiceAction({ invoiceId: "inv", reason: "x" })).toEqual({ ok: false, error: "Invoice not found" });
    expect(await updateDraftInvoiceAction({ invoiceId: "inv" })).toEqual({ ok: false, error: "Invoice not found" });
    expect(await createDraftInvoiceAction({ bookingId: "b" })).toEqual({ ok: false, error: "Booking not found" });
    expect(m.issue).not.toHaveBeenCalled();
    expect(m.cancel).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
    expect(m.findInvoice.mock.calls[0][0].where).toEqual({ id: "inv", agencyId: "agency-B" });
  });
  it("works on its own agency's invoice", async () => {
    m.findInvoice.mockResolvedValue({ id: "inv", booking: { tripId: "t" } });
    expect(await issueInvoiceAction("inv")).toMatchObject({ ok: true, invoiceNumber: "YA/26-27/0001" });
    expect(await cancelInvoiceAction({ invoiceId: "inv", reason: "typo" })).toEqual({ ok: true, discarded: true, tripId: "t" });
  });
});
