// Trip-specific policies (e.g. a supplier's cancellation rules carried into
// the proposal) sit above the agency's standing booking terms. Every renderer
// already shows `agency.terms`, so composing here reaches all eight designs,
// the web views and the PDFs at once.

import type { ItineraryContent } from "@/lib/ai";

export function composeTerms(itinerary: ItineraryContent | null | undefined, agencyTerms: string | null | undefined): string | null {
  const p = itinerary?.policies;
  const block = (title: string, lines?: string[]) =>
    lines && lines.length ? `${title}\n${lines.map((l) => `• ${l}`).join("\n")}` : null;
  const parts = [
    block("Cancellation policy", p?.cancellation),
    block("Payment terms", p?.payment),
    block("Good to know", p?.notes),
    agencyTerms?.trim() || null,
  ].filter(Boolean);
  return parts.length ? parts.join("\n\n") : null;
}

/** Trip policies are shown even when the agency hides its standing terms. */
export function hasTripPolicies(itinerary: ItineraryContent | null | undefined): boolean {
  const p = itinerary?.policies;
  return !!(p && ((p.cancellation?.length ?? 0) + (p.payment?.length ?? 0) + (p.notes?.length ?? 0)));
}
