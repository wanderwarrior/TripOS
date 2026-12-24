"use server";

import { trackMilestone } from "@/server/services/growth";
import { TRIP_STYLES } from "@/lib/proposal-branding";
import { revalidatePath } from "next/cache";
import { getOrCreateSubscription, isPreview, withGeneration } from "@/server/services/subscription";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { departureDayPlans, generateItineraryAI, generateTripFromBriefAI, planInclusions, withNightlyMeals, type ItineraryContent } from "@/lib/ai";
import { statedTerms } from "@/lib/brief-facts";
import { normalizeParty } from "@/lib/travel-party";
import { attachTripPhotos } from "@/server/services/trip-photos";
import { logActivity } from "@/server/helpers/log-activity";
import { recomputeContactStatus } from "@/server/helpers/contact-status";

// Per-day plan the wizard assembles from the agent's route (city + nights),
// meal plan, and day-tagged activities. Fed to the AI as authoritative facts
// and overlaid back onto the generated days so the proposal shows the exact
// cities + meal chips.
const dayPlanSchema = z.object({
  city: z.string().nullable().optional(),
  hotel: z.string().nullable().optional(),
  roomType: z.string().nullable().optional(),
  mealPlan: z.string().nullable().optional(),
  activities: z.array(z.string()).optional(),
  inclusions: z.array(z.string()).optional(),
  exclusions: z.array(z.string()).optional(),
  transferNote: z.string().nullable().optional(),
});

const tripSchema = z.object({
  destination: z.string().min(2, "Destination is required").max(80),
  days: z.coerce.number<number>().int().min(1).max(30),
  travelers: z.coerce.number<number>().int().min(1).max(40),
  startDate: z.string().optional().nullable(),
  budget: z.coerce.number<number>().int().min(0).optional().nullable(),
  travelType: z.enum(["Leisure", "Luxury", "Budget", "Family", "Honeymoon"]),
  pace: z.enum(["Relaxed", "Moderate", "Packed"]).default("Moderate"),
  hotelType: z
    .enum(["Boutique", "Luxury Resort", "Heritage", "Villa", "Standard"])
    .default("Boutique"),
  interests: z.array(z.string()).default([]),
  notes: z.string().max(2000).optional().nullable(),
  contactId: z.string().optional().nullable(),
  /** Optional per-day route/meal/activity plan from the Quick wizard. */
  dayPlans: z.array(dayPlanSchema).max(30).optional(),
  /** Who is travelling, from the wizard (kept with the itinerary). */
  party: z
    .object({
      adults: z.number().int().min(1).max(40),
      children: z.number().int().min(0).max(40),
      childAges: z.array(z.number().int().min(0).max(17)).max(40).default([]),
    })
    .optional(),
  /** Set by /welcome: open the trip with the first-itinerary celebration. */
  onboarding: z.boolean().optional(),
});

export type CreateTripInput = z.infer<typeof tripSchema>;

// Where a new trip opens: the customizer, so the agent sees the client's view
// straight away. First-trip onboarding keeps its welcome tour on the trip
// page, and preview agencies (who see a teaser there) never get the studio.
async function nextStep(tripId: string, agencyId: string, onboarding?: boolean) {
  if (onboarding) return `/trips/${tripId}?welcome=1`;
  const subscription = await getOrCreateSubscription(agencyId);
  return isPreview(subscription) ? `/trips/${tripId}` : `/trips/${tripId}/studio`;
}

