import { describe, expect, it } from "vitest";
import { hasYoungTravellers, normalizeParty, partyFor, partyLabel, totalForLabel } from "./travel-party";

describe("travel party", () => {
  it("cleans what it's given", () => {
    expect(normalizeParty(null)).toBeNull();
    expect(normalizeParty({ adults: 0, children: 2 })).toBeNull();
    expect(normalizeParty({ adults: "2", children: 1, childAges: [7, 40, "x"], infants: null, rooms: 1 })).toEqual({
      adults: 2,
      children: 1,
      childAges: [7],
      infants: 0,
      rooms: 1,
    });
  });

  it("is used only while it adds up to the trip's travellers", () => {
    const content = { party: { adults: 2, children: 1, childAges: [7] } };
    expect(partyFor(content, 3)).not.toBeNull();
    expect(partyFor(content, 4)).toBeNull();
    // Infants may or may not be in the head count.
    const withInfant = { party: { adults: 2, children: 0, infants: 1 } };
    expect(partyFor(withInfant, 2)).not.toBeNull();
    expect(partyFor(withInfant, 3)).not.toBeNull();
    expect(partyFor({}, 2)).toBeNull();
  });

  it("reads naturally", () => {
    expect(partyLabel({ adults: 2, children: 0, childAges: [], infants: 0, rooms: null })).toBe("2 adults");
    expect(partyLabel({ adults: 2, children: 1, childAges: [7], infants: 0, rooms: null })).toBe("2 adults and 1 child (age 7)");
    expect(partyLabel({ adults: 2, children: 2, childAges: [6, 9], infants: 1, rooms: 2 })).toBe(
      "2 adults, 2 children (ages 6 and 9) and 1 infant"
    );
    // An age missing: no ages rather than a partial list.
    expect(partyLabel({ adults: 1, children: 2, childAges: [6], infants: 0, rooms: null })).toBe("1 adult and 2 children");
    expect(partyLabel({ adults: 2, children: 1, childAges: [7], infants: 0, rooms: null }, { ages: false })).toBe("2 adults and 1 child");
  });

  it("knows when a per-person price would mislead", () => {
    expect(hasYoungTravellers(null)).toBe(false);
    expect(hasYoungTravellers({ adults: 4, children: 0, childAges: [], infants: 0, rooms: null })).toBe(false);
    expect(hasYoungTravellers({ adults: 2, children: 1, childAges: [], infants: 0, rooms: null })).toBe(true);
    expect(totalForLabel({ party: { adults: 2, children: 1, childAges: [7] } }, 3)).toBe("2 adults and 1 child (age 7)");
    expect(totalForLabel(null, 1)).toBe("1 traveller");
  });
});
