// Use-case pages (/for/<slug>): how a particular kind of agency uses tripOS,
// step by step, with the features that matter to them. Only features that
// exist today. Examples are fictional.

export type UseCase = {
  slug: string;
  title: string;
  description: string;
  who: string;
  headline: string;
  problem: string;
  steps: { title: string; body: string }[];
  features: string[];
  example: { label: string; lines: string[] };
};

export const USE_CASES: UseCase[] = [
  {
    slug: "honeymoon-specialists",
    title: "tripOS for honeymoon specialists",
    description: "How honeymoon travel agents send polished, comparable proposals from a WhatsApp enquiry: hotel options, a design couples share, and online acceptance.",
    who: "Honeymoon specialists",
    headline: "Proposals couples forward to each other, and say yes to.",
    problem:
      "Couples compare three or four agents, usually on a phone, often forwarding your PDF to each other. The agent whose proposal looks considered and is easy to compare tends to get the reply.",
    steps: [
      { title: "Paste the enquiry", body: "\"Honeymoon, Maldives or Bali, 6 nights, Feb, ₹2L budget\" becomes a draft day-by-day plan you edit." },
      { title: "Offer hotel levels side by side", body: "A 4★ resort, a pool villa and an overwater villa as options on one link, each with its own price per couple." },
      { title: "Pick a design that fits the trip", body: "Eight designs with your logo; the web link reads well on a phone and the PDF prints cleanly." },
      { title: "They accept online", body: "The couple presses Accept on the option they want; you see it on the trip and move to booking and invoicing." },
    ],
    features: ["AI itinerary from an enquiry", "Up to 4 package options on one link", "8 proposal designs, web and PDF", "Online acceptance", "GST invoices and payment collection"],
    example: { label: "Sample enquiry (fictional)", lines: ["Couple · Bali · 6 nights · March", "Ubud villa 3N + Seminyak 3N", "Options: Standard ₹1.1L · Premium ₹1.6L per couple"] },
  },
  {
    slug: "dmc-package-resellers",
    title: "tripOS for agents who resell DMC packages",
    description: "Turn DMC and supplier quotes (PDF, scan or text) into your own branded proposal, with supplier details and net rates kept private.",
    who: "Agents reselling DMC packages",
    headline: "Resell supplier packages under your own brand, without retyping them.",
    problem:
      "Most international packages start as a DMC's PDF. Retyping it into your own format takes time, and forwarding it as-is shows the client who your supplier is.",
    steps: [
      { title: "Upload the supplier's quote", body: "PDF, scan, photo or pasted text. Days, hotels, meal plans, inclusions and prices go into a draft." },
      { title: "Check what was read", body: "Anything unclear is flagged: a missing price, travel dates or traveller count blocks the proposal until you fill it in." },
      { title: "Add your markup", body: "A percentage, a fixed amount or both, on each option. Your client sees your selling price only." },
      { title: "Send it as your agency", body: "Your logo and design; the supplier's name, contacts and net rates never appear on the link or PDF." },
    ],
    features: ["Supplier PDF and scan import", "Multi-option quotes kept as options", "Private supplier costs and margins", "Branded link and PDF", "Starter 30 / Pro 200 AI reads a month"],
    example: { label: "Sample supplier quote (fictional)", lines: ["Island Trails DMC · Bali · 6N", "Option A 4★ · Option B 5★", "Your proposal: Wanderlight Holidays, your price"] },
  },
  {
    slug: "group-tour-operators",
    title: "tripOS for group and family tour operators",
    description: "Quote, book and invoice group and family trips: traveller details, per-person pricing, GST invoices, vouchers and payment collection in one place.",
    who: "Group and family tour operators",
    headline: "From the group's first enquiry to the last GST invoice, in one place.",
    problem:
      "Group trips mean more travellers, more documents and more payments to chase. Spreadsheets and chat threads make it easy to miss a passport or an instalment.",
    steps: [
      { title: "Draft the trip", body: "Destination, nights and traveller count from the enquiry; edit the plan day by day." },
      { title: "Price it per person", body: "Costs, markup and the selling price for the group, with GST worked out." },
      { title: "Keep traveller details together", body: "Traveller profiles and passport details on the booking, visible to your team only." },
      { title: "Invoice and collect", body: "GST invoices, payment links and vouchers from the same booking." },
    ],
    features: ["Traveller profiles and passports", "Quotes, bookings and GST invoices", "Online payment collection", "Vouchers and operations", "Team seats: 3 on Starter, 15 on Pro"],
    example: { label: "Sample booking (fictional)", lines: ["Kashmir · 6N · 4 adults, 2 children", "Houseboat 1N · Gulmarg · Pahalgam", "Invoice with GST · 2 payments collected"] },
  },
];

export function findUseCase(slug: string) {
  return USE_CASES.find((u) => u.slug === slug) ?? null;
}
