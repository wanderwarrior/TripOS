import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Subscription } from "@prisma/client";

// Access rules for each billing state (getEffectivePlan), with the clock fixed.
const db = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null,
  firstTrip: null as string | null,
  // quote id -> { tripId, agencyId }
  quotes: {} as Record<string, { tripId: string; agencyId: string }>,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    subscription: { findUnique: async () => db.row },
    trip: { findFirst: async () => (db.firstTrip ? { id: db.firstTrip } : null) },
    quote: {
      findFirst: async ({ where }: { where: { id: string; trip: { agencyId: string } } }) => {
        const q = db.quotes[where.id];
        return q && q.agencyId === where.trip.agencyId ? { tripId: q.tripId } : null;
      },
    },
  },
}));

import { checkDelivery, getEffectivePlan, requireDelivery } from "./subscription";

const H = 3600e3;
const D = 24 * H;
// 23 Dec 2026, 10:00 IST.
const NOW = new Date("2026-12-23T04:30:00Z").getTime();
const at = (ms: number) => new Date(NOW + ms);

function sub(over: Partial<Subscription>): Record<string, unknown> {
  return {
    agencyId: "ag", plan: "TRIAL", status: "TRIALING", trialEndsAt: null, currentPeriodEnd: null,
    cancelAtPeriodEnd: false, providerSubId: null, pendingPlan: null, firstPaidAt: null,
    previewSignupAt: null, updatedAt: new Date(0), ...over,
  };
}
const access = async (over: Partial<Subscription>) => {
  db.row = sub(over);
  return getEffectivePlan("ag");
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  delete process.env.BILLING_GRACE_UNTIL;
});
afterEach(() => vi.useRealTimers());

describe("renewals keep paid access while the charge lands", () => {
  const renewing = { plan: "PRO" as const, status: "ACTIVE" as const, providerSubId: "sub_X1", firstPaidAt: at(-40 * D) };

  it("a paid period in progress is open", async () => {
    const a = await access({ ...renewing, currentPeriodEnd: at(5 * D) });
    expect(a).toMatchObject({ locked: false, needsUpgrade: false, chargePending: false, tier: "PRO" });
  });

  it("just after the period ends (renewal charge not yet confirmed) access holds, on the same plan", async () => {
    const a = await access({ ...renewing, currentPeriodEnd: at(-2 * H) });
    expect(a).toMatchObject({ locked: false, needsUpgrade: false, chargePending: true, tier: "PRO" });
    expect(a.features.reports).toBe(true);
    expect(a.seats).toBe(15);
  });

  it("locks once the charge window (36 h) passes with no confirmed payment", async () => {
    const a = await access({ ...renewing, currentPeriodEnd: at(-37 * H) });
    expect(a).toMatchObject({ locked: true, needsUpgrade: true, chargePending: false });
  });

  it("no hold when renewal was stopped by the owner", async () => {
    const a = await access({ ...renewing, currentPeriodEnd: at(-2 * H), cancelAtPeriodEnd: true });
    expect(a).toMatchObject({ locked: true, chargePending: false });
  });

  it("no hold for a failed charge (PAST_DUE)", async () => {
    const a = await access({ ...renewing, status: "PAST_DUE", currentPeriodEnd: at(-2 * H) });
    expect(a).toMatchObject({ locked: true, chargePending: false });
  });

  it("a manual plan (no Razorpay subscription) stays open", async () => {
    const a = await access({ plan: "STARTER", status: "ACTIVE", currentPeriodEnd: at(-60 * D) });
    expect(a).toMatchObject({ locked: false, chargePending: false });
  });
});

describe("the trial's first charge", () => {
  const mandate = { providerSubId: "sub_T1", pendingPlan: "PRO" as const, previewSignupAt: at(-8 * D) };

  it("holds access on the plan being charged, without an upgrade nudge", async () => {
    const a = await access({ ...mandate, trialEndsAt: at(-3 * H) });
    expect(a).toMatchObject({ locked: false, needsUpgrade: false, chargePending: true, tier: "PRO", mandate: false });
  });

  it("an unapproved checkout gets no hold", async () => {
    const a = await access({ providerSubId: "sub_T1", trialEndsAt: at(-3 * H) });
    expect(a).toMatchObject({ locked: true, chargePending: false });
  });
});

