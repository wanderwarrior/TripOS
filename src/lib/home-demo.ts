// Sample enquiries for the homepage's "try it" demo. Pre-written, so the demo
// costs no AI and works offline. Every traveller, hotel and amount here is
// fictional: hotels are generic descriptions, not real properties, and prices
// are illustrative. The demo labels them as sample data wherever they appear.
//
// Prices run through the app's own pricing (computePricing) and tax rules
// (proposalTaxes), so the demo can never show a sum tripOS wouldn't.

import type { ItineraryContent } from "@/lib/ai";
import { buildCustomerOption, type CustomerOption } from "@/lib/package-options";
import { proposalTaxes } from "@/lib/proposal-taxes";
import { buildProposalPricing, computePricing, type LineItemCategory, type ProposalPricing } from "@/types";

export type DemoCost = { category: LineItemCategory; label: string; cost: number };

export type DemoOption = {
  id: "budget" | "standard" | "premium";
  name: "Budget" | "Standard" | "Premium";
  badge: "BEST_VALUE" | "RECOMMENDED" | null;
  /** Supplier cost for this option (INR). */
  cost: number;
  /** One line on what changes, for the agent's view. */
  stay: string;
  highlights: string[];
  /** Day index → stay for this option; omitted days keep the Standard stay. */
  days?: Record<string, { hotel: string; roomType: string; mealPlan?: string }>;
  inclusions?: string[];
};

export type DemoTrip = {
  id: "kerala" | "dubai" | "goa" | "rajasthan";
  label: string;
  /** Short tag under the label, e.g. "2 adults, 1 child". */
  who: string;
  from: { name: string; time: string };
  message: string;
  /** What tripOS reads from the message. */
  brief: { label: string; value: string }[];
  recipient: string;
  trip: { destination: string; days: number; travelers: number; startDate: string | null; travelType: string };
  itinerary: ItineraryContent;
  costs: DemoCost[];
  markupPct: number;
  roundTo: number;
  overseas: boolean;
  options: DemoOption[];
};

/** The demo agency registers for GST at 5% on the package (tripOS's default scheme). */
export const DEMO_TAX = { gstin: "sample", scheme: "GST_5_NO_ITC" as const };

