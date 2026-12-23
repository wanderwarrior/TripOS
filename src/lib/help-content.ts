// In-app Help centre content. Pure data so the Help pages stay simple and
// adding a new guide is a one-object edit. Icons are referenced by string
// key (resolved in the page) so this file is safe to import anywhere.

import { WHATSAPP_API_ENABLED } from "@/lib/features";

export type HelpIconKey =
  | "rocket"
  | "users"
  | "compass"
  | "fileText"
  | "wallet"
  | "messageCircle"
  | "building"
  | "barChart"
  | "creditCard";

export type HelpCategory = {
  id: string;
  title: string;
  description: string;
  icon: HelpIconKey;
};

export type HelpStep = {
  heading?: string;
  body: string;
};

export type HelpArticle = {
  slug: string;
  categoryId: string;
  title: string;
  summary: string;
  steps: HelpStep[];
  tip?: string;
};

export type HelpFaq = {
  q: string;
  a: string;
};

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: "getting-started",
    title: "Getting started",
    description: "Set up your agency, team and channels.",
    icon: "rocket",
  },
  {
    id: "contacts",
    title: "Contacts & pipeline",
    description: "Capture leads and move them to booked.",
    icon: "users",
  },
  {
    id: "trips",
    title: "Trips & itineraries",
    description: "Build and shape the journey.",
    icon: "compass",
  },
  {
    id: "quotes",
    title: "Quotes & proposals",
    description: "Price the trip and win the deal.",
    icon: "fileText",
  },
  {
    id: "payments",
    title: "Bookings & payments",
    description: "Confirm bookings and get paid.",
    icon: "wallet",
  },
  {
    id: "comms",
    title: "WhatsApp & messaging",
    description: "Reach customers where they are.",
    icon: "messageCircle",
  },
  {
    id: "operations",
    title: "Operations & vendors",
    description: "Run the trip behind the scenes.",
    icon: "building",
  },
  {
    id: "account",
    title: "Account, plan & billing",
    description: "Team, roles, plans and reports.",
    icon: "creditCard",
  },
];

const CONNECT_WHATSAPP_ARTICLE: HelpArticle = {
  slug: "connect-whatsapp",
  categoryId: "getting-started",
  title: "Connect WhatsApp",
  summary:
    "tripOS sends proposals, invoices and reminders over the WhatsApp Cloud API.",
  steps: [
    {
      heading: "Set up a Meta Business + WhatsApp number",
      body: "You'll need a verified Meta Business account and a WhatsApp Business phone number.",
    },
    {
      heading: "Add your credentials",
      body: "Your access token, phone number ID and webhook verify token go into the app's environment configuration.",
    },
    {
      heading: "Get templates approved",
      body: "Business-initiated messages outside the 24-hour window need Meta-approved templates. Submit them in your Meta dashboard.",
    },
  ],
  tip: "Until templates are approved you can still reply within 24 hours of a customer message, and use the 'open in WhatsApp' links anywhere a phone number is present.",
};

const SHARE_WHATSAPP_ARTICLE: HelpArticle = {
  slug: "share-on-whatsapp",
  categoryId: "comms",
  title: "Share on WhatsApp",
  summary:
    "Send proposals, invoices and payment links from your own WhatsApp — one tap, no setup.",
  steps: [
    {
      heading: "Tap the WhatsApp button",
      body: "On a quote (Send proposal → WhatsApp), an issued invoice (Send on WhatsApp) or a contact (WhatsApp), tripOS opens WhatsApp with the message and link ready.",
    },
    {
      heading: "Check and press send",
      body: "On your phone it opens the WhatsApp app; on a computer, WhatsApp Web or Desktop. The chat opens straight to your client when their number is saved — otherwise pick the chat yourself.",
    },
    {
      heading: "See when they open it",
      body: "Proposal links are tracked, so the quote shows when your client has viewed it.",
    },
  ],
  tip: "Nothing to connect — it uses your own WhatsApp.",
};

