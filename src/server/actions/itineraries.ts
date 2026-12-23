"use server";

import { requireDelivery, withGeneration } from "@/server/services/subscription";
import { revalidatePath } from "next/cache";
import { isTemplateId } from "@/lib/templates";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { dayNumberForDate } from "@/lib/utils";
import { allowAiEdit } from "@/lib/rate-limit";
import { z } from "zod";
import { anotherPhoto, attachTripPhotos } from "@/server/services/trip-photos";
import {
  blankDay,
  generateItineraryAI,
  readDay,
  regenerateDayAI,
  suggestActivitiesAI,
  writeDay,
  type DayPlan,
  type ItineraryContent,
  type ItineraryDay,
} from "@/lib/ai";

/**
 * Loads a trip, confirming it belongs to the caller's agency and that the
 * caller may edit trips. The single tenancy fence for itinerary mutations.
 */
async function requireTrip(tripId: string, opts: { ai?: boolean } = {}) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:update");
  await requireDelivery(agencyId, { tripId, ai: opts.ai });
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, agencyId },
  });
  if (!trip) throw new UserError("Trip not found");
  return trip;
}

/**
 * Re-anchors every travel segment's `dayNumber` after the itinerary's day
 * count changes (insert / remove day). When the trip has a start date the
 * day is recomputed from the segment's departure date; either way it's
 * clamped into the trip's valid range so a segment never points at a day
 * that no longer exists.
 */
async function resyncTripSegments(
  tx: Prisma.TransactionClient,
  tripId: string
) {
  const trip = await tx.trip.findUnique({
    where: { id: tripId },
    select: { days: true, startDate: true },
  });
  if (!trip) return;
  const segments = await tx.travelSegment.findMany({
    where: { tripId },
    select: { id: true, dayNumber: true, departureTime: true },
  });
  for (const s of segments) {
    const derived = trip.startDate
      ? dayNumberForDate(s.departureTime, trip.startDate)
      : null;
    const target = Math.max(1, Math.min(trip.days, derived ?? s.dayNumber));
    if (target !== s.dayNumber) {
      await tx.travelSegment.update({
        where: { id: s.id },
        data: { dayNumber: target },
      });
    }
  }
}

function extractDayPlans(content: ItineraryContent | null): DayPlan[] {
  if (!content?.days) return [];
  return content.days.map((rawDay) => {
    const d = readDay(rawDay);
    return {
      city: d.city ?? null,
      hotel: d.hotel ?? null,
      roomType: d.roomType ?? null,
      mealPlan: d.mealPlan ?? null,
      activities: d.activities ?? [],
      inclusions: d.inclusions ?? [],
      exclusions: d.exclusions ?? [],
      transferNote: d.transferNote ?? null,
    };
  });
}

function mergeStructuredOntoAI(
  aiContent: ItineraryContent,
  existing: ItineraryContent | null
): ItineraryContent {
  if (!existing?.days) return aiContent;
  return {
    summary: aiContent.summary,
    // Trip-level choices the agent made survive a regenerate.
    coverImageUrl: existing.coverImageUrl ?? aiContent.coverImageUrl ?? null,
    heroSubtitle: existing.heroSubtitle ?? aiContent.heroSubtitle ?? null,
    inclusions: existing.inclusions?.length ? existing.inclusions : aiContent.inclusions,
    exclusions: existing.exclusions?.length ? existing.exclusions : aiContent.exclusions,
    template: existing.template ?? null,
    days: aiContent.days.map((aiDay, i) => {
      const oldRaw = existing.days[i];
      if (!oldRaw) return aiDay;
      const old = readDay(oldRaw);
      // Keep agent's structured facts; AI may have re-emitted them, but the
      // agent's saved values win to prevent any drift.
      const merged: ItineraryDay = {
        ...aiDay,
        city: old.city ?? aiDay.city ?? null,
        hotel: old.hotel ?? aiDay.hotel ?? null,
        roomType: old.roomType ?? aiDay.roomType ?? null,
        mealPlan: old.mealPlan ?? aiDay.mealPlan ?? null,
        meals:
          old.meals && Object.keys(old.meals).length > 0
            ? old.meals
            : aiDay.meals,
        activities:
          (old.activities && old.activities.length > 0
            ? old.activities
            : aiDay.activities) ?? [],
        inclusions: old.inclusions ?? aiDay.inclusions ?? [],
        exclusions: old.exclusions ?? aiDay.exclusions ?? [],
        transferNote: old.transferNote ?? aiDay.transferNote ?? null,
        imageUrl: old.imageUrl ?? aiDay.imageUrl ?? null,
      };
      return merged;
    }),
  };
}

/**
 * Normalize all days through writeDay() so the persisted blob is clean
 * (legacy fields stripped, arrays trimmed).
 */
