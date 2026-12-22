import { beforeEach, describe, expect, it, vi } from "vitest";

// The daily missed-webhook safety net: re-reads due autopay subscriptions from
// (a mocked) Razorpay and releases stale checkout claims. No network.

const s = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  remote: {} as Record<string, Record<string, unknown>>,
  calls: [] as string[],
  released: [] as unknown[],
}));

vi.mock("server-only", () => ({}));
vi.mock("./growth", () => ({ trackServerEvent: async () => {} }));
vi.mock("./subscription", () => ({ getOrCreateSubscription: vi.fn(), getEffectivePlan: vi.fn(), isPreview: () => false }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    subscription: {
      findMany: async () => s.rows.filter((r) => String(r.providerSubId).startsWith("sub_")).map((r) => ({ providerSubId: r.providerSubId })),
      findUnique: async ({ where }: { where: { providerSubId: string } }) => s.rows.find((r) => r.providerSubId === where.providerSubId) ?? null,
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        if (where.providerSubId && typeof where.providerSubId === "object") {
          s.released.push(where);
          const n = s.rows.filter((r) => String(r.providerSubId).startsWith("creating_")).length;
          return { count: n };
        }
        const row = s.rows.find((r) => r.providerSubId === where.providerSubId);
        if (!row) return { count: 0 };
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
  },
}));

Object.assign(process.env, {
  TRIPOS_RAZORPAY_KEY_ID: "rzp_test_abc",
  TRIPOS_RAZORPAY_KEY_SECRET: "secret",
  TRIPOS_RAZORPAY_WEBHOOK_SECRET: "whsec",
  TRIPOS_RAZORPAY_STARTER_PLAN_ID: "plan_STARTER1",
  TRIPOS_RAZORPAY_PRO_PLAN_ID: "plan_PRO1",
});

vi.stubGlobal("fetch", async (url: string) => {
  const path = url.replace("https://api.razorpay.com/v1/", "");
  s.calls.push(path);
  if (path.startsWith("plans/")) {
    const id = path.slice(6);
    return Response.json({ id, period: "monthly", interval: 1, item: { amount: id === "plan_PRO1" ? 499900 : 149900, currency: "INR" } });
  }
  const id = path.replace("subscriptions/", "");
  return s.remote[id] ? Response.json(s.remote[id]) : new Response(null, { status: 404 });
});

import { resyncDueSubscriptions } from "./agency-billing";

const DAY = 86400e3;
beforeEach(() => {
  s.calls = [];
  s.released = [];
});

describe("resyncDueSubscriptions", () => {
  it("applies a renewal whose webhook was missed, and never writes to Razorpay", async () => {
    const end = new Date(Date.now() - 3600e3);
    const next = Math.floor((Date.now() + 30 * DAY) / 1000);
    s.rows = [{ agencyId: "ag1", plan: "STARTER", status: "ACTIVE", providerSubId: "sub_R1", currentPeriodEnd: end,
      firstPaidAt: new Date(Date.now() - 40 * DAY), updatedAt: new Date(0), providerCustomerId: null }];
    s.remote = { sub_R1: { id: "sub_R1", status: "active", plan_id: "plan_STARTER1", quantity: 1, notes: { agencyId: "ag1" },
      paid_count: 2, current_end: next, customer_id: "cust_1" } };
    const r = await resyncDueSubscriptions();
    expect(r).toMatchObject({ checked: 1, failed: 0 });
    expect(s.rows[0]).toMatchObject({ status: "ACTIVE", currentPeriodEnd: new Date(next * 1000) });
    expect(s.calls.every((c) => !c.includes("cancel"))).toBe(true);
  });

  it("moves a missed failed charge to PAST_DUE, and counts a not-yet-charged renewal as retry later", async () => {
    s.rows = [
      { agencyId: "ag2", plan: "STARTER", status: "ACTIVE", providerSubId: "sub_F1", currentPeriodEnd: new Date(Date.now() - 2 * DAY), updatedAt: new Date(0), pastDueAt: null },
      { agencyId: "ag3", plan: "PRO", status: "ACTIVE", providerSubId: "sub_W1", currentPeriodEnd: new Date(Date.now() - 600e3), updatedAt: new Date(0) },
    ];
    s.remote = {
      sub_F1: { id: "sub_F1", status: "halted", plan_id: "plan_STARTER1", quantity: 1, notes: { agencyId: "ag2" }, paid_count: 1, current_end: 1 },
      sub_W1: { id: "sub_W1", status: "active", plan_id: "plan_PRO1", quantity: 1, notes: { agencyId: "ag3" }, paid_count: 1,
        current_end: Math.floor((Date.now() - 600e3) / 1000) },
    };
    const r = await resyncDueSubscriptions();
    expect(r).toMatchObject({ checked: 2, failed: 1 });
    expect(s.rows[0].status).toBe("PAST_DUE");
    expect(s.rows[1].status).toBe("ACTIVE");
  });

  it("releases checkout claims older than Razorpay's 24 h expiry", async () => {
    s.rows = [{ agencyId: "ag4", providerSubId: "creating_x", updatedAt: new Date(Date.now() - 2 * DAY) }];
    const r = await resyncDueSubscriptions();
    expect(r.released).toBe(1);
    const where = s.released[0] as { updatedAt: { lt: Date } };
    expect(Date.now() - where.updatedAt.lt.getTime()).toBeGreaterThanOrEqual(25 * 3600e3 - 1000);
  });
});
