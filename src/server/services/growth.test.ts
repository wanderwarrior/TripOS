import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const s = vi.hoisted(() => ({
  keys: new Set<string>(),
  created: [] as { name: string; createdAt?: Date }[],
  sent: [] as { name: string; eventId: string }[],
  cookies: {} as Record<string, string>,
  ua: null as string | null,
  attribution: [] as { adConsent: boolean; clickIds?: Record<string, string> }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n in s.cookies ? { value: s.cookies[n] } : undefined), set: () => {} }),
  headers: async () => new Headers(s.ua ? { "user-agent": s.ua } : {}),
}));
vi.mock("./ad-platforms", () => ({ sendToAdPlatforms: async (e: { name: string; eventId: string }) => void s.sent.push(e) }));
vi.mock("./referrals", () => ({ recordReferralSignup: async () => {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    growthEvent: {
      create: async ({ data }: { data: { name: string; dedupeKey: string | null; createdAt?: Date } }) => {
        if (data.dedupeKey && s.keys.has(data.dedupeKey)) {
          throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "5" });
        }
        if (data.dedupeKey) s.keys.add(data.dedupeKey);
        s.created.push(data);
        return data;
      },
      findUnique: async ({ where }: { where: { dedupeKey: string } }) => (s.keys.has(where.dedupeKey) ? { id: "x" } : null),
    },
    marketingAttribution: {
      upsert: async ({ create }: { create: { adConsent: boolean; clickIds?: Record<string, string> } }) => {
        s.attribution.push(create);
        return create;
      },
    },
  },
}));

import { CLICK_ID_COOKIE, encodeCookieJson } from "@/lib/attribution";
import { CONSENT_COOKIE } from "@/lib/consent";
import { recordEvent, recordSignup, trackMilestone, trackServerEvent } from "./growth";

beforeEach(() => {
  s.keys.clear();
  s.created = [];
  s.sent = [];
  s.cookies = {};
  s.ua = null;
  s.attribution = [];
});

describe("growth events", () => {
  it("stores one event per dedupe key", async () => {
    expect(await recordEvent({ name: "cta_clicked", dedupeKey: "b:1" })).toBe(true);
    expect(await recordEvent({ name: "cta_clicked", dedupeKey: "b:1" })).toBe(false);
    expect(s.created).toHaveLength(1);
  });

  it("forwards a conversion to ad platforms once, with the dedupe key as event id", async () => {
    await trackServerEvent({ name: "subscription_first_payment", agencyId: "a1", dedupeKey: "pay_pay_1", value: 1499 });
    await trackServerEvent({ name: "subscription_first_payment", agencyId: "a1", dedupeKey: "pay_pay_1", value: 1499 });
    expect(s.sent).toEqual([expect.objectContaining({ name: "subscription_first_payment", eventId: "pay_pay_1" })]);
  });

  it("does not forward non-conversion events or stale finds", async () => {
    await trackServerEvent({ name: "subscription_renewed", agencyId: "a1", dedupeKey: "pay_pay_2" });
    await trackServerEvent({
      name: "subscription_first_payment", agencyId: "a2", dedupeKey: "pay_pay_3",
      occurredAt: new Date(Date.now() - 10 * 86400000),
    });
    expect(s.sent).toEqual([]);
    // The stale payment is still stored, dated when it happened.
    expect(s.created.find((c) => c.name === "subscription_first_payment")?.createdAt).toBeInstanceOf(Date);
  });

  it("records a milestone only the first time", async () => {
    expect(await trackMilestone("first_itinerary_generated", "a1")).toBe(true);
    expect(await trackMilestone("first_itinerary_generated", "a1")).toBe(false);
    expect(s.sent).toHaveLength(1);
  });
});

describe("recordSignup", () => {
  const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0 Safari/537.36";

  it("keeps the signup browser's user agent, from the request, with advertising consent", async () => {
    // A user agent smuggled into the click-id cookie is ignored.
    s.cookies = { [CONSENT_COOKIE]: "a1.d1", [CLICK_ID_COOKIE]: encodeCookieJson({ fbp: "fb.1.1.2", ua: "forged" }) };
    s.ua = UA;
    await recordSignup("a1", "u1", { email: "owner@example.test", method: "password" });
    expect(s.attribution[0]).toMatchObject({ adConsent: true, clickIds: { fbp: "fb.1.1.2", ua: UA } });
    expect(s.sent).toEqual([expect.objectContaining({ name: "registration_completed", eventId: "registration_completed:a1" })]);
  });

  it("keeps no user agent or ad ids without advertising consent", async () => {
    s.cookies = { [CONSENT_COOKIE]: "a1.d0", [CLICK_ID_COOKIE]: encodeCookieJson({ fbp: "fb.1.1.2" }) };
    s.ua = UA;
    await recordSignup("a2", "u2", { email: "owner@example.test", method: "google" });
    expect(s.attribution[0].adConsent).toBe(false);
    expect(s.attribution[0].clickIds).toBeUndefined();
  });
});
