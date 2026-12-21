import { beforeEach, describe, expect, it, vi } from "vitest";

type Log = { id: string; kind: string; dedupeKey: string; userId?: string; agencyId?: string; status: string; attempts: number; sentAt?: Date | null; createdAt: Date };

const s = vi.hoisted(() => ({
  fresh: [] as { id: string }[],
  pastDue: [] as { agencyId: string; pastDueAt: Date }[],
  owners: {} as Record<string, { id: string; email: string; name: string; marketingOptOutAt: Date | null }>,
  logs: [] as Log[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/services/referrals", () => ({ getOrCreateReferralCode: async () => "AB12CD34", referralReward: async () => "Reward text." }));
vi.mock("@/lib/prisma", () => {
  const match = (l: Log, w: Record<string, unknown>) => {
    if (w.status && typeof w.status === "string" && l.status !== w.status) return false;
    if (w.userId && l.userId !== w.userId) return false;
    if (w.dedupeKey && l.dedupeKey !== w.dedupeKey) return false;
    const sent = w.sentAt as { gte?: Date } | undefined;
    if (sent?.gte && (!l.sentAt || l.sentAt < sent.gte)) return false;
    const kind = w.kind as { notIn?: string[] } | undefined;
    if (kind?.notIn && kind.notIn.includes(l.kind)) return false;
    const attempts = w.attempts as { lt?: number } | undefined;
    if (attempts?.lt != null && !(l.attempts < attempts.lt)) return false;
    return true;
  };
  return {
    prisma: {
      agency: {
        findMany: async ({ where }: { where: Record<string, unknown> }) =>
          (where.createdAt as { gte?: Date })?.gte && !where.trips ? s.fresh : [],
      },
      subscription: {
        findMany: async ({ where }: { where: Record<string, unknown> }) => (where.status === "PAST_DUE" ? s.pastDue : []),
      },
      trip: { findMany: async () => [] },
      membership: {
        groupBy: async () => [],
        findFirst: async ({ where }: { where: { agencyId: string } }) => {
          const u = s.owners[where.agencyId];
          return u ? { agency: { name: `Agency ${where.agencyId}` }, user: u } : null;
        },
      },
      emailLog: {
        count: async ({ where }: { where: Record<string, unknown> }) => s.logs.filter((l) => match(l, where)).length,
        findMany: async ({ where }: { where: Record<string, unknown> }) => s.logs.filter((l) => match(l, where)),
        findUnique: async ({ where }: { where: { dedupeKey: string } }) => s.logs.find((l) => l.dedupeKey === where.dedupeKey) ?? null,
        create: async ({ data }: { data: Omit<Log, "id" | "createdAt" | "attempts"> & { attempts?: number } }) => {
          if (s.logs.some((l) => l.dedupeKey === data.dedupeKey)) throw new Error("P2002");
          const row = { attempts: 1, ...data, id: `l${s.logs.length + 1}`, createdAt: new Date() } as Log;
          s.logs.push(row);
          return row;
        },
        update: async ({ where, data }: { where: { id: string }; data: Partial<Log> & { attempts?: { increment: number } } }) => {
          const row = s.logs.find((l) => l.id === where.id)!;
          const { attempts, ...rest } = data;
          Object.assign(row, rest);
          if (attempts) row.attempts += attempts.increment;
          return row;
        },
      },
    },
  };
});

process.env.AUTH_SECRET = "test-secret-for-unsubscribe-links";
import { lifecycleContent, runLifecycleEmails } from "./lifecycle-emails";

const sent: { to: string; subject: string; html: string; headers?: Record<string, string> }[] = [];
const send = async (a: (typeof sent)[number]) => {
  sent.push(a);
  return { ok: true, id: `re_${sent.length}` };
};

beforeEach(() => {
  s.fresh = [{ id: "agA" }];
  s.pastDue = [{ agencyId: "agB", pastDueAt: new Date("2026-12-20T00:00:00Z") }];
  s.owners = {
    agA: { id: "userA000000", email: "a@example.test", name: "Asha K", marketingOptOutAt: null },
    agB: { id: "userB000000", email: "b@example.test", name: "Bilal", marketingOptOutAt: new Date() },
  };
  s.logs = [];
  sent.length = 0;
});

describe("lifecycle emails", () => {
  it("sends each email once; billing notices ignore the tips opt-out", async () => {
    const r = await runLifecycleEmails(new Date(), { cap: 10, send, pauseMs: 0 });
    expect(r.sent).toBe(2);
    const billing = sent.find((m) => m.to === "b@example.test")!;
    expect(billing.subject).toMatch(/payment didn't go through/);
    expect(billing.headers).toBeUndefined();
    const tips = sent.find((m) => m.to === "a@example.test")!;
    expect(tips.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(tips.html).toContain("/unsubscribe?u=userA000000");
    expect(tips.html).toContain("Hi Asha,");

    const again = await runLifecycleEmails(new Date(), { cap: 10, send, pauseMs: 0 });
    expect(again.sent).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it("respects the daily cap, billing first", async () => {
    const r = await runLifecycleEmails(new Date(), { cap: 1, send, pauseMs: 0 });
    expect(r).toMatchObject({ sent: 1, capped: 1 });
    expect(sent[0].to).toBe("b@example.test");
  });

  it("skips unsubscribed owners and waits between product emails", async () => {
    s.pastDue = [];
    s.owners.agA.marketingOptOutAt = new Date();
    expect((await runLifecycleEmails(new Date(), { cap: 10, send, pauseMs: 0 })).sent).toBe(0);
    expect(s.logs.find((l) => l.dedupeKey === "getting_started:agA")?.status).toBe("skipped");

    s.logs = [];
    s.owners.agA.marketingOptOutAt = null;
    s.logs.push({ id: "old", kind: "supplier_pdf_intro", dedupeKey: "x", userId: "userA000000", status: "sent", attempts: 1, sentAt: new Date(), createdAt: new Date() });
    const r = await runLifecycleEmails(new Date(), { cap: 10, send, pauseMs: 0 });
    expect(r).toMatchObject({ sent: 0, skipped: 1 });
    // No row: it goes out on a later day.
    expect(s.logs.some((l) => l.dedupeKey === "getting_started:agA")).toBe(false);
  });

  it("retries a failed send on a later run", async () => {
    s.pastDue = [];
    const failing = async () => ({ ok: false, status: 429 });
    expect((await runLifecycleEmails(new Date(), { cap: 10, send: failing, pauseMs: 0 })).failed).toBe(1);
    expect((await runLifecycleEmails(new Date(), { cap: 10, send, pauseMs: 0 })).sent).toBe(1);
    expect(s.logs.find((l) => l.dedupeKey === "getting_started:agA")).toMatchObject({ status: "sent", attempts: 2 });
  });

  it("escapes names and has a call to action for every kind", () => {
    for (const kind of ["getting_started", "first_itinerary_nudge", "supplier_pdf_intro", "checkout_reminder", "payment_failed", "options_discovery", "upgrade_seats", "inactive_paying", "cancel_feedback", "referral_invite"] as const) {
      const c = lifecycleContent(kind, { firstName: "<b>", agencyName: "A&B <Tours>", base: "https://x.test", link: "https://x.test/?ref=AB12CD34", reward: "r" });
      expect(c.subject.length).toBeGreaterThan(5);
      expect(c.cta.url.startsWith("https://x.test/")).toBe(true);
      expect(c.body).not.toContain("<b>,");
      expect(c.body).not.toContain("A&B <Tours>");
    }
  });
});
