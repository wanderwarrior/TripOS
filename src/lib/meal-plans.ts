// Meal plans agents choose per stop. The stored value carries both a label and
// the industry code so the AI prompt and inferMealsFromPlan() read it cleanly.
export const MEAL_PLANS = [
  { value: "Room only (EP)", short: "Room only" },
  { value: "Breakfast (CP)", short: "Breakfast" },
  { value: "Breakfast + dinner (MAP)", short: "Half board" },
  { value: "All meals (AP)", short: "Full board" },
  { value: "All-inclusive (AI)", short: "All-inclusive" },
] as const;

export const DEFAULT_MEAL_PLAN = "Breakfast (CP)";

/**
 * A supplier's meal-plan wording ("BB", "HB", "MAP", "Bed & breakfast") as
 * one of the plans above, so customers read "Breakfast (CP)" rather than a
 * trade code and the itinerary editor's picker recognises it. Anything that
 * isn't a clear standard plan ("Breakfast & lunch", "BB + 1 dinner") is
 * returned as written: guessing would change what was sold.
 */
export function normalizeMealPlan(raw: string | null | undefined): string | null {
  const t = raw?.trim();
  if (!t) return null;
  // "MAP (Breakfast and Dinner)": the code and its explanation agree, so read the code.
  const coded = t.match(/^([A-Za-z&+ ]{2,30}?)\s*\(([^)]*)\)$/);
  if (coded) {
    const a = standardPlan(coded[1]);
    const b = standardPlan(coded[2]);
    if (a && (!b || a === b)) return a;
    if (!a && b) return b;
  }
  return standardPlan(t) ?? t;
}

function standardPlan(t: string): string | null {
  if (MEAL_PLANS.some((p) => p.value === t)) return t;
  const k = t.trim().toUpperCase().replace(/\s+/g, " ").replace(/[.]/g, "");
  if (/^(?:AI|ALL[ -]?INCLUSIVE)$/.test(k)) return "All-inclusive (AI)";
  if (/^(?:AP|FB|FULL BOARD|AMERICAN PLAN|ALL MEALS)$/.test(k)) return "All meals (AP)";
  if (/^(?:MAP|HB|HALF BOARD|MODIFIED AMERICAN PLAN|BREAKFAST (?:&|AND|\+) DINNER)$/.test(k)) return "Breakfast + dinner (MAP)";
  if (/^(?:CP|BB|B ?& ?B|BED (?:&|AND) BREAKFAST|BREAKFAST|CONTINENTAL PLAN|WITH BREAKFAST)$/.test(k)) return "Breakfast (CP)";
  if (/^(?:EP|RO|ROOM ONLY|EUROPEAN PLAN)$/.test(k)) return "Room only (EP)";
  return null;
}
