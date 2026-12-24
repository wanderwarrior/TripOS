import { describe, expect, it } from "vitest";
import { computePricing } from "@/types";
import { normalizeMealPlan } from "@/lib/meal-plans";
import { BALI_DMC_QUOTE, DUBAI_DMC_QUOTE, KASHMIR_OPTIONS_QUOTE, KERALA_QUOTE } from "./fixtures";
import { checkExtraction, draftFromExtraction, money, normalizeDraft, normalizeExtraction, optionNames } from "./model";
import { findLeaks, scrubCustomerText } from "./sanitize";
import { refineExtraction } from "./refine";
import { dateRange, mealsFromText, readSupplierText } from "./text-reader";
import { offerChoice, planProposal } from "./to-proposal";

const BALI_SUPPLIER = { name: "ISLAND TRAILS DMC PVT LTD", phone: "+62 361 555 0199", email: "res@islandtrails.example", website: "www.islandtrails.example", reference: "ITD/BALI/2412" };

describe("text reader on real-world DMC formats", () => {
  it("reads a Bali quote with two hotel options", () => {
    const x = readSupplierText(BALI_DMC_QUOTE);
    expect(x.trip).toMatchObject({ destination: "Bali", startDate: "2027-02-14", nights: 5, days: 6 });
    expect(x.travellers).toMatchObject({ adults: 2, rooms: 1 });
    expect(x.supplier.email).toBe("res@islandtrails.example");
    expect(optionNames(x)).toEqual(["Option A", "Option B"]);
    expect(x.hotels.filter((h) => h.option === "Option B").map((h) => h.name)).toEqual(["The Samaya Seminyak", "Komaneka at Bisma"]);
    expect(x.days.map((d) => d.city)).toEqual(["Seminyak", "Seminyak", "Seminyak", "Ubud", "Ubud", null]);
    expect(x.pricing.lines.map((l) => [l.amount, l.basis, l.option, l.category])).toEqual([
      [42500, "PER_PERSON", "Option A", "Package"],
      [68900, "PER_PERSON", "Option B", "Package"],
    ]);
    expect(x.pricing.taxes[0]).toMatchObject({ ratePct: 5, included: false });
    expect(x.cancellationPolicy).toHaveLength(3);
    // The signature block is not an "important note".
    expect(x.importantNotes.join(" ")).not.toMatch(/Made Wirawan/);
  });

  it("reads a Dubai quote in USD with a child", () => {
    const x = readSupplierText(DUBAI_DMC_QUOTE);
    expect(x.trip).toMatchObject({ destination: "Dubai", startDate: "2027-03-22", nights: 4 });
    expect(x.travellers).toMatchObject({ adults: 2, children: 1, childAges: [8] });
    expect(x.currency).toBe("USD");
    const [adult, child] = x.pricing.lines;
    expect([adult.amount, adult.currency, adult.units]).toEqual([610, "USD", 2]);
    expect([child.amount, child.units]).toEqual([420, 1]);
    // Paid by the traveller at the hotel: a note, not part of the price.
    expect(x.pricing.lines).toHaveLength(2);
    expect(x.importantNotes.join(" ")).toMatch(/tourism dirham/i);
    const issues = checkExtraction(draftFromExtraction(x));
    expect(issues.filter((i) => i.path.endsWith(".currency"))).toHaveLength(2); // needs an FX rate
  });

  it("reads a domestic Kerala quote with a stated total and GST on top", () => {
    const x = readSupplierText(KERALA_QUOTE);
    expect(x.trip.destination).toBe("Kerala");
    expect(x.travellers).toMatchObject({ adults: 4, children: 2, childAges: [6, 9], rooms: 2 });
    expect(x.hotels.map((h) => [h.city, h.nights, h.mealPlan])).toEqual([
      ["Munnar", 2, "MAP"], ["Thekkady", 1, "MAP"], ["Alleppey", 1, "AP"], ["Kovalam", 2, "CP"],
    ]);
    expect(x.pricing.lines.map((l) => [l.category, l.amount])).toEqual([["Hotel", 118400], ["Transport", 34500]]);
    expect(x.pricing.statedTotal).toBe(152900);
    expect(x.pricing.taxes[0]).toMatchObject({ ratePct: 5, included: false });
    expect(x.transfers[0]).toMatch(/Innova Crysta/);
    expect(checkExtraction(x).some((i) => i.path === "pricing.statedTotal")).toBe(false); // lines tie out
  });
});

