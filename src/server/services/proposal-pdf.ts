// Build a self-contained snapshot for the proposal PDF — everything the
// renderer needs in one object so the route handler only worries about
// auth/tenancy. Mirrors what the HTML preview page assembles.

import "server-only";
import type { Quote, QuoteItem, TravelSegment } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { readDay, type ItineraryContent } from "@/lib/ai";
import { pdfImageSrc, toAbsoluteUrl } from "@/lib/asset-url";
import { destinationPhoto } from "@/lib/destination-photos";
import type { ProposalPricing } from "@/types";
import { composeTerms } from "@/lib/proposal-terms";
import { comparisonRows, OPTION_BADGES } from "@/lib/package-options";
import { taxRows } from "@/lib/proposal-taxes";
import {
  customerPricing,
  itineraryFor,
  loadOptionGroup,
  proposalTaxContext,
  type OptionGroupView,
} from "@/server/services/proposal-options";
import {
  PROPOSAL_SETTINGS_SELECT,
  buildProposalAgency,
  buildProposalBranding,
  tripStyleTheme,
  DEFAULT_SURFACE,
  DEFAULT_TINT,
  DEFAULT_ACCENT,
  type ProposalSettings,
} from "@/lib/proposal-branding";
import { isLegacyTemplate, resolveTemplate, type TemplateId } from "@/lib/templates";
import { quoteValidUntil } from "@/server/services/proposal-validity";
import { hasYoungTravellers, partyFor } from "@/lib/travel-party";

const PROPOSAL_INCLUDE = {
  items: { orderBy: { position: "asc" as const } },
  trip: {
    include: {
      itineraries: { orderBy: { version: "desc" as const }, take: 1 },
      travelSegments: {
        orderBy: [
          { dayNumber: "asc" as const },
          { departureTime: "asc" as const },
        ],
      },
      agency: {
        select: {
          name: true,
          settings: { select: PROPOSAL_SETTINGS_SELECT },
        },
      },
    },
  },
};

/** Package options on the PDF: selling prices and what differs, nothing else. */
export type PdfOptions = {
  selectedName: string;
  cards: {
    name: string;
    badge: string | null;
    total: number | null;
    perPerson: number | null;
    /** "+ 5% GST + 2% TCS", as on the web option cards; null when no tax applies. */
    taxTag: string | null;
    selected: boolean;
    highlights: string[];
  }[];
  rows: { label: string; values: (string | null)[]; differs: boolean }[];
};

export type ProposalPdfSnapshot = {
  /** Package options (null for a single-option proposal). */
  options: PdfOptions | null;
  /** Design template; classic/editorial/minimal use the agency palette. */
  template: TemplateId;
  trip: {
    destination: string;
    days: number;
    travelers: number;
    startDate: Date | null;
    travelType: string;
  };
  itinerary: ItineraryContent | null;
  segments: TravelSegment[];
  pricing: ProposalPricing | null;
  agency: {
    name: string;
    // Surface-specific marks (already absolutized). logoLight reverses onto
    // dark surfaces; logoDark sits on light pages. Either may be null.
    logoLight: string | null;
    logoDark: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    terms: string | null;
    gstin: string | null;
    registeredAddress: string;
  };
  branding: {
    theme: "classic" | "editorial" | "minimal";
    accent: string;
    surface: string;
    tint: string;
    coverStyle: "photo" | "gradient" | "solid";
    showAtAGlance: boolean;
    showInclusions: boolean;
    showTerms: boolean;
    tagline: string | null;
    showContactStrip: boolean;
    showRegisteredFooter: boolean;
    signatureNote: string | null;
    repeatLogo: boolean;
  };
  meta: {
    version: number;
    preparedAt: Date;
    validityDays: number;
    /** When the price holds until (never past the supplier's rates); older snapshots lack it. */
    validUntil?: string | null;
  };
};