export async function createTripAction(input: CreateTripInput) {
  const data = parseInput(tripSchema, input);
  const user = await assertCan("trip:create");

  // A trip can stand alone — no contact required. It stays fully tracked
  // via its own Trip row + activity timeline, and can be linked to a
  // contact at any time from the trip workspace. We no longer mint a
  // placeholder "Direct —" contact, which only cluttered the pipeline.
  // Any supplied contactId is verified to belong to this agency.
  let contactId: string | null = null;
  if (data.contactId) {
    const contact = await prisma.contact.findFirst({
      where: {
        id: data.contactId,
        agencyId: user.activeAgencyId,
        deletedAt: null,
      },
      select: { id: true },
    });
    contactId = contact?.id ?? null;
  }

  const trip = await withGeneration(user.activeAgencyId, async () => {
    const trip = {
      agencyId: user.activeAgencyId,
      ownerId: user.id,
      contactId,
      destination: data.destination.trim(),
      days: data.days,
      travelers: data.travelers,
      budget: data.budget ?? null,
      travelType: data.travelType,
      startDate: data.startDate ? new Date(data.startDate) : null,
      pace: data.pace,
      hotelType: data.hotelType,
      interests: data.interests,
      notes: data.notes ?? null,
    };
    const content = await generateItineraryAI({
      destination: trip.destination,
      days: trip.days,
      travelType: trip.travelType,
      travelers: trip.travelers,
      budget: trip.budget,
      pace: trip.pace,
      hotelType: trip.hotelType,
      interests: trip.interests,
      notes: trip.notes,
      dayPlans: data.dayPlans,
    });

    // Overlay the agent's structured facts (city + meal plan + planned
    // activities) back onto the AI's prose days. The model writes title /
    // summary / activities but never echoes agent-owned facts — without this
    // the proposal would lose the exact cities and meal chips the agent set.
    if (!content.days.length) throw new UserError("No itinerary generated. Please try again.");
    // The departure day keeps only the last night's breakfast, not the last
    // stop's plan (see departureDayPlans).
    const plans = departureDayPlans(data.dayPlans);
    const merged =
      plans && plans.length > 0
        ? {
            ...content,
            // Meal chips by night, also when the offline writer (which sets
            // none) stood in for the model.
            days: withNightlyMeals(content.days.map((day, i) => {
              const plan = plans[i];
              if (!plan) return day;
              return {
                ...day,
                city: plan.city ?? day.city ?? null,
                mealPlan: plan.mealPlan ?? day.mealPlan ?? null,
                // Activities are STRICTLY the agent's input — never the AI's.
                // The model is told not to invent any, but we overwrite here
                // too so a misbehaving model can't slip extras onto the trip.
                activities: plan.activities ?? [],
              };
            })),
          }
        : content;

    // What the price covers: anything the agent wrote ("excluding flights"),
    // then the plan's own stays, meals and sightseeing. And who is travelling,
    // when it adds up to the head count.
    const stated = statedTerms(data.notes ?? "");
    const party = normalizeParty(data.party);
    const planned: ItineraryContent = {
      ...merged,
      inclusions: [...stated.inclusions, ...planInclusions(merged.days, stated.inclusions)],
      exclusions: stated.exclusions,
      ...(party && party.adults + party.children === trip.travelers ? { party } : {}),
    };

    // A photo on the cover and every day (stock photos copied to our storage,
    // bundled destination photos if the photo service is slow or down).
    const withPhotos = await attachTripPhotos(planned, trip.destination);

    return prisma.trip.create({ data: {
      ...trip, itineraries: { create: { version: 1, content: withPhotos as unknown as object } },
    } });
  });

  await logActivity({
    // tripId always; contactId only when the trip was started from a contact.
    contactId: trip.contactId,
    tripId: trip.id,
    actorId: user.id,
    type: "TRIP_CREATED",
    title: `Trip created — ${trip.destination}`,
  });
  await trackMilestone("first_itinerary_generated", user.activeAgencyId, user.id, { source: "ai_form" });

  if (trip.contactId) {
    await recomputeContactStatus(trip.contactId);
    revalidatePath(`/contacts/${trip.contactId}`);
  }
  revalidatePath("/");
  redirect(await nextStep(trip.id, user.activeAgencyId, data.onboarding));
}

// ---------------------------------------------------------------------------
// "Build to spec" — create a trip + itinerary from a freeform brief in one
// pass. Used by the "Detailed brief" tab on /trips/new.
// ---------------------------------------------------------------------------

const briefSchema = z.object({
  brief: z
    .string()
    .min(20, "Add a bit more detail — at least a destination and length.")
    .max(4000, "Keep the brief under 4,000 characters."),
  contactId: z.string().optional().nullable(),
  onboarding: z.boolean().optional(),
});

export type CreateTripFromBriefInput = z.infer<typeof briefSchema>;

