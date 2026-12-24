"use server";

// Supplier quote → reviewed draft → the agency's own branded proposal.
// Every action is scoped to the caller's agency; nothing here returns supplier
// net rates to a customer-facing surface (that happens only in the agent's
// review screen and quote builder).

import { trackMilestone } from "@/server/services/growth";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan } from "@/lib/session";
import { computePricing } from "@/types";
import { normalizeDraft } from "@/lib/supplier-import/model";
import { planProposal } from "@/lib/supplier-import/to-proposal";
import { logActivity } from "@/server/helpers/log-activity";
import { recomputeContactStatus } from "@/server/helpers/contact-status";
import { attachTripPhotos } from "@/server/services/trip-photos";
import { deleteSupplierDoc } from "@/server/services/supplier-docs";
import { getOrCreateSubscription, getEffectivePlan, isPreview, withGeneration } from "@/server/services/subscription";

class AlreadyConverted extends Error {}

async function ownImport(id: string, agencyId: string) {
  const row = await prisma.supplierImport.findFirst({ where: { id, agencyId } });
  if (!row) throw new UserError("Import not found");
  return row;
}

/** Save the agent's edits to the reviewed reading. */
export async function saveImportDraftAction(id: string, draft: unknown) {
  const user = await assertCan("trip:create");
  const row = await ownImport(id, user.activeAgencyId);
  if (row.status === "CONVERTED") throw new UserError("This quote is already a proposal. Edit it from the trip.");
  if (row.status === "PROCESSING") throw new UserError("Still reading this quote. Try again in a moment.");
  const clean = normalizeDraft(draft);
  const saved = await prisma.supplierImport.update({
    where: { id },
    data: { draft: clean as object, status: "READY" },
    select: { updatedAt: true },
  });
  // The review keeps unsaved edits on the device against this version.
  return { ok: true as const, version: saved.updatedAt.toISOString() };
}

/** Delete an import and its stored document. Proposals already made stay. */
export async function deleteImportAction(id: string) {
  const user = await assertCan("trip:create");
  const row = await ownImport(id, user.activeAgencyId);
  await deleteSupplierDoc(row.storageKey).catch(() => console.warn("[supplier-import] stored file already gone"));
  await prisma.supplierImport.delete({ where: { id } });
  revalidatePath("/imports");
  return { ok: true as const };
}

const convertSchema = z.object({
  id: z.string(),
  // Add to an existing trip instead of creating one.
  tripId: z.string().optional().nullable(),
  contactId: z.string().optional().nullable(),
  // Existing trip only: replace its day-by-day with the supplier's.
  replaceItinerary: z.boolean().optional(),
});

/**
 * Turn a reviewed import into a trip with the shared itinerary and one priced
 * quote per supplier option (grouped when there is more than one).
 * Refuses while anything would be guessed: missing prices, travellers,
 * destination, or exchange rates.
 */
