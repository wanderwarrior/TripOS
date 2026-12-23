import { describe, expect, it, vi } from "vitest";
import { recordPaymentLinkPaid, markPaymentLinkStatus } from "./payment-links";

const state = vi.hoisted(() => ({
  claim: vi.fn(),
  receipt: vi.fn(async (_args: { data: { type: string } }) => ({ id: "receipt" })),
  balance: vi.fn(),
  expire: vi.fn(),
  // What the booking looks like to the balance check (lib/proposal-taxes bookingDue).
  due: {
    totalAmount: 500,
    paidAmount: 25,
    quote: { items: [{ category: "Package" }] },
    invoice: null as null | { status: string; grandTotal: number; recipientSnapshot: unknown },
    trip: { destination: "Kerala", agency: { settings: null as null | { gstin: string | null; defaultTaxScheme: "GST_5_NO_ITC"; defaultTaxableBasis: "FULL_AMOUNT" } } },
  },
  linkAmount: 100,
  priorPaid: 25,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    paymentLink: {
      // Both requests observed the link before either transaction committed.
      findUnique: async () => ({
        id: "link", status: "CREATED", amount: state.linkAmount,
        booking: { id: "booking", status: "PENDING", trip: { id: "trip", contactId: null } },
      }),
      updateMany: state.expire,
    },
    $transaction: async (run: (tx: unknown) => Promise<boolean>) => run({
      $queryRaw: vi.fn(),
      paymentLink: { updateMany: state.claim, update: vi.fn() },
      booking: {
        findUniqueOrThrow: async () => ({ status: "COMPLETED", totalAmount: state.due.totalAmount }),
        findUnique: async () => state.due,
        update: state.balance,
      },
      payment: { aggregate: async () => ({ _sum: { amount: state.priorPaid } }), create: state.receipt },
    }),
  },
}));
it("only records a receipt for the callback that claimed the link", async () => {
  state.claim.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  const event = { providerLinkId: "link", providerPaymentId: "payment" };
  const results = await Promise.all([recordPaymentLinkPaid(event), recordPaymentLinkPaid(event)]);
  expect(results.sort()).toEqual(["duplicate", "recorded"]);
  expect(state.claim).toHaveBeenCalledWith({
    where: { id: "link", status: { not: "PAID" }, paymentId: null }, data: { status: "PAID" },
  });
  expect(state.receipt).toHaveBeenCalledTimes(1);
  expect(state.balance).toHaveBeenCalledTimes(1);
  expect(state.balance).toHaveBeenCalledWith({
    where: { id: "booking" }, data: { status: "COMPLETED", paidAmount: 125 },
  });
});
it("does not overwrite a paid link when expiry arrives late", async () => {
  await markPaymentLinkStatus("link", "EXPIRED");
  expect(state.expire).toHaveBeenCalledWith({
    where: { providerLinkId: "link", status: { not: "PAID" }, paymentId: null },
    data: { status: "EXPIRED" },
  });
});

describe("payment type from the webhook", () => {
  const gst = { gstin: "08AAAAA0000A1Z5", defaultTaxScheme: "GST_5_NO_ITC" as const, defaultTaxableBasis: "FULL_AMOUNT" as const };
  const run = async (o: { total: number; prior: number; link: number; destination?: string; settings?: typeof gst | null }) => {
    state.claim.mockResolvedValue({ count: 1 });
    state.receipt.mockClear();
    state.due.totalAmount = o.total;
    state.due.paidAmount = o.prior;
    state.due.trip.destination = o.destination ?? "Kerala";
    state.due.trip.agency.settings = o.settings ?? null;
    state.priorPaid = o.prior;
    state.linkAmount = o.link;
    await recordPaymentLinkPaid({ providerLinkId: "link", providerPaymentId: `pay_${Math.random()}` });
    return state.receipt.mock.calls[0][0].data.type;
  };
  it("is not FINAL when only the pre-tax package price is covered", async () => {
    // ₹1,00,000 package, 5% GST: the client owes ₹1,05,000.
    expect(await run({ total: 100000, prior: 0, link: 100000, settings: gst })).toBe("ADVANCE");
    expect(await run({ total: 100000, prior: 40000, link: 60000, settings: gst })).toBe("PARTIAL");
  });
  it("is FINAL once GST (and TCS on an overseas package) is covered", async () => {
    expect(await run({ total: 100000, prior: 40000, link: 65000, settings: gst })).toBe("FINAL");
    // Bali: 1,00,000 + 5,000 GST + 2% TCS on 1,05,000 = 2,100 → 1,07,100.
    expect(await run({ total: 100000, prior: 40000, link: 65000, settings: gst, destination: "Bali" })).toBe("PARTIAL");
    expect(await run({ total: 100000, prior: 40000, link: 67100, settings: gst, destination: "Bali" })).toBe("FINAL");
  });
  it("uses the plain total when no tax applies", async () => {
    expect(await run({ total: 50000, prior: 0, link: 50000 })).toBe("FINAL");
    expect(await run({ total: 50000, prior: 0, link: 20000 })).toBe("ADVANCE");
  });
});
