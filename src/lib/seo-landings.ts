import { standardStarterPrice } from "@/lib/plans";
// Keyword-targeted SEO landing pages. Pure data (no server imports) so it can
// be read by the renderer, the sitemap, AND the edge auth allowlist. Each entry
// becomes a top-level route /<slug>, optimised for one Tier-2 search term.
//
// Section/intro/FAQ text supports inline **bold** and [label](/internal-link).

import type { Metadata } from "next";
import { siteUrl, SITE_NAME } from "@/lib/structured-data";

export type SeoSection = { h2: string; body: string; bullets?: string[] };
export type SeoFaq = { q: string; a: string };

export type SeoLandingContent = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  eyebrow: string;
  h1: string;
  intro: string;
  sections: SeoSection[];
  faqs: SeoFaq[];
  related: { label: string; href: string }[];
  /** A labelled sample of the feature, shown under the hero. */
  showcase?: "supplier-import" | "package-options";
  /** Where sign-up from this page opens (see signupLanding), instead of /welcome. */
  signupNext?: string;
};

const RELATED_COMMON = [
  { label: "Pricing", href: "/pricing" },
  { label: "Guides for travel agencies", href: "/blog" },
  { label: "Start your free trial", href: "/signup" },
];

export const SEO_LANDINGS: SeoLandingContent[] = [
  {
    slug: "travel-agency-software-india",
    metaTitle: "Travel Agency Software in India | tripOS",
    metaDescription:
      "tripOS is all-in-one travel agency software built for India — AI itineraries, branded proposals, GST invoicing, WhatsApp and online payments. 7-day free trial.",
    keywords: [
      "travel agency software india",
      "travel agency software",
      "software for travel agents",
      "tour operator software india",
    ],
    eyebrow: "Travel agency software",
    h1: "Travel agency software, built for India",
    intro:
      "tripOS is all-in-one **travel agency software** made for how Indian agencies actually sell — turn an enquiry into an AI itinerary, a branded proposal, a paid booking and a GST invoice, without leaving WhatsApp.",
    sections: [
      {
        h2: "Everything your agency runs on, in one platform",
        body: "Stop stitching together Word, Canva, spreadsheets and a separate accountant. tripOS replaces the scattered mess with one workflow:",
        bullets: [
          "**AI itinerary builder** — a detailed day-by-day plan in seconds.",
          "**White-labelled proposals** — your logo and brand; your cost and margin stay private.",
          "**Quotes, bookings & GST invoices** — versioned quotes that convert to bookings and compliant tax invoices.",
          "**WhatsApp** — share proposals, invoices and payment links in one tap, where clients reply.",
          "**Online payments** — collect deposits and balances via Indian gateways.",
          "**CRM & operations** — leads, customers, vendors and the full trip lifecycle.",
        ],
      },
      {
        h2: "Why India-first matters",
        body: "Most travel software is built for the US or Europe and bolts on the rest. tripOS treats the things Indian agencies need as first-class: **GST-compliant invoicing** with correct CGST/SGST vs IGST, **INR pricing**, **Indian payment gateways**, and **WhatsApp-first** communication — not email-only. See [GST invoicing for travel agents](/gst-invoicing-for-travel-agents).",
      },
      {
        h2: "Who it's for",
        body: "Solo agents and small teams doing honeymoon, family, group, pilgrimage and international FIT packages — through to growing agencies and DMCs that quote at volume. If you build custom trips and quote clients, tripOS fits.",
      },
      {
        h2: "Switch from spreadsheets in an afternoon",
        body: "No onboarding project, no implementation fee. Add your agency details and logo, generate your first AI itinerary, and send a branded proposal the same day.",
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software in India?",
        a: `The right tool combines AI itineraries, branded proposals, GST-compliant invoicing, WhatsApp and online payments in one place, priced for Indian margins. tripOS is built specifically for this, starting at ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "Is tripOS GST-compliant?",
        a: "Yes — tripOS issues GST-compliant tax invoices with the correct CGST/SGST vs IGST split based on place of supply, and sequential numbering per agency.",
      },
      {
        q: "Do I pay anything to try tripOS?",
        a: "Not to start. Your first proposal is free to build and send to your client. For more trips, start a 7-day free trial by approving autopay on Razorpay: nothing is charged for the plan for 7 days (Razorpay takes ₹5 to check your payment method and refunds it automatically), and if you cancel before then you pay nothing.",
      },
      {
        q: "Can my whole team use it?",
        a: "Yes — invite agents with roles (Owner, Staff, Viewer), assign leads, and track performance per agent.",
      },
    ],
    related: [
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-crm",
    metaTitle: "Travel Agency CRM | tripOS",
    metaDescription:
      "A travel CRM built for travel agents — capture leads, track your pipeline, follow up on WhatsApp and convert more bookings. Made for India. 7-day free trial.",
    keywords: [
      "travel agency crm",
      "travel crm",
      "crm for travel agents",
      "travel agent crm india",
    ],
    eyebrow: "Travel CRM",
    h1: "A travel CRM built for how agencies actually sell",
    intro:
      "tripOS is a **travel agency CRM** that does more than store contacts — it captures every enquiry, tracks your pipeline to ₹, and turns leads into booked, paying customers, with WhatsApp at the centre.",
    sections: [
      {
        h2: "Capture every lead — from anywhere",
        body: "Instagram, WhatsApp, referrals, your website — log every enquiry in one place with the trip details, so nothing slips through notebooks, chats or memory.",
      },
      {
        h2: "A pipeline you can actually see",
        body: "Move leads from new → quoted → won on a kanban or list, assign them to agents, and see exactly what's stuck and what's closing this month.",
      },
      {
        h2: "Follow up where clients reply: WhatsApp",
        body: "Share proposals, invoices and payment links on WhatsApp in one tap from your own number, see when a proposal is opened, and set follow-up reminders so no lead goes cold.",
      },
      {
        h2: "More than a generic CRM",
        body: "Unlike a blank CRM you'd configure for weeks, tripOS is built for travel — AI itineraries, branded proposals, GST invoices, vendors and vouchers are built in. It's [travel agency software](/travel-agency-software-india) and a CRM in one.",
        bullets: [
          "Customer profiles with traveller details and trip history",
          "Per-agent and per-source performance reporting",
          "Customers only ever see customer-safe proposals — your margins stay private",
        ],
      },
    ],
    faqs: [
      {
        q: "What is a travel CRM?",
        a: "A travel CRM helps agencies capture enquiries, manage their sales pipeline, follow up with clients and track bookings and revenue. tripOS is a travel CRM purpose-built for travel agents, with AI itineraries, proposals, GST invoicing and WhatsApp included.",
      },
      {
        q: "Which CRM is best for travel agents in India?",
        a: `Travel agents need a CRM that understands trips, GST and WhatsApp — not a generic sales CRM. tripOS is built for Indian travel agencies and starts at ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "Can I track which agent or source brings the best bookings?",
        a: "Yes — tripOS reports on conversion, margins and performance by agent and by lead source.",
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "gst-invoicing-for-travel-agents",
    metaTitle: "GST Invoicing for Travel Agents | tripOS",
    metaDescription:
      "Issue GST-compliant tax invoices for your travel agency in one click — correct CGST/SGST vs IGST, sequential numbering, straight from a booking. 7-day free trial.",
    keywords: [
      "gst invoice for travel agents",
      "gst invoicing travel agency",
      "travel agency gst software",
      "gst billing for travel agents",
    ],
    eyebrow: "GST invoicing",
    h1: "GST-compliant invoicing for travel agents",
    intro:
      "Stop stitching GST invoices together in Excel. tripOS turns a confirmed booking into a **GST-compliant tax invoice** in one click — with the right fields, the right tax split and clean sequential numbering.",
    sections: [
      {
        h2: "Compliant invoices, automatically",
        body: "Every invoice carries what GST requires — your GSTIN, the customer's details, place of supply, HSN/SAC, taxable value and tax — so your clients can claim credit and you're clean on audit.",
      },
      {
        h2: "Right tax split, every time",
        body: "tripOS applies **CGST + SGST** for in-state supply and **IGST** for inter-state automatically, based on the customer's place of supply — the #1 thing agencies get wrong by hand.",
      },
      {
        h2: "Sequential numbering, no gaps",
        body: "Invoice numbers are unique and continuous per financial year, issued from a per-agency counter — no duplicates, no 'INV-final-2', no audit red flags.",
      },
      {
        h2: "Straight from the booking",
        body: "Quote → booking → invoice, in one flow — no re-typing into a separate tool. Learn more in our guide: [GST invoices for travel agents in India](/blog/gst-invoice-for-travel-agents-india).",
      },
    ],
    faqs: [
      {
        q: "What GST rate do travel agents charge?",
        a: "It depends on your model: selling a tour package as principal is commonly 5% without input tax credit, while earning commission as an agent is commonly 18% with ITC. tripOS lets you invoice correctly for both. (Confirm specifics with your CA.)",
      },
      {
        q: "Does tripOS handle CGST/SGST and IGST automatically?",
        a: "Yes — it picks CGST+SGST vs IGST automatically from the customer's place of supply.",
      },
      {
        q: "Can I generate a GST invoice from a booking?",
        a: "Yes — one click turns a confirmed booking into a compliant tax invoice with sequential numbering.",
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Guide: GST for travel agents", href: "/blog/gst-invoice-for-travel-agents-india" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-proposal-software",
    metaTitle: "Travel Proposal Software | tripOS",
    metaDescription:
      "Travel proposal software that wins bookings — generate an AI itinerary, brand it, and send a beautiful proposal on WhatsApp in minutes. 7-day free trial.",
    keywords: [
      "travel proposal software",
      "travel itinerary software",
      "itinerary builder",
      "travel proposal maker",
    ],
    eyebrow: "Proposals & itineraries",
    h1: "Travel proposal software that wins bookings",
    intro:
      "Build a beautiful, branded **travel proposal** in minutes, not hours. tripOS drafts the day-by-day itinerary with AI, you price it, and the client views and accepts it on WhatsApp or a live link.",
    sections: [
      {
        h2: "AI itinerary in seconds",
        body: "Type the destination and brief; tripOS drafts a detailed day-by-day itinerary you can edit freely — swap hotels, tweak days, add experiences.",
      },
      {
        h2: "White-labelled and premium",
        body: "Every proposal carries your logo, colours and brand — clients see a luxury document, never your cost or margin. Send it as a live web link or a PDF.",
      },
      {
        h2: "Sent and tracked on WhatsApp",
        body: "Deliver proposals where clients actually respond, and see when they're opened — so you know exactly who to follow up. Speed wins: the first polished proposal usually wins the deal.",
      },
      {
        h2: "From proposal to paid",
        body: "Accepted proposals flow straight into bookings, payments and [GST invoices](/gst-invoicing-for-travel-agents) — one workflow, not five tools. It's part of complete [travel agency software](/travel-agency-software-india).",
      },
    ],
    faqs: [
      {
        q: "What is travel proposal software?",
        a: "Travel proposal software helps agents build and send client trip proposals — itinerary, inclusions and pricing — quickly and professionally. tripOS adds AI itineraries, white-label branding and one-tap WhatsApp sharing.",
      },
      {
        q: "How fast can I make a proposal?",
        a: "The AI drafts the day-by-day plan for you; you check it, add your price and pick a design, then send the link. How long that takes depends on the trip — try it on your next real enquiry, your first itinerary is free.",
      },
      {
        q: "Can clients accept and pay from the proposal?",
        a: "Yes — clients can view and accept online, and you can collect payment via Indian gateways, with a GST invoice generated automatically.",
      },
    ],
    related: [
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Guide: proposals that convert", href: "/blog/how-to-send-a-travel-proposal-that-converts" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "sembark-alternative",
    metaTitle: "The Best Sembark Alternative for Small Travel Agencies | tripOS",
    metaDescription:
      "Looking for a Sembark alternative? tripOS is the AI-first, all-in-one travel agency software for small and owner-led Indian agencies — AI itineraries, branded proposals, GST invoicing and WhatsApp. 7-day free trial.",
    keywords: [
      "sembark alternative",
      "alternative to sembark",
      "sembark vs tripos",
      "best sembark alternative",
      "sembark competitor",
    ],
    eyebrow: "Sembark alternative",
    h1: "The Sembark alternative built for small, owner-led agencies",
    intro:
      "Sembark is established travel software for tour operators. But if you're a **small or owner-led agency** that lives on proposals and WhatsApp, you want something AI-first, beautiful to send to clients, and quick to set up yourself. That's **tripOS** — the operating system for Indian travel agencies.",
    sections: [
      {
        h2: "Why agencies look for a Sembark alternative",
        body: "Sembark is a capable platform, but smaller and owner-led agencies often want a few things it isn't built around:",
        bullets: [
          "**AI itineraries** — draft a full day-by-day plan from a one-line brief, instead of building each trip from scratch.",
          "**Proposals that win** — premium, white-labelled proposals clients react to, sent on WhatsApp or a live link.",
          "**Self-serve setup** — send your first proposal free, then subscribe for more trips. No implementation project.",
          `**Transparent INR pricing** — clear plans from ${standardStarterPrice}/month, not a custom quote process.`,
        ],
      },
      {
        h2: "Where tripOS is different",
        body: "tripOS is **AI-first and proposal-led**: the enquiry-to-proposal moment is the centre of the product, because that's what wins the booking. Everything else — CRM pipeline, GST-compliant invoicing, online payments, vendor ops and vouchers — flows from that one workflow. See the full picture on [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Who should choose which",
        body: "Pick the tool that fits how you actually work:",
        bullets: [
          "**Choose tripOS** if you're a 1–20 person or owner-led agency that sells custom trips, lives on WhatsApp, and wants AI itineraries + stunning proposals + GST billing in one simple platform.",
          "**Sembark may suit you** if you're a larger operator whose primary need is heavy back-office and inventory/contracting depth.",
        ],
      },
      {
        h2: "Switch in an afternoon",
        body: "No migration project. Add your agency details and logo, generate your first AI itinerary, and send a branded proposal the same day. [Build your first itinerary free](/signup), then try everything for 7 days.",
      },
    ],
    faqs: [
      {
        q: "What is the best Sembark alternative in India?",
        a: `For small and owner-led travel agencies, tripOS is a strong Sembark alternative — it's AI-first and proposal-led, with AI itineraries, white-labelled proposals, GST-compliant invoicing, WhatsApp and online payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "How is tripOS different from Sembark?",
        a: "tripOS centres on the AI-itinerary-to-proposal workflow that wins bookings, is fully self-serve with transparent INR pricing, and is designed for small and owner-led agencies. Sembark is geared toward larger tour operators with heavier back-office needs.",
      },
      {
        q: "Can I move my data from Sembark to tripOS?",
        a: "Yes — you can import your existing leads and customers, and our team helps you get set up. You can be sending branded proposals from tripOS after choosing a plan.",
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "helloGTX alternative", href: "/hellogtx-alternative" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "hellogtx-alternative",
    metaTitle: "The Best helloGTX Alternative for Small Travel Agencies | tripOS",
    metaDescription:
      "Looking for a helloGTX alternative? tripOS is modern, AI-first, all-in-one travel agency software for small and owner-led Indian agencies — AI itineraries, branded proposals, GST invoicing and WhatsApp. 7-day free trial.",
    keywords: [
      "hellogtx alternative",
      "alternative to hellogtx",
      "hellogtx vs tripos",
      "hellogtx competitor",
      "best hellogtx alternative",
    ],
    eyebrow: "helloGTX alternative",
    h1: "A simpler, AI-first helloGTX alternative",
    intro:
      "helloGTX is a long-standing travel CRM aimed at travel businesses and B2B operators. If you want something **modern, AI-first and quick to use** — built for small and owner-led agencies rather than enterprise rollouts — **tripOS** is the alternative.",
    sections: [
      {
        h2: "Why agencies switch to tripOS",
        body: "Smaller agencies tell us they want less setup and more selling:",
        bullets: [
          "**AI itineraries in seconds** — not manual trip-building.",
          "**Premium branded proposals** sent on WhatsApp, the channel clients actually reply on.",
          "**GST-compliant invoicing and online payments** built in, priced in INR.",
          "**Start today** — a 7-day free trial and self-serve setup, not a sales-and-onboarding cycle.",
        ],
      },
      {
        h2: "Modern, all-in-one, India-first",
        body: "tripOS combines a travel CRM, AI itinerary builder, proposal software, GST billing, payments and operations in one clean platform — see [travel agency software for India](/travel-agency-software-india). You don't configure it for weeks; you start sending proposals the same day.",
      },
      {
        h2: "Who should choose which",
        body: "Match the tool to your team:",
        bullets: [
          "**Choose tripOS** if you're a 1–20 person or owner-led agency that wants a modern, AI-first, all-in-one platform with transparent pricing.",
          "**helloGTX may suit you** if you need a long-established enterprise/B2B travel CRM with a larger implementation footprint.",
        ],
      },
    ],
    faqs: [
      {
        q: "What is a good helloGTX alternative for small agencies?",
        a: `tripOS is a modern, AI-first helloGTX alternative built for small and owner-led travel agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "How is tripOS different from helloGTX?",
        a: "tripOS is AI-first, proposal-led and fully self-serve with transparent INR pricing, designed for small and owner-led agencies. helloGTX is a longer-established travel CRM oriented toward larger B2B travel businesses.",
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Sembark alternative", href: "/sembark-alternative" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "best-travel-agency-software-india",
    metaTitle: "Best Travel Agency Software in India (2026) | tripOS",
    metaDescription:
      "A practical guide to the best travel agency software in India in 2026 — what to look for, how the options compare, and why tripOS is built for how Indian agencies actually sell. 7-day free trial.",
    keywords: [
      "best travel agency software in india",
      "best travel agency software",
      "best travel crm india",
      "top travel agency software india",
      "best software for travel agents",
    ],
    eyebrow: "Buyer's guide",
    h1: "The best travel agency software in India (2026)",
    intro:
      "If you run a travel agency in India, the right software should turn an enquiry into a **proposal, a booking and a GST invoice** without you touching Excel, Canva or Word. Here's what actually matters when you choose — and why **tripOS** is built for it.",
    sections: [
      {
        h2: "What to look for in 2026",
        body: "The best travel agency software for an Indian agency should cover the whole lifecycle, not one slice:",
        bullets: [
          "**AI itinerary building** — fast, editable, day-by-day plans.",
          "**White-labelled proposals** clients can view and accept, sent on **WhatsApp**.",
          "**GST-compliant tax invoicing** with correct CGST/SGST vs IGST and sequential numbering.",
          "**Online payments in INR** via Indian gateways.",
          "**A travel CRM and operations view** — leads, vendors, vouchers, analytics.",
          "**Transparent pricing and fast setup** — a 7-day free trial, not a long sales cycle.",
        ],
      },
      {
        h2: "How the options compare",
        body: "Most tools cover only part of the picture:",
        bullets: [
          "**Spreadsheets + WhatsApp + Canva + Word** — free, but slow, error-prone and unprofessional; leads slip and proposals take hours.",
          "**Generic CRMs (Zoho, HubSpot)** — strong CRMs, but not travel-native: no AI itineraries, travel proposals or vouchers, and GST invoicing needs a separate tool (for Zoho, Zoho Books).",
          "**Global travel tools (Travefy, Tourwriter)** — good itineraries, but not built for India (no native GST invoicing, INR-first billing or WhatsApp).",
          "**Indian tour-operator software (Sembark, helloGTX, CRMTravel)** — capable, often aimed at larger operators with heavier setup.",
          "**tripOS** — AI-first, all-in-one, India-native and self-serve, built for agencies with 1–20 people. See the [Sembark alternative](/sembark-alternative) and [helloGTX alternative](/hellogtx-alternative) comparisons.",
        ],
      },
      {
        h2: "Why tripOS is built for Indian agencies",
        body: `tripOS treats the things Indian agencies need as first-class, not add-ons: **GST-compliant invoicing**, **INR pricing**, **Indian payment gateways** and **WhatsApp-first** communication — combined with AI itineraries and premium proposals. It's complete [travel agency software for India](/travel-agency-software-india), from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software in India?",
        a: `The best option combines AI itineraries, branded proposals, GST-compliant invoicing, WhatsApp and online payments in one platform priced for Indian margins. tripOS is built specifically for this, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "Which software is best for a small travel agency?",
        a: "Small and owner-led agencies are best served by an all-in-one, self-serve tool with transparent pricing. tripOS is designed for agencies with 1–20 people and lets you send your first branded proposal the same day.",
      },
      {
        q: "Is there free travel agency software?",
        a: `Spreadsheets and WhatsApp are free but cost you time and lost bookings. tripOS offers a 7-day free trial so you can see the time saved before paying, with plans from ${standardStarterPrice}/month.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Sembark alternative", href: "/sembark-alternative" },
      { label: "helloGTX alternative", href: "/hellogtx-alternative" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travefy-alternative-india",
    metaTitle: "The Best Travefy Alternative for Indian Travel Agencies | tripOS",
    metaDescription:
      "Travefy is built for the US market. tripOS is the India-first alternative — AI itineraries and branded proposals plus GST invoicing, INR payments and WhatsApp. 7-day free trial.",
    keywords: [
      "travefy alternative",
      "travefy alternative india",
      "travefy vs tripos",
      "travefy competitor india",
      "indian travefy alternative",
    ],
    eyebrow: "Travefy alternative",
    h1: "The India-first Travefy alternative",
    intro:
      "Travefy is a popular itinerary and proposal tool — but it's built for the **US market**. If you sell in India, you need **GST-compliant invoicing, INR payments and WhatsApp** as first-class features. That's **tripOS**.",
    sections: [
      {
        h2: "What Travefy doesn't do for Indian agencies",
        body: "Travefy is good at itineraries, but Indian agencies hit the same gaps:",
        bullets: [
          "**No GST-compliant tax invoicing** — you still patch invoices together in Excel.",
          "**No INR-first billing or Indian payment gateways** out of the box.",
          "**Email-first, not WhatsApp-first** — but your clients reply on WhatsApp.",
          "**Pricing in USD** — and built around US workflows.",
        ],
      },
      {
        h2: "tripOS does the whole India workflow",
        body: "tripOS gives you AI itineraries and premium branded proposals **and** the things that come after the proposal: GST tax invoices, online payments in INR, vouchers, vendor ops and a travel CRM — see [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Who should choose which",
        body: "**Choose tripOS** if you sell from India and need GST + INR + WhatsApp end to end. **Travefy may suit you** if you're a US-based agency that only needs itineraries and proposals.",
      },
    ],
    faqs: [
      {
        q: "Is there an Indian alternative to Travefy?",
        a: `Yes — tripOS is built for India, adding GST-compliant invoicing, INR payments and one-tap WhatsApp sharing to AI itineraries and branded proposals, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "How is tripOS different from Travefy?",
        a: "Travefy focuses on itineraries and proposals for the US market. tripOS covers the full Indian agency lifecycle — itinerary, proposal, booking, GST invoice and payment — and is WhatsApp-first and priced in INR.",
      },
    ],
    related: [
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Tourwriter alternative", href: "/tourwriter-alternative-india" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tourwriter-alternative-india",
    metaTitle: "The Best Tourwriter Alternative for Indian Agencies | tripOS",
    metaDescription:
      `Tourwriter is enterprise tour-operator software. tripOS is the simpler, AI-first, India-native alternative — AI itineraries, branded proposals, GST invoicing and WhatsApp, from ${standardStarterPrice}/month. 7-day free trial.`,
    keywords: [
      "tourwriter alternative",
      "tourwriter alternative india",
      "tourwriter vs tripos",
      "tourwriter competitor",
      "affordable tourwriter alternative",
    ],
    eyebrow: "Tourwriter alternative",
    h1: "A simpler, India-first Tourwriter alternative",
    intro:
      "Tourwriter is established tour-operator software aimed at the global market. If you want something **AI-first, simpler and built for India** — without enterprise pricing or a long setup — **tripOS** is the alternative.",
    sections: [
      {
        h2: "Why agencies look past Tourwriter",
        body: "For small and owner-led Indian agencies, the common gaps are:",
        bullets: [
          "**Not India-native** — no built-in GST tax invoicing or INR-first billing.",
          "**Email-first, not WhatsApp-first.**",
          "**Built for larger operators** — more setup than a small team wants.",
        ],
      },
      {
        h2: "tripOS: AI-first and India-native",
        body: "Generate itineraries with AI, send premium branded proposals on WhatsApp, and handle GST invoices and INR payments in the same flow — all self-serve. See [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Who should choose which",
        body: "**Choose tripOS** if you're a 1–20 person Indian agency that wants AI, proposals, GST and WhatsApp in one simple, affordable platform. **Tourwriter may suit you** if you're a large global operator needing deep contracting workflows.",
      },
    ],
    faqs: [
      {
        q: "What is a good Tourwriter alternative in India?",
        a: `tripOS is an AI-first, India-native Tourwriter alternative for small and owner-led agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Travefy alternative", href: "/travefy-alternative-india" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "crmtravel-alternative",
    metaTitle: "The Best CRMTravel Alternative | tripOS",
    metaDescription:
      "Looking for a CRMTravel alternative? tripOS is modern, AI-first, all-in-one travel agency software for Indian agencies — AI itineraries, branded proposals, GST invoicing and WhatsApp. 7-day free trial.",
    keywords: [
      "crmtravel alternative",
      "alternative to crmtravel",
      "crmtravel vs tripos",
      "crmtravel competitor",
      "best crmtravel alternative",
    ],
    eyebrow: "CRMTravel alternative",
    h1: "A modern, AI-first CRMTravel alternative",
    intro:
      "If you're comparing travel CRMs, **tripOS** is the modern, AI-first, all-in-one option for Indian agencies — it doesn't just store leads, it turns them into AI itineraries, branded proposals, bookings and GST invoices.",
    sections: [
      {
        h2: "More than a travel CRM",
        body: "A CRM that only tracks contacts leaves you stitching the rest together. tripOS brings the whole workflow into one place:",
        bullets: [
          "**AI itineraries** and **white-labelled proposals** sent on WhatsApp.",
          "**GST-compliant invoicing** and **online INR payments**.",
          "**Vendors, vouchers, operations and analytics** in one dashboard.",
        ],
      },
      {
        h2: "Built for how Indian agencies sell",
        body: "INR pricing, GST invoicing, WhatsApp-first communication and self-serve setup — see [travel agency CRM](/travel-agency-crm) and [travel agency software for India](/travel-agency-software-india).",
      },
    ],
    faqs: [
      {
        q: "What is a good CRMTravel alternative?",
        a: `tripOS is a modern, AI-first CRMTravel alternative for Indian travel agencies — combining a travel CRM with AI itineraries, branded proposals, GST invoicing, WhatsApp and payments, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Sembark alternative", href: "/sembark-alternative" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "zoho-crm-for-travel-agency-alternative",
    metaTitle: "Zoho CRM for Travel Agencies? The Travel-Native Alternative | tripOS",
    metaDescription:
      "Zoho and HubSpot are great CRMs — but they're not built for travel. tripOS is a travel-native alternative with AI itineraries, proposals, GST invoicing and vouchers built in. 7-day free trial.",
    keywords: [
      "zoho crm for travel agency",
      "zoho alternative for travel agency",
      "hubspot for travel agency",
      "travel crm vs zoho",
      "generic crm vs travel crm",
    ],
    eyebrow: "Zoho / HubSpot alternative",
    h1: "Tried to fit a generic CRM to travel? Use one built for it.",
    intro:
      "Zoho and HubSpot are excellent **general** CRMs — but travel agencies quickly hit the wall: no itineraries, no travel proposals, no vouchers, and GST invoicing in a separate tool. **tripOS** is travel-native, so it works on day one.",
    sections: [
      {
        h2: "What a generic CRM can't do for travel agents",
        body: "You can spend weeks configuring Zoho or HubSpot and still be missing the core of your job:",
        bullets: [
          "**No AI itinerary builder** — you still write trips in Word.",
          "**No white-labelled travel proposals** — you still design in Canva.",
          "**GST invoicing in a separate product** (Zoho Books), not tied to your trips.",
          "**No vouchers, vendor ops or trip lifecycle** — the things travel runs on.",
        ],
      },
      {
        h2: "tripOS is travel out of the box",
        body: "tripOS is a [travel agency CRM](/travel-agency-crm) with AI itineraries, branded proposals, GST invoicing, WhatsApp, payments and operations built in — no configuration project. It's complete [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Who should choose which",
        body: "**Choose tripOS** if you sell trips and want a tool that already understands itineraries, proposals, GST and vouchers. **Zoho/HubSpot may suit you** if you need a general-purpose CRM across non-travel functions.",
      },
    ],
    faqs: [
      {
        q: "Can I use Zoho CRM for a travel agency?",
        a: `You can, but Zoho CRM is a general CRM with no AI itineraries, travel proposals or vouchers, and its GST invoicing is a separate product (Zoho Books) — so you'll bolt on several tools. tripOS is travel-native and includes all of these, from ${standardStarterPrice}/month.`,
      },
      {
        q: "Is there a travel-specific alternative to HubSpot?",
        a: "Yes — tripOS is purpose-built for travel agencies, combining CRM, AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform designed for the Indian market.",
      },
    ],
    related: [
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tutterfly-alternative",
    metaTitle: "The Best Tutterfly Alternative | tripOS",
    metaDescription:
      "Looking for a Tutterfly alternative? tripOS is the AI-first, all-in-one travel agency platform for Indian agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments. 7-day free trial.",
    keywords: [
      "tutterfly alternative",
      "alternative to tutterfly",
      "tutterfly vs tripos",
      "tutterfly competitor",
      "best tutterfly alternative",
    ],
    eyebrow: "Tutterfly alternative",
    h1: "The AI-first Tutterfly alternative",
    intro:
      "Tutterfly is travel-agency software aimed at tour operators. If you want an **AI-first, all-in-one** platform that's quick to set up and priced for Indian margins, **tripOS** is the alternative.",
    sections: [
      {
        h2: "Why agencies choose tripOS",
        body: "Small and growing agencies tell us they want speed and a premium client experience:",
        bullets: [
          "**AI itineraries** drafted from a one-line brief, then edited.",
          "**Premium white-label proposals** sent on WhatsApp.",
          "**GST invoicing, INR payments, vendors and vouchers** built in.",
          "**Self-serve setup** with a 7-day free trial — start the same day.",
        ],
      },
      {
        h2: "All-in-one, India-native",
        body: "tripOS combines a travel CRM, AI itinerary builder, proposals, GST billing, payments and operations in one place — see [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Who should choose which",
        body: `**Choose tripOS** if you want a modern, AI-first, all-in-one tool with transparent pricing from ${standardStarterPrice}/month. **Tutterfly may suit you** if your needs centre on its specific operator workflows.`,
      },
    ],
    faqs: [
      {
        q: "What is a good Tutterfly alternative?",
        a: `tripOS is an AI-first, all-in-one Tutterfly alternative for Indian travel agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Best travel agency software in India", href: "/best-travel-agency-software-india" },
      { label: "Compare tripOS", href: "/compare" },
      { label: "Sembark alternative", href: "/sembark-alternative" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tripos-vs-sembark",
    metaTitle: "tripOS vs Sembark: Which Travel Software Wins? | tripOS",
    metaDescription:
      "tripOS vs Sembark compared — AI itineraries, proposals, GST invoicing, WhatsApp, setup and pricing. See which travel agency software fits your agency. 7-day free trial.",
    keywords: [
      "tripos vs sembark",
      "sembark vs tripos",
      "sembark comparison",
      "sembark vs tripos pricing",
    ],
    eyebrow: "tripOS vs Sembark",
    h1: "tripOS vs Sembark",
    intro:
      "Both run travel agencies — but they're built for different teams. **tripOS** is AI-first, proposal-led and self-serve for small and owner-led agencies; **Sembark** leans toward larger operators with heavier back-office needs.",
    sections: [
      {
        h2: "Where tripOS leads",
        body: "For a 1–20 person agency, tripOS focuses on what wins bookings:",
        bullets: [
          "**AI itineraries** from a brief, not manual trip-building.",
          "**Premium, white-labelled proposals** sent on WhatsApp.",
          "**Self-serve setup + free trial** — live the same day, no sales cycle.",
          `**Transparent pricing** from ${standardStarterPrice}/month.`,
        ],
      },
      {
        h2: "Where Sembark may fit",
        body: "Sembark is a capable, established platform that can suit larger tour operators whose primary need is deep inventory and back-office workflows.",
      },
      {
        h2: "The honest summary",
        body: "If you're small or owner-led and want AI + beautiful proposals + GST + WhatsApp in one simple tool, tripOS is the better fit — see the full [Sembark alternative](/sembark-alternative) page or [compare all options](/compare).",
      },
    ],
    faqs: [
      {
        q: "Is tripOS better than Sembark?",
        a: `For small and owner-led Indian agencies, tripOS is typically the better fit — it's AI-first, proposal-led, self-serve and priced from ${standardStarterPrice}/month. Sembark can suit larger operators with heavier back-office needs. Try tripOS free for 7 days to compare on a real enquiry.`,
      },
    ],
    related: [
      { label: "Sembark alternative", href: "/sembark-alternative" },
      { label: "Compare tripOS", href: "/compare" },
      { label: "tripOS vs helloGTX", href: "/tripos-vs-hellogtx" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tripos-vs-hellogtx",
    metaTitle: "tripOS vs helloGTX: Travel Software Compared | tripOS",
    metaDescription:
      "tripOS vs helloGTX compared — AI, proposals, GST invoicing, WhatsApp, setup and pricing. See which travel agency software fits your team. 7-day free trial.",
    keywords: [
      "tripos vs hellogtx",
      "hellogtx vs tripos",
      "hellogtx comparison",
    ],
    eyebrow: "tripOS vs helloGTX",
    h1: "tripOS vs helloGTX",
    intro:
      "**helloGTX** is a long-established travel CRM oriented to larger B2B travel businesses. **tripOS** is the modern, AI-first, self-serve alternative built for small and owner-led agencies.",
    sections: [
      {
        h2: "Where tripOS leads",
        body: "For smaller teams, tripOS trades enterprise breadth for speed and polish:",
        bullets: [
          "**AI itineraries** and **premium proposals** out of the box.",
          "**Modern, self-serve** setup with a 7-day free trial — no implementation project.",
          "**GST invoicing, WhatsApp and INR payments** built in.",
          `**Transparent pricing** from ${standardStarterPrice}/month.`,
        ],
      },
      {
        h2: "Where helloGTX may fit",
        body: "helloGTX can suit larger B2B travel businesses that need a heavier CRM rollout and an established agent-network feature set.",
      },
    ],
    faqs: [
      {
        q: "Is tripOS better than helloGTX?",
        a: "For small and owner-led agencies that want a modern, AI-first, all-in-one tool with transparent pricing, tripOS is usually the better fit. helloGTX suits larger B2B travel businesses. See the [helloGTX alternative](/hellogtx-alternative) page.",
      },
    ],
    related: [
      { label: "helloGTX alternative", href: "/hellogtx-alternative" },
      { label: "Compare tripOS", href: "/compare" },
      { label: "tripOS vs Sembark", href: "/tripos-vs-sembark" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tripos-vs-travefy",
    metaTitle: "tripOS vs Travefy (for India) | tripOS",
    metaDescription:
      "tripOS vs Travefy compared for Indian agencies — itineraries and proposals, plus GST invoicing, INR payments and WhatsApp that Travefy doesn't do natively. 7-day free trial.",
    keywords: [
      "tripos vs travefy",
      "travefy vs tripos",
      "travefy comparison india",
    ],
    eyebrow: "tripOS vs Travefy",
    h1: "tripOS vs Travefy",
    intro:
      "**Travefy** is a polished US itinerary and proposal tool. **tripOS** matches the itinerary-and-proposal experience and adds the India essentials Travefy doesn't do natively.",
    sections: [
      {
        h2: "Where tripOS leads for India",
        body: "If you sell from India, these matter every day:",
        bullets: [
          "**GST-compliant tax invoicing** (Travefy doesn't do this).",
          "**INR pricing + Indian payment gateways.**",
          "**WhatsApp-first** delivery, not email-only.",
          "**AI itineraries** and a full CRM-to-invoice flow.",
        ],
      },
      {
        h2: "Where Travefy may fit",
        body: "Travefy is a strong choice for US-based agencies that need polished itineraries and proposals and don't need GST or INR.",
      },
    ],
    faqs: [
      {
        q: "Is tripOS a good Travefy alternative in India?",
        a: "Yes — tripOS gives Indian agencies AI itineraries and branded proposals plus GST invoicing, INR payments and WhatsApp, which Travefy doesn't do natively. See the [Travefy alternative](/travefy-alternative-india) page.",
      },
    ],
    related: [
      { label: "Travefy alternative (India)", href: "/travefy-alternative-india" },
      { label: "Compare tripOS", href: "/compare" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-jaipur",
    metaTitle: "Travel Agency Software in Jaipur | tripOS",
    metaDescription:
      "Travel agency software for Jaipur agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for Rajasthan tour and wedding specialists. 7-day free trial.",
    keywords: [
      "travel agency software jaipur",
      "travel crm jaipur",
      "tour operator software jaipur",
      "travel software rajasthan",
    ],
    eyebrow: "Jaipur",
    h1: "Travel agency software for Jaipur agencies",
    intro:
      "From Rajasthan heritage circuits and palace stays to destination weddings and outbound packages, Jaipur agencies sell premium trips that deserve premium proposals. **tripOS** helps you build and send them in minutes — with GST invoicing and WhatsApp built in.",
    sections: [
      {
        h2: "Built for how Jaipur agencies sell",
        body: "Whether you specialise in Rajasthan tours (Jaipur–Jodhpur–Udaipur–Jaisalmer), palace and heritage stays, destination weddings, or outbound holidays, tripOS turns an enquiry into a branded itinerary, a paid booking and a GST invoice in one flow.",
        bullets: [
          "**AI itineraries** for Rajasthan circuits and outbound packages.",
          "**White-label proposals** worthy of a heritage/luxury sell.",
          "**GST tax invoices** and **INR payments** built in.",
          "**WhatsApp** delivery and follow-ups where clients reply.",
        ],
      },
      {
        h2: "Heritage and wedding work, made effortless",
        body: "Multi-day, multi-property Rajasthan and destination-wedding itineraries are exactly where Word and Canva eat your evenings. Build once in tripOS, clone for the next client, and look like the premium house you are. It's complete [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Switch in an afternoon",
        body: `No setup project — add your logo, generate your first AI itinerary and send a branded proposal the same day. From ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software for a Jaipur agency?",
        a: `Jaipur agencies selling Rajasthan tours, heritage stays, destination weddings and outbound packages need AI itineraries, premium branded proposals, GST invoicing and WhatsApp in one tool. tripOS is built for exactly this, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
      {
        q: "Does tripOS handle GST invoicing for Rajasthan agencies?",
        a: "Yes — tripOS issues GST-compliant tax invoices with the correct CGST/SGST vs IGST split and sequential numbering, straight from a booking.",
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel agency software in Jodhpur", href: "/travel-agency-software-jodhpur" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-jodhpur",
    metaTitle: "Travel Agency Software in Jodhpur | tripOS",
    metaDescription:
      "Travel agency software for Jodhpur agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for Marwar tours and outbound packages. 7-day free trial.",
    keywords: [
      "travel agency software jodhpur",
      "travel crm jodhpur",
      "tour operator software jodhpur",
    ],
    eyebrow: "Jodhpur",
    h1: "Travel agency software for Jodhpur agencies",
    intro:
      "Jodhpur agencies sell the Blue City, Marwar and desert circuits, fort-and-palace stays, and a growing book of outbound holidays. **tripOS** lets you turn those enquiries into branded proposals, paid bookings and GST invoices — fast.",
    sections: [
      {
        h2: "Made for Marwar and beyond",
        body: "From Jodhpur–Jaisalmer–Udaipur itineraries to Dubai, Thailand and Europe packages, tripOS drafts the day-by-day plan with AI and lets you send a premium, white-labelled proposal on WhatsApp.",
        bullets: [
          "**AI itineraries** for Rajasthan and outbound trips.",
          "**Branded proposals** that match a heritage/luxury sell.",
          "**GST invoicing + INR payments** built in.",
          "**WhatsApp** proposals, reminders and follow-ups.",
        ],
      },
      {
        h2: "One platform, not a patchwork",
        body: "Replace spreadsheets, Word, Canva and scattered WhatsApp chats with one flow — see [travel agency software for India](/travel-agency-software-india). Local agencies use tripOS as both a [travel CRM](/travel-agency-crm) and a proposal tool.",
      },
      {
        h2: "Start the same day",
        body: `Self-serve setup and a 7-day free trial. From ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "Which travel software is best for a Jodhpur travel agency?",
        a: `For Jodhpur agencies selling Rajasthan circuits and outbound packages, tripOS combines AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency software in Jaipur", href: "/travel-agency-software-jaipur" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-indore",
    metaTitle: "Travel Agency Software in Indore | tripOS",
    metaDescription:
      "Travel agency software for Indore agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for outbound and pilgrimage specialists. 7-day free trial.",
    keywords: [
      "travel agency software indore",
      "travel crm indore",
      "tour operator software indore",
      "travel software madhya pradesh",
    ],
    eyebrow: "Indore",
    h1: "Travel agency software for Indore agencies",
    intro:
      "Indore agencies run a busy mix of outbound holidays, family and group tours, and pilgrimage travel. **tripOS** brings every enquiry, proposal, booking and GST invoice into one platform — so nothing slips and you reply faster.",
    sections: [
      {
        h2: "Built for Indore's travel mix",
        body: "Whether you sell Southeast Asia and Dubai packages, family holidays, group departures or pilgrimage tours, tripOS drafts itineraries with AI and sends branded proposals on WhatsApp.",
        bullets: [
          "**AI itineraries** for outbound, group and pilgrimage trips.",
          "**Branded, customer-safe proposals** — your margin stays private.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + follow-ups** so no enquiry goes cold.",
        ],
      },
      {
        h2: "More than a CRM",
        body: "Unlike a generic CRM, tripOS is travel-native — itineraries, proposals, GST invoices and vouchers included. See [travel agency software for India](/travel-agency-software-india) and our [travel CRM](/travel-agency-crm).",
      },
      {
        h2: "Start free",
        body: `Self-serve setup and a 7-day free trial, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software in Indore?",
        a: `Indore agencies selling outbound, group and pilgrimage travel need AI itineraries, branded proposals, GST invoicing and WhatsApp in one place. tripOS is built for this, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel agency software in Surat", href: "/travel-agency-software-surat" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-surat",
    metaTitle: "Travel Agency Software in Surat | tripOS",
    metaDescription:
      "Travel agency software for Surat agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for outbound and group-tour specialists. 7-day free trial.",
    keywords: [
      "travel agency software surat",
      "travel crm surat",
      "tour operator software surat",
      "travel software gujarat",
    ],
    eyebrow: "Surat",
    h1: "Travel agency software for Surat agencies",
    intro:
      "Surat agencies sell high volumes of outbound holidays, group departures and family packages — to Dubai, Southeast Asia, Europe and beyond. **tripOS** helps you quote faster, look more professional, and never lose a lead.",
    sections: [
      {
        h2: "Built for Surat's outbound trade",
        body: "From Dubai and Thailand to Europe and group departures, tripOS drafts the itinerary with AI, brands the proposal, and sends it on WhatsApp with a payment link and GST invoice ready to follow.",
        bullets: [
          "**AI itineraries** for outbound and group packages.",
          "**Premium white-label proposals** sent on WhatsApp.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + agent reporting** for busy, multi-agent teams.",
        ],
      },
      {
        h2: "Handle volume without the chaos",
        body: "High enquiry volume is where spreadsheets and WhatsApp break down. tripOS keeps every lead, quote and follow-up in one place — see [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Start the same day",
        body: `A 7-day free trial, self-serve setup, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "Which travel software is best for a Surat agency?",
        a: `For Surat agencies selling outbound and group travel at volume, tripOS combines AI itineraries, branded proposals, GST invoicing, WhatsApp and agent reporting in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel agency software in Indore", href: "/travel-agency-software-indore" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-ahmedabad",
    metaTitle: "Travel Agency Software in Ahmedabad | tripOS",
    metaDescription:
      "Travel agency software for Ahmedabad agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for outbound, group and pilgrimage specialists. 7-day free trial.",
    keywords: [
      "travel agency software ahmedabad",
      "travel crm ahmedabad",
      "tour operator software ahmedabad",
      "travel software gujarat",
    ],
    eyebrow: "Ahmedabad",
    h1: "Travel agency software for Ahmedabad agencies",
    intro:
      "Ahmedabad agencies sell big volumes of outbound holidays, Gujarati group departures, pilgrimage circuits (Dwarka, Somnath) and business travel. **tripOS** turns every enquiry into a branded proposal, a paid booking and a GST invoice — in one fast flow.",
    sections: [
      {
        h2: "Built for Ahmedabad's travel mix",
        body: "From Dubai, Southeast Asia and Europe packages to large group tours and pilgrimage trips, tripOS drafts the itinerary with AI and sends a premium, white-labelled proposal on WhatsApp.",
        bullets: [
          "**AI itineraries** for outbound, group and pilgrimage trips.",
          "**Branded, customer-safe proposals** — your margin stays private.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + agent reporting** for busy, multi-agent teams.",
        ],
      },
      {
        h2: "Handle group volume without the chaos",
        body: "Group departures and high enquiry volume are where spreadsheets and WhatsApp break down. tripOS keeps every lead, quote and follow-up in one place — see [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Start the same day",
        body: `Self-serve setup and a 7-day free trial, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software in Ahmedabad?",
        a: `Ahmedabad agencies selling outbound, group and pilgrimage travel need AI itineraries, branded proposals, GST invoicing and WhatsApp in one platform. tripOS is built for this, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency software in Surat", href: "/travel-agency-software-surat" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-pune",
    metaTitle: "Travel Agency Software in Pune | tripOS",
    metaDescription:
      "Travel agency software for Pune agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for outbound, honeymoon and corporate travel. 7-day free trial.",
    keywords: [
      "travel agency software pune",
      "travel crm pune",
      "tour operator software pune",
      "travel software maharashtra",
    ],
    eyebrow: "Pune",
    h1: "Travel agency software for Pune agencies",
    intro:
      "Pune agencies serve a young, well-travelled market — international holidays, honeymoons, weekend getaways and corporate/MICE trips. **tripOS** helps you reply faster with proposals that look as premium as your clients expect.",
    sections: [
      {
        h2: "Built for how Pune agencies sell",
        body: "Whether it's a Bali honeymoon, a Europe holiday, a Lonavala/Mahabaleshwar getaway or a corporate offsite, tripOS drafts the itinerary with AI and sends a branded proposal on WhatsApp.",
        bullets: [
          "**AI itineraries** for honeymoon, leisure and corporate trips.",
          "**Premium white-label proposals** that win discerning clients.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + follow-ups** so no lead goes cold.",
        ],
      },
      {
        h2: "One platform, not a patchwork",
        body: "Replace Word, Canva, spreadsheets and scattered chats with one flow — see [travel agency software for India](/travel-agency-software-india). It works as your [travel CRM](/travel-agency-crm) and proposal tool together.",
      },
      {
        h2: "Start free",
        body: `Self-serve setup, 7-day free trial, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "Which travel software is best for a Pune travel agency?",
        a: `For Pune agencies selling outbound, honeymoon, getaway and corporate travel, tripOS combines AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-kochi",
    metaTitle: "Travel Agency Software in Kochi | tripOS",
    metaDescription:
      "Travel agency software for Kochi & Kerala agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for Kerala inbound, backwaters and outbound. 7-day free trial.",
    keywords: [
      "travel agency software kochi",
      "travel crm kerala",
      "tour operator software kochi",
      "kerala travel agency software",
    ],
    eyebrow: "Kochi",
    h1: "Travel agency software for Kochi & Kerala agencies",
    intro:
      "Kochi and Kerala agencies sell backwaters, houseboats, Munnar and Alleppey to domestic and international tourists — and outbound holidays and Gulf travel to locals and NRIs. **tripOS** brings it all into one platform, with GST invoicing and WhatsApp built in.",
    sections: [
      {
        h2: "Built for Kerala tourism",
        body: "From Alleppey houseboat stays and Munnar tea-country itineraries to outbound and Gulf packages, tripOS drafts the day-by-day plan with AI and sends a premium, white-labelled proposal on WhatsApp.",
        bullets: [
          "**AI itineraries** for Kerala circuits and outbound trips.",
          "**Branded proposals** for domestic, inbound and NRI clients.",
          "**GST invoicing + INR payments** built in.",
          "**WhatsApp** delivery and follow-ups where clients reply.",
        ],
      },
      {
        h2: "Inbound and outbound, one workflow",
        body: "Running Kerala inbound packages and outbound holidays from separate tools? tripOS handles both — itineraries, proposals, bookings, GST invoices and vendor ops in one place. See [travel agency software for India](/travel-agency-software-india).",
      },
      {
        h2: "Switch in an afternoon",
        body: `No setup project — generate your first itinerary and send a branded proposal the same day. From ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    faqs: [
      {
        q: "What is the best travel agency software for a Kerala agency?",
        a: `Kochi and Kerala agencies handling backwaters and houseboat tours, inbound tourists and outbound holidays need AI itineraries, branded proposals, GST invoicing and WhatsApp in one tool. tripOS is built for this, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel agency software in Coimbatore", href: "/travel-agency-software-coimbatore" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-coimbatore",
    metaTitle: "Travel Agency Software in Coimbatore | tripOS",
    metaDescription:
      "Travel agency software for Coimbatore agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for hill-station, pilgrimage and outbound travel. 7-day free trial.",
    keywords: [
      "travel agency software coimbatore",
      "travel crm coimbatore",
      "tour operator software coimbatore",
      "travel software tamil nadu",
    ],
    eyebrow: "Coimbatore",
    h1: "Travel agency software for Coimbatore agencies",
    intro:
      "Coimbatore agencies sell Ooty and Kodaikanal hill-station trips, temple and pilgrimage circuits, family holidays and a growing book of outbound packages. **tripOS** turns those enquiries into branded proposals and GST invoices — fast.",
    sections: [
      {
        h2: "Built for Coimbatore's travel mix",
        body: "From Ooty/Kodaikanal getaways and South India temple circuits to Southeast Asia and Europe packages, tripOS drafts itineraries with AI and sends branded proposals on WhatsApp.",
        bullets: [
          "**AI itineraries** for hill-station, pilgrimage and outbound trips.",
          "**Branded, customer-safe proposals** — your margin stays private.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + follow-ups** so no enquiry slips.",
        ],
      },
      {
        h2: "More than a CRM",
        body: "Unlike a generic CRM, tripOS is travel-native — itineraries, proposals, GST invoices and vouchers included. See [travel agency software for India](/travel-agency-software-india) and our [travel CRM](/travel-agency-crm).",
      },
      {
        h2: "Start free",
        body: `Self-serve setup and a 7-day free trial, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "Which travel software is best for a Coimbatore agency?",
        a: `For Coimbatore agencies selling hill-station, pilgrimage and outbound travel, tripOS combines AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency software in Kochi", href: "/travel-agency-software-kochi" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-agency-software-chandigarh",
    metaTitle: "Travel Agency Software in Chandigarh | tripOS",
    metaDescription:
      "Travel agency software for Chandigarh agencies — AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform. Built for outbound, Himachal/Kashmir and NRI travel. 7-day free trial.",
    keywords: [
      "travel agency software chandigarh",
      "travel crm chandigarh",
      "tour operator software chandigarh",
      "travel software punjab",
    ],
    eyebrow: "Chandigarh",
    h1: "Travel agency software for Chandigarh agencies",
    intro:
      "Chandigarh and tri-city agencies sell heavy outbound — Dubai, Southeast Asia, Europe — plus Himachal and Kashmir getaways and NRI travel. **tripOS** helps you quote faster, look more professional, and never lose a lead.",
    sections: [
      {
        h2: "Built for North India's outbound trade",
        body: "From Europe and Dubai packages to Manali, Shimla and Kashmir getaways, tripOS drafts the itinerary with AI, brands the proposal, and sends it on WhatsApp with a payment link and GST invoice ready to follow.",
        bullets: [
          "**AI itineraries** for outbound and Himalayan getaway trips.",
          "**Premium white-label proposals** sent on WhatsApp.",
          "**GST invoicing + INR payments** built in.",
          "**Pipeline + agent reporting** for busy teams.",
        ],
      },
      {
        h2: "One platform, not a patchwork",
        body: "Replace spreadsheets, Word, Canva and scattered WhatsApp chats with one flow — see [travel agency software for India](/travel-agency-software-india). Use it as your [travel CRM](/travel-agency-crm) and proposal tool together.",
      },
      {
        h2: "Start the same day",
        body: `Self-serve setup, 7-day free trial, from ${standardStarterPrice}/month.`,
      },
    ],
    faqs: [
      {
        q: "Which travel software is best for a Chandigarh agency?",
        a: `For Chandigarh and tri-city agencies selling outbound, Himachal/Kashmir and NRI travel, tripOS combines AI itineraries, branded proposals, GST invoicing, WhatsApp and payments in one platform, from ${standardStarterPrice}/month with a 7-day free trial.`,
      },
    ],
    related: [
      { label: "Travel agency software (India)", href: "/travel-agency-software-india" },
      { label: "Travel agency CRM", href: "/travel-agency-crm" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "supplier-quote-to-proposal",
    showcase: "supplier-import",
    signupNext: "/imports/new",
    metaTitle: "Turn a DMC / Supplier Quote PDF into Your Branded Proposal | tripOS",
    metaDescription:
      "Upload a DMC or supplier quotation (PDF, scan, photo or WhatsApp text). tripOS reads it, you review every field, add your markup and send a proposal under your own brand.",
    keywords: [
      "dmc quote to proposal",
      "supplier quotation to itinerary",
      "convert supplier pdf to travel proposal",
      "white label dmc itinerary",
      "travel quotation software india",
    ],
    eyebrow: "Supplier quote → your proposal",
    h1: "Your DMC sent a PDF. Send your customer your own proposal.",
    intro:
      "Most Indian agents resell packages from DMCs and suppliers. tripOS turns the supplier's **PDF, scan, photo or WhatsApp quote** into a proposal with your logo, your prices and your terms — and keeps the supplier's name, contacts and net rates private.",
    sections: [
      {
        h2: "Upload it the way it arrived",
        body: "A digital PDF, a scanned PDF, a phone photo of a printed quote, or text pasted from email or WhatsApp. AI reads the itinerary, hotels, room types, meal plans, transfers, flights, inclusions, exclusions, cancellation terms and the supplier's prices.",
      },
      {
        h2: "You check every field, side by side",
        body: "The original sits next to what was read. Anything missing, unclear or contradictory is highlighted — a price that isn't stated, hotel nights that don't add up to the trip, a total that doesn't match its lines, a foreign currency without an exchange rate.",
        bullets: [
          "**Nothing is invented.** A missing price stays blank and blocks the proposal until you fill it.",
          "**Every field is editable** before anything reaches the customer.",
          "**Each price shows the words it was read from**, so you can check it against the original.",
        ],
      },
      {
        h2: "Your markup, your price",
        body: "Add a percentage markup, a fixed amount, or a different markup per line; convert USD, AED, THB and other currencies at your own rate; round the selling price. tripOS shows cost, selling price, profit and per-person price as you go.",
      },
      {
        h2: "The customer only ever sees you",
        body: "Supplier branding, contacts, bank details, quote references and B2B wording are removed from everything customer-facing; net rates and margins never appear in the proposal, the PDF or the share link. The cancellation policy and important notes stay, because the customer needs them. The supplier details move to private internal notes for your team.",
      },
      {
        h2: "Then it's a normal tripOS proposal",
        body: "Pick one of eight proposal designs, share a live link or PDF on WhatsApp, and when the customer accepts it becomes a booking with payments and a [GST invoice](/gst-invoicing-for-travel-agents). Supplier offered 3-star and 4-star hotel options? They become [Budget / Standard / Premium options](/travel-package-options) on one link.",
      },
    ],
    faqs: [
      {
        q: "Which files can I upload?",
        a: "PDFs (digital or scanned) and photos (JPG, PNG, WEBP, HEIC) up to 4 MB, or pasted text. Word and Excel quotes: save them as PDF first.",
      },
      {
        q: "Will my customer see the supplier's name or net rates?",
        a: "No. Supplier names, contacts and trade wording are removed from customer-facing text, and costs and margins are never part of the proposal, PDF or link. tripOS also flags anything that still looks like supplier detail before you send.",
      },
      {
        q: "What if the AI reads a price wrong?",
        a: "You review every price next to the original before creating the proposal, and each price shows the text it came from. Prices that aren't stated in the quote are never guessed.",
      },
      {
        q: "Are uploaded quotes kept private?",
        a: "Yes. Originals are stored encrypted, are visible only to your agency's team, and are never shared through customer links.",
      },
      {
        q: "How many quotes can I import?",
        a: "Starter includes 30 AI quote reads a month and Pro includes 200. Digital PDFs and pasted text can still be imported without AI after that; you then fill in more fields yourself.",
      },
    ],
    related: [
      { label: "Budget / Standard / Premium options", href: "/travel-package-options" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-package-options",
    showcase: "package-options",
    metaTitle: "Budget, Standard & Premium Package Options in One Travel Proposal | tripOS",
    metaDescription:
      "Send one proposal with Budget, Standard and Premium options. Customers compare hotels, meals and prices side by side, pick one and accept online. Each option keeps its own cost and margin.",
    keywords: [
      "travel package options proposal",
      "budget standard premium tour package",
      "multiple quote options travel agent",
      "hotel category options itinerary",
      "travel quotation with options",
    ],
    eyebrow: "Package options",
    h1: "Budget, Standard, Premium — one link, the customer picks",
    intro:
      "Indian travellers like to compare. Instead of sending three PDFs, send **one proposal with options**: the same journey with different hotels, rooms, meal plans and extras, each with its own price — and let the customer choose.",
    sections: [
      {
        h2: "Make an option by changing only what differs",
        body: "Start from your itinerary or an imported supplier quote, then duplicate it as an option and change the hotels, room types, meal plans, flights or transfers. The day-by-day stays shared, so there's nothing to retype.",
      },
      {
        h2: "Each option has its own numbers",
        body: "Costs, markup, fixed margins and rounding are set per option, with profit worked out separately for each. Name options as you like and mark one as Recommended or Best value.",
      },
      {
        h2: "A clear comparison for the customer",
        body: "The proposal shows each option's total and per-person price, the stays city by city, meals, flights and transfers, with the differences highlighted. Each option has its own day-by-day view and PDF.",
      },
      {
        h2: "Choose, accept, pay",
        body: "The customer accepts the option they want on the same link. It becomes a booking at the agreed price, with payments, vouchers and a GST invoice as usual — and the accepted version is saved as agreed.",
      },
    ],
    faqs: [
      {
        q: "Do I have to use options?",
        a: "No. A proposal with a single quote works exactly as before; options are there when you want them.",
      },
      {
        q: "Can AI suggest upgrades for a premium option?",
        a: "Yes, as ideas only — such as a higher hotel category or private transfers. AI never adds prices; you check the supplier's rates and availability before adding anything.",
      },
      {
        q: "How many options can one proposal have?",
        a: "Up to four. Most agents use two or three.",
      },
      {
        q: "Is it included in my plan?",
        a: "Yes, package options are included on Starter and Pro at no extra cost.",
      },
    ],
    related: [
      { label: "Supplier quote to proposal", href: "/supplier-quote-to-proposal" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-itinerary-builder",
    metaTitle: "Travel Itinerary Builder for Travel Agents | tripOS",
    metaDescription:
      "Build day-by-day travel itineraries in minutes: AI first draft, edit or regenerate any day, reorder days, photos for every day, 8 branded designs as a web link and PDF.",
    keywords: [
      "travel itinerary builder",
      "itinerary builder for travel agents",
      "day by day itinerary maker",
      "tour itinerary software",
      "itinerary creator india",
    ],
    eyebrow: "Itinerary builder",
    h1: "An itinerary builder that starts with a draft, not a blank page",
    intro:
      "A good itinerary takes an hour in Word. In tripOS the **itinerary builder** gives you a day-by-day draft from the enquiry, and you spend your time on what you know: the right hotel, the right pace, the right price.",
    sections: [
      {
        h2: "Start from the enquiry",
        body: "Type the destination, nights, travellers and style, or paste the client's message as it arrived. You can fix the city and meal plan for each day and list the activities you've planned; the draft keeps them exactly as you set them.",
      },
      {
        h2: "Edit day by day",
        body: "Change any line, regenerate a single day you don't like, move days up or down, or remove one. Each day gets a photo of the place it covers, and the cover photo matches the destination.",
      },
      {
        h2: "Make it look like your agency",
        body: "Pick one of eight proposal designs. Your logo, colours, contact details and terms appear on the web link and the PDF, which reads well on a phone.",
      },
      {
        h2: "Price it and send it",
        body: "Add hotel, transfer and activity costs with your markup in the same trip, then share one link on WhatsApp. Your client sees your selling price, never your costs.",
      },
    ],
    faqs: [
      { q: "Do I have to use AI?", a: "No. You can build every day yourself. Most agents start from the AI draft and edit it." },
      { q: "How many AI itineraries can I make?", a: "Your first one is free. Starter includes 100 a month and Pro is unlimited." },
      { q: "Can I reuse an itinerary for another client?", a: "Yes. Start a new trip for the next client and keep your own wording for days you sell often." },
      { q: "Does it work for domestic trips?", a: "Yes. Kashmir, Kerala, Rajasthan, Goa, the North-East and pilgrimage circuits work the same way as international trips." },
    ],
    related: [
      { label: "AI itinerary generator", href: "/ai-itinerary-generator" },
      { label: "Travel proposal software", href: "/travel-proposal-software" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "ai-itinerary-generator",
    metaTitle: "AI Itinerary Generator for Travel Agencies | tripOS",
    metaDescription:
      "Turn a client's enquiry into a day-by-day itinerary draft with AI, then edit, brand and price it. Built for travel agents: AI never adds prices or activities you didn't plan.",
    keywords: [
      "ai itinerary generator",
      "ai trip planner for travel agents",
      "ai travel itinerary maker",
      "generate itinerary from enquiry",
    ],
    eyebrow: "AI itinerary generator",
    h1: "An AI itinerary generator made for agents, not tourists",
    intro:
      "Consumer AI trip planners write for travellers. tripOS writes a **first draft for you, the agent**: your client's dates, your hotels, your price, under your brand. The AI drafts; you decide.",
    sections: [
      {
        h2: "From a WhatsApp message to a plan",
        body: "Paste the enquiry as it came in. The generator reads the destination, nights, travellers, budget and preferences, and drafts the days in order with a short description of each.",
      },
      {
        h2: "It doesn't make things up where it matters",
        body: "AI never sets prices. When you fix a day's city, meal plan or activities, the draft keeps exactly what you set and adds nothing extra. Everything is a draft until you send it.",
      },
      {
        h2: "Then it's an agent's proposal",
        body: "Edit or regenerate any day, add your costs and markup, choose a design and share a branded link or PDF. Your client never sees the AI, only your proposal.",
      },
      {
        h2: "Try it before you sign up",
        body: "The generator on our homepage drafts a sample plan from any enquiry with no account needed. Sign up to edit, brand and share it.",
      },
    ],
    faqs: [
      { q: "Is the first itinerary free?", a: "Yes: your first proposal is free to build and send. Then a 7-day free trial with nothing charged for the plan (Razorpay's ₹5 autopay check is refunded); Starter includes 100 AI itineraries a month and Pro is unlimited." },
      { q: "Will the AI invent hotels or prices?", a: "It never adds prices. Hotel and activity suggestions are ideas for you to check; you choose what goes into the proposal." },
      { q: "Does my client know it was drafted with AI?", a: "The proposal shows your agency and your wording. You review and edit it before it's sent." },
      { q: "Can it read a supplier's quote instead?", a: "Yes, that's a separate tool: upload the supplier's PDF and it becomes your branded proposal." },
    ],
    related: [
      { label: "Travel itinerary builder", href: "/travel-itinerary-builder" },
      { label: "Supplier quote to proposal", href: "/supplier-quote-to-proposal" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "travel-quotation-software",
    metaTitle: "Travel Quotation Software for Tour Operators in India | tripOS",
    metaDescription:
      "Make travel quotations with item-wise costs, percentage and fixed markup, discounts and rounding. Clients see a clean per-person price; you see the profit. Share by link or PDF.",
    keywords: [
      "travel quotation software",
      "tour package quotation software",
      "travel agent quotation maker",
      "holiday package quotation format",
    ],
    eyebrow: "Quotation software",
    h1: "Travel quotations with your margin worked out, and kept private",
    intro:
      "A travel quotation has two audiences: you need the costs and the profit, your client needs one clear price. tripOS **quotation software** keeps both views of the same quote, so you never send a spreadsheet by mistake.",
    sections: [
      {
        h2: "Cost every line",
        body: "Hotels, transfers, sightseeing, flights, visas and extras as separate lines. Set a markup percentage for the whole quote, override it on any line, add a fixed amount on top, apply a discount and round the final price up to a step you choose.",
      },
      {
        h2: "See your profit before you send",
        body: "The quote shows total cost, markup, discount, rounding and profit. Your client's view shows only selling amounts by category, per person and in total, so your markup can't be worked out.",
      },
      {
        h2: "Several options on one quote",
        body: "Quote Budget, Standard and Premium together; each option keeps its own costs and margin, and your client compares them on one link.",
      },
      {
        h2: "From yes to invoice",
        body: "When the client accepts online, the quote becomes a booking at the agreed price, with payment collection, vouchers and a GST invoice from the same record.",
      },
    ],
    faqs: [
      { q: "Can I import costs from a supplier's quote?", a: "Yes. Upload the supplier's PDF and its prices become the cost lines of your quote, ready for your markup." },
      { q: "Does it handle GST?", a: "Invoices support GST at 5% on the package (without input credit), 18% on a service fee or margin, or exempt, as set in your agency settings." },
      { q: "Can my client pay online?", a: "Yes. You can share a payment link for the booking and record payments against it." },
      { q: "What does it cost?", a: "Starter is ₹1,499 a month per agency (about ₹50 a day), with your first itinerary free and a 7-day trial." },
    ],
    related: [
      { label: "Package costing calculator", href: "/tools/package-cost-calculator" },
      { label: "GST invoicing for travel agents", href: "/gst-invoicing-for-travel-agents" },
      ...RELATED_COMMON,
    ],
  },
  {
    slug: "tour-package-costing",
    metaTitle: "Tour Package Costing for Travel Agents: Markup, GST & Profit | tripOS",
    metaDescription:
      "How to cost a tour package: per-person costs, markup vs margin, GST on packages and service fees, and rounding. With a free package costing calculator.",
    keywords: [
      "tour package costing",
      "package costing for travel agents",
      "travel package markup calculation",
      "tour package profit margin",
    ],
    eyebrow: "Package costing",
    h1: "Tour package costing: get the margin right before you quote",
    intro:
      "Most pricing mistakes in a tour package come from three places: mixing up **markup and margin**, forgetting GST, and rounding the wrong way. Here is how to cost a package properly, and how tripOS does the arithmetic for you.",
    sections: [
      {
        h2: "Markup is not margin",
        body: "A 20% markup on a ₹50,000 cost gives a ₹60,000 price and ₹10,000 profit, which is a 16.7% margin, not 20%. Decide which one you are targeting before you quote, especially when you compare your price with another agent's.",
      },
      {
        h2: "Add GST the way you invoice",
        body: "Tour operators commonly charge 5% GST on the full package value without input tax credit, or 18% on a service fee or margin. The right choice depends on your registration and how you bill; confirm it with your accountant, then set it once in tripOS.",
      },
      {
        h2: "Round up, not down",
        body: "Clients like round numbers, but rounding down quietly eats your margin. Round the final price up to the nearest ₹100 or ₹500 and keep the difference as profit.",
      },
      {
        h2: "Let the quote do the sums",
        body: "In tripOS each cost line can carry its own markup, the whole quote can add a fixed amount, discount and rounding, and the profit is shown before you send. Your client sees the selling price only.",
      },
    ],
    faqs: [
      { q: "Is there a calculator I can use without signing up?", a: "Yes, the free package costing calculator works in your browser and doesn't store anything." },
      { q: "Should I quote per person or per couple?", a: "Show both where you can. tripOS shows the total and the per-person price on every proposal." },
      { q: "Is this tax advice?", a: "No. GST treatment depends on your registration and how you invoice; check with your accountant." },
      { q: "Can tripOS keep my costs private?", a: "Yes. Costs, markup and profit stay in your workspace; the client's link and PDF show selling prices only." },
    ],
    related: [
      { label: "Package costing calculator", href: "/tools/package-cost-calculator" },
      { label: "Travel quotation software", href: "/travel-quotation-software" },
      ...RELATED_COMMON,
    ],
  },
];

export const SEO_LANDING_SLUGS = SEO_LANDINGS.map((l) => l.slug);

export function getSeoLanding(slug: string): SeoLandingContent | undefined {
  return SEO_LANDINGS.find((l) => l.slug === slug);
}

/** Build Next metadata for a landing slug. */
export function seoLandingMetadata(slug: string): Metadata {
  const l = getSeoLanding(slug);
  if (!l) return {};
  return {
    // Absolute → bypass the layout's "%s · tripOS" template (metaTitle already
    // ends in "| tripOS"), so we don't double-brand the title.
    title: { absolute: l.metaTitle },
    description: l.metaDescription,
    keywords: l.keywords,
    alternates: { canonical: `/${l.slug}` },
    // Each landing's own card (app/[slug]/opengraph-image.tsx renders it for
    // every slug, including the ones with their own folder). Named explicitly:
    // an openGraph object here would otherwise drop the file-based image.
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_IN",
      title: l.metaTitle,
      description: l.metaDescription,
      url: `${siteUrl()}/${l.slug}`,
      images: [{ url: `/${l.slug}/opengraph-image`, width: 1200, height: 630, alt: l.h1 }],
    },
    twitter: { card: "summary_large_image", title: l.metaTitle, description: l.metaDescription },
  };
}
