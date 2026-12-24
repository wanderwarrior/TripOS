import { describe, expect, it } from "vitest";
import { internalPhrase, internalRemarks } from "./internal-remarks";

describe("internal remarks", () => {
  it("finds test entries and instructions for the agency", () => {
    expect(internalPhrase("TEST - Kerala family trip")).toBe("TEST");
    expect(internalPhrase("QA-KERALA-2412 houseboat night")).toBe("QA");
    expect(internalPhrase("Hold the rooms but do not book yet")).toBe("do not book");
    expect(internalPhrase("Not for the client: supplier wants payment Friday")).toMatch(/^Not for the client/i);
    expect(internalPhrase("Internal use only")).toMatch(/Internal use only/i);
    expect(internalPhrase("Dummy booking for training")).toBe("Dummy");
  });

  it("finds trade terms unless asked not to", () => {
    expect(internalPhrase("Net rate ₹42,000 per couple")).toBe("Net rate");
    expect(internalPhrase("Our commission is 10%")).toBe("commission");
    expect(internalPhrase("Keep a margin of 8%")).toBe("margin");
    expect(internalPhrase("Net rate ₹42,000", { trade: false })).toBeNull();
  });

  it("leaves ordinary customer text alone", () => {
    for (const text of [
      "An RT-PCR test may be required for entry.",
      "Do not forget your passport and a printed copy of your visa.",
      "Not suitable for children under 5.",
      "Breakfast at the hotel, then a boat ride on Vembanad Lake.",
      "Visit Qutub Minar and the Lotus Temple.",
      "Check-in from 2 pm; early check-in is subject to availability.",
    ]) expect(internalPhrase(text)).toBeNull();
  });

  it("labels where each one was found", () => {
    expect(
      internalRemarks([
        { where: "Day 2", text: "Free day by the beach." },
        { where: "Day 3 tips", text: "Do not share with the client" },
      ])
    ).toEqual([{ where: "Day 3 tips", text: "Do not share" }]);
  });
});
