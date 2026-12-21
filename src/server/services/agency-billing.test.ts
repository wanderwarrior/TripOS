import { beforeEach, describe, expect, it, vi } from "vitest";

// startCheckout against a mocked Razorpay API (no network): a promo code only
// adds the founder's offer_id; without one, the request is unchanged.

const s = vi.hoisted(() => ({
  bodies: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
  events: [] as { name: string; dedupeKey?: string }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("./growth", () => ({ trackServerEvent: async (e: { name: string }) => void s.events.push(e) }));
vi.mock("./subscription", () => ({
  getOrCreateSubscription: async () => ({
    agencyId: "ag1", plan: "TRIAL", status: "TRIALING", trialEndsAt: null, firstPaidAt: null,
    providerSubId: null, previewSignupAt: new Date(), checkoutStartedAt: null, updatedAt: new Date(0),
  }),
  getEffectivePlan: async () => ({ needsUpgrade: true, trialActive: false }),
  isPreview: () => true,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    subscription: {
      updateMany: async () => ({ count: 1 }),
      update: async ({ data }: { data: Record<string, unknown> }) => void s.updates.push(data),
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

vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
  const path = url.replace("https://api.razorpay.com/v1/", "");
  if (path.startsWith("plans/")) {
    return Response.json({ id: "plan_STARTER1", period: "monthly", interval: 1, item: { amount: 149900, currency: "INR" } });
  }
  if (path === "subscriptions" && init.method === "POST") {
    const body = JSON.parse(init.body!);
    s.bodies.push(body);
    return Response.json({
      id: "sub_NEW1", status: "created", plan_id: body.plan_id, quantity: 1, notes: body.notes,
      short_url: "https://rzp.io/i/x", paid_count: 0, start_at: body.start_at,
    });
  }
  return new Response(null, { status: 404 });
});

import { startCheckout } from "./agency-billing";

beforeEach(() => {
  s.bodies = [];
  s.updates = [];
  s.events = [];
});

describe("startCheckout", () => {
  it("creates the mandate without an offer when there's no promo", async () => {
    const url = await startCheckout("ag1", "STARTER");
    expect(url).toBe("https://rzp.io/i/x");
    expect(s.bodies[0]).not.toHaveProperty("offer_id");
    expect(s.bodies[0].notes).toEqual({ agencyId: "ag1", reference: expect.stringMatching(/^creating_/) });
    expect(s.updates[0]).toMatchObject({ providerSubId: "sub_NEW1", promoCode: null });
    expect(s.events).toEqual([expect.objectContaining({ name: "checkout_started", dedupeKey: "checkout_started:sub_NEW1" })]);
  });

  it("passes a valid promo's Razorpay offer and remembers the code", async () => {
    await startCheckout("ag1", "STARTER", { code: "DIWALI", providerOfferId: "offer_ABC123" });
    expect(s.bodies[0]).toMatchObject({ offer_id: "offer_ABC123", notes: { agencyId: "ag1", promo: "DIWALI" } });
    expect(s.updates[0]).toMatchObject({ promoCode: "DIWALI" });
  });
});
