// Itinerary design templates. Pure config shared by the web proposal, the PDF,
// the in-app gallery and the marketing site — keep it free of server imports.
//
// The first three are the original agency themes (they follow the agency's own
// colours from Settings → Proposal). The rest are complete designs with their
// own layout, type and palette, so they look different, not just recoloured.

export const TEMPLATE_IDS = [
  "classic",
  "editorial",
  "minimal",
  "journey",
  "postcard",
  "noir",
  "expedition",
  "agenda",
] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

/** Templates drawn by the original renderer, coloured by agency settings. */
export const LEGACY_TEMPLATES = ["classic", "editorial", "minimal"] as const;
export type LegacyTemplateId = (typeof LEGACY_TEMPLATES)[number];
export type DesignTemplateId = Exclude<TemplateId, LegacyTemplateId>;

export type TemplatePalette = {
  /** Cover / dark blocks. */
  surface: string;
  /** Highlights: rules, numbers, prices. */
  accent: string;
  /** Page background. */
  paper: string;
  /** Main text on paper. */
  ink: string;
  /** Secondary text on paper. */
  muted: string;
  /** Card / panel background on paper. */
  card: string;
  /** Text on the surface colour. */
  onSurface: string;
};

export type TemplateDef = {
  id: TemplateId;
  name: string;
  /** One line on what makes it different. */
  tagline: string;
  /** Trip types it suits, shown as chips. */
  bestFor: string[];
  /** Swatches for the picker (legacy templates show the agency colours). */
  palette: TemplatePalette;
  /** True when colours come from the agency's proposal settings. */
  usesAgencyColours: boolean;
};

const AGENCY_DEFAULT: TemplatePalette = {
  surface: "#0C1620",
  accent: "#C8A96A",
  paper: "#FAF7F0",
  ink: "#0C1620",
  muted: "#5B6470",
  card: "#FFFFFF",
  onSurface: "#F4F1EA",
};

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  classic: {
    id: "classic",
    name: "Signature",
    tagline: "Your brand colours on a photo cover, with an elegant day-by-day.",
    bestFor: ["Any trip", "Your brand"],
    palette: AGENCY_DEFAULT,
    usesAgencyColours: true,
  },
  editorial: {
    id: "editorial",
    name: "Editorial",
    tagline: "Magazine-style serif headlines and generous white space.",
    bestFor: ["Culture", "Food", "City breaks"],
    palette: { ...AGENCY_DEFAULT, paper: "#FFFFFF" },
    usesAgencyColours: true,
  },
  minimal: {
    id: "minimal",
    name: "Minimal",
    tagline: "Flat cover and quiet type. Nothing between your client and the plan.",
    bestFor: ["Repeat clients", "Quick quotes"],
    palette: { ...AGENCY_DEFAULT, surface: "#22272E", accent: "#9AA6B2", paper: "#F7F8F9" },
    usesAgencyColours: true,
  },
  journey: {
    id: "journey",
    name: "Journey",
    tagline: "A drawn route map of every stop, then a timeline you can follow day by day.",
    bestFor: ["Multi-city", "Road trips", "Circuits"],
    palette: {
      surface: "#0F2A2E",
      accent: "#F0A35E",
      paper: "#F6F3EC",
      ink: "#13252A",
      muted: "#5A6B6E",
      card: "#FFFFFF",
      onSurface: "#F3EEE4",
    },
    usesAgencyColours: false,
  },
  postcard: {
    id: "postcard",
    name: "Postcard",
    tagline: "A stamped postcard cover with a handwritten note, each day its own card.",
    bestFor: ["Honeymoon", "Beach", "Couples"],
    palette: {
      surface: "#F1E4D6",
      accent: "#C2593F",
      paper: "#FFFBF5",
      ink: "#3A2A22",
      muted: "#7D6A5E",
      card: "#FFFFFF",
      onSurface: "#3A2A22",
    },
    usesAgencyColours: false,
  },
  noir: {
    id: "noir",
    name: "Noir",
    tagline: "Black and champagne, art-deco frames and oversized numerals.",
    bestFor: ["Luxury", "Celebrations", "VIP"],
    palette: {
      surface: "#0B0B0D",
      accent: "#D4B77A",
      paper: "#121215",
      ink: "#EDE6D6",
      muted: "#A39C8E",
      card: "#18181C",
      onSurface: "#EDE6D6",
    },
    usesAgencyColours: false,
  },
  expedition: {
    id: "expedition",
    name: "Expedition",
    tagline: "Topographic cover, bold stage cards and a checklist of experiences.",
    bestFor: ["Adventure", "Treks", "Groups"],
    palette: {
      surface: "#1E3A2B",
      accent: "#C9F27B",
      paper: "#F3F1E7",
      ink: "#1B2A20",
      muted: "#5E6B5F",
      card: "#FFFFFF",
      onSurface: "#F1F5E8",
    },
    usesAgencyColours: false,
  },
  agenda: {
    id: "agenda",
    name: "Agenda",
    tagline: "A structured programme: overview table and a clear schedule for each day.",
    bestFor: ["Corporate", "MICE", "School groups"],
    palette: {
      surface: "#0F2747",
      accent: "#3B82F6",
      paper: "#F7F9FC",
      ink: "#0F1B2D",
      muted: "#5B6B80",
      card: "#FFFFFF",
      onSurface: "#F1F5FB",
    },
    usesAgencyColours: false,
  },
};

/** Gallery order: new designs first, then the agency-coloured originals. */
export const TEMPLATE_ORDER: TemplateId[] = [
  "journey",
  "postcard",
  "noir",
  "expedition",
  "agenda",
  "classic",
  "editorial",
  "minimal",
];

export function isTemplateId(v: unknown): v is TemplateId {
  return typeof v === "string" && (TEMPLATE_IDS as readonly string[]).includes(v);
}

export function isLegacyTemplate(id: TemplateId): id is LegacyTemplateId {
  return (LEGACY_TEMPLATES as readonly string[]).includes(id);
}

/**
 * The design a proposal renders with: the trip's own choice, else the
 * agency default (Settings → Proposal, stored in proposalTheme), else classic.
 */
export function resolveTemplate(
  tripTemplate?: string | null,
  agencyDefault?: string | null
): TemplateId {
  if (isTemplateId(tripTemplate)) return tripTemplate;
  if (isTemplateId(agencyDefault)) return agencyDefault;
  return "classic";
}
