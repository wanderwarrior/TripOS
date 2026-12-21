// Free tools for travel agents (/tools). Browser-only: nothing is stored.
export const TOOLS = [
  {
    slug: "package-cost-calculator",
    title: "Tour package cost calculator",
    description: "Add your supplier costs, markup, discount and rounding; see the selling price, per-traveller price, GST and your real margin.",
    cta: "tripOS prices every quote this way, keeps your costs private and shows the client a clean per-person price.",
  },
  {
    slug: "markup-margin-calculator",
    title: "Markup vs margin calculator",
    description: "Convert a markup into a margin and back, on a real cost, so you quote the profit you actually meant.",
    cta: "In tripOS each quote shows the profit before you send it, per option.",
  },
  {
    slug: "quotation-template",
    title: "Travel quotation template",
    description: "Fill in a clean quotation with your agency's name, the itinerary, inclusions and price, then print it or save it as a PDF.",
    cta: "In tripOS the itinerary is drafted for you, with your logo, eight designs, a shareable link and online acceptance.",
  },
] as const;
