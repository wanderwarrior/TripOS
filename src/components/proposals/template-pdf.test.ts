import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { TemplatePdfDocument } from "./template-pdf";
import { ProposalDocument, themeStyles } from "./proposal-document";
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

  // proposal-pdf hands the renderer a pre-fetched data: URL; use the real sample cover.
  const PHOTO = `data:image/jpeg;base64,${readFileSync(join(process.cwd(), "public/samples/bali/cover.jpg")).toString("base64")}`;
  const pageCount = (buf: Buffer) => buf.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;

  it.each(DESIGNS)("%s draws the cover photo without adding pages", async (template) => {
    const withPhoto = snapshot({
      template,
      itinerary: { ...SAMPLE_ITINERARY, coverImageUrl: PHOTO },
      branding: { ...snapshot().branding, coverStyle: "photo" },
    });
    const photo = await renderToBuffer(createElement(TemplatePdfDocument, { snapshot: withPhoto, template }));
    const plain = await renderToBuffer(createElement(TemplatePdfDocument, { snapshot: snapshot({ template }), template }));
    expect(photo.toString("latin1")).toContain("/Subtype /Image");
    expect(plain.toString("latin1")).not.toContain("/Subtype /Image");
    expect(pageCount(photo)).toBe(pageCount(plain));
  }, 30000);

  it.each(["classic", "editorial"] as const)("%s keeps the cover text on the photo page", async (theme) => {
    const make = (coverStyle: "photo" | "gradient") =>
      snapshot({
        template: theme,
        itinerary: { ...SAMPLE_ITINERARY, coverImageUrl: PHOTO },
        branding: { ...snapshot().branding, theme, coverStyle },
      });
    const photo = await renderToBuffer(createElement(ProposalDocument, { snapshot: make("photo") }));
    const plain = await renderToBuffer(createElement(ProposalDocument, { snapshot: make("gradient") }));
    expect(photo.toString("latin1")).toContain("/Subtype /Image");
    expect(pageCount(photo)).toBe(pageCount(plain));
  }, 30000);

  it("gives Signature, Editorial and Minimal different type", async () => {
    const fonts = async (theme: "classic" | "editorial" | "minimal") => {
      const buf = await renderToBuffer(
        createElement(ProposalDocument, {
          snapshot: snapshot({ template: theme, branding: { ...snapshot().branding, theme } }),
        }),
      );
      return [...new Set(buf.toString("latin1").match(/\/BaseFont \/[A-Za-z-]+/g) ?? [])].sort().join(",");
    };
    const [signature, minimal] = await Promise.all([fonts("classic"), fonts("minimal")]);
    expect(signature).toContain("Times-Roman");
    expect(minimal).not.toContain("Times-Roman");

    const base = { coverTitle: { fontFamily: "Times-Roman", fontSize: 60 }, coverSub: { fontFamily: "Times-Italic", fontSize: 14 } };
    const styled = (theme: "classic" | "editorial" | "minimal") =>
      themeStyles(base as never, theme) as unknown as typeof base;
    expect(styled("classic").coverTitle.fontFamily).toBe("Times-Roman");
    expect(styled("editorial").coverTitle.fontFamily).toBe("Times-Italic");
    expect(styled("minimal").coverTitle.fontFamily).toBe("Helvetica-Bold");
    expect(styled("minimal").coverSub.fontFamily).toBe("Helvetica");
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
