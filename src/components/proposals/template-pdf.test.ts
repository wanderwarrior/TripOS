import { createElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { TemplatePdfDocument } from "./template-pdf";
import { ProposalDocument } from "./proposal-document";
import type { ProposalPdfSnapshot } from "@/server/services/proposal-pdf";
import { SAMPLE_ITINERARY, SAMPLE_PRICING } from "@/lib/sample-proposal";
import { TEMPLATE_IDS, isLegacyTemplate, resolveTemplate, type DesignTemplateId } from "@/lib/templates";
import { routeStops } from "@/lib/template-motifs";

function snapshot(over: Partial<ProposalPdfSnapshot> = {}): ProposalPdfSnapshot {
  return {
    template: "journey",
    trip: { destination: "Bali", days: 7, travelers: 2, startDate: new Date("2027-02-14T00:00:00Z"), travelType: "Honeymoon" },
    itinerary: SAMPLE_ITINERARY,
    segments: [],
    pricing: SAMPLE_PRICING,
    agency: {
      name: "Test Agency",
      logoLight: null,
      logoDark: null,
      phone: "+91 90000 00000",
      email: "hello@example.com",
      website: "example.com",
      terms: "50% advance to confirm.",
      gstin: "27AAAAA0000A1Z5",
      registeredAddress: "Mumbai",
    },
    branding: {
      theme: "classic",
      accent: "#C8A96A",
      surface: "#1A2238",
      tint: "#FAF7F0",
      coverStyle: "gradient",
      showAtAGlance: true,
      showInclusions: true,
      showTerms: true,
      tagline: "Trips worth telling",
      showContactStrip: true,
      showRegisteredFooter: true,
      signatureNote: null,
      repeatLogo: true,
    },
    meta: { version: 2, preparedAt: new Date("2027-01-20T00:00:00Z"), validityDays: 14 },
    ...over,
  };
}

const DESIGNS = TEMPLATE_IDS.filter((t) => !isLegacyTemplate(t)) as DesignTemplateId[];

describe("design template PDFs", () => {
  it.each(DESIGNS)("%s renders a multi-page PDF", async (template) => {
    const buf = await renderToBuffer(createElement(TemplatePdfDocument, { snapshot: snapshot({ template }), template }));
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    // Cover + at least one content page + closing.
    const pages = buf.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(pages).toBeGreaterThanOrEqual(3);
  }, 30000);

  it.each(DESIGNS)("%s survives an empty itinerary, no price and rupee/emoji text", async (template) => {
    const snap = snapshot({
      template,
      trip: { destination: "Goa ₹ 🌴", days: 1, travelers: 1, startDate: null, travelType: "Leisure" },
      itinerary: { summary: "Price ₹45,000 → all in ✓", days: [] },
      pricing: null,
    });
    const buf = await renderToBuffer(createElement(TemplatePdfDocument, { snapshot: snap, template }));
    expect(buf.length).toBeGreaterThan(1000);
  }, 30000);

  it("ProposalDocument routes design templates to the new renderer", async () => {
    const buf = await renderToBuffer(createElement(ProposalDocument, { snapshot: snapshot({ template: "noir" }) }));
    expect(buf.toString("latin1")).toContain("Noir design travel proposal");
  }, 30000);
});

describe("template resolution", () => {
  it("prefers the trip's choice, then the agency default, then classic", () => {
    expect(resolveTemplate("postcard", "noir")).toBe("postcard");
    expect(resolveTemplate(null, "noir")).toBe("noir");
    expect(resolveTemplate("bogus", "also-bogus")).toBe("classic");
    expect(resolveTemplate(undefined, undefined)).toBe("classic");
  });

  it("collapses consecutive days in one city into a stop", () => {
    const stops = routeStops(SAMPLE_ITINERARY.days, "Bali");
    expect(stops.map((s) => s.city)).toEqual(["Seminyak", "Ubud", "Nusa Penida", "Uluwatu"]);
    expect(routeStops([], "Kerala")).toEqual([{ city: "Kerala", nights: 1, firstDay: 1 }]);
  });
});
