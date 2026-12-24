import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  dayRoles,
  departureDayPlans,
  enforcePlan,
  generateItineraryAI,
  mealsByNight,
  planInclusions,
  suggestActivitiesAI,
  withNightlyMeals,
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
    expect(out.days[2].foodNote).toMatch(/Breakfast and dinner are included today/);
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

  it("keeps what the enquiry says about the party and the price, and nothing it doesn't", async () => {
    const { generateTripFromBriefAI } = await import("./ai");
    const r = await generateTripFromBriefAI(
      "Hi, 2 adults and 1 child (7 yrs), Munnar and Alleppey 4 nights in Feb, excluding flights."
    );
    expect(r.trip.travelers).toBe(3);
    expect(r.itinerary.party).toEqual({ adults: 2, children: 1, childAges: [7], infants: 0, rooms: null });
    expect(r.itinerary.exclusions).toEqual(["Flights"]);
    // The offline route split is a guess: no stay lines from it.
    expect(r.itinerary.inclusions).toEqual([]);
    // Nothing in the enquiry says what kind of trip: neutral, not "Luxury".
    const plain = await generateTripFromBriefAI("Need Bali 5 nights for 4 pax in March please.");
    expect(plain.trip.travelType).toBe("Leisure");
    expect(plain.itinerary.party).toBeUndefined();
  });
});

describe("planInclusions", () => {
  it("lists the plan's stays, meals and sightseeing", () => {
    const days = [
      { city: "Munnar", mealPlan: "Breakfast (CP)", activities: ["Tea museum"] },
      { city: "Munnar", mealPlan: "Breakfast (CP)" },
      { city: "Alleppey", mealPlan: "All meals (AP)" },
      { city: "Kochi" },
    ];
    expect(planInclusions(days)).toEqual([
      "Stay: 2 nights in Munnar, 1 night in Alleppey",
      "Meals: breakfast in Munnar; all meals in Alleppey",
      "Sightseeing as per the itinerary",
    ]);
    const same = [{ city: "Goa", mealPlan: "Breakfast + dinner (MAP)" }, { city: "Goa", mealPlan: "MAP" }, { city: "Goa" }];
    expect(planInclusions(same)).toEqual(["Stay: 2 nights in Goa", "Meals: breakfast and dinner at every stay"]);
  });

  it("leaves out what the agent already listed", () => {
    const days = [{ city: "Goa", mealPlan: "Breakfast (CP)", activities: ["Fort Aguada"] }, { city: "Goa" }];
    expect(planInclusions(days, ["3-star hotel stay", "Daily breakfast"])).toEqual(["Sightseeing as per the itinerary"]);
    // No cities, no meals, no activities: nothing to say.
    expect(planInclusions([{}, {}])).toEqual([]);
  });
});

describe("meals follow where the travellers sleep", () => {
  const CP = "Breakfast (CP)";
  const MAP = "Breakfast + dinner (MAP)";
  const AP = "All meals (AP)";
  const all = { breakfast: true, lunch: true, dinner: true };

  it("breakfast the morning after a night, lunch and dinner on the night's own day", () => {
    // Munnar 2N and Thekkady 1N on breakfast, a houseboat night on all meals, then home.
    expect(mealsByNight([CP, CP, CP, AP, null])).toEqual([{}, { breakfast: true }, { breakfast: true }, all, { breakfast: true }]);
    expect(mealsByNight([MAP, MAP, null])).toEqual([{ dinner: true }, { breakfast: true, dinner: true }, { breakfast: true }]);
  });

  it("the last day has no night of its own; days without plans keep their meals", () => {
    const days = [CP, CP, AP, AP].map((mealPlan) => ({ mealPlan }));
    expect(withNightlyMeals(days).map((d) => d.meals)).toEqual([{}, { breakfast: true }, all, { breakfast: true }]);
    const free = [{ mealPlan: null, meals: { lunch: true } }, { mealPlan: null, meals: { dinner: true } }];
    expect(withNightlyMeals(free)).toEqual(free);
  });

  it("the trip form's last stop doesn't give the flight home lunch and dinner", () => {
    const plans = [{ city: "Munnar", mealPlan: CP }, { city: "Alleppey", mealPlan: AP }, { city: "Alleppey", mealPlan: AP }];
    expect(departureDayPlans(plans)).toEqual([plans[0], plans[1], { city: "Alleppey", mealPlan: CP }]);
    expect(departureDayPlans([{ mealPlan: "Room only (EP)" }, { mealPlan: MAP }])?.map((p) => p.mealPlan)).toEqual(["Room only (EP)", null]);
    expect(departureDayPlans([{ mealPlan: AP }])).toEqual([{ mealPlan: AP }]);
    expect(departureDayPlans(undefined)).toBeUndefined();
  });

  it("the agent's plans set each day's meals, whatever the model wrote", () => {
    const kerala: GenerateInput = {
      ...input,
      destination: "Kerala",
      dayPlans: [
        { city: "Munnar", mealPlan: CP, activities: [] },
        { city: "Munnar", mealPlan: CP, activities: [] },
        { city: "Thekkady", mealPlan: CP, activities: [] },
        { city: "Alleppey", mealPlan: AP, activities: [] },
        { city: "Kochi", mealPlan: AP, activities: [] },
      ],
    };
    const out = enforcePlan({ summary: "x", days: kerala.dayPlans!.map((_, i) => ({ title: `Day ${i + 1}`, meals: all })) }, kerala);
    expect(out.days.map((d) => d.meals)).toEqual([{}, { breakfast: true }, { breakfast: true }, all, { breakfast: true }]);
    expect(out.days[4].mealPlan).toBe(CP);
  });

  it("the prose names the same meals as the day", async () => {
    const plans = input.dayPlans!.map((p, i) => (i === 4 ? { ...p, mealPlan: AP } : p));
    const prompt = buildPrompt({ ...input, dayPlans: departureDayPlans(plans) });
    expect(prompt).toMatch(/Day 1:[^]*?Meals included today: none\n/);
    expect(prompt).toMatch(/Day 3:[^]*?Meals included today: breakfast and dinner\n/);
    expect(prompt).toMatch(/Day 5:[^]*?Meals included today: breakfast\n/);
    if (process.env.GEMINI_API_KEY) return; // offline path below
    const out = await generateItineraryAI({ ...input, dayPlans: plans });
    expect(out.days[0].foodNote).toMatch(/at your own pace/);
    expect(out.days[4].foodNote).toBe("Breakfast is included today; vegetarian options are available.");
  });
});
