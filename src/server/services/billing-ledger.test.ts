import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory ledger + mocked Razorpay reads. Verifies the revenue source of
// truth: one row and one conversion per payment id, the mandate's auth charge
// ignored, refunds recorded once.

type Row = { id: string; agencyId: string; providerPaymentId: string; providerSubId: string | null; amount: number; amountRefunded: number; status: string; paidAt: Date; currency: string; sequence: number | null; plan: string | null; interval: string | null };

const s = vi.hoisted(() => ({
  rows: [] as Row[],
  invoices: [] as unknown[],
  payments: {} as Record<string, { id: string; status: string; amount: number; amount_refunded: number }>,
  events: [] as { name: string; dedupeKey?: string; value?: number | null; agencyId?: string | null }[],
  qualified: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("./agency-billing", () => ({
  razorpayGet: async (path: string) => {
    if (path.startsWith("invoices?")) return { items: s.invoices };
    const id = path.split("/")[1];
    return s.payments[id];
  },
}));
vi.mock("./growth", () => ({
  trackServerEvent: async (e: (typeof s.events)[number]) => {
    if (s.events.some((x) => x.dedupeKey === e.dedupeKey)) return false;
    s.events.push(e);
    return true;
  },
}));
vi.mock("./referrals", () => ({ qualifyReferral: async (id: string) => void s.qualified.push(id) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    billingPayment: {
      findUnique: async ({ where }: { where: { providerPaymentId: string } }) =>
        s.rows.find((r) => r.providerPaymentId === where.providerPaymentId) ?? null,
      count: async ({ where }: { where: { agencyId: string } }) => s.rows.filter((r) => r.agencyId === where.agencyId).length,
      create: async ({ data }: { data: Omit<Row, "id" | "amountRefunded"> }) => {
        const row = { ...data, id: `bp${s.rows.length + 1}`, amountRefunded: 0 } as Row;
        s.rows.push(row);
        return row;
      },
      findMany: async ({ where }: { where: { providerSubId: string } }) =>
        s.rows.filter((r) => r.providerSubId === where.providerSubId && r.status !== "refunded"),
      updateMany: async ({ where, data }: { where: { id: string; amountRefunded: number }; data: Partial<Row> }) => {
        const r = s.rows.find((x) => x.id === where.id && x.amountRefunded === where.amountRefunded);
        if (!r) return { count: 0 };
        Object.assign(r, data);
        return { count: 1 };
      },
    },
  },
}));

import { reconcilePayments } from "./billing-ledger";

const SUB = "sub_TEST123";
const inv = (id: string, pay: string, paise: number, at: number, sub = SUB) => ({
  id, subscription_id: sub, payment_id: pay, status: "paid", amount_paid: paise, currency: "INR", paid_at: at, short_url: "https://rzp.io/i/abc",
});

beforeEach(() => {
  s.rows = [];
  s.invoices = [];
  s.payments = {};
  s.events = [];
  s.qualified = [];
});

describe("reconcilePayments", () => {
  it("records the first real charge once and ignores the mandate's auth charge", async () => {
    s.invoices = [inv("inv_auth", "pay_AUTH", 500, 1_700_000_000), inv("inv_1", "pay_ONE", 149_900, 1_700_600_000)];
    const first = await reconcilePayments(SUB, "agency1", { plan: "STARTER" });
    expect(first.added).toBe(1);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ providerPaymentId: "pay_ONE", amount: 149_900, plan: "STARTER", interval: "monthly", sequence: 1 });
    expect(s.events).toEqual([expect.objectContaining({ name: "subscription_first_payment", dedupeKey: "pay_pay_ONE", value: 1499 })]);
    expect(s.qualified).toEqual(["agency1"]);

    // A retried webhook or the daily job: nothing new.
    const again = await reconcilePayments(SUB, "agency1", { plan: "STARTER" });
    expect(again.added).toBe(0);
    expect(s.rows).toHaveLength(1);
    expect(s.events).toHaveLength(1);
  });

  it("marks later charges as renewals, not new purchases", async () => {
    s.invoices = [inv("inv_1", "pay_ONE", 149_900, 1_700_600_000)];
    await reconcilePayments(SUB, "agency1");
    s.invoices.push(inv("inv_2", "pay_TWO", 499_900, 1_703_200_000));
    await reconcilePayments(SUB, "agency1");
    expect(s.events.map((e) => e.name)).toEqual(["subscription_first_payment", "subscription_renewed"]);
    expect(s.rows[1]).toMatchObject({ plan: "PRO", sequence: 2 });
    expect(s.qualified).toEqual(["agency1"]);
  });

  it("ignores invoices of other subscriptions and unpaid ones", async () => {
    s.invoices = [inv("inv_x", "pay_X", 149_900, 1, "sub_OTHER"), { ...inv("inv_y", "pay_Y", 149_900, 2), status: "issued" }];
    expect((await reconcilePayments(SUB, "agency1")).added).toBe(0);
    expect(await reconcilePayments("not-a-sub", "agency1")).toEqual({ added: 0, refunds: 0 });
  });

  it("records a refund once, by amount", async () => {
    s.invoices = [inv("inv_1", "pay_ONE", 149_900, Math.floor(Date.now() / 1000))];
    await reconcilePayments(SUB, "agency1");
    s.payments.pay_ONE = { id: "pay_ONE", status: "refunded", amount: 149_900, amount_refunded: 50_000 };
    const r1 = await reconcilePayments(SUB, "agency1", { checkRefunds: true });
    expect(r1.refunds).toBe(1);
    expect(s.rows[0]).toMatchObject({ amountRefunded: 50_000, status: "partially_refunded" });
    const r2 = await reconcilePayments(SUB, "agency1", { checkRefunds: true });
    expect(r2.refunds).toBe(0);
    s.payments.pay_ONE.amount_refunded = 149_900;
    await reconcilePayments(SUB, "agency1", { checkRefunds: true });
    expect(s.rows[0].status).toBe("refunded");
    expect(s.events.filter((e) => e.name === "refund_completed").map((e) => e.value)).toEqual([500, 999]);
  });
});
