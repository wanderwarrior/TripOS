import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  dayRoles,
  enforcePlan,
  generateItineraryAI,
  suggestActivitiesAI,
  type GenerateInput,
} from "./ai";

const input: GenerateInput = {
  destination: "Thailand",
  days: 5,
  travelers: 2,
  travelType: "Honeymoon",
  pace: "Moderate",
  interests: [],
  hotelType: "Boutique",
  notes: "Vegetarian.",
  dayPlans: [
    { city: "Bangkok", mealPlan: "Breakfast (CP)", activities: ["Chao Phraya dinner cruise"] },
    { city: "Bangkok", mealPlan: "Breakfast (CP)", activities: ["Grand Palace & Wat Phra Kaew", "Lunch with the in-laws"] },
    { city: "Pattaya", mealPlan: "Breakfast + dinner (MAP)", activities: [] },
    { city: "Pattaya", mealPlan: "Breakfast + dinner (MAP)", activities: ["Coral Island (Koh Larn) tour"] },
    { city: "Pattaya", mealPlan: "Breakfast + dinner (MAP)", activities: [] },
  ],
};

describe("itinerary generation", () => {
  it("knows arrival, transfer and departure days from the route", () => {
    expect(dayRoles(input).map((r) => r.kind)).toEqual(["arrival", "stay", "transfer", "stay", "departure"]);
    expect(dayRoles(input)[2]).toEqual({ kind: "transfer", from: "Bangkok", to: "Pattaya" });
    expect(dayRoles({ days: 1 }).map((r) => r.kind)).toEqual(["arrival"]);
  });

  it("gives the model library facts for the agent's activities", () => {
    const prompt = buildPrompt(input);
    expect(prompt).toContain("Grand Palace & Wat Phra Kaew (2–3 hrs, morning. Fact:");
    expect(prompt).toContain("shoulders and knees must be covered");
    // Agent text that isn't in the library is passed through untouched.
    expect(prompt).toContain("; Lunch with the in-laws");
    expect(prompt).toContain("Transfer day: check out and travel from Bangkok to Pattaya");
    expect(prompt).toContain("Departure day");
    expect(prompt).toContain("Produce exactly 5 day(s).");
  });

  it("keeps only the agent's activities, whatever the model returns", () => {
    const out = enforcePlan(
      {
        summary: "x",
        days: input.dayPlans!.map((_, i) => ({
          title: `Day ${i + 1}`,
          city: "Somewhere else",
          activities: ["Invented sunset yacht party"],
        })),
      },
      input
    );
    expect(out.days.map((d) => d.activities)).toEqual(input.dayPlans!.map((p) => p.activities));
    expect(out.days[2].city).toBe("Pattaya");
    expect(out.days[2].mealPlan).toBe("Breakfast + dinner (MAP)");
  });

  it("writes plain, honest offline days without invented places", async () => {
    if (process.env.GEMINI_API_KEY) return; // offline path only
    const out = await generateItineraryAI(input);
    expect(out.days).toHaveLength(5);
    expect(out.days[0].title).toBe("Day 1: Arrival in Bangkok");
    expect(out.days[2].title).toBe("Day 3: Bangkok to Pattaya");
    expect(out.days[4].activities).toEqual([]);
    expect(out.days[2].foodNote).toMatch(/Breakfast and dinner at the hotel are included/);
    expect(out.days[1].notes).toMatch(/shoulders and knees/);
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/chef-led|off-menu|reservations made/i);
  });

  it("suggests library activities for known cities", async () => {
    const list = await suggestActivitiesAI({
      city: "Dubai",
      destination: "UAE",
      travelType: "Family",
      interests: [],
      excluding: ["Burj Khalifa At the Top"],
    });
    expect(list.length).toBeGreaterThan(3);
    expect(list).not.toContain("Burj Khalifa At the Top");
    expect(list).toContain("Desert safari with BBQ dinner");
  });
});

describe("generateTripFromBriefAI fallback (no Gemini, or Gemini failed)", () => {
  it("names, sizes and routes the trip from the enquiry", async () => {
    const { generateTripFromBriefAI } = await import("./ai");
    const r = await generateTripFromBriefAI(
      "Hi, we are 2 adults and 1 child from Jaipur, want Munnar and Alleppey houseboat 4 nights in Feb, budget 60k total."
    );
    expect(r.trip.destination).not.toBe("Hi");
    expect(r.trip.destination).toMatch(/^Munnar & /);
    expect(r.trip.days).toBe(5);
    expect(r.trip.travelers).toBe(3);
    expect(r.trip.budget).toBe(60_000);
    expect(r.itinerary.days).toHaveLength(5);
    expect(r.itinerary.days[0].title).toMatch(/Arrival in Munnar/);
    expect(r.itinerary.days.some((d) => /to (Alleppey|Alappuzha)/.test(d.title))).toBe(true);
    expect(r.itinerary.days.every((d) => !/fill in details/i.test(d.summary ?? ""))).toBe(true);
    // Domestic trip: no passport advice.
    expect(r.itinerary.days[1].notes).toMatch(/photo ID/);
  });
});