export const DEMO_TRIPS: DemoTrip[] = [
  {
    id: "kerala",
    label: "Kerala family holiday",
    who: "2 adults, 1 child",
    from: { name: "Ankit Verma", time: "10:42 am" },
    message: "Bhaiya Kerala ka package chahiye. 2 adults, 1 child, 5 days. Budget 60k.",
    brief: [
      { label: "Destination", value: "Kerala" },
      { label: "Duration", value: "5 days, 4 nights" },
      { label: "Travellers", value: "2 adults, 1 child" },
      { label: "Budget", value: "₹60,000" },
      { label: "Dates", value: "Flexible" },
      { label: "Style", value: "Family" },
    ],
    recipient: "Ankit Verma",
    trip: { destination: "Kerala", days: 5, travelers: 3, startDate: null, travelType: "Family" },
    itinerary: {
      coverImageUrl: "/destinations/kerala.jpg",
      summary:
        "Tea hills in Munnar, spice gardens in Thekkady and a night on a private houseboat in Alleppey, with one car and driver for the whole trip.",
      days: [
        {
          title: "Arrive in Kochi, drive to Munnar",
          city: "Munnar",
          summary: "Your driver meets you at Kochi airport or station. Climb into the hills with a stop at the Cheeyappara waterfalls, then check in and rest.",
          activities: ["Cheeyappara waterfalls stop", "Evening at leisure"],
          hotel: "Hill-view resort (4★)",
          roomType: "Family room",
          mealPlan: "Breakfast (CP)",
        },
        {
          title: "Munnar tea country",
          city: "Munnar",
          summary: "A full day in the tea gardens: the Tea Museum, Mattupetty Dam and Echo Point, with time for a short plantation walk.",
          activities: ["Tea Museum", "Mattupetty Dam and Echo Point", "Tea plantation walk"],
          hotel: "Hill-view resort (4★)",
          roomType: "Family room",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Spice gardens of Thekkady",
          city: "Thekkady",
          summary: "Drive through cardamom hills to Thekkady. A guided spice plantation walk in the afternoon and a Kathakali show in the evening.",
          activities: ["Spice plantation walk", "Kathakali show"],
          hotel: "Plantation resort (4★)",
          roomType: "Garden cottage",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Houseboat on the backwaters",
          city: "Alleppey",
          summary: "Drive to Alleppey and board your private houseboat at noon. Cruise the backwaters with lunch, evening tea and dinner on board.",
          activities: ["Backwater cruise", "Village canals by houseboat"],
          hotel: "Private houseboat",
          roomType: "1 bedroom, AC",
          mealPlan: "All meals (AP)",
          meals: { breakfast: true, lunch: true, dinner: true },
        },
        {
          title: "Fort Kochi and home",
          city: "Kochi",
          summary: "Breakfast on board, then a short stop at the Chinese fishing nets in Fort Kochi before your drop at the airport or station.",
          activities: ["Chinese fishing nets, Fort Kochi"],
          meals: { breakfast: true },
        },
      ],
      inclusions: [
        "4 nights: 2 in Munnar, 1 in Thekkady, 1 on a private houseboat",
        "Daily breakfast, and all meals on the houseboat",
        "Private AC car with driver for all 5 days",
        "Kathakali show tickets",
      ],
      exclusions: ["Flights or trains to Kochi", "Entry tickets not listed", "Personal expenses"],
    },
    costs: [
      { category: "Hotel", label: "Munnar 2 nights + Thekkady 1 night, room with extra bed", cost: 21400 },
      { category: "Hotel", label: "Private houseboat, 1 night, all meals", cost: 9800 },
      { category: "Transport", label: "Private AC car with driver, 5 days", cost: 12800 },
      { category: "Activities", label: "Kathakali show, Tea Museum, spice walk", cost: 2725 },
    ],
    markupPct: 18,
    roundTo: 500,
    overseas: false,
    options: [
      {
        id: "budget",
        name: "Budget",
        badge: "BEST_VALUE",
        cost: 36500,
        stay: "Homestays and a shared-deck houseboat",
        highlights: ["Homestays with home-cooked breakfast"],
        days: {
          "0": { hotel: "Hill-side homestay (3★)", roomType: "Standard room" },
          "1": { hotel: "Hill-side homestay (3★)", roomType: "Standard room" },
          "2": { hotel: "Plantation homestay (3★)", roomType: "Standard room" },
          "3": { hotel: "Houseboat, shared deck", roomType: "1 bedroom, AC", mealPlan: "All meals (AP)" },
        },
      },
      {
        id: "standard",
        name: "Standard",
        badge: "RECOMMENDED",
        cost: 46725,
        stay: "4★ resorts and a private houseboat",
        highlights: ["Private houseboat night"],
      },
      {
        id: "premium",
        name: "Premium",
        badge: null,
        cost: 66400,
        stay: "5★ stays, a pool villa and an upper-deck houseboat",
        highlights: ["Pool villa in Thekkady", "Upper-deck houseboat"],
        days: {
          "0": { hotel: "Tea-estate resort (5★)", roomType: "Valley-view suite" },
          "1": { hotel: "Tea-estate resort (5★)", roomType: "Valley-view suite" },
          "2": { hotel: "Jungle resort (5★)", roomType: "Pool villa" },
          "3": { hotel: "Premium houseboat", roomType: "Upper deck, AC", mealPlan: "All meals (AP)" },
        },
      },
    ],
  },
  {
    id: "dubai",
    label: "Dubai honeymoon",
    who: "Couple, with flights",
    from: { name: "Sneha Kulkarni", time: "9:15 pm" },
    message: "Hi! Honeymoon in Dubai, 5 nights in Feb. Want desert safari and Burj Khalifa. Budget around 1.5L for both, with flights from Mumbai 🙏",
    brief: [
      { label: "Destination", value: "Dubai" },
      { label: "Duration", value: "6 days, 5 nights" },
      { label: "Travellers", value: "2 adults" },
      { label: "Budget", value: "₹1,50,000 with flights" },
      { label: "When", value: "February, from Mumbai" },
      { label: "Style", value: "Honeymoon" },
    ],
    recipient: "Sneha & Arjun",
    trip: { destination: "Dubai", days: 6, travelers: 2, startDate: "2027-02-10T00:00:00.000Z", travelType: "Honeymoon" },
    itinerary: {
      coverImageUrl: "/destinations/dubai.jpg",
      summary:
        "Five nights by Dubai Marina: Burj Khalifa at dusk, dinner in the desert, a day in Abu Dhabi and a slow beach day on the Palm.",
      days: [
        {
          title: "Arrive in Dubai",
          city: "Dubai",
          summary: "Fly in from Mumbai. A private transfer takes you to the Marina, and the evening ends on a dhow dinner cruise.",
          activities: ["Private airport transfer", "Dhow dinner cruise, Dubai Marina"],
          hotel: "Marina-view hotel (4★)",
          roomType: "Deluxe king room",
          mealPlan: "Breakfast (CP)",
          meals: { dinner: true },
        },
        {
          title: "Old Dubai and Burj Khalifa",
          city: "Dubai",
          summary: "Al Fahidi's lanes, an abra across the Creek and the gold and spice souks. At sunset, go up the Burj Khalifa, then watch the fountain show.",
          activities: ["Abra ride across Dubai Creek", "At the Top, Burj Khalifa (levels 124 and 125)", "Dubai Fountain show"],
          hotel: "Marina-view hotel (4★)",
          roomType: "Deluxe king room",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Dinner in the desert",
          city: "Dubai",
          summary: "A free morning, then a 4x4 dune drive, a short camel ride, sunset over the dunes and a barbecue dinner at a desert camp.",
          activities: ["4x4 dune drive", "Camel ride", "Barbecue dinner with live shows"],
          hotel: "Marina-view hotel (4★)",
          roomType: "Deluxe king room",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true, dinner: true },
        },
        {
          title: "A day in Abu Dhabi",
          city: "Abu Dhabi",
          summary: "A private car to the Sheikh Zayed Grand Mosque and the Corniche, back in Dubai by evening.",
          activities: ["Sheikh Zayed Grand Mosque", "Abu Dhabi Corniche"],
          hotel: "Marina-view hotel (4★)",
          roomType: "Deluxe king room",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Beach day on the Palm",
          city: "Dubai",
          summary: "A slow day: the monorail along Palm Jumeirah, the beach at JBR and dinner of your choice.",
          activities: ["Palm Jumeirah monorail", "Evening at JBR beach"],
          hotel: "Marina-view hotel (4★)",
          roomType: "Deluxe king room",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Fly home",
          city: "Dubai",
          summary: "Breakfast, check-out and a private transfer to the airport for your flight to Mumbai.",
          activities: ["Private airport transfer"],
          meals: { breakfast: true },
        },
      ],
      inclusions: [
        "Return economy flights, Mumbai to Dubai",
        "5 nights at a 4★ Marina hotel with breakfast",
        "UAE tourist visa for 2",
        "Desert safari with barbecue dinner",
        "At the Top, Burj Khalifa, and a dhow dinner cruise",
        "Private transfers and the Abu Dhabi day trip",
      ],
      exclusions: ["Tourism Dirham fee, paid at the hotel", "Lunches", "Travel insurance"],
    },
    costs: [
      { category: "Flights", label: "Mumbai to Dubai and back, economy, 2 adults", cost: 38500 },
      { category: "Hotel", label: "4★ Marina hotel, 5 nights, breakfast", cost: 52000 },
      { category: "Other", label: "UAE tourist visa x 2", cost: 15000 },
      { category: "Transport", label: "Private transfers + Abu Dhabi day trip", cost: 9800 },
      { category: "Activities", label: "Desert safari, Burj Khalifa, dhow cruise", cost: 14600 },
    ],
    markupPct: 10,
    roundTo: 1000,
    overseas: true,
    options: [
      {
        id: "budget",
        name: "Budget",
        badge: "BEST_VALUE",
        cost: 108600,
        stay: "3★ hotel in Bur Dubai, shared transfers",
        highlights: ["Shared desert safari"],
        days: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [String(i), { hotel: "City hotel, Bur Dubai (3★)", roomType: "Standard room" }])),
      },
      {
        id: "standard",
        name: "Standard",
        badge: "RECOMMENDED",
        cost: 129900,
        stay: "4★ Marina hotel, private transfers",
        highlights: ["Marina view", "Dhow dinner cruise"],
      },
      {
        id: "premium",
        name: "Premium",
        badge: null,
        cost: 182400,
        stay: "5★ beach resort on the Palm, private safari",
        highlights: ["Beach resort on the Palm", "Private desert safari"],
        days: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [String(i), { hotel: "Palm Jumeirah beach resort (5★)", roomType: "Sea-view room", mealPlan: "Breakfast + dinner (MAP)" }])),
      },
    ],
  },
  {
    id: "goa",
    label: "Goa friends trip",
    who: "4 friends",
    from: { name: "Rohit Nair", time: "6:08 pm" },
    message: "Hey! 4 of us (college friends) want Goa for 3 nights end of Jan. North Goa, near the beach. Under 12k per head if possible?",
    brief: [
      { label: "Destination", value: "North Goa" },
      { label: "Duration", value: "4 days, 3 nights" },
      { label: "Travellers", value: "4 adults, 2 rooms" },
      { label: "Budget", value: "₹12,000 per person" },
      { label: "When", value: "End of January" },
      { label: "Style", value: "Friends, near the beach" },
    ],
    recipient: "Rohit & friends",
    trip: { destination: "Goa", days: 4, travelers: 4, startDate: "2027-01-28T00:00:00.000Z", travelType: "Friends" },
    itinerary: {
      coverImageUrl: "/destinations/goa.jpg",
      summary: "Three nights a short walk from the sea in Calangute: forts and beaches of North Goa, water sports and a sunset cruise.",
      days: [
        {
          title: "Arrive in Goa",
          city: "Calangute",
          summary: "Pickup from the airport or station. Check in near Calangute beach and spend the evening at Baga.",
          activities: ["Airport or station pickup", "Evening at Baga beach"],
          hotel: "Beach-side resort (3★)",
          roomType: "2 deluxe rooms",
          mealPlan: "Breakfast (CP)",
        },
        {
          title: "Forts and beaches of North Goa",
          city: "Calangute",
          summary: "A private car for the day: Fort Aguada and its lighthouse, Anjuna and Vagator beaches, and sunset at Chapora Fort.",
          activities: ["Fort Aguada", "Anjuna and Vagator beaches", "Sunset at Chapora Fort"],
          hotel: "Beach-side resort (3★)",
          roomType: "2 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Water sports and a sunset cruise",
          city: "Calangute",
          summary: "Parasailing, a jet ski ride and a banana boat in the morning. In the evening, a sunset cruise on the Mandovi river in Panaji.",
          activities: ["Water sports combo", "Mandovi sunset cruise"],
          hotel: "Beach-side resort (3★)",
          roomType: "2 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Old Goa and home",
          city: "Panaji",
          summary: "Check out after breakfast, see the churches of Old Goa on the way, then your drop at the airport or station.",
          activities: ["Basilica of Bom Jesus", "Drop at airport or station"],
          meals: { breakfast: true },
        },
      ],
      inclusions: [
        "3 nights near Calangute beach, 2 rooms, breakfast",
        "Pickup and drop",
        "Full day of North Goa by private car",
        "Water sports combo and the Mandovi sunset cruise",
      ],
      exclusions: ["Lunch and dinner", "Entry tickets", "Scooter hire"],
    },
    costs: [
      { category: "Hotel", label: "Beach-side resort, 2 rooms x 3 nights, breakfast", cost: 21600 },
      { category: "Transport", label: "Pickup, drop and a day of North Goa by car", cost: 6800 },
      { category: "Activities", label: "Water sports x 4, sunset cruise x 4", cost: 9200 },
    ],
    markupPct: 15,
    roundTo: 500,
    overseas: false,
    options: [
      {
        id: "budget",
        name: "Budget",
        badge: "BEST_VALUE",
        cost: 29800,
        stay: "Guesthouse in Candolim, shared cab",
        highlights: ["Walk to Candolim beach"],
        days: Object.fromEntries([0, 1, 2].map((i) => [String(i), { hotel: "Guesthouse near Candolim beach (2★)", roomType: "2 standard rooms" }])),
      },
      {
        id: "standard",
        name: "Standard",
        badge: "RECOMMENDED",
        cost: 37600,
        stay: "3★ beach-side resort, private car",
        highlights: ["Short walk to the beach"],
      },
      {
        id: "premium",
        name: "Premium",
        badge: null,
        cost: 52800,
        stay: "4★ resort with a pool in Vagator, private SUV",
        highlights: ["Pool resort in Vagator", "Private SUV all trip"],
        days: Object.fromEntries([0, 1, 2].map((i) => [String(i), { hotel: "Resort with pool, Vagator (4★)", roomType: "2 pool-view rooms" }])),
      },
    ],
  },
  {
    id: "rajasthan",
    label: "Rajasthan group tour",
    who: "Group of 12",
    from: { name: "Mahesh Agarwal", time: "11:20 am" },
    message: "Namaste ji. We are 12 people (family). Need Jaipur, Jodhpur, Udaipur, 7 days in Feb. Tempo Traveller and 4-star hotels please. Pure veg food.",
    brief: [
      { label: "Route", value: "Jaipur, Jodhpur, Udaipur" },
      { label: "Duration", value: "7 days, 6 nights" },
      { label: "Travellers", value: "12 people, 6 rooms" },
      { label: "Transport", value: "Tempo Traveller" },
      { label: "Hotels", value: "4★" },
      { label: "Food", value: "Pure veg" },
    ],
    recipient: "Agarwal family",
    trip: { destination: "Rajasthan", days: 7, travelers: 12, startDate: "2027-02-12T00:00:00.000Z", travelType: "Family" },
    itinerary: {
      coverImageUrl: "/destinations/rajasthan.jpg",
      summary: "Three royal cities in one week: the Pink City, the Blue City and the City of Lakes, by Tempo Traveller with local guides.",
      days: [
        {
          title: "Arrive in Jaipur",
          city: "Jaipur",
          summary: "Pickup by Tempo Traveller. In the evening, a pure-veg Rajasthani dinner with folk dance at Chokhi Dhani.",
          activities: ["Chokhi Dhani dinner and folk dance"],
          hotel: "Heritage hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { dinner: true },
        },
        {
          title: "The Pink City",
          city: "Jaipur",
          summary: "Amber Fort with a jeep ride up, a photo stop at Jal Mahal, then City Palace, Jantar Mantar and Hawa Mahal with a local guide.",
          activities: ["Amber Fort", "City Palace and Jantar Mantar", "Hawa Mahal"],
          hotel: "Heritage hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Drive to Jodhpur",
          city: "Jodhpur",
          summary: "About six hours by road with a lunch stop. Evening free near the Clock Tower market.",
          activities: ["Clock Tower market"],
          hotel: "Haveli hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "The Blue City",
          city: "Jodhpur",
          summary: "Mehrangarh Fort with a guide, Jaswant Thada, and a walk through the blue lanes of the old city.",
          activities: ["Mehrangarh Fort", "Jaswant Thada", "Old city walk"],
          hotel: "Haveli hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "To Udaipur via Ranakpur",
          city: "Udaipur",
          summary: "Stop at the marble Jain temple at Ranakpur on the way, and reach Udaipur by evening.",
          activities: ["Ranakpur Jain temple"],
          hotel: "Lake-view hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "City of Lakes",
          city: "Udaipur",
          summary: "City Palace, Saheliyon ki Bari and Jagdish Temple, then a sunset boat ride on Lake Pichola.",
          activities: ["City Palace", "Saheliyon ki Bari", "Sunset boat on Lake Pichola"],
          hotel: "Lake-view hotel (4★)",
          roomType: "6 deluxe rooms",
          mealPlan: "Breakfast (CP)",
          meals: { breakfast: true },
        },
        {
          title: "Departure",
          city: "Udaipur",
          summary: "Breakfast and a drop at Udaipur airport or station.",
          activities: ["Airport or station drop"],
          meals: { breakfast: true },
        },
      ],
      inclusions: [
        "6 nights in 4★ heritage hotels, 6 rooms, breakfast",
        "Pure-veg meals as listed",
        "12-seater Tempo Traveller with driver for 7 days",
        "Local guides in Jaipur, Jodhpur and Udaipur",
        "Chokhi Dhani dinner and the Lake Pichola boat ride",
      ],
      exclusions: ["Monument entry tickets", "Lunches", "Camera fees"],
    },
    costs: [
      { category: "Hotel", label: "4★ heritage hotels, 6 rooms x 6 nights, breakfast", cost: 234000 },
      { category: "Transport", label: "12-seater Tempo Traveller, 7 days, with driver", cost: 63000 },
      { category: "Activities", label: "Chokhi Dhani dinner, Amber jeep, Pichola boat", cost: 38400 },
      { category: "Activities", label: "Local guides in 3 cities", cost: 9000 },
    ],
    markupPct: 12,
    roundTo: 1000,
    overseas: false,
    options: [
      {
        id: "budget",
        name: "Budget",
        badge: "BEST_VALUE",
        cost: 262800,
        stay: "3★ city hotels",
        highlights: ["Central 3★ hotels"],
        days: Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [String(i), { hotel: "City hotel (3★)", roomType: "6 standard rooms" }])),
      },
      {
        id: "standard",
        name: "Standard",
        badge: "RECOMMENDED",
        cost: 344400,
        stay: "4★ heritage hotels",
        highlights: ["Heritage hotels in every city"],
      },
      {
        id: "premium",
        name: "Premium",
        badge: null,
        cost: 512600,
        stay: "5★ palace hotels and a private boat",
        highlights: ["Palace hotels", "Private sunset boat"],
        days: Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [String(i), { hotel: "Palace hotel (5★)", roomType: "6 palace rooms" }])),
      },
    ],
  },
];

