import { describe, expect, it } from "vitest";
import { briefFacts, partyIn, placesIn, statedTerms } from "./brief-facts";
import { SAMPLE_ENQUIRIES } from "./onboarding";

describe("briefFacts", () => {
  it("reads a typical WhatsApp enquiry (not 'Hi' as the destination)", () => {
    const f = briefFacts(
      "Hi, we are 2 adults and 1 child (6 yrs) from Jaipur, want Munnar and Alleppey houseboat 4 nights in Feb, budget 60k total, need cab from Kochi airport."
    );
    expect(f.destination).toMatch(/^Munnar & (Alleppey|Alappuzha)$/);
    expect(f.route).toHaveLength(2);
    expect(f.domestic).toBe(true);
    expect(f.nights).toBe(4);
    expect(f.travellers).toBe(3);
    expect(f.travelType).toBe("Family");
    expect(f.budget).toBe(60_000);
  });

  it("handles the three onboarding sample enquiries", () => {
    const [bali, kashmir, goa] = SAMPLE_ENQUIRIES.map((e) => briefFacts(e.text));
    expect(bali.destination).toBe("Bali");
    expect(bali.nights).toBe(5);
    expect(bali.travellers).toBe(2);
    expect(bali.travelType).toBe("Honeymoon");
    expect(bali.budget).toBe(120_000);
    expect(bali.domestic).toBe(false);

    expect(kashmir.destination).toMatch(/Kashmir/);
    expect(kashmir.nights).toBe(6);
    expect(kashmir.travellers).toBe(4);
    expect(kashmir.travelType).toBe("Family");

    expect(goa.destination).toBe("Goa");
    expect(goa.nights).toBe(3);
    expect(goa.travellers).toBe(6);
    // ₹15,000 per person × 6
    expect(goa.budget).toBe(90_000);
  });

  it("adds up compact split stays and reads N/D notation", () => {
    expect(briefFacts("2N Shimla / 2N Manali, 4 pax, Innova").nights).toBe(4);
    expect(briefFacts("Kerala 6 Nights / 7 Days for family of four").nights).toBe(6);
    expect(briefFacts("Kerala 6 Nights / 7 Days for family of four").travellers).toBe(4);
    expect(briefFacts("Dubai 5 days for two").nights).toBe(4);
  });

  it("returns nulls rather than guesses when the enquiry says nothing", () => {
    const f = briefFacts("Hello, please share some good options.");
    expect(f).toMatchObject({ destination: null, nights: null, travellers: null, budget: null, domestic: false });
  });
});

describe("placesIn", () => {
  it("skips where the travellers start from, and ignores everyday words", () => {
    expect(placesIn("from Delhi to Manali").map((p) => p.name)).toEqual(["Manali"]);
    expect(placesIn("have a nice day, 2 male adults")).toEqual([]);
  });
});

describe("partyIn", () => {
  it("reads adults, children with ages, and infants", () => {
    expect(partyIn("2 adults and 1 child (6 yrs) from Jaipur")).toEqual({ adults: 2, children: 1, childAges: [6], infants: 0 });
    expect(partyIn("Family of 4: 2 adults, kids aged 8 and 12")).toEqual({ adults: 2, children: 2, childAges: [8, 12], infants: 0 });
    expect(partyIn("couple with a 5 year old")).toEqual({ adults: 2, children: 1, childAges: [5], infants: 0 });
    // "Celebrating 10 years" is no child.
    expect(partyIn("2 adults celebrating 10 years of marriage")).toEqual({ adults: 2, children: 0, childAges: [], infants: 0 });
    expect(partyIn("2 adults + 2 kids (5, 9) + 1 infant")).toEqual({ adults: 2, children: 2, childAges: [5, 9], infants: 1 });
    expect(partyIn("Three adults, two children")).toEqual({ adults: 3, children: 2, childAges: [], infants: 0 });
    expect(partyIn("4 pax, Bali, 5 nights")).toBeNull();
  });
});

describe("statedTerms", () => {
  it("keeps the enquiry's own inclusion and exclusion lines", () => {
    expect(statedTerms("Kerala 4N\nInclusions: hotel, breakfast & airport transfers\nExclusions: flights, visa")).toEqual({
      inclusions: ["Hotel", "Breakfast", "Airport transfers"],
      exclusions: ["Flights", "Visa"],
    });
  });

  it("reads exclusions said in passing", () => {
    expect(statedTerms("Need Bali 5 nights excluding flights, travel insurance not included").exclusions).toEqual(["Flights", "Travel insurance"]);
    expect(statedTerms("Land package only for Dubai, 4 nights").exclusions).toEqual(["Flights"]);
    // Kept in the order the enquiry says them.
    expect(statedTerms("Land package only, travel insurance not included.").exclusions).toEqual(["Flights", "Travel insurance"]);
    expect(statedTerms("Kashmir trip without lunch, visa by client").exclusions).toEqual(["Lunch", "Visa"]);
    expect(statedTerms("Goa 3N including flights").inclusions).toEqual(["Flights"]);
  });

  it("never guesses the usual ones", () => {
    expect(statedTerms("2 adults, Munnar and Alleppey, 4 nights in Feb, budget 60k")).toEqual({ inclusions: [], exclusions: [] });
    // "No visa required" isn't an exclusion.
    expect(statedTerms("Thailand 5 nights, no visa required for Indians").exclusions).toEqual([]);
  });
});
