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
  it.each(["/", "/pricing", "/about", "/contact", "/security", "/changelog", "/signup", "/help", "/help/plans-and-billing"])(
    "lets guests open %s",
    (path) => expect(guestAllowed(path)).toBe(true),
  );

  it.each(["/sembark-alternative/opengraph-image", "/travel-agency-crm/opengraph-image", "/opengraph-image", "/blog/how-to-sell-bali-tour-packages/opengraph-image"])(
    "lets link previews fetch the share image %s",
    (path) => expect(guestAllowed(path)).toBe(true),
  );

  it.each(["/media/home/hero-phone.webm", "/media/home/shots/pdf-900.webp", "/destinations/kerala.jpg"])(
    "serves homepage media %s to guests",
    (path) => expect(guestAllowed(path)).toBe(true),
  );

  it.each(["/dashboard", "/settings/billing", "/trips/abc", "/contacts", "/aboutx", "/helpdesk", "/trips/opengraph-image", "/dashboard/opengraph-image"])(
    "requires a session for %s",
    (path) => expect(guestAllowed(path)).toBe(false),
  );
});