// WhatsApp Cloud API sending is a custom-plan feature (lib/features): the
// self-serve product documents click-to-chat sharing instead.
const WHATSAPP_ARTICLE = WHATSAPP_API_ENABLED
  ? CONNECT_WHATSAPP_ARTICLE
  : SHARE_WHATSAPP_ARTICLE;

export const HELP_ARTICLES: HelpArticle[] = [
  // --- Getting started ---
  {
    slug: "first-proposal",
    categoryId: "getting-started",
    title: "Create and send your first proposal",
    summary: "Start from a WhatsApp enquiry, try a design, subscribe and send your client a link.",
    steps: [
      { heading: "Start in Dashboard", body: "Paste the destination, dates, number of travellers, budget and special requests. Omit private identifiers. To practise first, use the sample in Help. It does not use your free itinerary." },
      { heading: "Review the itinerary", body: "Generate once and check each day. Choose a style. Reopen your saved trip from Dashboard whenever you are ready." },
      { heading: "Unlock delivery", body: "Select See plans. The agency owner selects Starter or Pro, reviews the monthly amount and approves recurring payment on Razorpay. Return to Billing and refresh payment status. If payment is pending, check its status before trying again." },
      { heading: "Prepare your quote", body: "Open the saved trip, select Plan & Quote, add supplier costs and markup, check the final price and press Save. Check dates, availability, inclusions and exclusions before sharing." },
      { heading: "Send to your client", body: "Choose Share link and paste the link into WhatsApp, or use PDF from the proposal preview. A WhatsApp integration is optional for copied links." },
    ],
    tip: "To stop future charges, open Billing, expand Cancel subscription and confirm cancellation.",
  },
  {
    slug: "set-up-your-agency",
    categoryId: "getting-started",
    title: "Set up your agency profile",
    summary:
      "Add your legal name, GSTIN, logo and contact details — these power your invoices and proposals.",
    steps: [
      {
        heading: "Open agency settings",
        body: "Click your avatar (top-right) → Agency settings.",
      },
      {
        heading: "Fill in identity & GST",
        body: "Add your legal/trade name, GSTIN, address and default GST scheme. These are frozen onto each invoice when you issue it.",
      },
      {
        heading: "Upload your logo",
        body: "Your logo appears across proposals (hero, every section, closing) and on invoices and vouchers.",
      },
    ],
    tip: "Set proposal branding separately under avatar → Proposal branding to pick a template, accent colour and which sections customers see.",
  },
  {
    slug: "invite-your-team",
    categoryId: "getting-started",
    title: "Invite your team & set roles",
    summary:
      "Add staff with the right level of access. Owners manage everything; Staff run day-to-day; Viewers are read-only.",
    steps: [
      {
        heading: "Go to Team",
        body: "Avatar → Team (Owners only).",
      },
      {
        heading: "Send an invite",
        body: "Enter the person's email and pick a role. We email them a link to set their password and join (valid for 14 days). Under Pending invites you can resend the email, or copy the link and share it on WhatsApp.",
      },
      {
        heading: "Understand the roles",
        body: "Owner: full control incl. billing & team. Staff: all CRM/trip/quote/invoice/WhatsApp actions. Viewer: read-only (good for accountants or advisors).",
      },
    ],
    tip: "Your plan sets how many seats you have — Starter includes 3, Pro includes 15. Upgrade from Billing if you hit the limit.",
  },
  WHATSAPP_ARTICLE,

  // --- Contacts ---
  {
    slug: "add-and-manage-contacts",
    categoryId: "contacts",
    title: "Add and manage contacts",
    summary:
      "A contact is the person/household you work with — it holds the inquiry, billing identity, travellers and trip history.",
    steps: [
      { heading: "Add a contact", body: "Contacts → New contact. Capture name, phone, email, source and the trip inquiry." },
      { heading: "Import your client list", body: "Contacts → Import CSV. Save your Excel or Google Sheets list as CSV with a Name column (Phone, Email, Destination and Notes are optional). Contacts whose phone or email is already in tripOS are skipped, so importing the same sheet twice is safe." },
      { heading: "Switch views", body: "Use Board / Table at the top right. Board is your pipeline kanban; Table is for sorting and scanning." },
      { heading: "Open a profile", body: "Click any contact to see their timeline, trips, tasks and traveller profiles." },
    ],
  },
  {
    slug: "move-contacts-pipeline",
    categoryId: "contacts",
    title: "Move contacts through the pipeline",
    summary:
      "Drag a card between columns on the Board to update its status — it saves automatically.",
    steps: [
      { body: "Open Contacts and stay on the Board view." },
      { body: "Press and drag a card anywhere on the card to another column." },
      { body: "The status updates instantly and is logged on the contact's timeline." },
    ],
    tip: "The whole card is a drag handle. A normal click (without dragging) still opens the contact.",
  },
  {
    slug: "traveller-profiles",
    categoryId: "contacts",
    title: "Traveller profiles & passports",
    summary:
      "Store passports, dates of birth, dietary needs and loyalty numbers once — reuse on every trip.",
    steps: [
      { heading: "Open the Travellers tab", body: "On a contact's profile, open the Travellers tab and add each traveller." },
      { heading: "Capture passport details", body: "Add passport number and expiry — you'll get an amber warning when a passport expires within 6 months, red if expired." },
      { heading: "Link companions", body: "Mark one traveller as primary and add spouse/children/companions to the same contact." },
    ],
  },

  // --- Trips ---
  {
    slug: "create-a-trip",
    categoryId: "trips",
    title: "Create a trip",
    summary:
      "Two ways: the quick wizard for a fresh idea, or a detailed brief when you already know the plan.",
    steps: [
      { heading: "Quick wizard", body: "Trips → New trip → Quick wizard. Answer a few prompts (destination, days, travellers, style) and AI drafts a day-by-day itinerary." },
      { heading: "Detailed brief", body: "Switch to the Detailed brief tab and paste the full plan in plain language (e.g. '4N5D Shimla-Manali, 2N+2N, BB+D, day 1 local…'). AI builds exactly that." },
      { heading: "From a contact", body: "Open a contact and click Create trip to link the trip to them automatically." },
    ],
    tip: "Started a trip without linking a contact? Open it and use 'Link to contact' in the header — it threads the trip into that contact's timeline and reporting.",
  },
  {
    slug: "edit-itinerary",
    categoryId: "trips",
    title: "Edit the day-by-day itinerary",
    summary:
      "Refine the AI draft — hotels, activities, meals and notes — in the Plan editor.",
    steps: [
      { body: "Open the trip → Plan & Quote tab → the itinerary editor." },
      { body: "Edit any day's title, summary, hotel, meal plan and activities. Add or remove days with the day controls." },
      { body: "Use 'Regenerate' on a single day to have AI rewrite just its prose around your facts." },
    ],
  },
  {
    slug: "flights-and-trains",
    categoryId: "trips",
    title: "Add flights & trains",
    summary: "Capture travel segments with times, PNRs and seats.",
    steps: [
      { body: "In the Plan editor, open the Travel / segments section and add a flight or train." },
      { body: "Arrival must be after departure. The day number is derived automatically from the departure date relative to the trip start." },
    ],
  },

  // --- Quotes & proposals ---
  {
    slug: "build-a-quote",
    categoryId: "quotes",
    title: "Build a quote",
    summary:
      "Add line items with costs, set your markup, and the selling price + margin compute live.",
    steps: [
      { heading: "Add line items", body: "In the Quote panel, add items by category (Land package, Hotel, Transport, Activities, Flights, Other) with a description and cost." },
      { heading: "Pull from itinerary", body: "Click 'Pull from itinerary' to auto-add hotels, activities and flights from the trip — fill in the costs after." },
      { heading: "Set markup & discount", body: "Adjust markup % and discount (toggle ₹ or %). Add a fixed markup in ₹ or round the selling price up if you like. Selling price, profit and margin update instantly. Toggle Total / Per person." },
      { heading: "Foreign currency and item markup", body: "Tap '₹ / FX' on a line to enter the supplier's price in its currency, the units (e.g. 2 adults) and your exchange rate; the ₹ cost is worked out for you. You can also give that line its own markup %." },
    ],
    tip: "Quotes autosave while you edit. Use 'Internal notes' for operator-only context (haggle limits, reminders) — it never reaches the customer.",
  },
  {
    slug: "import-supplier-quote",
    categoryId: "quotes",
    title: "Turn a supplier quote into your proposal",
    summary:
      "Upload a DMC's PDF, scan, photo or WhatsApp text, check what was read beside the original, set your markup and create a branded proposal.",
    steps: [
      { heading: "Upload", body: "Open Supplier quotes in the sidebar (or New trip → From supplier quote, or 'Import supplier quote' on a trip). Choose the PDF or photo, or paste the quote's text. Files up to 4 MB; Word or Excel quotes: save as PDF first." },
      { heading: "Check every field", body: "The original is on the left and what was read is on the right. Red marks something missing, amber something to check, purple a contradiction (like hotel nights that don't add up). Tap an item in 'Things to check' to jump to the field. Each price shows the words it was read from." },
      { heading: "Never guess a price", body: "A price the quote doesn't state stays blank and blocks the proposal. Ask the supplier, then type it in — or remove the line." },
      { heading: "Set your price", body: "In 'Your pricing' set the markup %, an optional fixed markup and rounding. Prices in USD, AED, THB and other currencies need the exchange rate you'll actually pay. A line can have its own markup. Cost, selling price, profit and per-person price update as you type." },
      { heading: "Create the proposal", body: "Click 'Create branded proposal'. tripOS makes the trip, the day-by-day itinerary and the quote. If the supplier offered hotel options, each becomes a package option on one link." },
    ],
    tip: "Supplier names, contacts, bank details and B2B notes are removed from customer-facing text and kept in the quote's internal notes. Before you create the proposal, tripOS lists anything that still looks like supplier detail.",
  },
  {
    slug: "package-options",
    categoryId: "quotes",
    title: "Offer Budget, Standard and Premium options",
    summary:
      "Send one proposal with up to four options. Each has its own hotels, prices and margin; the customer compares them and accepts one.",
    steps: [
      { heading: "Create options", body: "Open a draft quote on the trip and click 'Offer Budget · Standard · Premium'. Rename the options if you like. The quote becomes the first option and is copied for the others." },
      { heading: "Change only what differs", body: "Switch to an option's tab. Under 'Hotels in this option' type a different hotel, room or meal plan for a stay (leave it blank to keep the trip's). Then change that option's line items and markup in the quote below." },
      { heading: "Highlight one", body: "Mark an option as Recommended or Best value, and add a few 'what this option adds' lines. 'Upgrade ideas' suggests possible upgrades without prices: check supplier rates before adding any." },
      { heading: "Send and accept", body: "Send the proposal as usual. The customer sees a comparison, opens each option's day-by-day and accepts one. It becomes a booking at that option's price, and the agreed version is saved." },
    ],
    tip: "A quote without options works exactly as before. Delete an option or move it left and right from its tab.",
  },
  {
    slug: "send-proposal",
    categoryId: "quotes",
    title: "Customise & send the proposal",
    summary:
      "Preview the branded, customer-safe proposal and share it as a link, PDF or on WhatsApp.",
    steps: [
      { body: "On the trip, click 'Preview proposal' to see exactly what the customer will see." },
      { body: "Share the link, download a real PDF, or hit 'Send on WhatsApp'." },
      { body: "The customer can accept the quote online from the shared link." },
    ],
    tip: "Cost, markup and profit never appear on the proposal — only the selling price, broken down by category.",
  },
  {
    slug: "proposal-branding",
    categoryId: "quotes",
    title: "Proposal branding & templates",
    summary: "Pick a template, accent colour and which sections customers see.",
    steps: [
      { body: "Avatar → Proposal branding (Owners)." },
      { body: "Choose a template (Classic / Editorial / Minimal), set an accent colour and cover style." },
      { body: "Toggle sections (at-a-glance, inclusions, terms) and add a closing sign-off. A live preview shows your changes." },
    ],
  },

  // --- Operations & vendors ---
  {
    slug: "build-your-vendor-list",
    categoryId: "operations",
    title: "Build your vendor list",
    summary:
      "Keep every hotel, cab operator, guide and DMC you book in one place, ready to assign to trips.",
    steps: [
      { heading: "Add a vendor", body: "Vendors → New vendor. Enter the name, type (Hotel, Transport, Driver, Guide, Activity, DMC), phone, email, city, GSTIN and payment terms." },
      { heading: "Import your supplier list", body: "Vendors → Import CSV. Save your Excel or Google Sheets list as CSV with a Name column. Type, Phone, WhatsApp, Email, City, GSTIN, Payment terms and Notes are optional; without a Type column, tripOS guesses it from the name (\"Seaview Resort\" becomes Hotel). Vendors already in tripOS with the same phone, email, or name and city are skipped, so importing the same sheet twice is safe." },
      { heading: "Mark favourites", body: "Click the star on a vendor to mark it preferred. Preferred vendors show first when you assign suppliers to a trip." },
      { heading: "Assign to trips", body: "In Operations, assign vendors to a booking to track confirmations, vouchers and what you owe each supplier." },
    ],
  },
  // --- Bookings & payments ---
  {
    slug: "accept-quote-booking",
    categoryId: "payments",
    title: "Turn an accepted quote into a booking",
    summary:
      "Accepting a quote creates the booking and seeds vendor assignments automatically.",
    steps: [
      { body: "In the Quote panel, click Accept (or the customer accepts from the shared proposal)." },
      { body: "A booking is created, the trip moves to Booked, and draft vendor assignments are generated from the quote." },
      { body: "The Booking panel appears at the top of the trip with the balance and payment tools." },
    ],
  },
  {
    slug: "record-a-payment",
    categoryId: "payments",
    title: "Record a payment",
    summary: "Log payments you collect offline (cash, bank transfer, UPI).",
    steps: [
      { body: "On the Booking panel, click 'Add payment'." },
      { body: "Enter the amount, type (advance/partial/final) and method. The paid total and progress bar update." },
    ],
  },
  {
    slug: "collect-payment-online",
    categoryId: "payments",
    title: "Collect payment online",
    summary:
      "Generate a Razorpay payment link, send it on WhatsApp, and it's recorded automatically when paid.",
    steps: [
      { heading: "Create a link", body: "On a booking with a pending balance, click 'Collect payment', enter the amount and create the link." },
      { heading: "Send it", body: "Copy the link or hit 'Send on WhatsApp'. The customer pays on Razorpay's secure page." },
      { heading: "Auto-reconcile", body: "When they pay, the payment is recorded against the booking and the balance updates — no manual entry." },
    ],
    tip: "Don't see 'Collect payment'? You need an accepted booking with a balance still owing, and your Razorpay keys configured.",
  },
  {
    slug: "generate-gst-invoice",
    categoryId: "payments",
    title: "Generate a GST invoice",
    summary: "Issue a numbered, GST-compliant tax invoice from a booking.",
    steps: [
      { body: "On the Booking panel, click 'Generate tax invoice' to create a draft." },
      { body: "Review the line items, tax scheme and place of supply, then Issue to lock the invoice number." },
      { body: "Download the PDF or send it on WhatsApp." },
    ],
  },

  // --- Account / plan ---
  {
    slug: "plans-and-billing",
    categoryId: "account",
    title: "Plans, free trial & billing",
    summary: "How the free trial works, plan limits and billing.",
    steps: [
      { body: "New agencies get their first proposal free: open every day, edit it, add your price, and share it as a client link or PDF. To create more trips, the owner starts a 7-day free trial in Billing: pick Starter or Pro and approve autopay on Razorpay. Nothing is charged for the plan today; Razorpay takes ₹5 to check your payment method and refunds it automatically. AI rewrites of a day are part of the trial." },
      { body: "Settings → Billing (or Upgrade in the sidebar) shows your current plan, trial dates and seat usage." },
      { body: "Starter includes 3 seats; Pro includes 15 plus Reports." },
      { heading: "When the trial ends", body: "On day 7 the plan you picked starts and the first month is charged through autopay. We email the owner two days before, and the bank sends its own notice before each debit. Cancel in Billing before day 7 and nothing is charged; your trial still runs to its end date. After that, cancel future renewals at any time and access continues through the paid period." },
      { heading: "Earlier trials", body: "Agencies that started on a dated free trial keep their access until its end date." },
    ],
  },
  {
    slug: "reading-reports",
    categoryId: "account",
    title: "Reading your reports",
    summary:
      "The Reports dashboard (Pro) shows your funnel, revenue, margins, agents and lead sources.",
    steps: [
      { body: "Open Reports from the sidebar and pick a date range." },
      { body: "Review the conversion funnel, revenue trend, lead-source ROI and agent performance." },
    ],
    tip: "Reports is a Pro feature. On Starter you'll see an upgrade prompt.",
  },
];

