// A sample proposal for showcasing templates where no real trip exists: the
// marketing site and Settings → Proposal. Clearly labelled as a sample
// wherever it appears. Prices are illustrative.
//
// Photos (public/samples/bali) are from Pexels, free for commercial use under
// https://www.pexels.com/license/ : cover 2166559 (Ulun Danu Beratan), days
// 36184005, 12451274, 34791614, 35428411, 16582229, 3417754, 41015856
// (pexels.com/photo/<id>). Cropped and compressed for the web.

import type { ItineraryContent } from "@/lib/ai";
import type { ProposalPricing } from "@/types";

export const SAMPLE_TRIP = {
  destination: "Bali",
  days: 7,
  travelers: 2,
  startDate: "2027-02-14T00:00:00.000Z",
  travelType: "Honeymoon",
};

export const SAMPLE_RECIPIENT = "Ananya & Rohan";

export const SAMPLE_AGENCY = {
  name: "Your Agency",
  logoUrl: null,
  logoLight: null,
  logoDark: null,
  phone: "+91 98765 43210",
  email: "hello@youragency.in",
  website: "youragency.in",
  terms:
    "50% advance to confirm, balance 21 days before travel. Prices are per the quote date and subject to availability.",
  gstin: null,
  registeredAddress: "",
};

export const SAMPLE_ITINERARY: ItineraryContent = {
  coverImageUrl: "/samples/bali/cover.jpg",
  summary:
    "Seven slow days from the surf breaks of Seminyak to the rice terraces of Ubud and the cliffs of Uluwatu, with private transfers throughout.",
  days: [
    {
      title: "Arrival in Seminyak",
      city: "Seminyak",
      imageUrl: "/samples/bali/day1-seminyak.jpg",
      summary:
        "A private driver meets you at Denpasar airport. Check in, then walk to the beach for your first sunset with a cocktail at a beach club.",
      activities: ["Private airport transfer", "Sunset at Double Six Beach"],
      hotel: "The Legian Seminyak",
      roomType: "Ocean Suite",
      meals: { dinner: true },
    },
    {
      title: "Seminyak at leisure",
      city: "Seminyak",
      imageUrl: "/samples/bali/day2-spa.jpg",
      summary:
        "A slow morning by the pool, a couples' spa ritual in the afternoon and a chef's table dinner in town.",
      activities: ["Balinese couples' spa (90 min)", "Chef's table dinner"],
      hotel: "The Legian Seminyak",
      roomType: "Ocean Suite",
      meals: { breakfast: true, dinner: true },
    },
    {
      title: "Into the hills: Ubud",
      city: "Ubud",
      imageUrl: "/samples/bali/day3-tanah-lot.jpg",
      summary:
        "Drive inland via Tanah Lot temple. Arrive at a jungle villa with a private plunge pool above the Ayung river.",
      activities: ["Tanah Lot temple", "Private pool villa check-in"],
      hotel: "Komaneka at Bisma",
      roomType: "Pool Villa",
      meals: { breakfast: true },
      transferNote: "Private car, about 2 hours with the temple stop.",
    },
    {
      title: "Rice terraces and waterfalls",
      city: "Ubud",
      imageUrl: "/samples/bali/day4-rice-terraces.jpg",
      summary:
        "Sunrise at the Tegallalang terraces before the crowds, a swing over the valley, then Tibumana waterfall and a cooking class.",
      activities: ["Tegallalang rice terraces at sunrise", "Tibumana waterfall", "Balinese cooking class"],
      hotel: "Komaneka at Bisma",
      roomType: "Pool Villa",
      meals: { breakfast: true, lunch: true },
    },
    {
      title: "Nusa Penida day trip",
      city: "Nusa Penida",
      imageUrl: "/samples/bali/day5-nusa-penida.jpg",
      summary:
        "Fast boat to Nusa Penida for Kelingking cliff, snorkelling with manta rays and a picnic lunch on Crystal Bay.",
      activities: ["Kelingking cliff viewpoint", "Manta ray snorkelling", "Crystal Bay picnic"],
      hotel: "Komaneka at Bisma",
      roomType: "Pool Villa",
      meals: { breakfast: true, lunch: true },
    },
    {
      title: "Cliffs of Uluwatu",
      city: "Uluwatu",
      imageUrl: "/samples/bali/day6-uluwatu.jpg",
      summary:
        "Move to the Bukit peninsula. Watch the Kecak fire dance at Uluwatu temple as the sun drops into the ocean.",
      activities: ["Uluwatu temple and Kecak dance", "Seafood dinner at Jimbaran Bay"],
      hotel: "Six Senses Uluwatu",
      roomType: "Cliff Pool Villa",
      meals: { breakfast: true, dinner: true },
    },
    {
      title: "Departure",
      city: "Uluwatu",
      imageUrl: "/samples/bali/day7-departure.jpg",
      summary: "A last swim, a late check-out and a private transfer to the airport for your flight home.",
      activities: ["Late check-out", "Private airport transfer"],
      meals: { breakfast: true },
    },
  ],
  inclusions: [
    "6 nights in handpicked hotels",
    "Daily breakfast and 4 dinners",
    "All private transfers",
    "Nusa Penida boat and snorkelling",
  ],
  exclusions: ["International flights", "Visa on arrival", "Personal expenses"],
};

export const SAMPLE_PRICING: ProposalPricing = {
  categories: [
    { category: "Hotel", label: "Accommodation", amount: 218000 },
    { category: "Transport", label: "Transfers & transport", amount: 26000 },
    { category: "Activities", label: "Experiences & activities", amount: 42000 },
  ],
  total: 286000,
  perPerson: 143000,
  travelers: 2,
};
