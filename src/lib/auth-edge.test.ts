import { describe, expect, it } from "vitest";
import { authEdgeConfig } from "@/lib/auth-edge";

// Guests (no session) must reach the public marketing surface; app routes
// must still require a session.
function guestAllowed(path: string): boolean {
  const authorized = authEdgeConfig.callbacks!.authorized!;
  const request = { nextUrl: new URL(`https://thetripos.com${path}`) };
  return authorized({ auth: null, request } as unknown as Parameters<typeof authorized>[0]) as boolean;
}

describe("auth-edge public routes", () => {
  it.each(["/", "/pricing", "/about", "/contact", "/security", "/changelog", "/signup"])(
    "lets guests open %s",
    (path) => expect(guestAllowed(path)).toBe(true),
  );

  it.each(["/dashboard", "/help", "/settings/billing", "/trips/abc", "/contacts", "/aboutx"])(
    "requires a session for %s",
    (path) => expect(guestAllowed(path)).toBe(false),
  );
});