function pdfOptions(group: OptionGroupView | null, selectedId: string, perHead: boolean): PdfOptions | null {
  if (!group || group.acceptedId || group.options.length < 2) return null;
  const selected = group.options.find((o) => o.id === selectedId) ?? group.options[0];
  return {
    selectedName: selected.name,
    cards: group.options.map((o) => ({
      name: o.name,
      badge: o.badge ? OPTION_BADGES[o.badge] : null,
      total: o.pricing?.total ?? null,
      // Children travelling: their prices differ, so no per-person figure.
      perPerson: perHead ? o.pricing?.perPerson ?? null : null,
      taxTag: taxRows(o.pricing?.taxes).tag,
      selected: o.id === selected.id,
      highlights: o.highlights,
    })),
    rows: comparisonRows(group.options),
  };
}

function buildSnapshot(
  quote: Quote & {
    items: QuoteItem[];
    trip: {
      proposalStyle: string | null;
      destination: string;
      days: number;
      travelers: number;
      startDate: Date | null;
      travelType: string;
      itineraries: { content: unknown }[];
      travelSegments: TravelSegment[];
      agency: {
        name: string;
        settings: ProposalSettings | null;
      };
    };
  },
  group: OptionGroupView | null = null,
  validUntil: string | null = null,
): ProposalPdfSnapshot {
  const settings = quote.trip.agency.settings;
  const agencyData = buildProposalAgency(settings, quote.trip.agency.name);
  const brandingData = buildProposalBranding(settings, quote.trip.proposalStyle);

  // Same readDay normalization the HTML renderer applies.
  // The option's own hotels / meals / inclusions on top of the shared plan.
  const rawItin = itineraryFor(quote, (quote.trip.itineraries[0]?.content ?? null) as ItineraryContent | null);
  const itinerary: ItineraryContent | null = rawItin
    ? (() => {
        const i = rawItin as ItineraryContent;
        return {
          ...i,
          // Absolutize so the server-side PDF renderer can fetch them.
          // No cover uploaded? Use our photo of the destination (if we have one).
          coverImageUrl:
            toAbsoluteUrl(i.coverImageUrl?.trim() || destinationPhoto(quote.trip.destination)) ??
            undefined,
          days: i.days.map((d) => {
            const day = readDay(d);
            return { ...day, imageUrl: toAbsoluteUrl(day.imageUrl) ?? undefined };
          }),
        };
      })()
    : null;

  const pricing = customerPricing(quote, quote.trip.travelers, proposalTaxContext(settings, quote.trip.destination));
  const terms = composeTerms(itinerary, brandingData.showTerms ? agencyData.terms : null);

  // buildProposalBranding already validated theme/coverStyle and applied
  // defaults; minimal always forces a flat cover (no photo hero).
  const template = resolveTemplate(itinerary?.template, tripStyleTheme(quote.trip.proposalStyle) ?? settings?.proposalTheme);
  const theme = isLegacyTemplate(template) ? template : brandingData.theme;
  const coverStyle = theme === "minimal" ? "solid" : brandingData.coverStyle;

  // Smart logo fallback: variant → primary → (renderer falls back to monogram).
  const lightLogo = toAbsoluteUrl(agencyData.logoLight ?? agencyData.logoUrl);
  const darkLogo = toAbsoluteUrl(agencyData.logoDark ?? agencyData.logoUrl);

  return {
    template,
    trip: {
      destination: quote.trip.destination,
      days: quote.trip.days,
      travelers: quote.trip.travelers,
      startDate: quote.trip.startDate,
      travelType: quote.trip.travelType,
    },
    itinerary,
    segments: quote.trip.travelSegments,
    pricing,
    options: pdfOptions(group, quote.id, !hasYoungTravellers(partyFor(itinerary, quote.trip.travelers))),
    agency: {
      name: agencyData.name,
      logoLight: lightLogo,
      logoDark: darkLogo,
      phone: agencyData.phone,
      email: agencyData.email,
      website: agencyData.website,
      terms,
      gstin: agencyData.gstin,
      registeredAddress: agencyData.registeredAddress,
    },
    branding: {
      theme,
      coverStyle,
      accent: brandingData.accentColor?.trim() || DEFAULT_ACCENT,
      surface: brandingData.surfaceColor?.trim() || DEFAULT_SURFACE,
      tint: brandingData.tintColor?.trim() || DEFAULT_TINT,
      showAtAGlance: brandingData.showAtAGlance,
      showInclusions: brandingData.showInclusions,
      showTerms: !!terms,
      tagline: brandingData.tagline?.trim() || null,
      showContactStrip: brandingData.showContactStrip,
      showRegisteredFooter: brandingData.showRegisteredFooter,
      signatureNote: brandingData.signatureNote?.trim() || null,
      repeatLogo: brandingData.repeatLogo,
    },
    meta: {
      version: quote.version,
      preparedAt: quote.updatedAt,
      validityDays: 14,
      validUntil,
    },
  };
}

