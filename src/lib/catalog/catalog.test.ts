import { describe, expect, it } from "vitest";
import {
  activities,
  activitiesFor,
  cities,
  findActivity,
  findCity,
  findRegion,
  normalize,
  regions,
  searchCities,
  searchDestinations,
  suggestDays,
  type DayShape,
} from "./index";

describe("catalog data", () => {
  it("has consistent places", () => {
    const ids = new Set(regions.map((r) => r.id));
    expect(ids.size).toBe(regions.length);
    for (const r of regions) {
      expect(r.cities.length).toBeGreaterThan(0);
      for (const c of r.cities) expect(cities.has(c), `${r.id} → ${c}`).toBe(true);
    }
    expect(cities.size).toBeGreaterThan(150);
  });

  it("gives every activity a known city, unique id and a short factual blurb", () => {
    expect(activities.size).toBeGreaterThan(500);
    for (const a of activities.values()) {
      expect(cities.has(a.city), a.id).toBe(true);
      expect(a.tags.length, a.id).toBeGreaterThan(0);
      expect(a.blurb.length, a.id).toBeLessThanOrEqual(170);
      expect(a.blurb.endsWith("."), a.id).toBe(true);
      // No prices: the library never quotes money.
      expect(`${a.name} ${a.blurb}`, a.id).not.toMatch(/₹|\$|€|£|\b(AED|THB|INR|USD|EUR|SGD|MYR|rs\.?)\s?\d/i);
    }
  });

  it("covers the destinations Indian agents sell most", () => {
    for (const city of ["bangkok", "pattaya", "phuket", "dubai", "abu-dhabi", "singapore", "kuala-lumpur",
      "langkawi", "hanoi", "da-nang", "ubud", "paris", "lucerne", "interlaken", "london", "maldives",
      "kandy", "kathmandu", "paro", "mauritius", "istanbul", "baku", "almaty", "jaipur", "udaipur",
      "goa", "kochi", "munnar", "alleppey", "srinagar", "gulmarg", "manali", "shimla", "leh",
      "port-blair", "havelock", "gangtok", "darjeeling", "agra", "varanasi", "rishikesh"]) {
      expect(activitiesFor(city).length, city).toBeGreaterThanOrEqual(2);
    }
  });

  it("leaves out attractions known to have closed", () => {
    const all = [...activities.values()].map((a) => normalize(a.name)).join("|");
    for (const gone of ["fantasea", "siam niramit", "ain dubai", "dolphinarium", "sea aquarium",
      "underwater world langkawi", "carnival magic", "auli ropeway", "lido"]) {
      expect(all.includes(gone), gone).toBe(false);
    }
  });
});

describe("place search", () => {
  it("suggests destinations as agents type them", () => {
    expect(searchDestinations("thai")[0].name).toBe("Thailand");
    expect(searchDestinations("dubai").map((h) => h.name).slice(0, 2)).toEqual(["Dubai", "United Arab Emirates"]);
    expect(searchDestinations("uae")[0].name).toBe("United Arab Emirates");
    expect(searchDestinations("kashmir")[0].name).toBe("Jammu & Kashmir");
    expect(searchDestinations("cochin")[0].name).toBe("Kochi");
    expect(searchDestinations("europe")[0].kind).toBe("region");
    expect(searchDestinations("").length).toBeGreaterThan(5);
    expect(searchDestinations("zzzz")).toEqual([]);
    // A city that shares its destination's name is offered once.
    expect(searchDestinations("goa").filter((h) => h.name === "Goa")).toHaveLength(1);
    expect(searchDestinations("singapore").filter((h) => h.name === "Singapore")).toHaveLength(1);
  });

  it("puts the destination's own cities first", () => {
    expect(searchCities("", "thailand").map((c) => c.name)).toContain("Pattaya");
    expect(searchCities("ba", "thailand")[0].name).toBe("Bangkok");
    expect(searchCities("ba", "azerbaijan")[0].name).toBe("Baku");
    expect(searchCities("zurich")[0].label).toBe("Switzerland");
    expect(searchCities("munnar")[0].label).toBe("Kerala, India");
  });

  it("resolves free text to library cities and regions", () => {
    expect(findCity("Cochin")?.id).toBe("kochi");
    expect(findCity("Bangkok, Thailand")?.id).toBe("bangkok");
    expect(findCity("Zürich")?.id).toBe("zurich");
    expect(findCity("Atlantis")).toBeUndefined();
    expect(findRegion("UAE")?.id).toBe("uae");
    expect(findRegion("Pattaya")?.id).toBe("thailand");
    expect(findRegion("")).toBeUndefined();
  });
});

