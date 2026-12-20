// Shared types for the built-in travel catalog: the destinations and cities
// agents pick from, and the library of well-known activities per city.

export type RegionKind = "country" | "india" | "multi";

/** A destination as agents name it: a country, an Indian state or circuit, or a multi-country package. */
export type Region = {
  id: string;
  name: string;
  kind: RegionKind;
  /** Country for display ("India" for Indian states, "Multi-country" for packages). */
  country: string;
  aliases?: string[];
  /** City ids, in the order agents usually route them. */
  cities: string[];
};

export type City = {
  id: string;
  name: string;
  /** Region id this city belongs to (first region that lists it). */
  region: string;
  /** "Thailand", or "Kerala, India" for Indian cities. */
  label: string;
  aliases?: string[];
};

export type ActivityKind =
  | "sight"
  | "culture"
  | "spiritual"
  | "nature"
  | "adventure"
  | "water"
  | "cruise"
  | "show"
  | "park"
  | "food"
  | "shopping"
  | "relax";

export type ActivityDuration = "1–2 hrs" | "2–3 hrs" | "Half day" | "Full day" | "Evening";
export type ActivityTime = "morning" | "afternoon" | "evening" | "full" | "any";

/** Who an activity suits; matched against the trip's travel type. */
export type ActivityTag = "family" | "couples" | "kids" | "adventure" | "culture" | "luxury" | "budget";

export type Activity = {
  id: string;
  city: string;
  name: string;
  kind: ActivityKind;
  duration: ActivityDuration;
  time: ActivityTime;
  tags: ActivityTag[];
  /** One factual line: what it is and anything the agent should know (season, dress code). */
  blurb: string;
  /** Months (1–12) it runs or is worth doing; absent = all year. */
  months?: number[];
};
