import { beforeEach, describe, expect, it, vi } from "vitest";

// The JWT says "agency A, OWNER"; the database decides what is still true.
const jwtUser = {
  id: "u1",
  email: "staff@example.invalid",
  name: "Staff",
  image: null,
  activeAgencyId: "agencyA",
  activeAgencyRole: "OWNER",
  activeAgencyName: "Old name",
};

const auth = vi.fn(async () => ({ user: { ...jwtUser } }));
const findUnique = vi.fn();
const findFirst = vi.fn();

vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("NEXT_REDIRECT"); }) }));
vi.mock("@/lib/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { membership: { findUnique: (a: unknown) => findUnique(a), findFirst: (a: unknown) => findFirst(a) } },
}));

const { getSessionUser, assertCan } = await import("./session");

beforeEach(() => {
  findUnique.mockReset();
  findFirst.mockReset();
  auth.mockClear();
});

describe("getSessionUser re-reads the membership", () => {
  it("uses the role and agency name from the database, not the token", async () => {
    findUnique.mockResolvedValue({ role: "VIEWER", suspendedAt: null, agency: { name: "Agency A" } });
    const u = await getSessionUser();
    expect(u).toMatchObject({ activeAgencyId: "agencyA", activeAgencyRole: "VIEWER", activeAgencyName: "Agency A" });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_agencyId: { userId: "u1", agencyId: "agencyA" } },
    }));
  });

  it("signs out a teammate who was removed and has no other agency", async () => {
    findUnique.mockResolvedValue(null);
    findFirst.mockResolvedValue(null);
    expect(await getSessionUser()).toBeNull();
  });

  it("treats a suspended membership as gone and falls back to another live one", async () => {
    findUnique.mockResolvedValue({ role: "OWNER", suspendedAt: new Date(), agency: { name: "Agency A" } });
    findFirst.mockResolvedValue({ agencyId: "agencyB", role: "STAFF", agency: { name: "Agency B" } });
    expect(await getSessionUser()).toMatchObject({ activeAgencyId: "agencyB", activeAgencyRole: "STAFF" });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1", suspendedAt: null } }));
  });

  it("a demotion applies to the very next action", async () => {
    findUnique.mockResolvedValue({ role: "VIEWER", suspendedAt: null, agency: { name: "Agency A" } });
    await expect(assertCan("agency:settings")).rejects.toThrow(/VIEWER/);
  });

  it("returns null without a session", async () => {
    auth.mockResolvedValueOnce(null as never);
    expect(await getSessionUser()).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});
