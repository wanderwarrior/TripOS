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
