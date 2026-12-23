"use server";

// Budget / Standard / Premium: one proposal, several priced options. Each
// option is its own quote (same trip, same groupId), so cost, markup and
// profit stay independent and an accepted option flows into the existing
// booking → invoice → payment pipeline unchanged.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { MAX_OPTIONS, OPTION_PRESETS, isOptionBadge, normalizeOverrides, staysOf } from "@/lib/package-options";
import { genai, type ItineraryContent } from "@/lib/ai";
import { rateLimit } from "@/lib/rate-limit";
import { getEffectivePlan, requireDelivery } from "@/server/services/subscription";
import { removeFromGroup } from "@/server/helpers/option-group";

async function ownDraft(quoteId: string, agencyId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!quote) throw new UserError("Quote not found");
  return quote;
}

function revalidateTrip(tripId: string) {
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/preview`);
}

type SourceQuote = Awaited<ReturnType<typeof ownDraft>>;

async function copyAsOption(source: SourceQuote, name: string, groupId: string, position: number) {
  const latest = await prisma.quote.findFirst({ where: { tripId: source.tripId }, orderBy: { version: "desc" }, select: { version: true } });
  return prisma.quote.create({
    data: {
      tripId: source.tripId,
      version: (latest?.version ?? 0) + 1,
      status: "DRAFT",
      markupPct: source.markupPct,
      discountPct: source.discountPct,
      markupFixed: source.markupFixed,
      roundTo: source.roundTo,
      totalCost: source.totalCost,
      sellingPrice: source.sellingPrice,
      profit: source.profit,
      internalNotes: source.internalNotes,
      sourceImportId: source.sourceImportId,
      groupId,
      optionName: name,
      optionPosition: position,
      optionOverrides: source.optionOverrides ?? undefined,
      items: {
        create: source.items.map((it, idx) => ({
          category: it.category,
          label: it.label,
          cost: it.cost,
          position: idx,
          markupPct: it.markupPct,
          currency: it.currency,
          fxRate: it.fxRate,
          sourceAmount: it.sourceAmount,
          units: it.units,
          basis: it.basis,
        })),
      },
    },
  });
}

const nameSchema = z.string().trim().min(1, "Name the option").max(40);

/**
 * Turn a single draft quote into options: it becomes the first option and is
 * copied for the rest, so the agent only edits what differs.
 */
export async function createOptionsAction(quoteId: string, names: string[] = [...OPTION_PRESETS]) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:create");
  await requireDelivery(agencyId, { quoteId });
  const clean = z.array(nameSchema).min(2).max(MAX_OPTIONS).parse(names);
  const quote = await ownDraft(quoteId, agencyId);
  if (quote.status !== "DRAFT") throw new UserError("Revert this quote to draft to add options.");
  if (quote.groupId) throw new UserError("This quote already has options.");
  // Mid-tier first in the source? The copied quote keeps the agent's prices;
  // they adjust each option's hotels and costs afterwards.
  await prisma.quote.update({ where: { id: quote.id }, data: { groupId: quote.id, optionName: clean[0], optionPosition: 0 } });
  for (const [i, name] of clean.slice(1).entries()) await copyAsOption(quote, name, quote.id, i + 1);
  revalidateTrip(quote.tripId);
  return { ok: true as const };
}

/** Copy an option (its items, pricing and hotel overrides) as a new one. */
export async function duplicateOptionAction(quoteId: string, name: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:create");
  await requireDelivery(agencyId, { quoteId });
  const optionName = parseInput(nameSchema, name);
  const quote = await ownDraft(quoteId, agencyId);
  const groupId = quote.groupId ?? quote.id;
  const count = await prisma.quote.count({ where: { groupId, tripId: quote.tripId } });
  if (count >= MAX_OPTIONS) throw new UserError(`A proposal can offer up to ${MAX_OPTIONS} options.`);
  if (!quote.groupId) {
    if (quote.status !== "DRAFT") throw new UserError("Revert this quote to draft to add options.");
    await prisma.quote.update({ where: { id: quote.id }, data: { groupId, optionName: quote.optionName ?? "Option 1", optionPosition: 0 } });
  }
  const created = await copyAsOption(quote, optionName, groupId, Math.max(count, 1));
  revalidateTrip(quote.tripId);
  return { quoteId: created.id };
}

const updateSchema = z.object({
  name: nameSchema.optional(),
  badge: z.string().nullable().optional(),
  overrides: z.unknown().optional(),
});

/** Rename, badge (Recommended / Best value) or change what differs in an option. */
export async function updateOptionAction(quoteId: string, input: z.infer<typeof updateSchema>) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const data = parseInput(updateSchema, input);
  const quote = await ownDraft(quoteId, agencyId);
  if (!quote.groupId) throw new UserError("This quote has no options.");
  if (quote.status !== "DRAFT" && data.overrides !== undefined) throw new UserError("Revert to draft to change what this option includes.");
  if (quote.status === "ACCEPTED") throw new UserError("This option was accepted and can't change.");
  const badge = data.badge === undefined ? undefined : isOptionBadge(data.badge) ? data.badge : null;
  await prisma.$transaction(async (tx) => {
    // One option per badge.
    if (badge) await tx.quote.updateMany({ where: { groupId: quote.groupId, tripId: quote.tripId, optionBadge: badge, id: { not: quote.id } }, data: { optionBadge: null } });
    await tx.quote.update({
      where: { id: quote.id },
      data: {
        ...(data.name !== undefined ? { optionName: data.name } : {}),
        ...(badge !== undefined ? { optionBadge: badge } : {}),
        ...(data.overrides !== undefined ? { optionOverrides: normalizeOverrides(data.overrides) as object } : {}),
      },
    });
  });
  revalidateTrip(quote.tripId);
  return { ok: true as const };
}

/** Move an option left or right in the comparison. */
export async function moveOptionAction(quoteId: string, direction: -1 | 1) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  const quote = await ownDraft(quoteId, agencyId);
  if (!quote.groupId) return { ok: true as const };
  const group = await prisma.quote.findMany({ where: { groupId: quote.groupId, tripId: quote.tripId }, orderBy: [{ optionPosition: "asc" }, { version: "asc" }], select: { id: true } });
  const i = group.findIndex((q) => q.id === quote.id);
  const j = i + (direction < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= group.length) return { ok: true as const };
  [group[i], group[j]] = [group[j], group[i]];
  await prisma.$transaction(group.map((q, pos) => prisma.quote.update({ where: { id: q.id }, data: { optionPosition: pos } })));
  revalidateTrip(quote.tripId);
  return { ok: true as const };
}

/** Delete an option (or, with keep, just take it out of the group). */
export async function removeOptionAction(quoteId: string, keep = false) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const quote = await ownDraft(quoteId, agencyId);
  if (!quote.groupId) throw new UserError("This quote has no options.");
  if (quote.status === "ACCEPTED") throw new UserError("Can't remove the accepted option — cancel its booking first.");
  await prisma.$transaction((tx) => removeFromGroup(tx, quote, keep ? "detach" : "delete"));
  revalidateTrip(quote.tripId);
  return { ok: true as const };
}

/**
 * Ideas for a higher option — no prices. Suggestions are labelled for the
 * agent to check supplier rates and availability before adding anything.
 */
export async function suggestUpgradesAction(quoteId: string): Promise<{ ideas: string[]; source: "ai" | "library" }> {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const rl = rateLimit(`upgrade-ideas:${agencyId}`, 10, 60_000);
  if (!rl.ok) throw new UserError(`Too many requests. Try again in ${rl.retryAfter}s.`);
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { trip: { select: { destination: true, days: true, travelers: true, itineraries: { where: { version: 1 }, select: { content: true }, take: 1 } } } },
  });
  if (!quote) throw new UserError("Quote not found");
  const itinerary = (quote.trip.itineraries[0]?.content ?? null) as ItineraryContent | null;
  const stays = staysOf(itinerary);
  const library = [
    ...stays.slice(0, 3).map((s) => `${s.city ? `${s.city}: ` : ""}a higher hotel category or a better room than ${s.hotel}${s.roomType ? ` (${s.roomType})` : ""}`),
    stays.some((s) => /\b(cp|bb|breakfast)\b/i.test(s.mealPlan ?? "")) ? "Half board (breakfast and dinner) instead of breakfast only" : "",
    "Private transfers instead of shared (SIC) transfers",
    "One signature experience, e.g. a private guided day or a special dinner",
    "Airport fast-track or meet-and-assist on arrival",
  ].filter(Boolean).slice(0, 5);
  // A free preview reaches here only for its free proposal: no AI beyond the itinerary it has.
  if (!genai || (await getEffectivePlan(agencyId)).locked) return { ideas: library, source: "library" };
  try {
    const prompt = `A travel agent in India is offering a ${quote.trip.days}-day trip to ${quote.trip.destination} for ${quote.trip.travelers} traveller(s).
Current stays: ${stays.map((s) => `${s.nights} night(s) ${s.city ?? ""} at ${s.hotel}${s.roomType ? `, ${s.roomType}` : ""}${s.mealPlan ? `, ${s.mealPlan}` : ""}`).join("; ") || "not set"}.
Suggest up to 5 upgrade ideas for a premium option. Each is one short line. No prices, no availability claims, no named restaurants or operators unless they are a well-known landmark. Return JSON: {"ideas": ["..."]}`;
    const res = await genai.models.generateContent({
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      contents: prompt,
      config: { temperature: 0.4, responseMimeType: "application/json" },
    });
    const parsed = JSON.parse(res.text ?? "{}") as { ideas?: unknown };
    const ideas = Array.isArray(parsed.ideas)
      ? parsed.ideas.filter((x): x is string => typeof x === "string").map((x) => x.replace(/[₹$€£]\s?[\d,]+|\b(?:INR|USD|AED|EUR)\s?[\d,]+/g, "").trim().slice(0, 160)).filter(Boolean).slice(0, 5)
      : [];
    return ideas.length ? { ideas, source: "ai" } : { ideas: library, source: "library" };
  } catch {
    return { ideas: library, source: "library" };
  }
}
