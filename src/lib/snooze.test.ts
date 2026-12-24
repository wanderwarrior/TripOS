import { describe, expect, it } from "vitest";
import { snoozedDue } from "./snooze";

describe("snoozedDue", () => {
  const now = new Date("2026-12-25T10:00:00Z");
  it("moves a future follow-up a day later, never back to tomorrow", () => {
    expect(snoozedDue("2026-12-28T09:00:00Z", now).toISOString()).toBe("2026-12-29T09:00:00.000Z");
  });
  it("moves an overdue one to a day from now", () => {
    expect(snoozedDue("2026-12-20T09:00:00Z", now).toISOString()).toBe("2026-12-26T10:00:00.000Z");
  });
  it("keeps a later-today time", () => {
    expect(snoozedDue("2026-12-25T12:30:00Z", now).toISOString()).toBe("2026-12-26T12:30:00.000Z");
  });
});