export async function convertImportAction(input: z.infer<typeof convertSchema>) {
  const data = parseInput(convertSchema, input);
  const user = await assertCan("trip:create");
  await assertCan("quote:create");
  const agencyId = user.activeAgencyId;
  const row = await ownImport(data.id, agencyId);
  if (row.status === "CONVERTED" && row.quoteIds.length) {
    const first = await prisma.quote.findFirst({ where: { id: { in: row.quoteIds }, trip: { agencyId } }, select: { tripId: true } });
    if (first) return { tripId: first.tripId, alreadyConverted: true as const };
  }
  if (!row.draft) throw new UserError("Nothing to convert yet. Fill in the quote details first.");
  const draft = normalizeDraft(row.draft);
  const plan = planProposal(draft);
  if (plan.blockers.length) throw new UserError(plan.blockers[0]);

  let existingTrip: { id: string; contactId: string | null } | null = null;
  const targetTripId = data.tripId ?? row.tripId;
  if (targetTripId) {
    existingTrip = await prisma.trip.findFirst({ where: { id: targetTripId, agencyId, deletedAt: null }, select: { id: true, contactId: true } });
    if (!existingTrip) throw new UserError("Trip not found");
  }
  let contactId: string | null = existingTrip?.contactId ?? null;
  if (!existingTrip && data.contactId) {
    const contact = await prisma.contact.findFirst({ where: { id: data.contactId, agencyId, deletedAt: null }, select: { id: true } });
    contactId = contact?.id ?? null;
  }

  // Same gates as creating a trip: an undated preview uses its one free
  // proposal here; a locked agency must pick a plan. No AI runs below, so a
  // paying agency's itinerary allowance isn't touched.
  const sub = await getOrCreateSubscription(agencyId);
  const preview = isPreview(sub);
  if (!preview && (await getEffectivePlan(agencyId)).locked) throw new UserError("Choose a plan in Billing to create proposals.");

  const build = async () => {
    const content = existingTrip && !data.replaceItinerary ? null : await attachTripPhotos(plan.itinerary, plan.trip.destination);
    return prisma.$transaction(async (tx) => {
      let tripId: string;
      if (existingTrip) {
        tripId = existingTrip.id;
        if (content) {
          const current = await tx.itinerary.findFirst({ where: { tripId, version: 1 }, select: { id: true } });
          if (current) await tx.itinerary.update({ where: { id: current.id }, data: { content: content as unknown as object } });
          else await tx.itinerary.create({ data: { tripId, version: 1, content: content as unknown as object } });
        }
      } else {
        const trip = await tx.trip.create({
          data: {
            agencyId,
            ownerId: user.id,
            contactId,
            destination: plan.trip.destination,
            days: plan.trip.days,
            travelers: plan.trip.travelers,
            travelType: plan.trip.travelType,
            startDate: plan.trip.startDate ? new Date(plan.trip.startDate) : null,
            notes: plan.trip.notes,
            itineraries: { create: { version: 1, content: content as unknown as object } },
          },
        });
        tripId = trip.id;
      }

      const latest = await tx.quote.findFirst({ where: { tripId }, orderBy: { version: "desc" }, select: { version: true } });
      let version = latest?.version ?? 0;
      const grouped = plan.options.length > 1;
      const ids: string[] = [];
      let groupId: string | null = null;
      for (const [pos, opt] of plan.options.entries()) {
        const summary = computePricing({ items: opt.items, markupPct: opt.markupPct, discountPct: 0, markupFixed: opt.markupFixed, roundTo: opt.roundTo });
        version += 1;
        const quote: { id: string } = await tx.quote.create({
          data: {
            tripId,
            version,
            status: "DRAFT",
            markupPct: opt.markupPct,
            markupFixed: opt.markupFixed,
            roundTo: opt.roundTo,
            discountPct: 0,
            totalCost: summary.totalCost,
            sellingPrice: summary.sellingPrice,
            profit: summary.profit,
            internalNotes: plan.internalNotes || null,
            sourceImportId: row.id,
            groupId,
            optionName: grouped ? (opt.name ?? `Option ${pos + 1}`).slice(0, 40) : null,
            optionPosition: pos,
            optionOverrides: grouped && opt.overrides ? (opt.overrides as object) : undefined,
            items: {
              create: opt.items.map((it, idx) => ({
                category: it.category,
                label: it.label.slice(0, 200),
                cost: it.cost,
                position: idx,
                markupPct: it.markupPct ?? null,
                currency: it.currency ?? null,
                fxRate: it.fxRate ?? null,
                sourceAmount: it.sourceAmount ?? null,
                units: it.units ?? null,
                basis: it.basis ?? null,
              })),
            },
          },
        });
        if (grouped && !groupId) {
          groupId = quote.id;
          await tx.quote.update({ where: { id: quote.id }, data: { groupId } });
        }
        ids.push(quote.id);
      }
      // Claim the import atomically: of two simultaneous conversions (two
      // tabs, a retried request) only the first commits; the other rolls
      // back its trip and quotes instead of creating a duplicate proposal.
      const claimed = await tx.supplierImport.updateMany({
        where: { id: row.id, status: { not: "CONVERTED" } },
        data: { status: "CONVERTED", convertedAt: new Date(), tripId, quoteIds: ids },
      });
      if (claimed.count === 0) throw new AlreadyConverted();
      return { tripId, contactId };
    });
  };

  let result: { tripId: string; contactId: string | null };
  try {
    result = preview && !existingTrip ? await withGeneration(agencyId, build) : await build();
  } catch (err) {
    if (!(err instanceof AlreadyConverted)) throw err;
    const done = await prisma.supplierImport.findFirst({ where: { id: row.id, agencyId }, select: { tripId: true } });
    if (!done?.tripId) throw new UserError("This quote was just converted. Open it from Trips.");
    return { tripId: done.tripId, alreadyConverted: true as const };
  }

  await logActivity({
    contactId: result.contactId,
    tripId: result.tripId,
    actorId: user.id,
    type: existingTrip ? "QUOTE_CREATED" : "TRIP_CREATED",
    title: existingTrip
      ? `Proposal ${plan.options.length > 1 ? `with ${plan.options.length} options ` : ""}imported from a supplier quote`
      : `Trip created from a supplier quote — ${plan.trip.destination}`,
  });
  if (result.contactId) {
    await recomputeContactStatus(result.contactId);
    revalidatePath(`/contacts/${result.contactId}`);
  }
  revalidatePath("/imports");
  revalidatePath(`/trips/${result.tripId}`);
  await trackMilestone("supplier_pdf_converted", agencyId, user.id, { options: plan.options?.length ?? 1 });
  if (!existingTrip) await trackMilestone("first_itinerary_generated", agencyId, user.id, { source: "supplier_import" });
  return { tripId: result.tripId };
}
