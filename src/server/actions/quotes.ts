"use server";

import { trackMilestone } from "@/server/services/growth";
import { optionLabel } from "@/lib/package-options";
import { requireDelivery } from "@/server/services/subscription";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCan, requireAgency } from "@/lib/session";
import { computePricing, itemCostFromSource, type PricingItem } from "@/types";
import { buildAcceptedSnapshot } from "@/server/helpers/accept-snapshot";
import { removeFromGroup } from "@/server/helpers/option-group";
import { logActivity } from "@/server/helpers/log-activity";
import { recomputeContactStatus } from "@/server/helpers/contact-status";
import { seedVendorAssignmentsFromQuote } from "@/server/helpers/seed-vendor-assignments";
import { notifyQuoteAccepted } from "@/server/services/acceptance-notify";

const itemSchema = z.object({
  id: z.string(),
  category: z.enum(["Hotel", "Transport", "Activities", "Flights", "Package", "Other"]),
  label: z.string().max(200),
  cost: z.coerce.number<number>().min(0).max(1e9),
  // Item-wise markup; null = the quote's markupPct.
  markupPct: z.coerce.number<number>().min(0).max(500).nullable().optional(),
  // How the cost was worked out when the supplier priced it another way.
  currency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  fxRate: z.coerce.number<number>().positive().max(100000).nullable().optional(),
  sourceAmount: z.coerce.number<number>().min(0).max(1e9).nullable().optional(),
  units: z.coerce.number<number>().min(0).max(1000).nullable().optional(),
  basis: z
    .string()
    .max(20)
    .nullable()
    .optional()
    .transform((v) => (v && ["TOTAL", "PER_PERSON", "PER_ROOM", "PER_NIGHT", "PER_VEHICLE"].includes(v) ? v : null)),
});

/** Server-side cost: when an item carries its source price, the INR cost is recomputed from it. */
function costedItem(it: z.infer<typeof itemSchema>): PricingItem {
  const hasSource = it.sourceAmount !== null && it.sourceAmount !== undefined;
  const cost = hasSource
    ? itemCostFromSource({ sourceAmount: it.sourceAmount!, units: it.units ?? 1, currency: it.currency ?? "INR", fxRate: it.fxRate ?? null })
    : it.cost;
  if (hasSource && it.currency && it.currency !== "INR" && !it.fxRate) {
    throw new Error(`Add the exchange rate for "${it.label || it.category}" (${it.currency} → INR).`);
  }
  return { ...it, cost: Math.round(cost * 100) / 100 };
}

const saveSchema = z.object({
  tripId: z.string(),
  quoteId: z.string().nullable(),
  items: z.array(itemSchema),
  markupPct: z.coerce.number<number>().min(0).max(500),
  discountPct: z.coerce.number<number>().min(0).max(100).default(0),
  markupFixed: z.coerce.number<number>().min(0).max(1e8).default(0),
  roundTo: z.coerce.number<number>().refine((n) => [0, 10, 50, 100, 500, 1000].includes(n)).default(0),
  // Operator-only notes — never reaches the customer.
  internalNotes: z.string().max(2000).optional().nullable(),
});

export type SaveQuoteInput = z.input<typeof saveSchema>;