describe("trial days are India calendar days", () => {
  const trial = { providerSubId: "sub_T2", pendingPlan: "STARTER" as const, previewSignupAt: at(-5 * D) };

  it("a trial ending tonight reads 'ends today' (0), not '1 day left'", async () => {
    const a = await access({ ...trial, trialEndsAt: new Date("2026-12-23T17:00:00Z") }); // 22:30 IST today
    expect(a).toMatchObject({ trialActive: true, trialDaysLeft: 0, mandate: true });
  });

  it("ending just after midnight IST tomorrow is 1 day left", async () => {
    const a = await access({ ...trial, trialEndsAt: new Date("2026-12-23T19:00:00Z") }); // 00:30 IST 24 Dec
    expect(a.trialDaysLeft).toBe(1);
  });

  it("a fresh 7-day trial shows 7", async () => {
    const a = await access({ ...trial, trialEndsAt: at(7 * D) });
    expect(a.trialDaysLeft).toBe(7);
  });
});

describe("launch grace", () => {
  it("applies to lapsed existing agencies, never to a charge in flight or a new preview", async () => {
    process.env.BILLING_GRACE_UNTIL = at(3 * D).toISOString();
    expect(await access({ trialEndsAt: at(-10 * D) })).toMatchObject({ locked: false, graceUntil: at(3 * D) });
    expect(await access({})).toMatchObject({ locked: true, graceUntil: null });
    const renewing = await access({ plan: "STARTER", status: "ACTIVE", providerSubId: "sub_G", currentPeriodEnd: at(-H) });
    expect(renewing).toMatchObject({ chargePending: true, graceUntil: null, locked: false });
  });
});

describe("the free first proposal", () => {
  const preview = {};
  beforeEach(() => {
    db.firstTrip = "trip-free";
    db.quotes = {
      "q-free": { tripId: "trip-free", agencyId: "ag" },
      "q-other": { tripId: "trip-2", agencyId: "ag" },
      "q-foreign": { tripId: "trip-free", agencyId: "someone-else" },
    };
  });
  const check = async (over: Partial<Subscription>, target?: Parameters<typeof checkDelivery>[1]) => {
    db.row = sub(over);
    return checkDelivery("ag", target);
  };

  it("a new agency may edit, price, share and export its first trip", async () => {
    expect(await check(preview, { tripId: "trip-free" })).toEqual({ ok: true });
    expect(await check(preview, { quoteId: "q-free" })).toEqual({ ok: true });
  });

  it("but not another trip, or with nothing named", async () => {
    for (const target of [{ tripId: "trip-2" }, { quoteId: "q-other" }, undefined]) {
      expect(await check(preview, target)).toMatchObject({ ok: false, preview: true, message: expect.stringContaining("first proposal is free") });
    }
  });

  it("a quote id from another agency never unlocks the free trip", async () => {
    expect(await check(preview, { quoteId: "q-foreign" })).toMatchObject({ ok: false, preview: true });
    expect(await check(preview, { quoteId: "missing" })).toMatchObject({ ok: false, preview: true });
  });

  it("AI rewrites stay part of the trial, even on the free trip", async () => {
    expect(await check(preview, { tripId: "trip-free", ai: true })).toMatchObject({ ok: false, preview: true, message: expect.stringContaining("AI rewrites") });
  });

  it("a lapsed paid or cancelled agency gets no free proposal on its first trip", async () => {
    for (const over of [
      { plan: "STARTER" as const, status: "CANCELLED" as const },
      { plan: "STARTER" as const, status: "PAST_DUE" as const, providerSubId: "sub_X" },
      { status: "TRIALING" as const, trialEndsAt: at(-3 * D) },
    ]) {
      expect(await check(over, { tripId: "trip-free" })).toMatchObject({ ok: false, preview: false, message: expect.stringContaining("Choose a plan") });
    }
  });

  it("a trial or paid plan delivers anything, AI included", async () => {
    expect(await check({ trialEndsAt: at(5 * D) }, { tripId: "trip-2", ai: true })).toEqual({ ok: true });
    expect(await check({ plan: "PRO", status: "ACTIVE" }, { quoteId: "q-other" })).toEqual({ ok: true });
  });

  it("requireDelivery throws the readable message", async () => {
    db.row = sub(preview);
    await expect(requireDelivery("ag", { tripId: "trip-2" })).rejects.toMatchObject({ name: "UserError", message: expect.stringContaining("7-day free trial") });
    await expect(requireDelivery("ag", { tripId: "trip-free" })).resolves.toBeUndefined();
  });
});
