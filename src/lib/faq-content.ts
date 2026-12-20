import { standardStarterPrice, standardProPrice } from "@/lib/plans";
// Public marketing FAQ — one source of truth, consumed by both the rendered
// accordion (components/marketing/faq.tsx) and the FAQPage JSON-LD on the home
// page (so the answers search engines/AI agents read always match the page).

export type FaqItem = { q: string; a: string };

export const MARKETING_FAQS: FaqItem[] = [
  {
    q: "How long does it take to get set up?",
    a: "Minutes. Sign up, add your agency details and logo, and you can generate your first AI itinerary and send a branded proposal the same day. No onboarding calls, no implementation fees.",
  },
  {
    q: "Do I need a card to try tripOS?",
    a: "Not to sign up or build your first itinerary. To open it in full, share proposals, download PDFs or create more trips, start the 7-day free trial by picking a plan and approving autopay on Razorpay. Nothing is charged for 7 days, though your bank may place a small verification charge and refund it. Cancel in Billing before day 7 and you pay nothing.",
  },
  {
    q: "Do I need a demo or an onboarding call?",
    a: "No. Try the interactive guide on this page, then follow the step-by-step guides in the Help centre — they cover everything from your first proposal to GST invoices. If you get stuck, send us a message from the Contact page.",
  },
  {
    q: "Is it built for Indian travel agencies?",
    a: "Yes — GST-compliant tax invoices, INR pricing, WhatsApp-first communication and Indian payment gateways are first-class, not afterthoughts. It's made for how agencies here actually sell.",
  },
  {
    q: "Will my customer data be safe?",
    a: "Every agency's data is isolated and access is role-based (Owner, Staff, Viewer). Customers only ever see customer-safe proposals — your cost, markup and margins never leave your workspace.",
  },
  {
    q: "Can my whole team use it?",
    a: "Absolutely. Invite agents with the right role, assign leads, and track performance per agent. Plans scale with your team as you grow.",
  },
  {
    q: "What if I already use spreadsheets and WhatsApp?",
    a: "Most agencies that switch were doing exactly that. Import your client list from Excel or Google Sheets as a CSV in a minute, then tripOS replaces the scattered mess with one flow — and you can keep using WhatsApp, except now proposals, invoices and reminders go out branded and tracked.",
  },
  {
    q: "Can I turn a DMC's or supplier's quote into my own proposal?",
    a: "Yes. Upload the supplier's PDF, a scan, a phone photo or pasted WhatsApp text. AI reads the itinerary, hotels and prices, you check each field beside the original and set your markup, and tripOS creates a proposal under your brand. The supplier's name, contacts and net rates never reach your customer, and prices the quote doesn't state are never guessed.",
  },
  {
    q: "Can I offer Budget, Standard and Premium options in one proposal?",
    a: "Yes. Add up to four options to one proposal, each with its own hotels, extras, price and margin. The customer compares them on one link and accepts the one they want, which becomes the booking.",
  },
  {
    q: "How much does tripOS cost?",
    a: `tripOS starts at ${standardStarterPrice}/month for Starter and ${standardProPrice}/month for Pro, billed per agency (not per seat). Every plan begins with a 7-day free trial, and you can cancel anytime.`,
  },
  {
    q: "How is tripOS different from Sembark or helloGTX?",
    a: "tripOS is AI-first and proposal-led: the enquiry-to-proposal moment that wins the booking sits at the centre, with CRM, GST invoicing, WhatsApp, payments and operations flowing from it. It's built for small and owner-led agencies that want a modern, all-in-one tool with transparent INR pricing and self-serve setup, rather than an enterprise rollout.",
  },
  {
    q: "Can I just use a generic CRM like Zoho or HubSpot instead?",
    a: "You can, but generic CRMs aren't built for travel — no AI itineraries, no travel proposals, no GST tax invoicing and no vouchers, so you end up bolting on several tools. tripOS is travel-native out of the box, so it works on day one without weeks of configuration.",
  },
  {
    q: "Can I send proposals and invoices on WhatsApp?",
    a: "Yes. One tap opens WhatsApp with your branded proposal or GST invoice link and a ready-to-send message, straight to your client's number — no WhatsApp Business API setup needed. Sending directly from tripOS with templates and automations is available on custom plans.",
  },
];
