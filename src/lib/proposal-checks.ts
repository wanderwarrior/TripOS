// What to look at before a proposal goes to the customer: lines without a
// cost, a loss or a thin margin, options that look the same, nothing listed
// as included or excluded, supplier rates that have ended, and notes meant
// for the agency. Warnings only: the agent can always send.

import type { ItineraryContent } from "@/lib/ai";
import { internalRemarks } from "@/lib/internal-remarks";
import { comparisonRows, type CustomerOption } from "@/lib/package-options";
import { formatINR } from "@/lib/utils";

/** Below this margin (profit as a share of the price) the agent is warned. */
export const THIN_MARGIN_PCT = 5;

export type ProposalCheck = {
  /** "bad": likely to cost money or trust; "warn": worth a look. */
  level: "bad" | "warn";
  text: string;
  /** Where it's fixed. */
  fix: "quote" | "itinerary";
};

export type CheckedQuote = {
  /** The option's name, when the proposal offers several. */
  name?: string | null;
  items: { label: string; cost: number }[];
  totalCost: number;
  sellingPrice: number;
};

export type ProposalCheckInput = {
  /** The quote, or every option of the group. */
  quotes: CheckedQuote[];
  /** The customer's view of each option (two or more), to spot look-alikes. */
  options?: CustomerOption[] | null;
  /** The itinerary the customer sees. */
  itinerary: ItineraryContent | null;
  /** When the supplier's rates end, for a quote made from a supplier import. */
  supplierRatesEnd?: Date | string | null;
  now?: Date;
};

const names = (xs: { label: string }[]) => {
  const shown = xs.slice(0, 3).map((x) => x.label.trim() || "Untitled line");
  return xs.length > 3 ? `${shown.join(", ")} and ${xs.length - 3} more` : shown.join(", ");
};

/** Every text of the itinerary the customer reads, labelled for a warning. */
export function customerTexts(content: ItineraryContent | null): { where: string; text: string }[] {
  if (!content) return [];
  const out: { where: string; text: string }[] = [];
  const add = (where: string, text: unknown) => {
    if (typeof text === "string" && text.trim()) out.push({ where, text });
  };
  add("Overview", content.summary);
  add("Cover line", content.heroSubtitle);
  content.days.forEach((d, i) => {
    const day = `Day ${i + 1}`;
    add(`${day} title`, d.title);
    add(day, d.summary);
    for (const part of [d.morning, d.afternoon, d.evening]) add(day, part);
    add(`${day} tips`, d.notes);
    add(`${day} food`, d.foodNote ?? d.food);
    add(`${day} transfers`, d.transferNote);
    add(`${day} hotel`, d.hotel);
    for (const a of d.activities ?? []) add(`${day} activities`, a);
    for (const a of d.inclusions ?? []) add(`${day} inclusions`, a);
    for (const a of d.exclusions ?? []) add(`${day} exclusions`, a);
  });
  for (const t of content.inclusions ?? []) add("Inclusions", t);
  for (const t of content.exclusions ?? []) add("Exclusions", t);
  const p = content.policies;
  for (const t of [...(p?.cancellation ?? []), ...(p?.payment ?? []), ...(p?.notes ?? [])]) add("Terms", t);
  return out;
}

/** Inclusions / exclusions as the proposal shows them: the trip's list, else each day's. */
function listed(content: ItineraryContent | null, key: "inclusions" | "exclusions"): number {
  if (!content) return 0;
  const trip = (content[key] ?? []).filter((t) => t.trim());
  if (trip.length) return trip.length;
  return content.days.reduce((n, d) => n + (d[key] ?? []).filter((t) => t.trim()).length, 0);
}