/** Selling price, profit and the client's taxes for a cost, the app's way. */
export function demoPrice(cost: number, markupPct: number, roundTo: number, overseas: boolean, discountPct = 0) {
  const items = [{ id: "all", category: "Package" as const, label: "Package", cost }];
  const p = computePricing({ items, markupPct, discountPct, roundTo });
  const taxes = proposalTaxes(p.sellingPrice, { ...DEMO_TAX, overseas, packageLike: true });
  return { ...p, taxes };
}

/** Customer-facing pricing for the trip's own cost lines (categories, per person, taxes). */
export function demoProposalPricing(t: DemoTrip, markupPct = t.markupPct): ProposalPricing {
  const items = t.costs.map((c, i) => ({ id: `c${i}`, category: c.category, label: c.label, cost: c.cost }));
  const pricing = buildProposalPricing({ items, markupPct, roundTo: t.roundTo, travelers: t.trip.travelers });
  return { ...pricing, taxes: proposalTaxes(pricing.total, { ...DEMO_TAX, overseas: t.overseas, packageLike: true }) };
}

/** Budget / Standard / Premium as the customer sees them, through the real option builder. */
export function demoCustomerOptions(t: DemoTrip): CustomerOption[] {
  return t.options.map((o, position) => {
    const total = demoPrice(o.cost, t.markupPct, t.roundTo, t.overseas).sellingPrice;
    const pricing = buildProposalPricing({
      items: [{ id: o.id, category: "Package", label: "Package", cost: total }],
      markupPct: 0,
      travelers: t.trip.travelers,
    });
    return buildCustomerOption({
      id: o.id,
      name: o.name,
      position,
      badge: o.badge,
      status: "SENT",
      pricing: { ...pricing, taxes: proposalTaxes(total, { ...DEMO_TAX, overseas: t.overseas, packageLike: true }) },
      itinerary: t.itinerary,
      overrides: { days: o.days ?? {}, highlights: o.highlights, inclusions: o.inclusions },
    });
  });
}
