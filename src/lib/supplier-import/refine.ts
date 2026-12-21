// Second look at a read quote, for both readers (AI and plain text): checks
// the reading against the document's own text and fills only gaps the text
// states outright. Everything it changes or doubts becomes an issue the agent
// sees in the review, so nothing here is silent.
//
// - Destination: must agree with where the days are. A supplier's office
//   address (a Jodhpur letterhead on a Kashmir tour) is not the destination.
// - Options: every "Option N" the quote lists must have been read.
// - Dates, meal plan and day meals the AI left empty but the text states.

import { findCity, findRegion, getRegion } from "@/lib/catalog";
import { normalizeExtraction, optionNames, type ImportIssue, type SupplierExtraction } from "./model";
import { letterheadLines, readSupplierText } from "./text-reader";

/** Region id of a place name (city or region), if the catalogue knows it. */
function regionOf(place: string | null | undefined): string | null {
  if (!place) return null;
  return findCity(place)?.region ?? findRegion(place)?.id ?? null;
}

/** "Option 1" … headings in the document, in order. */
export function optionHeadings(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const m = line.trim().match(/^(?:[Oo]ption|OPTION)\s*(?:[-:#]\s*|\s+|(?=\d))(\d{1,2}|[A-Z])\b/);
    if (m) {
      const name = `Option ${m[1].toUpperCase()}`;
      if (!out.includes(name)) out.push(name);
    }
  }
  return out;
}

export function refineExtraction(input: SupplierExtraction, sourceText: string | null | undefined, method: "ai" | "text"): SupplierExtraction {
  const x = normalizeExtraction(JSON.parse(JSON.stringify(input)));
  const text = (sourceText ?? "").replace(/\r\n?/g, "\n");
  const issues: ImportIssue[] = [];
  // The text reader's view of the same document, as a cross-check for the AI.
  const t = method === "ai" && text.trim().length > 40 ? readSupplierText(text) : method === "text" ? x : null;

  // --- destination vs the days ---
  const dayRegions = x.days.map((d) => regionOf(d.city)).filter((r): r is string => !!r);
  const counts = new Map<string, number>();
  for (const r of dayRegions) counts.set(r, (counts.get(r) ?? 0) + 1);
  const [mainRegion, mainCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const destRegion = regionOf(x.trip.destination);
  const onlyInLetterhead = (place: string) => {
    if (!text) return false;
    const lines = text.split("\n").map((l) => l.trim());
    const head = letterheadLines(lines);
    const re = new RegExp(`\\b${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const where = lines.map((l, i) => (re.test(l) ? i : -1)).filter((i) => i >= 0);
    return where.length > 0 && where.every((i) => head.has(i));
  };
  if (mainRegion && mainCount >= Math.max(2, Math.ceil(dayRegions.length / 2))) {
    const wrongRegion = destRegion && destRegion !== mainRegion && regionOf(x.trip.destination) !== null;
    const fromLetterhead = x.trip.destination ? onlyInLetterhead(x.trip.destination) : false;
    if (!x.trip.destination || wrongRegion || fromLetterhead) {
      const fromText = t?.trip.destination && regionOf(t.trip.destination) === mainRegion ? t.trip.destination : null;
      const better = fromText ?? getRegion(mainRegion)?.name ?? null;
      if (better && better !== x.trip.destination) {
        issues.push({
          path: "trip.destination",
          severity: "uncertain",
          message: x.trip.destination
            ? `The quote's days are in ${getRegion(mainRegion)?.name ?? better}, so the destination is ${better}, not ${x.trip.destination}${fromLetterhead ? " (the supplier's address)" : ""}. Check it.`
            : `Destination set to ${better}, where the quote's days are. Check it.`,
        });
        x.trip.destination = better;
      }
    }
  } else if (x.trip.destination && onlyInLetterhead(x.trip.destination)) {
    issues.push({ path: "trip.destination", severity: "uncertain", message: `${x.trip.destination} only appears in the supplier's address. Check the destination.` });
  }

  // --- options: every one the quote lists ---
  const listed = text ? optionHeadings(text) : [];
  if (t && t !== x) {
    // The AI skipped an option the text states with a price: add the text reader's version.
    const have = new Set(optionNames(x));
    for (const name of listed) {
      if (have.has(name)) continue;
      const o = t.options.find((o) => o.name === name);
      const lines = t.pricing.lines.filter((l) => l.option === name);
      if (!o || !lines.length) continue;
      x.options.push(o);
      x.pricing.lines.push(...lines);
      x.hotels.push(...t.hotels.filter((h) => h.option === name));
      issues.push({ path: "options", severity: "uncertain", message: `${name}${o.title ? ` (${o.title})` : ""} was missed at first and added from the quote's text. Check its hotels and price.` });
    }
    // Option titles ("Basic 3 Star") the AI didn't give.
    for (const o of x.options) o.title ??= t.options.find((p) => p.name === o.name)?.title ?? null;
  }
  const read = new Set(optionNames(x));
  const missing = listed.filter((n) => !read.has(n));
  if (missing.length) {
    issues.push({
      path: "options",
      severity: "missing",
      message: `The quote lists ${listed.length} options, but ${missing.join(", ")} ${missing.length === 1 ? "wasn't" : "weren't"} read. Add ${missing.length === 1 ? "it" : "them"} from the original.`,
    });
  }

  // --- gaps the text states outright (AI path) ---
  if (t && t !== x) {
    if (!x.trip.startDate && t.trip.startDate) x.trip.startDate = t.trip.startDate;
    if (!x.trip.endDate && t.trip.endDate) x.trip.endDate = t.trip.endDate;
    // One meal plan for the whole trip ("Meal Plan MAP") holds for stays that state none.
    const plans = [...new Set(t.hotels.map((h) => h.mealPlan).filter(Boolean))];
    if (plans.length === 1) for (const h of x.hotels) h.mealPlan ??= plans[0];
    for (const d of x.days) {
      const td = t.days.find((e) => e.day === d.day);
      if (!d.meals && td?.meals) d.meals = td.meals;
      if (!d.activities.length && td?.activities.length) d.activities = td.activities;
    }
  }

  return { ...x, issues: [...x.issues, ...issues] };
}
