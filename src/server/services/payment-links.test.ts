import { expect, it, vi } from "vitest";
import { recordPaymentLinkPaid, markPaymentLinkStatus } from "./payment-links";

const state = vi.hoisted(() => ({
  claim: vi.fn(),
  receipt: vi.fn(async () => ({ id: "receipt" })),
  balance: vi.fn(),
  expire: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    paymentLink: {
      // Both requests observed the link before either transaction committed.
      findUnique: async () => ({
        id: "link", status: "CREATED", amount: 100,
        booking: { id: "booking", status: "PENDING", trip: { id: "trip", contactId: null } },
      }),
      updateMany: state.expire,
    },
    $transaction: async (run: (tx: unknown) => Promise<boolean>) => run({
      $queryRaw: vi.fn(),
      paymentLink: { updateMany: state.claim, update: vi.fn() },
      booking: {
        findUniqueOrThrow: async () => ({ status: "COMPLETED", totalAmount: 500 }),
        update: state.balance,
      },
      payment: { aggregate: async () => ({ _sum: { amount: 25 } }), create: state.receipt },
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
