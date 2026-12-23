import { describe, expect, it } from "vitest";
import { briefFacts, placesIn } from "./brief-facts";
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