function quoteChecks(q: CheckedQuote, prefix: string): ProposalCheck[] {
  const out: ProposalCheck[] = [];
  if (!q.items.length) return [{ level: "bad", text: `${prefix}The quote has no prices yet.`, fix: "quote" }];
  const unpriced = q.items.filter((i) => !(i.cost > 0));
  if (unpriced.length) {
    out.push({ level: "bad", text: `${prefix}${unpriced.length === 1 ? "1 line has" : `${unpriced.length} lines have`} no cost: ${names(unpriced)}.`, fix: "quote" });
  }
  const profit = q.sellingPrice - q.totalCost;
  if (q.totalCost > 0 && profit < 0) {
    out.push({ level: "bad", text: `${prefix}You lose ${formatINR(-profit)}: the price is below your cost.`, fix: "quote" });
  } else if (q.totalCost > 0 && profit === 0) {
    out.push({ level: "bad", text: `${prefix}No profit: the price equals your cost.`, fix: "quote" });
  } else if (q.totalCost > 0 && q.sellingPrice > 0) {
    const pct = (profit / q.sellingPrice) * 100;
    if (pct < THIN_MARGIN_PCT) out.push({ level: "warn", text: `${prefix}Margin is only ${pct.toFixed(1)}% (${formatINR(profit)}).`, fix: "quote" });
  }
  return out;
}

/** Pairs of options a customer couldn't tell apart, except perhaps by price. */
function lookAlikes(options: CustomerOption[]): ProposalCheck[] {
  const out: ProposalCheck[] = [];
  for (let a = 0; a < options.length; a++) {
    for (let b = a + 1; b < options.length; b++) {
      const [x, y] = [options[a], options[b]];
      const same =
        comparisonRows([x, y]).every((r) => !r.differs) &&
        x.highlights.join("|").toLowerCase() === y.highlights.join("|").toLowerCase();
      if (!same) continue;
      const pair = `“${x.name}” and “${y.name}”`;
      const samePrice = (x.pricing?.total ?? null) === (y.pricing?.total ?? null);
      out.push({
        level: "warn",
        text: samePrice
          ? `${pair} look the same: same price, hotels and inclusions.`
          : `${pair} differ only in price: change the hotels, meals or inclusions, or remove one.`,
        fix: "quote",
      });
    }
  }
  return out;
}

export function proposalChecks(input: ProposalCheckInput): ProposalCheck[] {
  const now = input.now ?? new Date();
  const several = input.quotes.length > 1;
  const out: ProposalCheck[] = input.quotes.flatMap((q, i) =>
    quoteChecks(q, several ? `${q.name?.trim() || `Option ${i + 1}`}: ` : "")
  );
  if (input.options && input.options.length > 1) out.push(...lookAlikes(input.options));

  // A supplier's "valid until 31 Dec" holds through that day in India.
  const raw = input.supplierRatesEnd;
  const end = !raw ? null : typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59.999+05:30`) : new Date(raw);
  if (end && !Number.isNaN(end.getTime()) && end.getTime() < now.getTime()) {
    const on = end.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    out.push({ level: "bad", text: `The supplier’s rates ended on ${on}. Reconfirm the prices before sending.`, fix: "quote" });
  }

  if (input.itinerary) {
    if (!listed(input.itinerary, "inclusions")) {
      out.push({ level: "warn", text: "Nothing is listed as included: say what the price covers.", fix: "itinerary" });
    }
    if (!listed(input.itinerary, "exclusions")) {
      out.push({ level: "warn", text: "Nothing is listed as not included (flights, visa, lunches…): it prevents disputes later.", fix: "itinerary" });
    }
  }

  const notes = internalRemarks(customerTexts(input.itinerary));
  if (notes.length) {
    const shown = notes.slice(0, 3).map((n) => `${n.where} (“${n.text}”)`).join(", ");
    out.push({
      level: "bad",
      text: `Looks like a note for your team, in text the customer reads: ${shown}${notes.length > 3 ? ` and ${notes.length - 3} more` : ""}.`,
      fix: "itinerary",
    });
  }
  return out;
}

/** The lowest margin of the quotes (each option is sold on its own), for the "ready" line. */
export function lowestMarginPct(quotes: CheckedQuote[]): number | null {
  const pcts = quotes
    .filter((q) => q.sellingPrice > 0 && q.totalCost > 0)
    .map((q) => ((q.sellingPrice - q.totalCost) / q.sellingPrice) * 100);
  return pcts.length ? Math.min(...pcts) : null;
}