export async function saveQuoteAction(input: SaveQuoteInput) {
  const data = saveSchema.parse(input);
  const { agencyId } = await requireAgency();
  await requireDelivery(agencyId, { tripId: data.tripId });
  await assertCan(data.quoteId ? "quote:update" : "quote:create");

  // Tenancy fence: the trip must belong to the caller's agency.
  const ownTrip = await prisma.trip.findFirst({
    where: { id: data.tripId, agencyId },
    select: { id: true },
  });
  if (!ownTrip) throw new Error("Trip not found");

  const items = data.items.map(costedItem);
  const summary = computePricing({
    items,
    markupPct: data.markupPct,
    discountPct: data.discountPct,
    markupFixed: data.markupFixed,
    roundTo: data.roundTo,
  });

  let quoteId = data.quoteId;

  if (quoteId) {
    // Scope to the trip we just authorized — a quote id from another trip
    // (or agency) won't resolve.
    const quote = await prisma.quote.findFirst({
      where: { id: quoteId, tripId: data.tripId },
    });
    if (!quote) throw new Error("Quote not found");
    if (quote.status !== "DRAFT") {
      throw new Error("Only draft quotes can be edited");
    }
  } else {
    // First quote on this trip — create v1.
    const latest = await prisma.quote.findFirst({
      where: { tripId: data.tripId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;
    const created = await prisma.quote.create({
      data: {
        tripId: data.tripId,
        version: nextVersion,
        status: "DRAFT",
        markupPct: data.markupPct,
        discountPct: data.discountPct,
        markupFixed: data.markupFixed,
        roundTo: data.roundTo,
        totalCost: summary.totalCost,
        sellingPrice: summary.sellingPrice,
        profit: summary.profit,
        internalNotes: data.internalNotes?.trim() || null,
      },
    });
    quoteId = created.id;
  }

  await prisma.$transaction([
    prisma.quoteItem.deleteMany({ where: { quoteId } }),
    prisma.quoteItem.createMany({
      data: items.map((it, idx) => ({
        quoteId: quoteId!,
        category: it.category,
        label: it.label,
        cost: it.cost,
        position: idx,
        markupPct: it.markupPct ?? null,
        currency: it.currency ?? null,
        fxRate: it.fxRate ?? null,
        sourceAmount: it.sourceAmount ?? null,
        units: it.units ?? null,
        basis: it.basis ?? null,
      })),
    }),
    prisma.quote.update({
      where: { id: quoteId },
      data: {
        markupPct: data.markupPct,
        discountPct: data.discountPct,
        markupFixed: data.markupFixed,
        roundTo: data.roundTo,
        totalCost: summary.totalCost,
        sellingPrice: summary.sellingPrice,
        profit: summary.profit,
        internalNotes: data.internalNotes?.trim() || null,
      },
    }),
  ]);

  revalidatePath(`/trips/${data.tripId}`);
  revalidatePath(`/trips/${data.tripId}/preview`);
  return { quoteId, summary };
}

export async function duplicateQuoteAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:create");
  await requireDelivery(agencyId, { quoteId });
  const source = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!source) throw new Error("Quote not found");

  const latest = await prisma.quote.findFirst({
    where: { tripId: source.tripId },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const nextVersion = (latest?.version ?? 0) + 1;

  const next = await prisma.quote.create({
    data: {
      tripId: source.tripId,
      version: nextVersion,
      status: "DRAFT",
      markupPct: source.markupPct,
      discountPct: source.discountPct,
      markupFixed: source.markupFixed,
      roundTo: source.roundTo,
      totalCost: source.totalCost,
      sellingPrice: source.sellingPrice,
      profit: source.profit,
      sourceImportId: source.sourceImportId,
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

  revalidatePath(`/trips/${source.tripId}`);
  return { quoteId: next.id, version: nextVersion };
}

export async function deleteQuoteAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
  });
  if (!quote) throw new Error("Quote not found");
  if (quote.status === "ACCEPTED") {
    throw new Error("Can't delete an accepted quote — cancel its booking first");
  }
  if (quote.groupId) {
    // A package option: keep the group (and the customer's link) intact.
    await prisma.$transaction((tx) => removeFromGroup(tx, quote, "delete"));
  } else {
    await prisma.quote.delete({ where: { id: quoteId } });
  }
  revalidatePath(`/trips/${quote.tripId}`);
  return { ok: true as const };
}

export async function markQuoteSentAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { trip: { select: { id: true, contactId: true, status: true } } },
  });
  if (!quote) throw new Error("Quote not found");
  if (quote.status !== "DRAFT") {
    throw new Error(`Quote is ${quote.status}, only drafts can be marked sent`);
  }

  await prisma.$transaction([
    // Package options go out together: every draft option in the group.
    prisma.quote.updateMany({
      where: quote.groupId
        ? { groupId: quote.groupId, tripId: quote.tripId, status: "DRAFT" }
        : { id: quoteId },
      data: { status: "SENT" },
    }),
    prisma.trip.update({
      where: { id: quote.tripId },
      data: {
        status: quote.trip.status === "PLANNING" ? "QUOTED" : quote.trip.status,
      },
    }),
  ]);

  if (quote.trip.contactId) {
    // Forward-only — won't drag a contact back if they're already WON
    // on another trip.
    await recomputeContactStatus(quote.trip.contactId);
    await logActivity({
      contactId: quote.trip.contactId,
      type: "QUOTE_SENT",
      title: quote.groupId ? `Proposal options marked sent` : `Quote v${quote.version} marked sent`,
      metadata: { quoteId, tripId: quote.tripId, version: quote.version },
    });
  }

  revalidatePath(`/trips/${quote.tripId}`);
  revalidatePath(`/trips/${quote.tripId}/preview`);
  if (quote.trip.contactId) revalidatePath(`/contacts/${quote.trip.contactId}`);
  return { ok: true as const };
}