/**
 * Swap the agency logos and cover photo for sources @react-pdf can draw. A
 * WEBP/GIF/AVIF or unreachable logo becomes null (the document shows its seal
 * monogram); an undrawable cover photo is dropped (the plain cover shows)
 * instead of leaving an empty box.
 */
async function withPdfImages(
  snap: ProposalPdfSnapshot
): Promise<ProposalPdfSnapshot> {
  const { logoLight, logoDark } = snap.agency;
  const cover =
    snap.branding.coverStyle === "photo" ? snap.itinerary?.coverImageUrl : null;
  const [light, dark, coverSrc] = await Promise.all([
    pdfImageSrc(logoLight),
    logoDark === logoLight ? null : pdfImageSrc(logoDark),
    cover ? pdfImageSrc(cover) : null,
  ]);
  return {
    ...snap,
    agency: {
      ...snap.agency,
      logoLight: light,
      logoDark: logoDark === logoLight ? light : dark,
    },
    itinerary: snap.itinerary
      ? { ...snap.itinerary, coverImageUrl: coverSrc ?? undefined }
      : null,
  };
}

/** Fetch by public share token. Used by the customer-facing PDF endpoint. */
export async function getProposalSnapshotByToken(
  token: string,
  option?: string | null
): Promise<ProposalPdfSnapshot | null> {
  const quote = await prisma.quote.findUnique({
    where: { shareToken: token },
    include: PROPOSAL_INCLUDE,
  });
  if (!quote) return null;
  return withPdfImages(await withOptions(quote, option));
}

type IncludedQuote = NonNullable<Awaited<ReturnType<typeof findIncluded>>>;
function findIncluded(id: string) {
  return prisma.quote.findUnique({ where: { id }, include: PROPOSAL_INCLUDE });
}

/** Package options: show the wanted (else recommended) option, with the comparison. */
async function withOptions(quote: IncludedQuote, wanted?: string | null): Promise<ProposalPdfSnapshot> {
  const shared = (quote.trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  const tax = proposalTaxContext(quote.trip.agency.settings, quote.trip.destination);
  const group = await loadOptionGroup(quote, shared, quote.trip.travelers, wanted, tax);
  const shown = !group || group.selectedId === quote.id ? quote : (await findIncluded(group.selectedId)) ?? quote;
  return buildSnapshot(shown, group, await quoteValidUntil(shown, shown.trip.agencyId));
}

/** Fetch by quoteId — caller is responsible for agency-tenancy auth. */
export async function getProposalSnapshotByQuoteId(
  quoteId: string,
  agencyId: string
): Promise<ProposalPdfSnapshot | null> {
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: PROPOSAL_INCLUDE,
  });
  if (!quote) return null;
  return withPdfImages(await withOptions(quote, quote.id));
}

export function proposalPdfFilename(snap: ProposalPdfSnapshot): string {
  const dest = snap.trip.destination.replace(/[^A-Za-z0-9-]+/g, "-");
  return `${snap.agency.name.replace(/[^A-Za-z0-9-]+/g, "-")}-${dest}-v${snap.meta.version}.pdf`;
}
