// Ad landing pages (/lp/<slug>): one promise per page, matching the ad that
// sends people there. Not indexed (they repeat the main site). Every claim
// must be true of the product today; visuals use labelled sample data.
//
// Match the page to the ad's awareness level:
//   - unaware / problem-aware ads (story, pain)  -> late-night-quote
//   - sophisticated (they've heard every promise) -> quote-flip (the mechanism)
//   - solution-aware (want the best tool)         -> supplier-pdf, whatsapp-enquiry, package-options

export type CampaignPage = {
  slug: string;
  /** Meta title. */
  title: string;
  eyebrow: string;
  headline: string;
  sub: string;
  picture: "supplier" | "options" | "enquiry";
  /** Where sign-up from this page opens (see signupLanding), instead of /welcome. */
  signupNext?: string;
  points: { title: string; body: string }[];
  /** Live demo: the no-signup itinerary generator. */
  demo?: boolean;
  /** Problem-aware pages: tell the agent's 11 pm quote story after the hero. */
  story?: boolean;
  /** Mechanism pages: the named steps, numbered. */
  steps?: { title: string; body: string }[];
  faqs: { q: string; a: string }[];
};

export const CAMPAIGN_PAGES: CampaignPage[] = [
  {
    slug: "supplier-pdf",
    signupNext: "/imports/new",
    title: "Supplier PDF to your branded proposal",
    eyebrow: "For travel agents who resell DMC packages",
    headline: "Your supplier's PDF in. Your branded proposal out.",
    sub: "Upload a DMC or supplier quote. tripOS reads the days, hotels, meal plans and prices into a draft you check, add your markup, and send under your own brand.",
    picture: "supplier",
    points: [
      { title: "Reads PDFs, scans, photos and pasted text", body: "Itinerary, hotels, meal plan, inclusions, exclusions and prices go into a draft. Anything unclear is flagged for you to check, never guessed." },
      { title: "The supplier stays private", body: "Supplier name, contacts and net rates never appear on your client's link or PDF. Your client sees your agency only." },
      { title: "Several options in one quote", body: "Quotes with 3★/4★/5★ or Basic/Premium options become one link where your client compares and picks." },
    ],
    faqs: [
      { q: "Which files work?", a: "PDFs (including scans), photos of printed quotes (JPG, PNG, WEBP, HEIC) up to 4 MB, and pasted text from email or WhatsApp." },
      { q: "Is it free to try?", a: "Yes. Your first proposal and 2 supplier imports are free before you pick a plan. Then a 7-day trial: ₹0 for the plan today (Razorpay's ₹5 autopay check is refunded)." },
      { q: "What if the AI reads something wrong?", a: "Nothing goes to your client until you review it. Missing prices, dates or traveller counts block the proposal until you fill them in." },
      { q: "Can my client see the supplier's name or my margin?", a: "No. Supplier details and costs stay in your workspace; the client link and PDF show your agency and your selling price." },
    ],
  },
  {
    slug: "whatsapp-enquiry",
    title: "WhatsApp enquiry to a day-by-day itinerary",
    eyebrow: "For agents who get enquiries on WhatsApp",
    headline: "Paste a WhatsApp enquiry. Send a proposal your client can say yes to.",
    sub: "Paste the client's message. AI drafts the day-by-day plan; you edit it, add your price and share a link, PDF or WhatsApp message in your agency's design.",
    picture: "enquiry",
    demo: true,
    points: [
      { title: "A full first draft from the message", body: "Destination, nights, travellers and preferences come from the enquiry. You edit any day, reorder or regenerate it." },
      { title: "Eight proposal designs", body: "Web link and PDF, with your logo, colours and contact details on every page." },
      { title: "Share where your client already is", body: "One tap sends the link on WhatsApp. Your client opens it on their phone, no app or login needed." },
    ],
    faqs: [
      { q: "Do I need to sign up to try it?", a: "No. Try the generator on this page first. Sign up when you want to edit, brand and share it." },
      { q: "What does it cost?", a: "Starter is ₹1,499 a month per agency (about ₹50 a day) for up to 3 people. Your first proposal is free, then a 7-day trial with ₹0 for the plan today (Razorpay's ₹5 autopay check is refunded)." },
      { q: "Does it send WhatsApp messages for me?", a: "You share with one tap from your own WhatsApp. tripOS prepares the message and link." },
      { q: "Can I cancel?", a: "Yes, in Billing, any time. Cancel during the trial and you pay nothing." },
    ],
  },
  {
    slug: "package-options",
    title: "Budget, Standard and Premium options on one proposal",
    eyebrow: "For agents who quote more than one hotel level",
    headline: "Budget, Standard, Premium. One link. Your client picks.",
    sub: "Stop sending three PDFs. Put up to four package options on one proposal; your client compares them side by side and accepts the one they want.",
    picture: "options",
    points: [
      { title: "Side-by-side comparison", body: "Hotels, meal plans and price per person for each option, on one page that works on a phone." },
      { title: "Point them to the right one", body: "Label an option Recommended or Best value. Your client still sees every option, and presses Accept on the one they want." },
      { title: "Built from your supplier's quote", body: "A supplier PDF with several options becomes several options automatically. Pick which to offer." },
    ],
    faqs: [
      { q: "How many options can I offer?", a: "Up to four on one proposal." },
      { q: "Is it in both plans?", a: "Yes, package options are included in Starter and Pro." },
      { q: "What does my client see?", a: "Your brand, the options and your selling prices. Never your supplier or your costs." },
      { q: "Is it free to try?", a: "Your first proposal is free, then a 7-day trial with ₹0 for the plan today (Razorpay's ₹5 autopay check is refunded). Cancel in Billing before day 7 and you pay nothing." },
    ],
  },
  {
    slug: "late-night-quote",
    title: "Stop losing bookings to the agent who replied first",
    eyebrow: "For travel agents who quote after hours",
    headline: "Lost a booking to the agent who replied first?",
    sub: "Retyping the DMC's PDF into Word, hunting for photos, working out markup, GST and TCS on a calculator: that is the gap between an enquiry and a quote. tripOS turns the supplier's quote into your branded, priced proposal, ready to send.",
    picture: "supplier",
    story: true,
    points: [
      { title: "No retyping", body: "Upload the DMC's PDF, a scan, a phone photo or pasted WhatsApp text. The days, hotels, meal plans and prices go into a draft you check." },
      { title: "The full price, upfront", body: "Your markup is added, and GST and 2% TCS on overseas packages are shown, so the client knows the final amount before they say yes." },
      { title: "A proposal that looks like a big agency's", body: "Eight designs with destination photos, your logo and colours, as a link, PDF or WhatsApp message." },
    ],
    faqs: [
      { q: "How fast is it?", a: "It depends on the quote. Upload, check what was read, set your markup and send. There is no retyping or formatting step." },
      { q: "Can my client see the supplier's name or my margin?", a: "No. Supplier details and costs stay in your workspace; the client sees your agency and your selling price." },
      { q: "Is it free to try?", a: "Yes. Your first proposal and 2 supplier imports are free before you pick a plan. Then a 7-day trial: ₹0 for the plan today (Razorpay's ₹5 autopay check is refunded)." },
      { q: "Do I need to be good with computers?", a: "If you can send a PDF on WhatsApp, you can use it. It works on a phone too." },
    ],
  },
  {
    slug: "quote-flip",
    title: "Quote Flip: the DMC's quote in, your proposal out",
    eyebrow: "Quote Flip · how tripOS works",
    headline: "Quote Flip: turn any DMC quote into your own proposal.",
    sub: "Skip the blank page. Your trips already start as a supplier's quote, so Quote Flip starts there too: it reads it, takes the supplier out, puts your price and brand in, and sends it as one link your client can accept.",
    picture: "supplier",
    steps: [
      { title: "Read", body: "AI reads the days, hotels, meal plans, inclusions and prices from a PDF, scan, photo or pasted text. Anything unclear is flagged for you, never guessed." },
      { title: "Strip", body: "The supplier's name, contacts and net rates are kept out of everything your client sees." },
      { title: "Price", body: "Your markup as a percentage, a fixed amount or per line, in INR or a foreign currency at your rate. GST and 2% TCS on overseas packages are worked out." },
      { title: "Dress", body: "One of eight designs with your logo and colours, and destination photos added for you." },
      { title: "Send", body: "One link, PDF or WhatsApp message. Your client compares up to four options and accepts one online; it becomes a booking at that price." },
    ],
    points: [
      { title: "You check before anything is sent", body: "Every field sits beside the original quote. Missing prices, dates or traveller counts block the proposal until you fill them in." },
      { title: "Your margin stays yours", body: "Costs and markup live in your workspace. The client link and PDF show only your selling price." },
      { title: "Several options from one quote", body: "A quote with 3★/4★/5★ or Basic/Premium choices becomes options your client compares side by side." },
    ],
    faqs: [
      { q: "Which files work?", a: "PDFs (including scans), photos of printed quotes (JPG, PNG, WEBP, HEIC) up to 4 MB, and pasted text from email or WhatsApp." },
      { q: "What if the AI reads something wrong?", a: "Nothing goes to your client until you review it, and unclear prices are flagged rather than guessed." },
      { q: "Is it free to try?", a: "Yes. Your first proposal and 2 supplier imports are free before you pick a plan. Then a 7-day trial: ₹0 for the plan today (Razorpay's ₹5 autopay check is refunded)." },
    ],
  },
];

export function campaignPage(slug: string) {
  return CAMPAIGN_PAGES.find((p) => p.slug === slug) ?? null;
}