export async function rejectQuoteAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { trip: { select: { id: true, contactId: true } } },
  });
  if (!quote) throw new Error("Quote not found");

  await prisma.quote.update({
    where: { id: quoteId },
    data: { status: "REJECTED" },
  });

  if (quote.trip.contactId) {
    await logActivity({
      contactId: quote.trip.contactId,
      type: "STATUS_CHANGED",
      title: `Quote v${quote.version} rejected`,
      metadata: { quoteId, version: quote.version },
    });
  }

  revalidatePath(`/trips/${quote.tripId}`);
  return { ok: true as const };
}

export async function acceptQuoteAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:accept");
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: { trip: { select: { id: true, contactId: true } } },
  });
  if (!quote) throw new Error("Quote not found");
  if (quote.status === "ACCEPTED") {
    return { ok: true as const, alreadyAccepted: true };
  }

  const existingBooking = await prisma.booking.findFirst({
    where: { tripId: quote.tripId, status: { not: "CANCELLED" } },
  });
  if (existingBooking) {
    throw new Error(
      "This trip already has an active booking. Cancel it before accepting another quote."
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.quote.update({
      where: { id: quoteId },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        acceptedSnapshot: (await buildAcceptedSnapshot(tx, quoteId)) as object,
      },
    });
    const booking = await tx.booking.create({
      data: {
        tripId: quote.tripId,
        quoteId,
        status: "PENDING",
        totalAmount: quote.sellingPrice,
      },
    });
    await tx.trip.update({
      where: { id: quote.tripId },
      data: { status: "BOOKED" },
    });
    // Turn the quoted line items into draft vendor assignments.
    await seedVendorAssignmentsFromQuote(tx, {
      tripId: quote.tripId,
      quoteId,
      bookingId: booking.id,
    });
  });

  if (quote.trip.contactId) {
    await recomputeContactStatus(quote.trip.contactId);
    await logActivity({
      contactId: quote.trip.contactId,
      type: "QUOTE_ACCEPTED",
      title: quote.optionName ? `${optionLabel(quote.optionName)} accepted (quote v${quote.version})` : `Quote v${quote.version} accepted`,
      metadata: { quoteId, version: quote.version },
    });
    await logActivity({
      contactId: quote.trip.contactId,
      type: "BOOKING_CREATED",
      title: "Booking created",
      metadata: { quoteId, tripId: quote.tripId },
    });
  }

  revalidatePath(`/trips/${quote.tripId}`);
  revalidatePath(`/trips/${quote.tripId}/preview`);
  if (quote.trip.contactId) revalidatePath(`/contacts/${quote.trip.contactId}`);
  return { ok: true as const };
}

