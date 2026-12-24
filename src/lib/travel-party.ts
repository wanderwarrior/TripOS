// Who is travelling: adults, children with their ages, infants and rooms.
// Kept in the itinerary's content (the trip has only a head count), set from
// the trip form, a pasted enquiry or a supplier quote. Shown only while it
// adds up to the trip's traveller count, so a changed count never shows a
// stale mix.

export type TravelParty = {
  adults: number;
  children: number;
  /** Known ages, in years; only shown when every child's age is known. */
  childAges: number[];
  infants: number;
  rooms: number | null;
};

const count = (v: unknown, max: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

/** "A", "A and B", "A, B and C". */
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function normalizeParty(raw: unknown): TravelParty | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const adults = count(r.adults, 40);
  if (!adults) return null;
  const children = count(r.children, 40);
  const childAges = (Array.isArray(r.childAges) ? r.childAges : [])
    .map((a) => Math.round(Number(a)))
    .filter((a) => Number.isFinite(a) && a >= 0 && a < 18)
    .slice(0, children);
  return { adults, children, childAges, infants: count(r.infants, 10), rooms: count(r.rooms, 40) || null };
}

/** The party, when it adds up to the trip's travellers (infants may or may not be counted). */
export function partyFor(content: { party?: unknown } | null | undefined, travelers: number): TravelParty | null {
  const p = normalizeParty(content?.party);
  if (!p) return null;
  const paying = p.adults + p.children;
  return paying === travelers || paying + p.infants === travelers ? p : null;
}

/**
 * Children or infants are travelling: their prices differ, so a per-person
 * figure (the total divided by heads) would mislead.
 */
export function hasYoungTravellers(p: TravelParty | null | undefined): boolean {
  return !!p && p.children + p.infants > 0;
}

/**
 * "2 adults", "2 adults and 1 child (age 7)",
 * "2 adults, 2 children (ages 6 and 9) and 1 infant".
 */
export function partyLabel(p: TravelParty, opts: { ages?: boolean } = {}): string {
  const parts = [`${p.adults} ${p.adults === 1 ? "adult" : "adults"}`];
  if (p.children) {
    const known = opts.ages !== false && p.childAges.length === p.children;
    const ages = known ? ` (${p.children === 1 ? "age" : "ages"} ${and(p.childAges.map(String))})` : "";
    parts.push(`${p.children} ${p.children === 1 ? "child" : "children"}${ages}`);
  }
  if (p.infants) parts.push(`${p.infants} ${p.infants === 1 ? "infant" : "infants"}`);
  return and(parts);
}

/** Who the proposal's total is for: the party when known, else "4 travellers". */
export function totalForLabel(content: { party?: unknown } | null | undefined, travelers: number): string {
  const p = partyFor(content, travelers);
  return p ? partyLabel(p) : `${travelers} ${travelers === 1 ? "traveller" : "travellers"}`;
}
