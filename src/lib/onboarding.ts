// First-run onboarding (/welcome): question options and the pure mapping from
// a new agency's answers to their first trip. Answers stay in the browser;
// nothing here touches the database.

/** Set once onboarding is finished or skipped, so /dashboard stops redirecting. */
export const ONBOARDED_COOKIE = "tripos_onboarded";
/** Local copy of the answers (personalises suggestions on this device). */
export const ONBOARDING_ANSWERS_KEY = "tripos:onboarding";

export type Market = "domestic" | "international" | "both";
export type Volume = "lt20" | "20to100" | "100to500" | "500plus";
export type TravelStyle = "Honeymoon" | "Family" | "Luxury" | "Budget";

export const MARKETS: { id: Market; label: string; hint: string }[] = [
  { id: "domestic", label: "India", hint: "Kerala, Goa, Himachal, Rajasthan…" },
  { id: "international", label: "International", hint: "Bali, Dubai, Thailand, Europe…" },
  { id: "both", label: "Both", hint: "A mix of domestic and outbound" },
];

export const SPECIALITIES = [
  { id: "honeymoon", label: "Honeymoons" },
  { id: "family", label: "Family holidays" },
  { id: "luxury", label: "Luxury" },
  { id: "adventure", label: "Adventure" },
  { id: "pilgrimage", label: "Pilgrimage" },
  { id: "groups", label: "Groups & MICE" },
  { id: "weekend", label: "Weekend getaways" },
  { id: "budget", label: "Value trips" },
] as const;

export type Speciality = (typeof SPECIALITIES)[number]["id"];

export const VOLUMES: { id: Volume; label: string; hint: string }[] = [
  { id: "lt20", label: "Under 20", hint: "Just getting started" },
  { id: "20to100", label: "20 – 100", hint: "A steady stream" },
  { id: "100to500", label: "100 – 500", hint: "A busy desk" },
  { id: "500plus", label: "500+", hint: "High volume" },
];

export const TRAVEL_STYLES: TravelStyle[] = ["Honeymoon", "Family", "Luxury", "Budget"];

const DOMESTIC = ["Kerala", "Goa", "Manali", "Rajasthan", "Kashmir", "Andaman"];
const INTERNATIONAL = ["Bali", "Dubai", "Thailand", "Maldives", "Singapore", "Vietnam"];

/** Destination chips for the first-itinerary step, led by the agency's market. */
export function suggestedDestinations(market?: Market | null): string[] {
  if (market === "domestic") return DOMESTIC;
  if (market === "international") return INTERNATIONAL;
  // Interleave so "both" (or no answer) shows each side.
  return DOMESTIC.flatMap((d, i) => [INTERNATIONAL[i], d]).slice(0, 6);
}

/** The trip style to preselect, from what the agency says it sells most. */
export function defaultStyle(specialities: readonly string[]): TravelStyle {
  if (specialities.includes("honeymoon")) return "Honeymoon";
  if (specialities.includes("luxury")) return "Luxury";
  if (specialities.includes("family")) return "Family";
  if (specialities.includes("budget") || specialities.includes("weekend")) return "Budget";
  return "Family";
}

const HOTEL_FOR: Record<TravelStyle, "Boutique" | "Luxury Resort" | "Standard"> = {
  Honeymoon: "Boutique",
  Luxury: "Luxury Resort",
  Family: "Standard",
  Budget: "Standard",
};

const INTEREST_FOR: Partial<Record<Speciality, string>> = {
  adventure: "Adventure",
  pilgrimage: "Temples & spiritual sites",
  luxury: "Fine dining",
  family: "Family-friendly activities",
  honeymoon: "Romantic experiences",
};

export function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Input for createTripAction built from the first-itinerary step. */
export function buildFirstTrip(input: {
  destination: string;
  nights: number;
  travellers: number;
  style: TravelStyle;
  specialities: readonly string[];
}) {
  const nights = clamp(input.nights, 1, 29);
  return {
    destination: input.destination.trim().slice(0, 80),
    days: nights + 1,
    travelers: clamp(input.travellers, 1, 40),
    travelType: input.style,
    pace: "Moderate" as const,
    hotelType: HOTEL_FOR[input.style],
    interests: input.specialities
      .map((s) => INTEREST_FOR[s as Speciality])
      .filter((s): s is string => Boolean(s)),
    onboarding: true,
  };
}

/**
 * Sample client enquiries for the first itinerary, written the way they
 * arrive on WhatsApp. Fictional, and labelled "Sample" wherever shown.
 */
export const SAMPLE_ENQUIRIES: { label: string; text: string }[] = [
  {
    label: "Bali honeymoon",
    text: "Hi! We're a couple planning our honeymoon to Bali, 5 nights in March. Budget around ₹1.2 lakh for both, flights separate. Want 2 nights in Ubud with a private pool villa and 3 nights near the beach in Seminyak. Breakfast included please.",
  },
  {
    label: "Kashmir family trip",
    text: "Namaste, family of 4 (2 adults, kids aged 8 and 12) looking at Kashmir for 6 nights in May. 1 night houseboat in Srinagar, then Gulmarg and Pahalgam. 3 star hotels with breakfast and dinner, private cab throughout.",
  },
  {
    label: "Goa friends getaway",
    text: "Hello, 6 friends want Goa for 3 nights at the end of December. Around ₹15,000 per person without flights. Stay in North Goa close to the beach, one day for water sports and an evening river cruise.",
  },
];
