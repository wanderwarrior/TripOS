import { describe, expect, it } from "vitest";
import { formatDate, toDateInputValue } from "./utils";

// The server runs in UTC; agencies (and their browsers) are in India. Dates
// must read the same in both, whatever the process time zone is.
describe("dates are shown in India time", () => {
  // Stored as midnight IST (e.g. picked in a browser in India) …
  const istMidnight = new Date("2026-09-07T18:30:00Z");
  // … or as midnight UTC (a plain "YYYY-MM-DD" parsed on the server).
  const utcMidnight = new Date("2026-09-08T00:00:00Z");

  it("formatDate gives the India calendar day for both storage styles", () => {
    expect(formatDate(istMidnight)).toBe(formatDate(utcMidnight));
    expect(formatDate(istMidnight)).toMatch(/^8 Sept? 2026$/);
  });

  it("toDateInputValue gives YYYY-MM-DD in India time", () => {
    expect(toDateInputValue(istMidnight)).toBe("2026-09-08");
    expect(toDateInputValue(utcMidnight)).toBe("2026-09-08");
    // 1 am IST on 15 Jun is still 14 Jun in UTC.
    expect(toDateInputValue(new Date("2026-06-14T19:30:00Z"))).toBe("2026-06-15");
    expect(toDateInputValue("2026-01-31T20:00:00Z")).toBe("2026-02-01");
  });
});