function normalizeContent(content: ItineraryContent): ItineraryContent {
  const cleanList = (arr?: string[]) =>
    (arr ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
  return {
    ...content,
    inclusions: cleanList(content.inclusions),
    exclusions: cleanList(content.exclusions),
    days: content.days.map((d) => writeDay(readDay(d))),
  };
}

export async function regenerateItineraryAction(tripId: string) {
  const trip = await requireTrip(tripId, { ai: true });

  const existing = await prisma.itinerary.findUnique({
    where: { tripId_version: { tripId, version: 1 } },
  });
  const existingContent = (existing?.content ?? null) as ItineraryContent | null;
  const dayPlans = extractDayPlans(existingContent);

  const aiContent = await withGeneration(trip.agencyId, () => generateItineraryAI({
    destination: trip.destination,
    days: trip.days,
    travelType: trip.travelType,
    travelers: trip.travelers,
    budget: trip.budget,
    pace: trip.pace,
    hotelType: trip.hotelType,
    interests: trip.interests,
    notes: trip.notes,
    dayPlans: dayPlans.length > 0 ? dayPlans : undefined,
  }));

  // Days that still have no photo (older trips, new days) get one now.
  const merged = normalizeContent(
    await attachTripPhotos(mergeStructuredOntoAI(aiContent, existingContent), trip.destination)
  );

  if (existing) {
    await prisma.itinerary.update({
      where: { id: existing.id },
      data: { content: merged as unknown as object, isActive: true },
    });
  } else {
    await prisma.itinerary.create({
      data: {
        tripId,
        version: 1,
        content: merged as unknown as object,
      },
    });
  }

  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const };
}

export type SaveItineraryResult =
  | { ok: true; version: string }
  | { ok: false; conflict: true };

/**
 * Save the whole itinerary. With `baseVersion` (the `updatedAt` the caller
 * last loaded or saved), the save only lands if nobody changed the
 * itinerary since: a stale tab (the studio open while a day was added in the
 * detailed editor, or a second studio tab) gets `conflict` instead of
 * silently overwriting the newer content.
 */
export async function saveItineraryAction(
  tripId: string,
  content: ItineraryContent,
  opts: { baseVersion?: string | null } = {}
): Promise<SaveItineraryResult> {
  await requireTrip(tripId);
  const cleaned = normalizeContent(content);
  const existing = await prisma.itinerary.findUnique({
    where: { tripId_version: { tripId, version: 1 } },
    select: { id: true },
  });
  let version: Date;
  if (existing) {
    const base = opts.baseVersion ? new Date(opts.baseVersion) : null;
    const res = await prisma.itinerary.updateMany({
      where: { id: existing.id, ...(base && !Number.isNaN(base.getTime()) ? { updatedAt: base } : {}) },
      data: { content: cleaned as unknown as object, updatedAt: new Date() },
    });
    if (res.count === 0) return { ok: false, conflict: true };
    const saved = await prisma.itinerary.findUnique({ where: { id: existing.id }, select: { updatedAt: true } });
    version = saved?.updatedAt ?? new Date();
  } else {
    const created = await prisma.itinerary.create({
      data: {
        tripId,
        version: 1,
        content: cleaned as unknown as object,
      },
      select: { updatedAt: true },
    });
    version = created.updatedAt;
  }
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true, version: version.toISOString() };
}

async function loadItinerary(tripId: string, opts: { ai?: boolean } = {}) {
  const trip = await requireTrip(tripId, opts);
  const itin = await prisma.itinerary.findUnique({
    where: { tripId_version: { tripId, version: 1 } },
  });
  return { trip, itin };
}

async function writeItinerary(
  tripId: string,
  existingId: string | null,
  content: ItineraryContent
) {
  const cleaned = normalizeContent(content);
  if (existingId) {
    await prisma.itinerary.update({
      where: { id: existingId },
      data: { content: cleaned as unknown as object },
    });
  } else {
    await prisma.itinerary.create({
      data: { tripId, version: 1, content: cleaned as unknown as object },
    });
  }
}

export async function regenerateOneDayAction(tripId: string, dayIndex: number) {
  const { trip, itin } = await loadItinerary(tripId, { ai: true });
  if (!allowAiEdit(trip.agencyId)) {
    throw new UserError("That's a lot of AI suggestions in a few minutes. Wait a little, then try again.");
  }
  if (!itin) throw new UserError("Generate the itinerary first");
  const content = itin.content as unknown as ItineraryContent;
  if (!content?.days?.[dayIndex]) throw new UserError("Day not found");

  const dayPlans = extractDayPlans(content);
  const currentDay = readDay(content.days[dayIndex]);

  const newDay = await regenerateDayAI(
    {
      destination: trip.destination,
      days: trip.days,
      travelType: trip.travelType,
      travelers: trip.travelers,
      budget: trip.budget,
      pace: trip.pace,
      hotelType: trip.hotelType,
      interests: trip.interests,
      notes: trip.notes,
      dayPlans,
    },
    dayIndex,
    currentDay
  );

  const updated: ItineraryContent = {
    ...content,
    days: content.days.map((d, i) => (i === dayIndex ? newDay : d)),
  };
  await writeItinerary(tripId, itin.id, updated);
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const };
}

