"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCan, requireAgency } from "@/lib/session";
import { logActivity } from "@/server/helpers/log-activity";
import { formatINR } from "@/lib/utils";

const PAYMENT_TYPES = ["ADVANCE", "PARTIAL", "FINAL"] as const;

const recordSchema = z.object({
  bookingId: z.string(),
  type: z.enum(PAYMENT_TYPES),
  amount: z.coerce.number<number>().min(1),
  method: z.string().max(40).optional().nullable(),
  reference: z.string().max(120).optional().nullable(),
  paidAt: z.string().optional().nullable(),
});

export async function recordPaymentAction(
  input: z.infer<typeof recordSchema>
) {
  const data = recordSchema.parse(input);
  const { agencyId } = await requireAgency();
  await assertCan("payment:create");

  const reference = data.reference?.trim() || null;
  const method = data.method?.trim() || null;
  const { booking, payment, paidAmount, duplicate } = await prisma.$transaction(async tx => {
    // Serialize manual receipts per booking before inspecting the ledger.
    await tx.$queryRaw`SELECT b."id" FROM "Booking" b JOIN "Trip" t ON t."id" = b."tripId"
      WHERE b."id" = ${data.bookingId} AND t."agencyId" = ${agencyId} FOR UPDATE OF b`;
    const booking = await tx.booking.findFirst({
      where: { id: data.bookingId, trip: { agencyId } },
      include: { trip: { select: { id: true, contactId: true } } },
    });
    if (!booking) throw new Error("Booking not found");
    if (booking.status === "CANCELLED") {
      throw new Error("Can't record payment on a cancelled booking");
    }
    if (reference) {
      const prior = await tx.payment.findFirst({ where: { bookingId: booking.id, reference } });
      if (prior) {
        if (prior.amount !== data.amount || prior.method !== method || prior.type !== data.type) {
          throw new Error("This reference already exists with different payment details.");
        }
        return { booking, payment: prior, paidAmount: booking.paidAmount, duplicate: true };
      }
    }
    const payment = await tx.payment.create({
      data: {
        bookingId: booking.id, type: data.type, amount: data.amount, method, reference,
        paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
      },
    });
    const agg = await tx.payment.aggregate({
      where: { bookingId: booking.id },
      _sum: { amount: true },
    });
    const paidAmount = agg._sum.amount ?? 0;
    await tx.booking.update({
      where: { id: booking.id },
      data: { paidAmount, status: booking.status === "PENDING" ? "CONFIRMED" : booking.status },
    });
    return { booking, payment, paidAmount, duplicate: false };
  });

  if (!duplicate && booking.trip.contactId) {
    await logActivity({
      contactId: booking.trip.contactId,
      type: "PAYMENT_RECORDED",
      title: `${data.type === "ADVANCE" ? "Advance" : data.type === "FINAL" ? "Final" : "Partial"} payment — ${formatINR(data.amount)}`,
      body: data.method
        ? `via ${data.method}${data.reference ? ` · ${data.reference}` : ""}`
        : null,
      metadata: { paymentId: payment.id, bookingId: data.bookingId },
    });
  }

  revalidatePath(`/trips/${booking.tripId}`);
  revalidatePath("/bookings");
  return { paymentId: payment.id, paidAmount, duplicate };
}

export async function deletePaymentAction(paymentId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("payment:delete");
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, booking: { trip: { agencyId } } },
    include: { booking: { include: { trip: { select: { id: true } } } } },
  });
  if (!payment) throw new Error("Payment not found");

  await prisma.payment.delete({ where: { id: paymentId } });

  const agg = await prisma.payment.aggregate({
    where: { bookingId: payment.bookingId },
    _sum: { amount: true },
  });
  const paidAmount = agg._sum.amount ?? 0;

  await prisma.booking.update({
    where: { id: payment.bookingId },
    data: { paidAmount },
  });

  revalidatePath(`/trips/${payment.booking.trip.id}`);
  revalidatePath("/bookings");
  return { ok: true as const };
}
