import "server-only";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/helpers/log-activity";
import { formatINR } from "@/lib/utils";
import { paymentTypeFor } from "@/lib/proposal-taxes";
import { loadBookingDue } from "@/server/services/booking-due";

/**
 * Record a paid Razorpay payment link: create the matching Payment row,
 * recompute the booking balance, advance status, and flip the link to PAID.
 * Idempotent — a duplicate webhook delivery for an already-paid link is a
 * no-op. Returns a short status string for webhook logging.
 */
export async function recordPaymentLinkPaid(args: {
  providerLinkId: string;
  providerPaymentId: string | null;
}): Promise<"recorded" | "duplicate" | "unknown_link"> {
  const link = await prisma.paymentLink.findUnique({
    where: { providerLinkId: args.providerLinkId },
    include: {
      booking: {
        include: { trip: { select: { id: true, contactId: true } } },
      },
    },
  });
  if (!link) return "unknown_link";
  if (link.status === "PAID") return "duplicate";

  const booking = link.booking;

  const recorded = await prisma.$transaction(async (tx) => {
    // Serialize with manual receipts and read the current booking status under lock.
    await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${booking.id} FOR UPDATE`;
    // A second callback may already have read CREATED. Only one can claim
    // the link. The claim rolls back with the receipt if any write fails.
    const claim = await tx.paymentLink.updateMany({
      where: { id: link.id, status: { not: "PAID" }, paymentId: null },
      data: { status: "PAID" },
    });
    if (!claim.count) return false;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true, totalAmount: true },
    });

    // Sum existing payments to classify this one and recompute the balance.
    const agg = await tx.payment.aggregate({
      where: { bookingId: booking.id },
      _sum: { amount: true },
    });
    const priorPaid = agg._sum.amount ?? 0;
    const newPaid = priorPaid + link.amount;

    // FINAL only once what the client owes with GST and TCS is covered, not
    // the pre-tax package price.
    const due = await loadBookingDue(tx, booking.id, priorPaid);
    const type = paymentTypeFor(priorPaid, link.amount, due?.payable ?? current.totalAmount);

    const payment = await tx.payment.create({
      data: {
        bookingId: booking.id,
        type,
        amount: link.amount,
        method: "Razorpay",
        reference: args.providerPaymentId ?? link.providerLinkId,
        paidAt: new Date(),
      },
    });

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        paidAmount: newPaid,
        status: current.status === "PENDING" ? "CONFIRMED" : current.status,
      },
    });

    await tx.paymentLink.update({
      where: { id: link.id },
      data: {
        status: "PAID",
        paidAt: new Date(),
        providerPaymentId: args.providerPaymentId,
        paymentId: payment.id,
      },
    });
    return true;
  });
  if (!recorded) return "duplicate";

  if (booking.trip.contactId) {
    await logActivity({
      contactId: booking.trip.contactId,
      type: "PAYMENT_RECORDED",
      title: `Online payment received — ${formatINR(link.amount)}`,
      body: "Paid via Razorpay payment link",
      metadata: {
        bookingId: booking.id,
        paymentLinkId: link.id,
        providerPaymentId: args.providerPaymentId,
      },
    });
  }

  revalidatePath(`/trips/${booking.trip.id}`);
  revalidatePath("/bookings");
  return "recorded";
}

/** Mark a link CANCELLED/EXPIRED from a provider event (best-effort). */
export async function markPaymentLinkStatus(
  providerLinkId: string,
  status: "CANCELLED" | "EXPIRED"
): Promise<void> {
  await prisma.paymentLink.updateMany({
    where: { providerLinkId, status: { not: "PAID" }, paymentId: null },
    data: { status },
  });
}
