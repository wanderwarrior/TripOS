// A fictional Budget / Standard / Premium proposal for the public
// /travel-package-options page: the real customer comparison component, fed
// sample data. Hotels are generic descriptions, not real properties, and the
// prices are illustrative. Always shown with a "Sample" label.

import type { ItineraryContent } from "@/lib/ai";
import { buildCustomerOption, type CustomerOption } from "@/lib/package-options";
import { buildProposalPricing } from "@/types";

const TRAVELERS = 2;

// Standard is the shared itinerary; Budget and Premium override only the stays
// and extras that differ.
const BASE: ItineraryContent = {
  summary: "",
  days: [
    { title: "Arrival in Seminyak", city: "Seminyak", hotel: "Beachside resort (4★)", roomType: "Deluxe room", mealPlan: "Breakfast (CP)" },
    { title: "Seminyak at leisure", city: "Seminyak", hotel: "Beachside resort (4★)", roomType: "Deluxe room", mealPlan: "Breakfast (CP)" },
    { title: "To Ubud", city: "Ubud", hotel: "Rainforest resort (4★)", roomType: "Garden view room", mealPlan: "Breakfast (CP)" },
    { title: "Ubud", city: "Ubud", hotel: "Rainforest resort (4★)", roomType: "Garden view room", mealPlan: "Breakfast (CP)" },
    { title: "Nusa Penida", city: "Ubud", hotel: "Rainforest resort (4★)", roomType: "Garden view room", mealPlan: "Breakfast (CP)" },
    { title: "Uluwatu", city: "Uluwatu", hotel: "Clifftop hotel (4★)", roomType: "Ocean view room", mealPlan: "Breakfast (CP)" },
    { title: "Departure", city: "Uluwatu", hotel: null },
  ],
  inclusions: ["Daily breakfast", "Private airport transfers", "Nusa Penida day trip"],
};

const days = (from: number, to: number, stay: { hotel: string; roomType: string; mealPlan?: string }) =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), stay]));

const priced = (total: number) =>
  buildProposalPricing({ items: [{ id: "s", category: "Package", label: "Package", cost: total }], markupPct: 0, travelers: TRAVELERS });

export const SAMPLE_OPTION_TRAVELERS = TRAVELERS;

export const SAMPLE_OPTIONS: CustomerOption[] = [
  buildCustomerOption({
    id: "budget",
    name: "Budget",
    position: 0,
    badge: "BEST_VALUE",
    status: "SENT",
    pricing: priced(116000),
    itinerary: BASE,
    overrides: {
      days: {
        ...days(0, 1, { hotel: "Boutique hotel (3★)", roomType: "Standard room" }),
        ...days(2, 4, { hotel: "Village guesthouse (3★)", roomType: "Standard room" }),
        ...days(5, 5, { hotel: "Boutique hotel (3★)", roomType: "Standard room" }),
      },
      inclusions: ["Daily breakfast", "Shared airport transfers", "Nusa Penida day trip"],
    },
  }),
  buildCustomerOption({
    id: "standard",
    name: "Standard",
    position: 1,
    badge: "RECOMMENDED",
    status: "SENT",
    pricing: priced(159000),
    itinerary: BASE,
    overrides: { highlights: ["Ocean view on the last night"] },
  }),
  buildCustomerOption({
    id: "premium",
    name: "Premium",
    position: 2,
    badge: null,
    status: "SENT",
    pricing: priced(224000),
    itinerary: BASE,
    overrides: {
      days: {
        ...days(0, 1, { hotel: "Beachfront villa resort (5★)", roomType: "Pool villa", mealPlan: "Breakfast + dinner (MAP)" }),
        ...days(2, 4, { hotel: "Jungle pool villa (5★)", roomType: "One-bedroom pool villa", mealPlan: "Breakfast + dinner (MAP)" }),
        ...days(5, 5, { hotel: "Clifftop villa resort (5★)", roomType: "Ocean pool villa", mealPlan: "Breakfast + dinner (MAP)" }),
      },
      inclusions: ["Daily breakfast", "Private airport transfers", "Nusa Penida day trip", "Couples' spa (90 min)", "Floating breakfast in Ubud"],
      highlights: ["Private pool at every stay", "Dinner included every night"],
    },
  }),
];