describe("activity suggestions", () => {
  it("puts activities that suit the travel type first", () => {
    const family = activitiesFor("singapore", { travelType: "Family" });
    expect(family[0].tags.some((t) => t === "family" || t === "kids")).toBe(true);
    expect(activitiesFor("Bangkok, Thailand").length).toBe(activitiesFor("bangkok").length);
    expect(activitiesFor("Nowhere")).toEqual([]);
  });

  it("matches the agent's text back to the library", () => {
    expect(findActivity("Agra", "taj mahal at sunrise")?.blurb).toMatch(/Fridays/);
    expect(findActivity("Agra", "Something else")).toBeUndefined();
  });

  it("plans light arrival days, full middle days and an empty departure", () => {
    const days: DayShape[] = [
      { city: "Bangkok", index: 0, arrival: true, departure: false, transfer: false },
      { city: "Bangkok", index: 1, arrival: false, departure: false, transfer: false },
      { city: "Pattaya", index: 2, arrival: false, departure: false, transfer: true },
      { city: "Pattaya", index: 3, arrival: false, departure: false, transfer: false },
      { city: "Pattaya", index: 4, arrival: false, departure: true, transfer: false },
    ];
    const plan = suggestDays(days, { travelType: "Family" });
    expect(plan[0].length).toBeLessThanOrEqual(1);
    expect(plan[0].every((a) => a.time !== "morning" && a.time !== "full" && a.duration !== "Half day")).toBe(true);
    expect(plan[1].length).toBeGreaterThanOrEqual(1);
    expect(plan[2].length).toBeLessThanOrEqual(1);
    expect(plan[3].length).toBeGreaterThanOrEqual(1);
    expect(plan[4]).toEqual([]);
    const names = plan.flat().map((a) => a.name);
    expect(new Set(names).size).toBe(names.length);
    expect(plan.flat().every((a) => a.city === "bangkok" || a.city === "pattaya")).toBe(true);
  });

  it("keeps seasonal activities to their months", () => {
    const day: DayShape = { city: "Dubai", index: 1, arrival: false, departure: false, transfer: false };
    const all = () => [1, 2, 3].flatMap((i) => suggestDays([{ ...day, index: i }, { ...day, index: i + 1 }, { ...day, index: i + 2 }], { month: 7 }).flat());
    expect(all().map((a) => a.name)).not.toContain("Global Village");
    expect(activitiesFor("srinagar").find((a) => a.name.includes("Tulip"))?.months).toEqual([3, 4]);
  });

  it("skips what the agent already added and unknown cities", () => {
    const day: DayShape = { city: "Agra", index: 1, arrival: false, departure: false, transfer: false };
    const picks = suggestDays([day], { taken: ["Taj Mahal at sunrise"] })[0];
    expect(picks.map((a) => a.name)).not.toContain("Taj Mahal at sunrise");
    expect(suggestDays([{ ...day, city: "Atlantis" }])[0]).toEqual([]);
  });

  it("never stacks two full-day activities or two evenings", () => {
    for (const city of cities.keys()) {
      const day: DayShape = { city, index: 1, arrival: false, departure: false, transfer: false };
      const picks = suggestDays([day])[0];
      expect(picks.filter((a) => a.duration === "Full day").length <= 1 && (picks.length === 1 || picks.every((a) => a.duration !== "Full day")), city).toBe(true);
      expect(picks.filter((a) => a.time === "evening").length, city).toBeLessThanOrEqual(1);
    }
  });
});
