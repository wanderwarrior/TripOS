import { describe, expect, it } from "vitest";
import { clientLinkMetadata, proposalLinkDescription } from "./client-link-metadata";

describe("clientLinkMetadata", () => {
  it("brands the preview with the agency and never indexes", () => {
    const m = clientLinkMetadata({
      title: "Kerala trip proposal · Kayal Holidays",
      description: "d",
      siteName: "Kayal Holidays",
      image: "/destinations/kerala.jpg",
    });
    expect(m.title).toEqual({ absolute: "Kerala trip proposal · Kayal Holidays" });
    expect(m.robots).toMatchObject({ index: false, follow: false });
    const og = m.openGraph as { siteName?: string; images?: { url: string }[] };
    expect(og.siteName).toBe("Kayal Holidays");
    // Relative photos become absolute so WhatsApp can fetch them.
    expect(og.images?.[0].url).toMatch(/^https?:\/\/.+\/destinations\/kerala\.jpg$/);
  });

  it("overrides the inherited marketing image with none when there is no photo", () => {
    const m = clientLinkMetadata({ title: "t", description: "d", siteName: "A" });
    expect((m.openGraph as { images?: unknown[] }).images).toEqual([]);
    expect((m.twitter as { card?: string }).card).toBe("summary");
  });
});

describe("proposalLinkDescription", () => {
  it("reads like a message to the client", () => {
    expect(proposalLinkDescription({ destination: "Kerala", days: 6, travelers: 2, agencyName: "Kayal Holidays" })).toBe(
      "Your 6-day Kerala trip proposal for 2 travellers from Kayal Holidays. Open it to see the day-by-day plan and price."
    );
    expect(proposalLinkDescription({ destination: "Goa", days: 4, travelers: 1, agencyName: "X" })).toContain("for 1 traveller ");
  });
});
