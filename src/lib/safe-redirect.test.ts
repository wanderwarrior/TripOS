import { describe, expect, it } from "vitest";
import { safeCallbackPath, signupLanding } from "./safe-redirect";

describe("safeCallbackPath", () => {
  it("returns the in-app page someone was opening", () => {
    expect(safeCallbackPath("http://localhost:3000/trips/abc?tab=quote")).toBe("/trips/abc?tab=quote");
    expect(safeCallbackPath("/invoices/x#pay")).toBe("/invoices/x#pay");
  });

  it("never sends anyone to another site", () => {
    expect(safeCallbackPath("https://evil.example/steal")).toBe("/steal");
    // Protocol-relative tricks collapse to a path on this site, or nothing.
    for (const raw of ["//evil.example/x", "https://evil.example//x", "/\\evil.example", "javascript:alert(1)"]) {
      const out = safeCallbackPath(raw);
      expect(out === null || (out.startsWith("/") && !out.startsWith("//") && !out.startsWith("/\\"))).toBe(true);
    }
    expect(safeCallbackPath("javascript:alert(1)")).toBeNull();
  });

  it("returns an existing account to the invite it was asked to sign in for", () => {
    expect(safeCallbackPath("/accept-invite/tok_123")).toBe("/accept-invite/tok_123");
  });

  it("ignores auth pages, API routes and empty values", () => {
    expect(safeCallbackPath("/login")).toBeNull();
    expect(safeCallbackPath("/api/auth/signout")).toBeNull();
    expect(safeCallbackPath("")).toBeNull();
    expect(safeCallbackPath(null)).toBeNull();
  });
});

describe("signupLanding", () => {
  it("opens only known first pages after sign-up", () => {
    expect(signupLanding("/imports/new")).toBe("/imports/new");
    expect(signupLanding("/settings/billing")).toBeNull();
    expect(signupLanding("https://evil.example/imports/new")).toBeNull();
    expect(signupLanding(null)).toBeNull();
  });
});
