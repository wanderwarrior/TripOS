import "server-only";
import { redirect, notFound } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { checkDelivery } from "@/server/services/subscription";
import { loadProposalData } from "@/server/services/proposal-data";

/**
 * Proposal data for the studio, under the same rules as the trip page and
 * preview: a preview agency opens only its free trip (any other trip goes
 * back to the trip page's teaser, so its full itinerary never reaches the
 * browser), and a locked agency goes to Billing.
 */
export async function loadStudio(tripId: string) {
  const { agencyId, user } = await requireAgency();
  const access = await checkDelivery(agencyId, { tripId });
  if (!access.ok) redirect(access.preview ? `/trips/${tripId}` : "/settings/billing");
  const loaded = await loadProposalData(tripId, agencyId, { applyOption: false });
  if (!loaded) notFound();
  if (!loaded.data.itinerary) redirect(`/trips/${tripId}`);
  return { ...loaded, canEdit: user.activeAgencyRole !== "VIEWER" };
}
