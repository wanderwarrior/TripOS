import { describe, expect, it } from "vitest";
import { buildFirstTrip, clamp, defaultStyle, suggestedDestinations } from "./onboarding";

describe("suggestedDestinations", () => {
  it("leads with the agency's market", () => {
    expect(suggestedDestinations("domestic")).toContain("Kerala");
    expect(suggestedDestinations("domestic")).not.toContain("Bali");
    expect(suggestedDestinations("international")).toContain("Bali");
    expect(suggestedDestinations("international")).not.toContain("Goa");
  });

  it("mixes both sides when the market is both or unknown", () => {
    for (const m of ["both", null, undefined] as const) {
      const list = suggestedDestinations(m);
      expect(list).toHaveLength(6);
      expect(list).toContain("Bali");
      expect(list).toContain("Kerala");
    }
  });
});

describe("defaultStyle", () => {
  it("prefers honeymoon, then luxury, family, value", () => {
    expect(defaultStyle(["family", "honeymoon"])).toBe("Honeymoon");
    expect(defaultStyle(["family", "luxury"])).toBe("Luxury");
    expect(defaultStyle(["adventure", "family"])).toBe("Family");
    expect(defaultStyle(["weekend"])).toBe("Budget");
    expect(defaultStyle([])).toBe("Family");
  });
});

describe("buildFirstTrip", () => {
  it("turns nights into days and maps style to a hotel type", () => {
    const t = buildFirstTrip({
      destination: "  Bali ",
      nights: 5,
      travellers: 2,
      style: "Honeymoon",
      specialities: ["honeymoon", "groups"],
    });
    expect(t).toMatchObject({
      destination: "Bali",
      days: 6,
      travelers: 2,
      travelType: "Honeymoon",
      hotelType: "Boutique",
      pace: "Moderate",
      onboarding: true,
    });
    expect(t.interests).toEqual(["Romantic experiences"]);
  });

  it("keeps numbers inside what createTripAction accepts", () => {
    const t = buildFirstTrip({
      destination: "Goa",
      nights: 99,
      travellers: 0,
      style: "Luxury",
      specialities: [],
    });
    expect(t.days).toBe(30);
    expect(t.travelers).toBe(1);
    expect(t.hotelType).toBe("Luxury Resort");
    expect(clamp(Number.NaN, 1, 5)).toBe(1);
  });
});