export async function createTripFromBriefAction(
  input: CreateTripFromBriefInput
) {
  const data = parseInput(briefSchema, input);
  const user = await assertCan("trip:create");

  // Verify any supplied contactId belongs to this agency — same fence as
  // createTripAction.
  let contactId: string | null = null;
  if (data.contactId) {
    const contact = await prisma.contact.findFirst({
      where: {
        id: data.contactId,
        agencyId: user.activeAgencyId,
        deletedAt: null,
      },
      select: { id: true },
    });
    contactId = contact?.id ?? null;
  }

  const trip = await withGeneration(user.activeAgencyId, async () => {
    const result = await generateTripFromBriefAI(data.brief);
    if (!result.itinerary.days.length) throw new UserError("No itinerary generated. Please try again.");
    const photos = await attachTripPhotos(result.itinerary, result.trip.destination);

    return prisma.trip.create({
      data: {
        agencyId: user.activeAgencyId,
        ownerId: user.id,
        contactId,
        destination: result.trip.destination,
        days: result.trip.days,
        travelers: result.trip.travelers,
        budget: result.trip.budget,
        travelType: result.trip.travelType,
        startDate: result.trip.startDate ? new Date(result.trip.startDate) : null,
        pace: result.trip.pace,
        hotelType: result.trip.hotelType,
        interests: result.trip.interests,
        // The brief itself plus any specifics the model surfaced — operators
        // want to see what they typed and what was extracted.
        notes: [result.trip.notes.trim(), `— Source brief —\n${data.brief.trim()}`]
          .filter(Boolean)
          .join("\n\n"),
        itineraries: { create: { version: 1, content: photos as unknown as object } },
      },
    });

  });

  await logActivity({
    contactId: trip.contactId,
    tripId: trip.id,
    actorId: user.id,
    type: "TRIP_CREATED",
    title: `Trip created from brief — ${trip.destination}`,
  });
  await trackMilestone("first_itinerary_generated", user.activeAgencyId, user.id, { source: "ai_brief" });

  if (trip.contactId) {
    await recomputeContactStatus(trip.contactId);
    revalidatePath(`/contacts/${trip.contactId}`);
  }
  revalidatePath("/");
  redirect(await nextStep(trip.id, user.activeAgencyId, data.onboarding));
}

export async function updateTripStatusAction(
  tripId: string,
  status: "PLANNING" | "QUOTED" | "BOOKED" | "COMPLETED" | "CANCELLED"
) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:update");
  await prisma.trip.updateMany({
    where: { id: tripId, agencyId },
    data: { status },
  });
  revalidatePath(`/trips/${tripId}`);
  return { ok: true as const };
}

export async function deleteTripAction(tripId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:delete");
  await prisma.trip.updateMany({
    where: { id: tripId, agencyId },
    data: { deletedAt: new Date() },
  });
  revalidatePath("/");
  return { ok: true as const };
}

/**
 * Assign (or clear) the operations owner of a trip — the staffer
 * responsible for executing it.
 */
export async function assignTripOwnerAction(input: {
  tripId: string;
  ownerId: string | null;
}) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:update");

  if (input.ownerId) {
    const member = await prisma.membership.findFirst({
      where: { agencyId, userId: input.ownerId },
      select: { id: true },
    });
    if (!member) {
      return { ok: false as const, error: "Not a member of this agency." };
    }
  }

  const res = await prisma.trip.updateMany({
    where: { id: input.tripId, agencyId },
    data: { ownerId: input.ownerId },
  });
  if (res.count === 0) return { ok: false as const, error: "Trip not found." };

  revalidatePath(`/trips/${input.tripId}`);
  return { ok: true as const };
}

/**
 * Link a trip to a CRM contact (contact) — or move it from one contact to
 * another. Both the trip and the contact must belong to the caller's agency.
 * Issued invoices freeze their own recipient snapshot, so back-linking
 * never mutates historical documents.
 */
