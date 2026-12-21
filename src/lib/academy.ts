// tripOS Academy: the help centre's guides in the order an agency needs
// them, from setup to getting paid. Lessons are the existing help articles
// (one source of truth), plus the free tools.

export type AcademyModule = { id: string; title: string; goal: string; lessons: { href: string; title: string }[] };

export const ACADEMY: AcademyModule[] = [
  {
    id: "setup",
    title: "1. Set up your agency",
    goal: "Your name, logo and team in place, so every proposal looks like you.",
    lessons: [
      { href: "/help/set-up-your-agency", title: "Set up your agency profile" },
      { href: "/help/proposal-branding", title: "Proposal branding & templates" },
      { href: "/help/invite-your-team", title: "Invite your team & set roles" },
    ],
  },
  {
    id: "first-proposal",
    title: "2. Send your first proposal",
    goal: "From an enquiry to a priced, branded proposal on your client's phone.",
    lessons: [
      { href: "/help/first-proposal", title: "Create and send your first proposal" },
      { href: "/help/create-a-trip", title: "Create a trip" },
      { href: "/help/edit-itinerary", title: "Edit the day-by-day itinerary" },
      { href: "/help/build-a-quote", title: "Build a quote" },
      { href: "/help/send-proposal", title: "Customise & send the proposal" },
      { href: "/help/share-on-whatsapp", title: "Share on WhatsApp" },
    ],
  },
  {
    id: "supplier-quotes",
    title: "3. Supplier quotes and options",
    goal: "Resell DMC packages under your brand and let clients choose a level.",
    lessons: [
      { href: "/help/import-supplier-quote", title: "Turn a supplier quote into your proposal" },
      { href: "/help/package-options", title: "Offer Budget, Standard and Premium options" },
    ],
  },
  {
    id: "pricing",
    title: "4. Price with confidence",
    goal: "Quote the margin you meant, with GST and rounding handled.",
    lessons: [
      { href: "/tour-package-costing", title: "Tour package costing: markup, margin and GST" },
      { href: "/tools/package-cost-calculator", title: "Practice: package cost calculator" },
      { href: "/tools/markup-margin-calculator", title: "Practice: markup vs margin" },
    ],
  },
  {
    id: "get-paid",
    title: "5. From yes to paid",
    goal: "Turn an accepted proposal into a booking, a payment and a GST invoice.",
    lessons: [
      { href: "/help/accept-quote-booking", title: "Turn an accepted quote into a booking" },
      { href: "/help/collect-payment-online", title: "Collect payment online" },
      { href: "/help/record-a-payment", title: "Record a payment" },
      { href: "/help/generate-gst-invoice", title: "Generate a GST invoice" },
    ],
  },
  {
    id: "run",
    title: "6. Run the business",
    goal: "Keep leads moving and see what's working.",
    lessons: [
      { href: "/help/add-and-manage-contacts", title: "Add and manage contacts" },
      { href: "/help/move-contacts-pipeline", title: "Move contacts through the pipeline" },
      { href: "/help/reading-reports", title: "Reading your reports" },
      { href: "/help/plans-and-billing", title: "Plans, free trial & billing" },
    ],
  },
];