export const HELP_FAQS: HelpFaq[] = [
  WHATSAPP_API_ENABLED
    ? {
        q: "My WhatsApp message won't send",
        a: "Check that WhatsApp is connected (valid access token) and that you're either replying within 24 hours of the customer's last message or using a Meta-approved template. Outside the 24-hour window, free-text messages are blocked by Meta — use the 'open in WhatsApp' link as a fallback.",
      }
    : {
        q: "WhatsApp doesn't open when I tap the WhatsApp button",
        a: "tripOS opens WhatsApp (or WhatsApp Web on a computer) in a new tab with the message ready. Allow pop-ups for tripOS, and make sure WhatsApp is installed or you're signed in to WhatsApp Web. Check the client's number includes the country code (e.g. +91).",
      },
  {
    q: "I can't see the 'Collect payment' button",
    a: "It only appears on a booking that has a pending balance — so the quote must be accepted (creating a booking) and not fully paid. It also requires your Razorpay keys to be configured; until then it shows a setup hint.",
  },
  {
    q: "Reports is locked / asking me to upgrade",
    a: "Reports is a Pro feature. Starter does not include reports. Upgrade from avatar → Billing & plan.",
  },
  {
    q: "A page won't load or shows an error",
    a: "First refresh the page. If it persists, sign out and back in. If you're self-hosting in development, a stale build cache can cause this — restart the dev server. Still stuck? Contact support with the page URL.",
  },
  {
    q: "I forgot my password",
    a: "On the sign-in page, click 'Forgot password?', enter your email, and follow the reset link we send (valid for 1 hour).",
  },
  {
    q: "A trip isn't showing in Reports or a contact's history",
    a: "The trip probably isn't linked to a contact. Open the trip and use 'Link to contact' in the header — that threads it into the contact's timeline, lifetime value and source attribution.",
  },
  {
    q: "Dragging a contact card did nothing",
    a: "Make sure you're on the Board view (not Table). Press and drag anywhere on the card to another column; a quick click just opens the contact.",
  },
];

export function articleBySlug(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}

export function categoryById(id: string): HelpCategory | undefined {
  return HELP_CATEGORIES.find((c) => c.id === id);
}

export function articlesInCategory(categoryId: string): HelpArticle[] {
  return HELP_ARTICLES.filter((a) => a.categoryId === categoryId);
}
