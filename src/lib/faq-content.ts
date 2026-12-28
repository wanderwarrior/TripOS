import { PLANS, standardStarterPrice, standardProPrice } from "@/lib/plans";
// Public marketing FAQ — one source of truth, consumed by both the rendered
// list on the home page (components/marketing/home/objections.tsx) and the
// FAQPage JSON-LD (so the answers search engines/AI agents read always match
// the page). Answers describe what the app does today: check them against the
// Help Centre, the Terms and lib/plans before changing them.

export type FaqItem = { q: string; a: string };

/** The questions agents ask before signing up, shown first. */
export const TOP_FAQ_COUNT = 12;

export const MARKETING_FAQS: FaqItem[] = [
  {
    q: "What exactly is free?",
    a: "Your first quotation. Sign up without a card. Make one quotation from a customer's enquiry or a supplier's PDF. Add your price and send it to your customer as a link or PDF, with your agency's name. For more quotations, start the 7-day free trial.",
  },
  {
    q: "Do I need a card to try tripOS?",
    a: "No, not to sign up or to send your first quotation. For more, start the 7-day free trial: pick a plan and set up autopay on Razorpay. You pay nothing for the plan for 7 days. Razorpay takes ₹5 to check your payment details and gives it back. Cancel in Billing before day 7 and you pay nothing.",
  },
  {
    q: "Can my customer see my supplier rates?",
    a: "No. Your customer sees only your selling price. Your cost, markup and profit stay in your account. When you use a supplier's PDF, your customer never sees the supplier's name, contact details or net rates.",
  },
  {
    q: "Can I use my own logo?",
    a: "Yes. Add your logo, agency name and contact details once. They appear on your quotations, PDFs and invoices. Quotations also show a small “Crafted with tripOS” line at the end.",
  },
  {
    q: "Can I edit the itineraries tripOS writes?",
    a: "Yes, everything. Change days, hotels, rooms, meals, activities and photos. Move or remove days, or write your own text. During the free trial and on a plan, AI can also rewrite a day for you.",
  },
  {
    q: "Can I import supplier PDFs?",
    a: `Yes. PDFs, scans, phone photos of printed quotes, and text from email or WhatsApp. tripOS finds the hotels, days and prices. You check each detail with the original before you add your price. If a price is missing, it stays blank: tripOS never guesses it. Starter includes ${PLANS.STARTER.supplierImportsPerMonth} supplier quotes a month and Pro ${PLANS.PRO.supplierImportsPerMonth}.`,
  },
  {
    q: "Can I offer Budget, Standard and Premium options in one quotation?",
    a: "Yes. Add up to four options to one quotation, each with its own hotels, extras and price. The customer compares them on one link and accepts one. That option becomes the booking.",
  },
  {
    q: "Can I share quotations on WhatsApp?",
    a: "Yes. One tap opens WhatsApp with your quotation link and a ready message. It goes from your own WhatsApp number, with nothing to set up. Invoices work the same way. You can also download the quotation as a PDF.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. tripOS works in your phone's browser. Copy the enquiry from WhatsApp, make the quotation and send it back, all on your phone. There is no app to download.",
  },
  {
    q: "Can my staff use it?",
    a: `Yes. Add them as Owner, Staff or Viewer, and give each person their own enquiries and trips. Starter includes ${PLANS.STARTER.seats} people and Pro ${PLANS.PRO.seats}. You pay per agency, not per person.`,
  },
  {
    q: "What happens when my subscription ends?",
    a: "Nothing is deleted. Your trips, customers and invoices stay in your account. To edit, send or download quotations again, pick a plan in Billing. If you cancel a paid plan, you can keep using it until the end of the month you paid for.",
  },
  {
    q: "Do I need technical knowledge?",
    a: "No. If you can use WhatsApp, you can use tripOS. Sign up, add your logo and make your first quotation the same day. Step-by-step guides are in the Help Centre, and you can message us from the Contact page.",
  },
  {
    q: "How much does tripOS cost?",
    a: `Starter is ${standardStarterPrice} a month and Pro ${standardProPrice} a month. One price per agency, not per person. Prices do not include taxes such as GST. Your first quotation is free, every plan starts with a 7-day free trial, and you can cancel any time.`,
  },
  {
    q: "Will my customer data be safe?",
    a: "Each agency's data is kept separate, and you choose what each staff member can do (Owner, Staff or Viewer). Customers see only the quotation. Your cost, markup and margin never leave your account.",
  },
  {
    q: "What if I already use spreadsheets and WhatsApp?",
    a: "That's fine. Bring your customer list from Excel or Google Sheets as a CSV file, and keep using WhatsApp. Your quotations and invoices go out with your name, and every call-back reminder is in one list.",
  },
  {
    q: "Do I need a demo or an onboarding call?",
    a: "No. Try the demo on this page, then follow the step-by-step guides in the Help Centre. They cover everything from your first quotation to GST invoices. If you get stuck, message us from the Contact page.",
  },
  {
    q: "Is it built for Indian travel agencies?",
    a: "Yes. GST invoices, prices in rupees, WhatsApp sharing and Indian online payments through Razorpay are built in.",
  },
  {
    q: "How is tripOS different from Sembark or helloGTX?",
    a: "tripOS is built around the quotation: AI writes the itinerary, and your supplier's PDF becomes your own quotation. Leads, GST invoices, WhatsApp, payments and daily tasks are in the same app. It is made for small, owner-run agencies: clear prices in rupees, and you sign up and start yourself, without a sales call.",
  },
  {
    q: "Can I just use a generic CRM like Zoho or HubSpot instead?",
    a: "You can, but they are not made for travel. They have no AI itineraries, no travel quotations and no vouchers, and GST invoicing is a separate product. tripOS is made for travel agents, so it is ready to use from day one.",
  },
];
