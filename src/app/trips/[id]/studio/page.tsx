import type { Metadata } from "next";
import { TripStudio } from "@/components/studio/trip-studio";
import { loadStudio } from "@/server/services/studio-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customize itinerary", robots: { index: false } };

export default async function StudioPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { trip, data, template, canEdit } = await loadStudio(id);
  return (
    <TripStudio
      tripId={trip.id}
      destination={trip.destination}
      travelType={trip.travelType}
      initial={data.itinerary!}
      template={template}
      canEdit={canEdit}
      version={trip.itineraries[0]?.updatedAt.toISOString() ?? null}
    />
  );
}