export async function revertQuoteToDraftAction(quoteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("quote:update");
  await requireDelivery(agencyId, { quoteId });
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    include: {
      trip: { select: { id: true, contactId: true } },
      booking: {
        include: {
          payments: { take: 1 },
          invoice: { select: { id: true, status: true, invoiceNumber: true } },
        },
      },
    },
  });
  if (!quote) throw new Error("Quote not found");
  if (quote.status === "DRAFT") return { ok: true as const };

  const previousStatus = quote.status;

  // Reverting an ACCEPTED quote tears down the auto-created booking
  // and walks the trip/contact status back. Block if any payments exist —
  // the agent should clear those first so we don't silently lose money trail.
  if (quote.status === "ACCEPTED") {
    if (quote.booking && quote.booking.payments.length > 0) {
      throw new Error(
        "Can't revert — this booking has recorded payments. Delete the payments first."
      );
    }
    // Only a LIVE (issued) tax invoice blocks the revert — it's a legal
    // document with a number that mustn't vanish silently. A draft or an
    // already-cancelled invoice is safe to remove, which we must do anyway:
    // the booking's FK is onDelete: Restrict, so the invoice has to go before
    // the booking can be deleted. (InvoiceItems cascade from the invoice;
    // activities referencing it cascade / null out.)
    const invoice = quote.booking?.invoice ?? null;
    if (invoice && invoice.status === "ISSUED") {
      throw new Error(
        `Can't revert — tax invoice ${
          invoice.invoiceNumber ?? ""
        }`.trim() +
          " is issued for this booking. Cancel the invoice first, then revert."
      );
    }
    await prisma.$transaction(async (tx) => {
      if (quote.booking) {
        // Draft or cancelled invoice → delete it first so the booking FK
        // (Invoice_bookingId_fkey, Restrict) no longer blocks the delete.
        if (invoice) {
          await tx.invoice.delete({ where: { id: invoice.id } });
        }
        await tx.booking.delete({ where: { id: quote.booking.id } });
      }
      await tx.quote.update({
        where: { id: quoteId },
        data: { status: "DRAFT" },
      });
      // Trip drops back to QUOTED only if no other accepted quote exists.
      const stillAccepted = await tx.quote.findFirst({
        where: {
          tripId: quote.tripId,
          status: "ACCEPTED",
          id: { not: quoteId },
        },
      });
      if (!stillAccepted) {
        await tx.trip.update({
          where: { id: quote.tripId },
          data: { status: "QUOTED" },
        });
      }
    });

    if (quote.trip.contactId) {
      // Walk Contact status back to QUOTED only if it's currently WON.
      // Don't touch LOST or earlier states.
      const contact = await prisma.contact.findUnique({
        where: { id: quote.trip.contactId },
        select: { status: true },
      });
      if (contact?.status === "WON") {
        await prisma.contact.update({
          where: { id: quote.trip.contactId },
          data: { status: "QUOTED" },
        });
      }
    }
  } else {
    // SENT or REJECTED → DRAFT is a simple status change.
    await prisma.quote.update({
      where: { id: quoteId },
      data: { status: "DRAFT" },
    });
  }

  if (quote.trip.contactId) {
    await logActivity({
      contactId: quote.trip.contactId,
      type: "STATUS_CHANGED",
      title: `Quote v${quote.version} reverted to draft`,
      metadata: { quoteId, from: previousStatus, to: "DRAFT" },
    });
  }

  revalidatePath(`/trips/${quote.tripId}`);
  revalidatePath(`/trips/${quote.tripId}/preview`);
  revalidatePath("/bookings");
  if (quote.trip.contactId) revalidatePath(`/contacts/${quote.trip.contactId}`);
  return { ok: true as const };
}

/**
 * Public-facing accept — called from the customer's view of /share/[token].
 * Only requires the unguessable shareToken, so a malicious caller would need
 * to know the token; same security model as the share link itself.
 *
 * Idempotent: re-accepting an already-accepted quote returns ok rather than
 * erroring (customers double-tap mobile buttons constantly).
 */
