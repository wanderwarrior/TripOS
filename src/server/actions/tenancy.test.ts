import { beforeEach, describe, expect, it, vi } from "vitest";

// Agency-isolation fences on server actions: every id that arrives from the
// browser must resolve inside the caller's agency before anything is written.
const user = { id: "u1", email: "a@x.invalid", name: null, image: null, activeAgencyId: "agencyA", activeAgencyRole: "OWNER", activeAgencyName: "A" };
const assertCan = vi.fn(async () => user);

const db = {
  booking: { findFirst: vi.fn() },
  invoice: { findFirst: vi.fn() },
  vendor: { findFirst: vi.fn() },
  trip: { findFirst: vi.fn() },
  vendorAssignment: { create: vi.fn(async () => ({ id: "va" })), findFirst: vi.fn() },
  vendorPayment: { create: vi.fn(async () => ({ id: "vp" })) },
  operationTask: { create: vi.fn(async () => ({ id: "ot" })) },
  activity: { create: vi.fn() },
};
const services = {
  createOrRefreshDraftInvoice: vi.fn(async () => ({ id: "inv", status: "DRAFT" })),
  issueInvoice: vi.fn(async () => ({ id: "inv" })),
  cancelInvoice: vi.fn(async () => ({ id: "inv" })),
  updateDraftInvoice: vi.fn(async () => ({ id: "inv", grandTotal: 1 })),
};

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  assertCan: (a: string) => assertCan(a),
  requireAgency: async () => ({ user, agencyId: user.activeAgencyId }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/server/services/invoices", () => services);
vi.mock("@/server/helpers/trip-ops-status", () => ({ recomputeTripOpsStatus: vi.fn() }));
vi.mock("@/server/services/growth", () => ({ trackMilestone: vi.fn() }));
vi.mock("@/server/services/agency-settings", () => ({ upsertAgencySettings: vi.fn() }));

const invoices = await import("./invoices");
const { addVendorNoteAction } = await import("./vendors");
const { restoreVendorAssignmentAction } = await import("./vendor-assignments");
const { restoreVendorPaymentAction } = await import("./vendor-payments");
const { restoreOperationTaskAction } = await import("./operation-tasks");
const { saveAgencySettingsAction } = await import("./agency-settings");

beforeEach(() => {
  vi.clearAllMocks();
  for (const t of Object.values(db)) for (const fn of Object.values(t)) if ("mockResolvedValue" in fn && fn !== db.vendorAssignment.create && fn !== db.vendorPayment.create && fn !== db.operationTask.create) (fn as ReturnType<typeof vi.fn>).mockResolvedValue(null);
});

describe("invoice actions are scoped to the caller's agency", () => {
  // Invoice actions return { ok: false, error } instead of throwing (src/lib/action-error.ts).
  it("refuses another agency's booking and invoices before touching the service", async () => {
    expect(await invoices.createDraftInvoiceAction({ bookingId: "foreign" })).toEqual({ ok: false, error: "Booking not found" });
    expect(await invoices.issueInvoiceAction("foreign")).toEqual({ ok: false, error: "Invoice not found" });
    expect(await invoices.cancelInvoiceAction({ invoiceId: "foreign", reason: "x" })).toEqual({ ok: false, error: "Invoice not found" });
    expect(await invoices.updateDraftInvoiceAction({ invoiceId: "foreign" })).toEqual({ ok: false, error: "Invoice not found" });
    for (const fn of Object.values(services)) expect(fn).not.toHaveBeenCalled();
    expect(db.invoice.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "foreign", agencyId: "agencyA" } }));
    expect(db.booking.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "foreign", trip: { agencyId: "agencyA" } } }));
  });

  it("still works for the agency's own records", async () => {
    db.invoice.findFirst.mockResolvedValue({ id: "mine" });
    await invoices.issueInvoiceAction("mine");
    expect(services.issueInvoice).toHaveBeenCalledWith("mine");
  });
});

describe("vendor notes and undo snapshots", () => {
  it("vendor notes need a signed-in role and the agency's own vendor", async () => {
    await expect(addVendorNoteAction({ vendorId: "foreign", body: "hi" })).rejects.toThrow(/Vendor not found/);
    expect(assertCan).toHaveBeenCalledWith("vendor:update");
    expect(db.activity.create).not.toHaveBeenCalled();
  });

  const assignment = { tripId: "myTrip", vendorId: "foreignVendor", category: "HOTEL", title: "x", status: "PENDING", voucherSent: false } as never;
  it("an undo snapshot can't attach another agency's vendor to my trip", async () => {
    db.trip.findFirst.mockResolvedValue({ id: "myTrip" });
    await expect(restoreVendorAssignmentAction(assignment)).rejects.toThrow(/Vendor not found/);
    expect(db.vendorAssignment.create).not.toHaveBeenCalled();
  });

  it("an undo snapshot can't put my vendor payment on another agency's trip or booking", async () => {
    db.vendor.findFirst.mockResolvedValue({ id: "myVendor" });
    const snap = { vendorId: "myVendor", tripId: "foreignTrip", bookingId: null, amount: 1, paymentDate: new Date().toISOString(), mode: "CASH", reference: null, notes: null } as never;
    await expect(restoreVendorPaymentAction(snap)).rejects.toThrow(/Trip not found/);
    const snap2 = { vendorId: "myVendor", tripId: null, bookingId: "foreignBooking", amount: 1, paymentDate: new Date().toISOString(), mode: "CASH", reference: null, notes: null } as never;
    await expect(restoreVendorPaymentAction(snap2)).rejects.toThrow(/Booking not found/);
    expect(db.vendorPayment.create).not.toHaveBeenCalled();
  });

  it("an undo snapshot can't link an ops task to a booking on another trip", async () => {
    db.trip.findFirst.mockResolvedValue({ id: "myTrip" });
    const snap = { tripId: "myTrip", bookingId: "foreignBooking", title: "x", description: null, type: "OTHER", priority: "MEDIUM", dueDate: null, status: "PENDING" } as never;
    await expect(restoreOperationTaskAction(snap)).rejects.toThrow(/Booking not found/);
    expect(db.booking.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "foreignBooking", tripId: "myTrip" } }));
    expect(db.operationTask.create).not.toHaveBeenCalled();
  });
});

describe("agency settings", () => {
  it("requires the agency:settings permission (owners only)", async () => {
    assertCan.mockRejectedValueOnce(new Error("Your role (VIEWER) does not allow this action."));
    await expect(saveAgencySettingsAction({ legalName: "X", invoicePrefix: "X", defaultSacCode: "998555", bankAccountNumber: "1" })).rejects.toThrow(/VIEWER/);
    expect(assertCan).toHaveBeenCalledWith("agency:settings");
  });

  it("refuses a logo that isn't our upload path or https", async () => {
    await expect(saveAgencySettingsAction({ legalName: "X", invoicePrefix: "X", defaultSacCode: "998555", logoUrl: "http://169.254.169.254/latest/meta-data" })).rejects.toThrow();
    await expect(saveAgencySettingsAction({ legalName: "X", invoicePrefix: "X", defaultSacCode: "998555", logoUrl: "javascript:alert(1)" })).rejects.toThrow();
  });
});
