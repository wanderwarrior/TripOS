// Lightweight A/B experiments. Each visitor gets one variant per experiment,
// kept in a first-party cookie (tc_xp) so they always see the same one. The
// variant is chosen on the server when the page renders (no flicker) and
// saved by <ExperimentTracker>, which also records one exposure per session.
// At signup the variants are copied onto the agency's attribution, so the
// growth dashboard compares variants by real, verified paid subscriptions.
//
// Experiments are switched on and off in the owner console (Growth →
// Experiments); an inactive experiment always shows its control.

export const EXPERIMENT_COOKIE = "tc_xp";

export type ExperimentDef = {
  id: string;
  title: string;
  /** What changes. Every variant must be honest copy we'd ship as-is. */
  description: string;
  where: string;
  variants: { id: string; label: string; weight: number }[];
};

export const EXPERIMENTS: ExperimentDef[] = [
  {
    id: "hero_headline",
    title: "Homepage headline",
    description: "The enquiry-to-proposal headline vs. one that leads with supplier quotes.",
    where: "Homepage hero",
    variants: [
      { id: "control", label: "Turn a WhatsApp enquiry into a proposal worth sending.", weight: 50 },
      { id: "supplier", label: "Your supplier's quote in, your branded proposal out.", weight: 50 },
    ],
  },
  {
    id: "pricing_daily",
    title: "Price framing",
    description: "Starter shown as ₹1,499/month with 'about ₹50 a day' (default) vs. monthly only.",
    where: "Pricing page",
    variants: [
      { id: "daily", label: "₹1,499 / month, about ₹50 a day", weight: 50 },
      { id: "monthly", label: "₹1,499 / month", weight: 50 },
    ],
  },
  {
    id: "primary_cta",
    title: "Main call to action",
    description: "'Start free trial' vs. 'Build your first itinerary free'.",
    where: "Homepage hero",
    variants: [
      { id: "trial", label: "Start free trial", weight: 50 },
      { id: "first_itinerary", label: "Build your first itinerary free", weight: 50 },
    ],
  },
];

export type Assignments = Record<string, string>;

export function encodeAssignments(a: Assignments): string {
  return Object.entries(a)
    .filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && /^[a-z_]{1,30}$/.test(v))
    .map(([k, v]) => `${k}:${v}`)
    .join("|");
}

export function decodeAssignments(v: string | null | undefined): Assignments {
  const out: Assignments = {};
  if (!v || v.length > 500) return out;
  for (const part of decodeURIComponent(v).split("|")) {
    const [k, val] = part.split(":");
    const exp = EXPERIMENTS.find((e) => e.id === k);
    if (exp && exp.variants.some((x) => x.id === val)) out[k] = val;
  }
  return out;
}

/** Weighted pick; `rand` in [0, 1). */
export function pickVariant(exp: ExperimentDef, rand: number): string {
  const total = exp.variants.reduce((s, v) => s + v.weight, 0);
  let x = rand * total;
  for (const v of exp.variants) {
    if (x < v.weight) return v.id;
    x -= v.weight;
  }
  return exp.variants[0].id;
}

export function controlOf(id: string): string {
  return EXPERIMENTS.find((e) => e.id === id)?.variants[0].id ?? "control";
}
