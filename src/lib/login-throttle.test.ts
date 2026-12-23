import { describe, expect, it, vi } from "vitest";

const findUnique = vi.fn(async () => null);
vi.mock("server-only", () => ({}));
// next-auth's entry pulls in next/server, which vitest can't load; the error
// class it re-exports is all auth-config needs from it.
vi.mock("next-auth", async () => ({ CredentialsSignin: (await import("@auth/core/errors")).CredentialsSignin }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: () => findUnique() } } }));
vi.mock("@/server/services/account-provisioning", () => ({ provisionOAuthUser: vi.fn(), resolveActiveMembership: vi.fn() }));

const { LOGIN_LIMITS, allowLoginAttempt } = await import("./rate-limit");
const { authConfig, TooManySignInAttempts } = await import("./auth-config");

describe("sign-in throttling", () => {
  it("stops an account after its allowance even from fresh addresses", () => {
    const email = `brute-${Math.random()}@example.invalid`;
    for (let i = 0; i < LOGIN_LIMITS.perEmail; i++) expect(allowLoginAttempt(email, `10.0.0.${i}`)).toBe(true);
    expect(allowLoginAttempt(email, "10.0.1.1")).toBe(false);
  });

  it("stops one address spraying many accounts", () => {
    const ip = `192.0.2.${Math.floor(Math.random() * 250)}-${Math.random()}`;
    for (let i = 0; i < LOGIN_LIMITS.perIp; i++) expect(allowLoginAttempt(`u${i}-${Math.random()}@example.invalid`, ip)).toBe(true);
    expect(allowLoginAttempt("fresh@example.invalid", ip)).toBe(false);
  });

  it("the credentials provider refuses before checking the password once throttled", async () => {
    const provider = authConfig.providers.find((p) => (p as { id?: string }).id === "credentials") as unknown as {
      options: { authorize: (raw: unknown, req: Request) => Promise<unknown> };
    };
    const email = `victim-${Math.random()}@example.invalid`;
    const req = () => new Request("http://localhost/api/auth/callback/credentials", { headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250)}` } });
    for (let i = 0; i < LOGIN_LIMITS.perEmail; i++) {
      expect(await provider.options.authorize({ email, password: "wrong" }, req())).toBeNull();
    }
    findUnique.mockClear();
    await expect(provider.options.authorize({ email, password: "wrong" }, req())).rejects.toBeInstanceOf(TooManySignInAttempts);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
