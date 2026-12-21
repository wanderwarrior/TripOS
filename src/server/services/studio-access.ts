import "server-only";
import { redirect, notFound } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { getEffectivePlan, getOrCreateSubscription, isPreview } from "@/server/services/subscription";
import { loadProposalData } from "@/server/services/proposal-data";

/**
 * Proposal data for the studio, under the same rules as the trip page and
 * preview: a preview agency (free first itinerary, paywall) is sent back to
 * the trip page so the full itinerary never reaches its browser, and a
 * locked agency goes to Billing.
 */
export async function loadStudio(tripId: string) {
  const { agencyId, user } = await requireAgency();
  const subscription = await getOrCreateSubscription(agencyId);
  if (isPreview(subscription)) redirect(`/trips/${tripId}`);
  if ((await getEffectivePlan(agencyId)).locked) redirect("/settings/billing");
  const loaded = await loadProposalData(tripId, agencyId, { applyOption: false });
  if (!loaded) notFound();
  if (!loaded.data.itinerary) redirect(`/trips/${tripId}`);
  return { ...loaded, canEdit: user.activeAgencyRole !== "VIEWER" };
}