export async function linkTripToLeadAction(input: {
  tripId: string;
  contactId: string;
}) {
  const { agencyId, user } = await requireAgency();
  await assertCan("trip:update");

  const [trip, contact] = await Promise.all([
    prisma.trip.findFirst({
      where: { id: input.tripId, agencyId, deletedAt: null },
      select: { id: true, contactId: true, destination: true },
    }),
    prisma.contact.findFirst({
      where: { id: input.contactId, agencyId, deletedAt: null },
      select: { id: true, name: true },
    }),
  ]);
  if (!trip) return { ok: false as const, error: "Trip not found." };
  if (!contact) return { ok: false as const, error: "Contact not found." };
  if (trip.contactId === contact.id) return { ok: true as const };

  const previousLeadId = trip.contactId;
  await prisma.trip.update({
    where: { id: trip.id },
    data: { contactId: contact.id },
  });

  // The newly-linked contact inherits this trip's stage — a booked trip
  // makes them WON, a quoted one QUOTED.
  await recomputeContactStatus(contact.id);

  await logActivity({
    contactId: contact.id,
    tripId: trip.id,
    actorId: user.id,
    type: "CUSTOM",
    title: previousLeadId
      ? "Trip re-linked to this contact"
      : "Trip linked to this contact",
    body: trip.destination,
  });

  revalidatePath(`/trips/${trip.id}`);
  revalidatePath(`/contacts/${contact.id}`);
  if (previousLeadId) revalidatePath(`/contacts/${previousLeadId}`);
  return { ok: true as const };
}

/** Detach a trip from its contact, leaving it standalone. */
export async function unlinkTripFromLeadAction(tripId: string) {
  const { agencyId, user } = await requireAgency();
  await assertCan("trip:update");

  const trip = await prisma.trip.findFirst({
    where: { id: tripId, agencyId, deletedAt: null },
    select: { id: true, contactId: true },
  });
  if (!trip) return { ok: false as const, error: "Trip not found." };
  if (!trip.contactId) return { ok: true as const };

  await prisma.trip.update({
    where: { id: trip.id },
    data: { contactId: null },
  });

  await logActivity({
    contactId: trip.contactId,
    actorId: user.id,
    type: "CUSTOM",
    title: "Trip unlinked from this contact",
  });

  revalidatePath(`/trips/${trip.id}`);
  revalidatePath(`/contacts/${trip.contactId}`);
  return { ok: true as const };
}

export async function markTripStartedAction(tripId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:update");
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, agencyId },
    select: { id: true, contactId: true, status: true },
  });
  if (!trip) throw new UserError("Trip not found");
  if (trip.status === "IN_PROGRESS") return { ok: true as const };

  await prisma.trip.update({
    where: { id: tripId },
    data: { status: "IN_PROGRESS" },
  });

  await logActivity({
    tripId,
    contactId: trip.contactId,
    type: "TRIP_STARTED",
    title: "Trip started",
    metadata: { from: trip.status, to: "IN_PROGRESS" },
  });

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/operations");
  return { ok: true as const };
}

export async function markTripCompletedAction(tripId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("trip:update");
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, agencyId },
    select: { id: true, contactId: true, status: true },
  });
  if (!trip) throw new UserError("Trip not found");
  if (trip.status === "COMPLETED") return { ok: true as const };

  await prisma.trip.update({
    where: { id: tripId },
    data: { status: "COMPLETED" },
  });

  await logActivity({
    tripId,
    contactId: trip.contactId,
    type: "TRIP_COMPLETED",
    title: "Trip completed",
    metadata: { from: trip.status, to: "COMPLETED" },
  });

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/operations");
  return { ok: true as const };
}

export async function setTripStyle(tripId: string, style: string | null) {
  const user = await assertCan("trip:update");
  if (style !== null && !TRIP_STYLES.some(s => s.id === style)) throw new UserError("Unknown proposal style");
  const changed = await prisma.trip.updateMany({
    where: { id: z.string().min(1).parse(tripId), agencyId: user.activeAgencyId, deletedAt: null },
    data: { proposalStyle: style },
  });
  if (!changed.count) throw new UserError("Trip unavailable");
  revalidatePath(`/trips/${tripId}`, "layout");
}

export async function openPlans() {
  const { agencyId } = await requireAgency();
  await prisma.subscription.updateMany({
    where: {agencyId, previewReadyAt: {not:null}, upgradeOpenedAt:null},
    data: {upgradeOpenedAt:new Date()},
  }).catch(() => console.warn("Upgrade milestone unavailable"));
  redirect("/settings/billing");
}