export async function suggestActivitiesAction(
  tripId: string,
  dayIndex: number
): Promise<string[]> {
  const { trip, itin } = await loadItinerary(tripId, { ai: true });
  if (!allowAiEdit(trip.agencyId)) {
    throw new UserError("That's a lot of AI suggestions in a few minutes. Wait a little, then try again.");
  }
  if (!itin) throw new UserError("Generate the itinerary first");
  const content = itin.content as unknown as ItineraryContent;
  const rawDay = content.days[dayIndex];
  if (!rawDay) throw new UserError("Day not found");
  const day = readDay(rawDay);

  return suggestActivitiesAI({
    city: day.city?.trim() || trip.destination,
    destination: trip.destination,
    travelType: trip.travelType,
    interests: trip.interests,
    excluding: day.activities ?? [],
  });
}

// Back-compat alias for older clients that still import the old name.
export const suggestSightsAction = suggestActivitiesAction;

export async function insertDayAction(tripId: string, position: number) {
  const { itin } = await loadItinerary(tripId);
  if (!itin) throw new UserError("Generate the itinerary first");
  const content = itin.content as unknown as ItineraryContent;
  const days = [...content.days];
  const safePos = Math.max(0, Math.min(days.length, position));
  days.splice(safePos, 0, blankDay(safePos));
  const cleaned = normalizeContent({ ...content, days });
  await prisma.$transaction(async (tx) => {
    await tx.itinerary.update({
      where: { id: itin.id },
      data: { content: cleaned as unknown as object },
    });
    await tx.trip.update({
      where: { id: tripId },
      data: { days: days.length },
    });
    // Day count grew — re-anchor segments so none point past the range.
    await resyncTripSegments(tx, tripId);
  });
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const };
}

export async function removeDayAction(tripId: string, dayIndex: number) {
  const { itin } = await loadItinerary(tripId);
  if (!itin) throw new UserError("Itinerary not found");
  const content = itin.content as unknown as ItineraryContent;
  if (content.days.length <= 1) {
    throw new UserError("Can't delete the only day. Add another first.");
  }
  const days = content.days.filter((_, i) => i !== dayIndex);
  const cleaned = normalizeContent({ ...content, days });
  await prisma.$transaction(async (tx) => {
    await tx.itinerary.update({
      where: { id: itin.id },
      data: { content: cleaned as unknown as object },
    });
    await tx.trip.update({
      where: { id: tripId },
      data: { days: days.length },
    });
    // Day count shrank — re-anchor / clamp segments to the new range.
    await resyncTripSegments(tx, tripId);
  });
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const };
}

export async function moveDayAction(
  tripId: string,
  fromIndex: number,
  toIndex: number
) {
  const { itin } = await loadItinerary(tripId);
  if (!itin) throw new UserError("Itinerary not found");
  const content = itin.content as unknown as ItineraryContent;
  const days = [...content.days];
  if (
    fromIndex < 0 ||
    fromIndex >= days.length ||
    toIndex < 0 ||
    toIndex >= days.length
  ) {
    return { ok: true as const };
  }
  const [moved] = days.splice(fromIndex, 1);
  days.splice(toIndex, 0, moved);
  const updated: ItineraryContent = { ...content, days };
  await writeItinerary(tripId, itin.id, updated);
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const };
}

/**
 * Choose the design template for a trip's proposal (client link, preview and
 * PDF). Stored on the itinerary so it travels with the content; null returns
 * to the agency default.
 */
export async function setTripTemplateAction(tripId: string, template: string | null) {
  if (template !== null && !isTemplateId(template)) throw new UserError("Unknown template");
  const { itin } = await loadItinerary(tripId);
  if (!itin) throw new UserError("Generate the itinerary first");
  const content = itin.content as unknown as ItineraryContent;
  await prisma.itinerary.update({
    where: { id: itin.id },
    data: { content: { ...content, template } as unknown as object },
  });
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
  return { ok: true as const, template };
}

const anotherPhotoSchema = z.object({
  target: z.union([z.literal("cover"), z.number().int().min(0).max(60)]),
  city: z.string().max(120).nullable().optional(),
  activities: z.array(z.string().max(200)).max(20).optional(),
  taken: z.array(z.string().max(500).nullable()).max(80),
});

/**
 * A different stock photo for the cover or a day, based on the editor's
 * current city and activities. Returns the URL; the editor saves it.
 */
export async function anotherPhotoAction(
  tripId: string,
  input: z.infer<typeof anotherPhotoSchema>
): Promise<{ url: string | null }> {
  const trip = await requireTrip(tripId);
  const data = parseInput(anotherPhotoSchema, input);
  const url = await anotherPhoto(
    data.target === "cover"
      ? { kind: "cover", destination: trip.destination }
      : { kind: "day", destination: trip.destination, city: data.city, activities: data.activities },
    data.taken
  );
  return { url };
}
