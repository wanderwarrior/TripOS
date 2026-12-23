import { beforeEach, describe, expect, it } from "vitest";
import {
  ALERT_MAX_PER_HOUR,
  ALERT_REPEAT_MS,
  alertKey,
  formatErrorAlert,
  resetAlertThrottle,
  shouldAlert,
} from "./error-alerts";

describe("error alert throttle", () => {
  beforeEach(() => resetAlertThrottle());

  it("sends the first alert and suppresses repeats for 30 minutes", () => {
    const t = 1_000_000;
    expect(shouldAlert("a", t)).toBe(true);
    expect(shouldAlert("a", t + 60_000)).toBe(false);
    expect(shouldAlert("a", t + ALERT_REPEAT_MS - 1)).toBe(false);
    expect(shouldAlert("a", t + ALERT_REPEAT_MS)).toBe(true);
  });

  it("lets different errors through independently", () => {
    expect(shouldAlert("a", 1)).toBe(true);
    expect(shouldAlert("b", 2)).toBe(true);
  });

  it("caps alerts per hour, then resets the next hour", () => {
    const t = 5_000_000;
    for (let i = 0; i < ALERT_MAX_PER_HOUR; i++) expect(shouldAlert(`k${i}`, t + i)).toBe(true);
    expect(shouldAlert("one-too-many", t + 100)).toBe(false);
    expect(shouldAlert("next-hour", t + 60 * 60_000)).toBe(true);
  });
});

describe("formatErrorAlert", () => {
  it("uses the route pattern, trims the message and keeps the digest", () => {
    const text = formatErrorAlert({
      message: "Cannot read properties of undefined\n   (reading 'days')",
      digest: "12345",
      method: "GET",
      routePath: "/share/[token]",
      routeType: "render",
    });
    expect(text).toContain("GET /share/[token]");
    expect(text).toContain("Cannot read properties of undefined (reading 'days')");
    expect(text).toContain("digest 12345");
    expect(text).not.toContain("\n   ");
  });

  it("caps very long messages", () => {
    const text = formatErrorAlert({ message: "x".repeat(5000), routePath: "/a" });
    expect(text.length).toBeLessThan(400);
  });

  it("keys on route and message", () => {
    expect(alertKey({ message: "boom", routePath: "/a" })).toBe(alertKey({ message: "boom", routePath: "/a" }));
    expect(alertKey({ message: "boom", routePath: "/a" })).not.toBe(alertKey({ message: "boom", routePath: "/b" }));
  });
});
