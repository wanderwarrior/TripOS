import { beforeEach, describe, expect, it, vi } from "vitest";

// The inviting owner sees the invite link too, so the link alone must never
// unlock an existing account.
const invite = { id: "inv", agencyId: "agencyA", email: "victim@example.invalid", role: "VIEWER", status: "PENDING", expiresAt: new Date(Date.now() + 86_400_000), agency: { id: "agencyA", name: "A" } };
const tx = { user: { create: vi.fn(async () => ({ id: "new" })), update: vi.fn() }, membership: { upsert: vi.fn() }, invite: { update: vi.fn() } };
const db = {
  invite: { findUnique: vi.fn(async () => invite), update: vi.fn() },
  user: { findUnique: vi.fn() },
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
};
const auth = vi.fn();
const signIn = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("NEXT_REDIRECT"); }) }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({ auth: () => auth(), signIn: (...a: unknown[]) => signIn(...a), signOut: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(), brandedEmail: vi.fn() }));
vi.mock("@/lib/notify", () => ({ notifyAdmin: vi.fn() }));
vi.mock("@/server/services/growth", () => ({ recordSignup: vi.fn() }));

const { acceptInviteAction } = await import("./auth");

beforeEach(() => vi.clearAllMocks());

describe("acceptInviteAction", () => {
  it("never sets a password on an existing account (Google sign-in takeover)", async () => {
    db.user.findUnique.mockResolvedValue({ id: "victim" });
    auth.mockResolvedValue(null);
    const res = await acceptInviteAction({ token: "tok-123456", name: "Attacker", password: "attacker-pw" });
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/Sign in/) });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("refuses when signed in as somebody else", async () => {
    db.user.findUnique.mockResolvedValue({ id: "victim" });
    auth.mockResolvedValue({ user: { id: "attacker" } });
    expect(await acceptInviteAction({ token: "tok-123456" })).toMatchObject({ ok: false });
    expect(tx.membership.upsert).not.toHaveBeenCalled();
  });

  it("lets the account's own signed-in owner join, without touching the password", async () => {
    db.user.findUnique.mockResolvedValue({ id: "victim" });
    auth.mockResolvedValue({ user: { id: "victim" } });
    await expect(acceptInviteAction({ token: "tok-123456" })).rejects.toThrow("NEXT_REDIRECT");
    expect(tx.membership.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_agencyId: { userId: "victim", agencyId: "agencyA" } },
    }));
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("creates a new account with a name and password", async () => {
    db.user.findUnique.mockResolvedValue(null);
    expect(await acceptInviteAction({ token: "tok-123456" })).toMatchObject({ ok: false });
    await acceptInviteAction({ token: "tok-123456", name: "New Person", password: "new-person-pw" });
    expect(tx.user.create).toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledWith("credentials", expect.objectContaining({ email: "victim@example.invalid" }));
  });
});