export async function acceptQuoteByTokenAction(token: string, optionId?: string | null) {
  if (!token || token.length < 8) {
    return { ok: false as const, error: "Invalid link" };
  }

  const linked = await prisma.quote.findUnique({
    where: { shareToken: token },
    select: { id: true, groupId: true, tripId: true },
  });
  if (!linked) return { ok: false as const, error: "Quote not found" };

  // A link to package options: the customer picks one. The chosen option
  // must be in the same group on the same trip as the shared quote.
  let targetId = linked.id;
  if (optionId && optionId !== linked.id) {
    if (!linked.groupId) return { ok: false as const, error: "Option not found" };
    const option = await prisma.quote.findFirst({
      where: { id: optionId, groupId: linked.groupId, tripId: linked.tripId },
      select: { id: true },
    });
    if (!option) return { ok: false as const, error: "Option not found" };
    targetId = option.id;
  }
  if (linked.groupId) {
    const taken = await prisma.quote.findFirst({
      where: { groupId: linked.groupId, tripId: linked.tripId, status: "ACCEPTED" },
      select: { id: true },
    });
    if (taken) {
      return taken.id === targetId
        ? { ok: true as const, alreadyAccepted: true as const }
        : { ok: false as const, error: "Another option was already chosen — please get in touch to change it." };
    }
  }

  const quote = await prisma.quote.findUniqueOrThrow({
    where: { id: targetId },
    include: { trip: { select: { id: true, contactId: true, destination: true, agencyId: true } } },
  });

  if (quote.status === "ACCEPTED") {
    return { ok: true as const, alreadyAccepted: true as const };
  }
  if (quote.status === "REJECTED" || quote.status === "EXPIRED") {
    return {
      ok: false as const,
      error: "This quote is no longer available — please get in touch.",
    };
  }

  const existingBooking = await prisma.booking.findFirst({
    where: { tripId: quote.tripId, status: { not: "CANCELLED" } },
  });
  if (existingBooking) {
    return {
      ok: false as const,
      error: "This trip already has an active booking — please get in touch.",
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.quote.update({
      where: { id: quote.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        acceptedSnapshot: (await buildAcceptedSnapshot(tx, quote.id)) as object,
      },
    });
    const booking = await tx.booking.create({
      data: {
        tripId: quote.tripId,
        quoteId: quote.id,
        status: "PENDING",
        totalAmount: quote.sellingPrice,
      },
    });
    await tx.trip.update({
      where: { id: quote.tripId },
      data: { status: "BOOKED" },
    });
    await seedVendorAssignmentsFromQuote(tx, {
      tripId: quote.tripId,
      quoteId: quote.id,
      bookingId: booking.id,
    });
  });

  if (quote.trip.contactId) await recomputeContactStatus(quote.trip.contactId);
  // Logged on the trip as well as the contact, so the agent's bell and
  // dashboard show the acceptance even for a trip with no linked contact
  // (the default for a first trip).
  await logActivity({
    contactId: quote.trip.contactId,
    tripId: quote.tripId,
    type: "QUOTE_ACCEPTED",
    title: quote.optionName
      ? `Customer chose: ${optionLabel(quote.optionName)} (${quote.trip.destination}, quote v${quote.version}, via share link)`
      : `Customer accepted the ${quote.trip.destination} proposal (quote v${quote.version}, via share link)`,
    metadata: { quoteId: quote.id, version: quote.version, source: "public_share", option: quote.optionName },
  });
  await logActivity({
    contactId: quote.trip.contactId,
    tripId: quote.tripId,
    type: "BOOKING_CREATED",
    title: "Booking created from public accept",
    metadata: { quoteId: quote.id, tripId: quote.tripId },
  });
  // Email the agency's owners: the agent is usually on WhatsApp, not in the app.
  await notifyQuoteAccepted({
    agencyId: quote.trip.agencyId,
    tripId: quote.tripId,
    destination: quote.trip.destination,
    optionName: quote.optionName ? optionLabel(quote.optionName) : null,
  }).catch((e) => console.warn("[accept] owner email failed", e instanceof Error ? e.message : e));

  revalidatePath(`/share/${token}`);
  revalidatePath(`/trips/${quote.tripId}`);
  if (quote.trip.contactId) revalidatePath(`/contacts/${quote.trip.contactId}`);
  return { ok: true as const };
}

export async function generateShareTokenAction(quoteId: string) {
  const { agencyId, user } = await requireAgency();
  await assertCan("quote:share");
  await requireDelivery(agencyId, { quoteId });
  const quote = await prisma.quote.findFirst({
    where: { id: quoteId, trip: { agencyId } },
    select: { id: true, shareToken: true, tripId: true, groupId: true },
  });
  if (!quote) throw new Error("Quote not found");
  // Activation milestone: the agency's first proposal link (no trip details sent).
  await trackMilestone("proposal_shared", agencyId, user.id);
  if (quote.shareToken) return { token: quote.shareToken };
  // Package options share one link: reuse the group's if it has one.
  if (quote.groupId) {
    const shared = await prisma.quote.findFirst({
      where: { groupId: quote.groupId, tripId: quote.tripId, shareToken: { not: null } },
      select: { shareToken: true },
    });
    if (shared?.shareToken) return { token: shared.shareToken };
  }

  // Retry on the (very unlikely) collision against the @unique constraint.
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = randomBytes(18).toString("base64url");
    try {
      await prisma.quote.update({
        where: { id: quoteId },
        data: { shareToken: token },
      });
      revalidatePath(`/trips/${quote.tripId}`);
      return { token };
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
  throw new Error("Could not generate share token");
}
