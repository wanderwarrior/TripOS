// What a booking's customer owes (package + GST + TCS), loaded from the DB
// and worked out by lib/proposal-taxes bookingDue, so the payment webhook,
// the reports and the trip page agree on one balance.

import "server-only";
import type { Prisma } from "@prisma/client";
import { bookingDue, snapshotTcsPct, type AmountDue } from "@/lib/proposal-taxes";
import { proposalTaxContext } from "@/server/services/proposal-options";

/** The fields bookingDueOf needs; spread into a booking query's select. */
export const BOOKING_DUE_SELECT = {
  totalAmount: true,
  paidAmount: true,
  quote: { select: { items: { select: { category: true } } } },
  invoice: { select: { status: true, grandTotal: true, recipientSnapshot: true } },
  trip: {
    select: {
      destination: true,
      agency: {
        select: { settings: { select: { gstin: true, defaultTaxScheme: true, defaultTaxableBasis: true } } },
      },
    },
  },
} satisfies Prisma.BookingSelect;

type DueRow = Prisma.BookingGetPayload<{ select: typeof BOOKING_DUE_SELECT }>;

export function bookingDueOf(b: DueRow, paidAmount = b.paidAmount): AmountDue {
  return bookingDue(
    {
      totalAmount: b.totalAmount,
      paidAmount,
      categories: b.quote?.items.map((i) => i.category) ?? [],
      invoice: b.invoice
        ? { status: b.invoice.status, grandTotal: b.invoice.grandTotal, tcsPct: snapshotTcsPct(b.invoice.recipientSnapshot) }
        : null,
    },
    proposalTaxContext(b.trip.agency.settings, b.trip.destination),
  );
}

export async function loadBookingDue(
  db: Prisma.TransactionClient,
  bookingId: string,
  paidAmount?: number,
): Promise<AmountDue | null> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, select: BOOKING_DUE_SELECT });
  return b ? bookingDueOf(b, paidAmount) : null;
}