describe("a PDF quote with a letterhead, a summary table and six option blocks", () => {
  const x = readSupplierText(KASHMIR_OPTIONS_QUOTE);

  it("reads the trip from the body, not the supplier's office address", () => {
    expect(x.trip).toMatchObject({ destination: "Kashmir", startDate: "2027-03-03", endDate: "2027-03-07", nights: 4, days: 5 });
    expect(x.travellers).toMatchObject({ adults: 2, rooms: 1 });
    expect(x.supplier.name).toBe("Tharsands Holidays");
    expect(x.supplier.address).toMatch(/Jodhpur/);
    // "Travellers 2" is not "Rs 2".
    expect(x.pricing.lines.every((l) => (l.amount ?? 0) > 100)).toBe(true);
    expect(JSON.stringify([x.days, x.inclusions, x.exclusions, x.importantNotes])).not.toMatch(/Jodhpur|tharsands|90000/i);
  });

  it("reads every option, the first included, with its title, price and hotels", () => {
    expect(x.options.map((o) => [o.name, o.title, o.statedTotal, o.basis])).toEqual([
      ["Option 1", "Basic 3 Star", 36000, "TOTAL"],
      ["Option 2", "Deluxe 3 Star", 41000, "TOTAL"],
      ["Option 3", "Premium 3 Star", 46500, "TOTAL"],
      ["Option 4", "Basic 4 Star", 52000, "TOTAL"],
      ["Option 5", "Superior 4 Star", 58500, "TOTAL"],
      ["Option 6", "Premium 4 Star", 69000, "TOTAL"],
    ]);
    expect(x.pricing.lines.map((l) => [l.option, l.category, l.amount])).toHaveLength(6);
    expect(x.hotels.map((h) => [h.option, h.city, h.nights, h.name, h.roomType, h.mealPlan, h.category])).toEqual([
      ["Option 1", "Srinagar", 4, "Hotel Chinar Court / Hotel Lake Crest / Hotel Saffron Inn", "Deluxe Room", "MAP", "3 Star"],
      ["Option 2", "Srinagar", 4, "Hotel Walnut Grove / Hotel Boulevard View", "Deluxe Room", "MAP", "3 Star"],
      ["Option 3", "Srinagar", 4, "Hotel Pine Retreat / Hotel Zabarwan Heights / Hotel Rose Garden", "Deluxe Room", "MAP", "3 Star"],
      ["Option 4", "Srinagar", 4, "Hotel Silver Fir / Hotel Old Town", "Deluxe Room", "MAP", "4 Star"],
      ["Option 5", "Srinagar", 4, "Hotel Royal Kangri / Hotel Snow Crest", "Deluxe Room", "MAP", "4 Star"],
      ["Option 6", "Srinagar", 4, "Hotel Grand Dal View / Hotel Valley Pines", "Premium Room", "MAP", "4 Star"],
    ]);
    expect(checkExtraction(x).filter((i) => i.path === "hotels" || i.path.endsWith("mealPlan"))).toEqual([]);
  });

  it("reads each day's meals, plan and city from the prose", () => {
    expect(x.days.map((d) => d.meals)).toEqual(["Dinner", "Breakfast, Dinner", "Breakfast, Dinner", "Breakfast, Dinner", "Breakfast"]);
    expect(x.days.every((d) => d.city === "Srinagar")).toBe(true);
    expect(x.days[0].activities).toContain("Mughal Gardens");
    expect(x.days[3].activities).toContain("Dal Lake shikara ride");
    // At the traveller's own cost: not part of the plan.
    expect(x.days.flatMap((d) => d.activities)).not.toContain("Aru Valley");
    expect(x.days.flatMap((d) => d.activities)).not.toContain("Gulmarg Gondola");
  });

  it("keeps terms, taxes and availability straight", () => {
    expect(x.pricing.taxes).toEqual([expect.objectContaining({ ratePct: 5, included: false })]);
    expect(x.inclusions).toHaveLength(5);
    expect(x.exclusions).toContain("Travel insurance, laundry, tips, phone calls and entry fees of gardens and monuments");
    expect(x.importantNotes).toEqual(["Subject to hotel availability at the time of confirmation.", "Hotel status: pending confirmation."]);
    expect(x.transfers).toEqual(["AC Sedan car, Airport to Airport, 4N / 5D"]);
  });

  it("offers up to four options, a spread across the price range by default", () => {
    const draft = draftFromExtraction(x);
    const choice = offerChoice(draft);
    expect(choice.suggested).toBe(true);
    expect(choice.offered).toEqual(["Option 1", "Option 3", "Option 4", "Option 6"]);
    let plan = planProposal(draft);
    expect(plan.blockers).toEqual([]);
    expect(plan.trip).toMatchObject({ destination: "Kashmir", startDate: "2027-03-03", travelers: 2, days: 5 });
    expect(plan.options.map((o) => o.name)).toEqual(["Basic 3 Star", "Premium 3 Star", "Basic 4 Star", "Premium 4 Star"]);
    // 36,000 for two, and 5% GST on top.
    expect(plan.options[0].items.map((i) => [i.category, i.cost])).toEqual([["Package", 36000], ["Package", 1800]]);
    expect(plan.itinerary.days[0]).toMatchObject({ city: "Srinagar", hotel: "Hotel Chinar Court / Hotel Lake Crest / Hotel Saffron Inn", mealPlan: "Breakfast + dinner (MAP)" });
    // The quote's own meals: no breakfast on arrival, no dinner on departure.
    expect(plan.itinerary.days[0].meals).toEqual({ dinner: true });
    expect(plan.itinerary.days[4].meals).toEqual({ breakfast: true });
    expect(plan.leaks).toEqual([]);
    expect(JSON.stringify(plan.itinerary)).not.toMatch(/Jodhpur|tharsands|Option \d/i);

    // The agent's choice wins; the first offered sets the itinerary's hotels.
    draft.review.offer = ["Option 2", "Option 5"];
    plan = planProposal(draft);
    expect(plan.options.map((o) => o.name)).toEqual(["Deluxe 3 Star", "Superior 4 Star"]);
    expect(plan.itinerary.days[0].hotel).toBe("Hotel Walnut Grove / Hotel Boulevard View");
    draft.review.offer = [];
    expect(planProposal(draft).blockers.join(" ")).toMatch(/at least one option/);
    draft.review.offer = ["Option 1", "Option 2", "Option 3", "Option 4", "Option 5"];
    expect(planProposal(draft).blockers.join(" ")).toMatch(/up to 4 options/);
  });

  it("checks an AI reading against the text: destination, a missed option, empty fields", () => {
    const ai = readSupplierText(KASHMIR_OPTIONS_QUOTE);
    ai.trip.destination = "Rajasthan"; // read from the letterhead
    ai.trip.startDate = null;
    ai.options = ai.options.filter((o) => o.name !== "Option 1");
    ai.pricing.lines = ai.pricing.lines.filter((l) => l.option !== "Option 1");
    ai.hotels = ai.hotels.filter((h) => h.option !== "Option 1").map((h) => ({ ...h, mealPlan: null }));
    ai.days = ai.days.map((d) => ({ ...d, meals: null }));
    ai.issues = [];
    const r = refineExtraction(ai, KASHMIR_OPTIONS_QUOTE, "ai");
    expect(r.trip.destination).toBe("Kashmir");
    expect(r.trip.startDate).toBe("2027-03-03");
    expect(r.options.map((o) => o.name)).toContain("Option 1");
    expect(r.pricing.lines.find((l) => l.option === "Option 1")?.amount).toBe(36000);
    expect(r.hotels.every((h) => h.mealPlan === "MAP")).toBe(true);
    expect(r.days[1].meals).toBe("Breakfast, Dinner");
    const notes = r.issues.map((i) => i.message).join(" ");
    expect(notes).toMatch(/not Rajasthan/);
    expect(notes).toMatch(/Option 1 \(Basic 3 Star\) was missed/);
    // Nothing to report on a clean reading.
    expect(refineExtraction(x, KASHMIR_OPTIONS_QUOTE, "text").issues).toEqual(x.issues);
  });

  it("reports an option it can't recover", () => {
    const partial = readSupplierText(KASHMIR_OPTIONS_QUOTE.replace(/Option 1: Basic 3 Star Package – Total: Rs\. 36,000/, "Option 1: Basic 3 Star Package"));
    partial.options = partial.options.filter((o) => o.name !== "Option 1");
    partial.hotels = partial.hotels.filter((h) => h.option !== "Option 1");
    const r = refineExtraction(partial, KASHMIR_OPTIONS_QUOTE, "text");
    expect(r.issues.find((i) => i.path === "options")?.message).toMatch(/lists 6 options, but Option 1 wasn't read/);
  });

  it("reads date ranges, meals in prose and coded meal plans", () => {
    expect(dateRange("28 Dec - 3 Jan 2027")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(dateRange("11th to 15th Dec", 2026)).toEqual({ start: "2026-12-11", end: "2026-12-15" });
    expect(dateRange("14 Feb 2027")).toBeNull();
    expect(mealsFromText("After breakfast, drive on. Lunch on your own cost. Dinner and overnight stay.")).toBe("Breakfast, Dinner");
    expect(mealsFromText("Cruise the backwaters with all meals on board.")).toBe("Breakfast, Lunch, Dinner");
    expect(mealsFromText("Free day.")).toBeNull();
    expect(normalizeMealPlan("MAP (Breakfast and Dinner)")).toBe("Breakfast + dinner (MAP)");
    expect(normalizeMealPlan("Breakfast + dinner (MAP)")).toBe("Breakfast + dinner (MAP)");
    expect(normalizeMealPlan("BB + 1 dinner")).toBe("BB + 1 dinner");
  });
});

describe("checks", () => {
  it("flags missing prices, conflicting totals and nights without fixing them", () => {
    const x = normalizeExtraction({
      trip: { destination: "Goa", nights: 3, startDate: "2027-01-10", endDate: "2027-01-14" },
      travellers: { adults: 2 },
      hotels: [{ name: "Beach Hotel", nights: 2, mealPlan: "CP" }],
      pricing: { lines: [{ label: "Hotel", amount: 30000 }, { label: "Transfers", amount: null }], statedTotal: 50000 },
    });
    const paths = checkExtraction(x).map((i) => `${i.severity}:${i.path}`);
    expect(paths).toContain("conflict:trip.nights"); // dates span 4 nights
    expect(paths).toContain("conflict:hotels"); // 2 hotel nights vs 3
    expect(paths).toContain("missing:pricing.lines.1.amount");
    expect(paths).toContain("missing:cancellationPolicy");
    expect(x.pricing.lines[1].amount).toBeNull(); // never invented
  });

  it("treats the input as untrusted", () => {
    const x = normalizeExtraction({
      trip: { destination: "<script>x</script>".repeat(50), nights: -3, days: "9999" },
      travellers: { adults: "2 adults", childAges: [5, 40, "x"] },
      pricing: { lines: Array.from({ length: 500 }, () => ({ label: "x", amount: "-100" })) },
      evil: { prototype: 1 },
    });
    expect(x.trip.destination!.length).toBeLessThanOrEqual(80);
    expect(x.trip.nights).toBeNull();
    expect(x.trip.days).toBe(60);
    expect(x.travellers.adults).toBe(2);
    expect(x.travellers.childAges).toEqual([5]);
    expect(x.pricing.lines.length).toBeLessThanOrEqual(80);
    expect(x.pricing.lines[0].amount).toBeNull();
    expect(x).not.toHaveProperty("evil");
    expect(money("₹ 1,02,000.50")).toBe(102000.5);
    expect(money(1e12)).toBeNull();
  });

  it("keeps review choices in bounds", () => {
    const d = normalizeDraft({ review: { fxRates: { usd: "84.2", INR: 1, XYZ: 5, EUR: -1 }, markupPct: 900, roundTo: 7 } });
    expect(d.review.fxRates).toEqual({ USD: 84.2 });
    expect(d.review.markupPct).toBe(500);
    expect(d.review.roundTo).toBe(0);
  });
});

describe("customer safety", () => {
  it("drops supplier contacts, bank details and B2B wording; keeps fulfilment details", () => {
    expect(scrubCustomerText("Greetings from Island Trails DMC! Arrive at Ngurah Rai airport, our representative will meet you.", BALI_SUPPLIER)).toBe(
      "Arrive at Ngurah Rai airport, our representative will meet you."
    );
    expect(scrubCustomerText("Payment to Island Trails DMC Pvt Ltd, A/C No 001234567890, IFSC HDFC0000123", BALI_SUPPLIER)).toBe("");
    expect(scrubCustomerText("Rates are net and B2B, not for direct distribution to clients.", BALI_SUPPLIER)).toBe("");
    expect(scrubCustomerText("Call +91 98290 12345 for changes. Hotel check-in 14:00, check-out 12:00.", BALI_SUPPLIER)).toBe("Hotel check-in 14:00, check-out 12:00.");
    expect(scrubCustomerText("Island Trails will arrange a private car (Toyota Innova).", { name: "Island Trails DMC" })).toBe("We will arrange a private car (Toyota Innova).");
  });

  it("finds leaks in finished text", () => {
    const leaks = findLeaks([{ where: "Day 1", text: "Contact res@islandtrails.example — net rate ₹85,000" }], BALI_SUPPLIER, [85000]);
    expect(new Set(leaks.map((l) => l.kind))).toEqual(new Set(["cost", "email", "trade", "supplier"]));
  });
});

describe("plan the proposal", () => {
  it("Bali: two priced options, shared days, scrubbed text, private supplier notes", () => {
    const draft = draftFromExtraction(readSupplierText(BALI_DMC_QUOTE), 12);
    const plan = planProposal(draft);
    expect(plan.blockers).toEqual([]);
    expect(plan.trip).toMatchObject({ destination: "Bali", days: 6, travelers: 2, startDate: "2027-02-14" });
    // Customers see what the options are, not the supplier's labels.
    expect(plan.options.map((o) => o.name)).toEqual(["4 Star", "5 Star"]);
    // 42,500 × 2 travellers + 5% GST on top.
    const a = plan.options[0];
    // The supplier's tax joins the main category and takes the quote's markup,
    // so the customer cannot divide it back into the supplier's net rate.
    expect(a.items.map((i) => [i.category, i.cost])).toEqual([["Package", 85000], ["Package", 4250]]);
    expect(a.items[1].markupPct).toBeNull();
    const priced = computePricing({ items: a.items, markupPct: a.markupPct });
    expect(priced.sellingPrice).toBe(Math.round(89250 * 1.12));
    // Option B stays override the shared itinerary's hotels.
    expect(plan.options[1].overrides?.days?.["0"]).toMatchObject({ hotel: "The Samaya Seminyak", roomType: "One Bedroom Villa" });
    expect(plan.itinerary.days[0]).toMatchObject({ hotel: "The Akmani Legian", city: "Seminyak", mealPlan: "Breakfast (CP)" });
    expect(plan.itinerary.days[5].hotel).toBeNull(); // departure day
    expect(plan.itinerary.days[2].meals).toMatchObject({ breakfast: true, lunch: true });
    // Customer-facing text is clean; operator notes keep the supplier.
    const customer = JSON.stringify(plan.itinerary);
    expect(customer).not.toMatch(/island trails|islandtrails|HDFC|IFSC|B2B|ITD\/BALI|\+62/i);
    expect(plan.itinerary.policies?.cancellation).toHaveLength(3);
    expect(plan.itinerary.policies?.notes?.join(" ")).toMatch(/Passport must be valid/);
    expect(plan.internalNotes).toMatch(/ISLAND TRAILS DMC PVT LTD/);
    expect(plan.internalNotes).toMatch(/A\/C No 001234567890/);
    expect(plan.leaks).toEqual([]);
  });

  it("Dubai: blocks until an exchange rate is given, then converts USD per person", () => {
    const draft = draftFromExtraction(readSupplierText(DUBAI_DMC_QUOTE));
    expect(planProposal(draft).blockers.join(" ")).toMatch(/exchange rate for USD/);
    draft.review.fxRates = { USD: 84.5 };
    const plan = planProposal(draft);
    expect(plan.blockers).toEqual([]);
    expect(plan.options).toHaveLength(1);
    expect(plan.options[0].items.map((i) => i.cost)).toEqual([Math.round(610 * 2 * 84.5), Math.round(420 * 84.5)]);
    expect(plan.options[0].items[0]).toMatchObject({ currency: "USD", fxRate: 84.5, sourceAmount: 610, units: 2 });
    expect(plan.trip.travelers).toBe(3);
  });

  it("refuses to price a line whose amount is missing", () => {
    const x = readSupplierText(KERALA_QUOTE);
    x.pricing.lines[1].amount = null;
    const plan = planProposal(draftFromExtraction(x));
    expect(plan.blockers.join(" ")).toMatch(/Add a price for "Vehicle/);
  });
});

describe("a Kerala quote with a houseboat night", () => {
  // Munnar 2N and Thekkady 1N on breakfast, a houseboat night on all meals: 4N/5D.
  const raw = {
    supplier: { name: "Backwater Cruises & Tours", phone: "0484-2555019", email: "tours@backwatercruises.example" },
    trip: { destination: "Kerala", startDate: "2027-01-10", nights: 4, days: 5 },
    travellers: { adults: 2, rooms: 1 },
    currency: "INR",
    hotels: [
      { city: "Munnar", name: "Tea Valley Resort", roomType: "Deluxe Room", nights: 2, mealPlan: "CP" },
      { city: "Thekkady", name: "Spice Village Stay", roomType: "Cottage", nights: 1, mealPlan: "CP" },
      { city: "Alleppey", name: "Premium Houseboat", roomType: "Deluxe bedroom", nights: 1, mealPlan: "AP" },
    ],
    days: [
      { day: 1, city: "Munnar", title: "Kochi to Munnar", meals: null },
      { day: 2, city: "Munnar", title: "Munnar", activities: ["Eravikulam National Park", "Tea museum"], meals: "Breakfast" },
      { day: 3, city: "Thekkady", title: "Munnar to Thekkady", activities: ["Spice plantation tour"], meals: "Breakfast" },
      { day: 4, city: "Alleppey", title: "Thekkady to Alleppey", description: "Board the houseboat at noon. Overnight on board. (D)", meals: "D" },
      { day: 5, city: "Kochi", title: "Departure (B/L/D)", description: "Drop at Kochi airport (Meals: B, L, D). Fly home.", meals: "B, L, D" },
    ],
    transfers: ["Private AC Innova Crysta for all transfers and sightseeing"],
    inclusions: ["Welcome drink on arrival"],
    pricing: {
      lines: [{ label: "Land package", category: "Package", amount: 64000, currency: "INR", basis: "TOTAL", units: 1 }],
      validUntil: "2026-12-31",
    },
  };
  const draft = () => draftFromExtraction(normalizeExtraction(raw));
  const all = { breakfast: true, lunch: true, dinner: true };

  it("gives each day the meals of where the travellers slept", () => {
    const plan = planProposal(draft());
    expect(plan.blockers).toEqual([]);
    expect(plan.itinerary.days.map((d) => d.meals)).toEqual([
      {},
      { breakfast: true },
      { breakfast: true },
      // Breakfast at the Thekkady hotel, lunch and dinner on the houseboat.
      all,
      // The quote says so, so it stays, but the agent is asked to check.
      all,
    ]);
    expect(plan.itinerary.days[4].mealPlan).toBeNull();
    expect(plan.checks).toEqual([
      { path: "days.4.meals", severity: "uncertain", message: "Day 5 is the departure day but lists lunch and dinner. Remove them unless the supplier includes them." },
    ]);

    // The supplier's meal codes stay out of the customer's text: the chips show the meals.
    expect(plan.itinerary.days.slice(3).map((d) => [d.title, d.summary])).toEqual([
      ["Day 4: Thekkady to Alleppey", "Board the houseboat at noon. Overnight on board."],
      ["Day 5: Departure", "Drop at Kochi airport. Fly home."],
    ]);

    const fixed = draft();
    fixed.days[4].meals = "Breakfast";
    const replanned = planProposal(fixed);
    expect(replanned.itinerary.days[4].meals).toEqual({ breakfast: true });
    expect(replanned.checks).toEqual([]);
  });

  it("keeps who is travelling, and never calls the trip luxury", () => {
    const plan = planProposal(draft());
    expect(plan.trip.travelType).toBe("Leisure");
    expect(plan.itinerary.party).toEqual({ adults: 2, children: 0, childAges: [], infants: 0, rooms: 1 });
    const family = draft();
    family.travellers = { adults: 2, children: 1, childAges: [7], infants: null, rooms: 1 };
    const p2 = planProposal(family);
    expect(p2.trip.travelers).toBe(3);
    expect(p2.itinerary.party).toEqual({ adults: 2, children: 1, childAges: [7], infants: 0, rooms: 1 });
  });

  it("flags notes meant for the agency in customer text", () => {
    const d = draft();
    d.importantNotes = ["TEST quote, do not book", "Carry a photo ID"];
    d.days[1].description = "Tea gardens. Do not share with the client.";
    const plan = planProposal(d);
    const internal = plan.leaks.filter((l) => l.kind === "internal");
    expect(internal.map((l) => `${l.where}: ${l.text}`)).toEqual(["Day 2: Do not share", "Terms: TEST"]);
  });

  it("completes what's included from the stays, meals, transport and sightseeing", () => {
    const plan = planProposal(draft());
    expect(plan.addedInclusions).toEqual([
      "Stay: 2 nights in Munnar, 1 night in Thekkady, 1 night on a houseboat in Alleppey",
      "Meals: breakfast in Munnar and Thekkady; all meals on the houseboat in Alleppey",
      "Private AC Innova Crysta for all transfers and sightseeing",
      "Sightseeing as per the itinerary",
    ]);
    expect(plan.itinerary.inclusions).toEqual(["Welcome drink on arrival", ...plan.addedInclusions]);
    expect(plan.leaks).toEqual([]);
  });

  it("adds nothing for what the supplier's list already covers", () => {
    const d = draft();
    d.inclusions = ["Accommodation on twin sharing", "Daily breakfast; all meals on the houseboat", "All transfers by private car", "Sightseeing as per itinerary"];
    const plan = planProposal(d);
    expect(plan.addedInclusions).toEqual([]);
    expect(plan.itinerary.inclusions).toEqual(d.inclusions);
  });

  it("one meal line when every stay has the same plan; per option when the options differ", () => {
    const same = draft();
    same.hotels = same.hotels.map((h) => ({ ...h, mealPlan: "MAP" }));
    expect(planProposal(same).addedInclusions).toContain("Meals: breakfast and dinner at every stay");

    const options = draftFromExtraction(
      normalizeExtraction({
        ...raw,
        hotels: [
          { city: "Munnar", name: "Tea Valley Resort", nights: 2, mealPlan: "CP", option: "Standard" },
          { city: "Munnar", name: "Misty Peaks Resort", nights: 2, mealPlan: "MAP", option: "Premium" },
          ...raw.hotels.slice(1),
        ],
        pricing: {
          lines: [
            { label: "Land package", category: "Package", amount: 64000, currency: "INR", basis: "TOTAL", units: 1, option: "Standard" },
            { label: "Land package", category: "Package", amount: 78000, currency: "INR", basis: "TOTAL", units: 1, option: "Premium" },
          ],
        },
      })
    );
    const plan = planProposal(options);
    expect(plan.options).toHaveLength(2);
    expect(plan.addedInclusions).toContain("Meals as per the option you choose");
    expect(plan.addedInclusions.join("\n")).not.toMatch(/^Meals: /m);
  });

  it("keeps the supplier's rate end date for the proposal's validity", () => {
    expect(draft().pricing.validUntil).toBe("2026-12-31");
  });
});
