import { describe, expect, it } from "vitest";
import { isCommonPassword, isPhoneNumber } from "./signup-validation";

describe("signup validation", () => {
  it("accepts phone numbers as agents type them and rejects letters", () => {
    for (const ok of ["+91 98470 12345", "9847012345", "098470-12345", "(0484) 255 5019"]) expect(isPhoneNumber(ok)).toBe(true);
    for (const bad of ["abcdefgh", "98470", "+91 98470 abcde", "1234567890123456"]) expect(isPhoneNumber(bad)).toBe(false);
  });
  it("blocks the most guessable passwords only", () => {
    expect(isCommonPassword("12345678")).toBe(true);
    expect(isCommonPassword("Password")).toBe(true);
    expect(isCommonPassword("aaaaaaaa")).toBe(true);
    expect(isCommonPassword("Backwater#2026")).toBe(false);
  });
});
