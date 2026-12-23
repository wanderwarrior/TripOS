"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { logActivity } from "@/server/helpers/log-activity";
import { autoCompleteOpsTasks } from "@/server/helpers/ops-checklist";
import {
  buildVoucherSnapshot,
  shareTokenFromBytes,
} from "@/server/services/vouchers";

export async function generateVoucherAction(assignmentId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const assignment = await prisma.vendorAssignment.findFirst({
    where: { id: assignmentId, trip: { agencyId } },
    include: {
      vendor: { select: { id: true, name: true } },
      trip: { select: { id: true, contactId: true } },
    },
  });
  if (!assignment) throw new UserError("Assignment not found");
  if (!assignment.vendor) {
    throw new UserError("Assign a vendor to this service before generating a voucher.");
  }
  const vendor = assignment.vendor;
  if (
    assignment.status !== "CONFIRMED" &&
    assignment.status !== "COMPLETED"
  ) {
    throw new UserError(
      "Confirm the vendor before generating a voucher."
    );
  }

  const snapshot = await buildVoucherSnapshot(assignmentId);
  const shareToken = shareTokenFromBytes();

  const voucher = await prisma.voucher.create({
    data: {
      assignmentId,
      voucherNumber: snapshot.voucherNumber,
      shareToken,
      title: `${snapshot.vendor.name} · ${snapshot.service.title}`,
      content: snapshot,
    },
  });

  await logActivity({
    tripId: assignment.trip.id,
    vendorId: vendor.id,
    contactId: assignment.trip.contactId,
    type: "VOUCHER_GENERATED",
    title: `Voucher ${snapshot.voucherNumber} · ${vendor.name}`,
    metadata: { voucherId: voucher.id, assignmentId },
  });

  revalidatePath(`/trips/${assignment.trip.id}`);
  return {
    id: voucher.id,
    voucherNumber: voucher.voucherNumber,
    shareToken,
    // Travellers see the agency's phone/email on the voucher; nudge when absent.
    missingContact: !snapshot.agency.phone && !snapshot.agency.email,
  };
}

const markSentSchema = z.object({
  voucherId: z.string(),
});

export async function markVoucherSentAction(
  input: z.infer<typeof markSentSchema>
) {
  const data = parseInput(markSentSchema, input);
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");

  const voucher = await prisma.voucher.findFirst({
    where: { id: data.voucherId, assignment: { trip: { agencyId } } },
    include: {
      assignment: {
        include: {
          vendor: { select: { id: true, name: true } },
          trip: { select: { id: true, contactId: true } },
        },
      },
    },
  });
  if (!voucher) throw new UserError("Voucher not found");

  await prisma.$transaction(async (tx) => {
    await tx.voucher.update({
      where: { id: data.voucherId },
      data: { sentAt: new Date() },
    });
    await tx.vendorAssignment.update({
      where: { id: voucher.assignmentId },
      data: { voucherSent: true },
    });
  });

  await logActivity({
    tripId: voucher.assignment.trip.id,
    vendorId: voucher.assignment.vendor?.id,
    contactId: voucher.assignment.trip.contactId,
    type: "VOUCHER_SENT",
    title: `Sent voucher ${voucher.voucherNumber} · ${voucher.assignment.vendor?.name ?? "Vendor"}`,
    metadata: { voucherId: voucher.id },
  });

  // If every confirmed assignment on the trip now has a sent voucher,
  // auto-complete the VOUCHER_SENT checklist item.
  const remaining = await prisma.vendorAssignment.count({
    where: {
      tripId: voucher.assignment.trip.id,
      status: { in: ["CONFIRMED", "COMPLETED"] },
      voucherSent: false,
    },
  });
  if (remaining === 0) {
    await autoCompleteOpsTasks(voucher.assignment.trip.id, "VOUCHER_SENT");
  }

  revalidatePath(`/trips/${voucher.assignment.trip.id}`);
  return { ok: true as const };
}

export async function regenerateVoucherAction(voucherId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const voucher = await prisma.voucher.findFirst({
    where: { id: voucherId, assignment: { trip: { agencyId } } },
    include: {
      assignment: {
        select: {
          id: true,
          tripId: true,
          vendorId: true,
          trip: { select: { contactId: true } },
        },
      },
    },
  });
  if (!voucher) throw new UserError("Voucher not found");

  // Refresh the details but keep the voucher's number: the supplier and the
  // traveller already have it, and the PDF file name uses the stored one.
  const snapshot = {
    ...(await buildVoucherSnapshot(voucher.assignmentId)),
    voucherNumber: voucher.voucherNumber,
  };

  await prisma.voucher.update({
    where: { id: voucherId },
    data: {
      content: snapshot,
      title: `${snapshot.vendor.name} · ${snapshot.service.title}`,
      generatedAt: new Date(),
    },
  });

  await logActivity({
    tripId: voucher.assignment.tripId,
    vendorId: voucher.assignment.vendorId,
    contactId: voucher.assignment.trip.contactId,
    type: "VOUCHER_GENERATED",
    title: `Voucher ${voucher.voucherNumber} regenerated`,
    metadata: { voucherId: voucher.id },
  });

  revalidatePath(`/trips/${voucher.assignment.tripId}`);
  return { ok: true as const };
}

export type DeletedVoucherSnapshot = {
  assignmentId: string;
  tripId: string;
  voucherNumber: string;
  shareToken: string;
  title: string;
  // We use Prisma's JSON shape directly; runtime is snapshotted server-side.
  content: unknown;
  generatedAt: string;
  sentAt: string | null;
  downloadCount: number;
};

export async function deleteVoucherAction(voucherId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const voucher = await prisma.voucher.findFirst({
    where: { id: voucherId, assignment: { trip: { agencyId } } },
    include: {
      assignment: { select: { tripId: true } },
    },
  });
  if (!voucher) throw new UserError("Voucher not found");

  await prisma.voucher.delete({ where: { id: voucherId } });

  // If the assignment has no remaining vouchers, clear voucherSent
  const remaining = await prisma.voucher.count({
    where: { assignmentId: voucher.assignmentId },
  });
  if (remaining === 0) {
    await prisma.vendorAssignment.update({
      where: { id: voucher.assignmentId },
      data: { voucherSent: false },
    });
  }

  revalidatePath(`/trips/${voucher.assignment.tripId}`);

  const snapshot: DeletedVoucherSnapshot = {
    assignmentId: voucher.assignmentId,
    tripId: voucher.assignment.tripId,
    voucherNumber: voucher.voucherNumber,
    shareToken: voucher.shareToken,
    title: voucher.title,
    content: voucher.content,
    generatedAt: voucher.generatedAt.toISOString(),
    sentAt: voucher.sentAt?.toISOString() ?? null,
    downloadCount: voucher.downloadCount,
  };
  return { ok: true as const, snapshot };
}

export async function restoreVoucherAction(snapshot: DeletedVoucherSnapshot) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  // The assignment being restored onto must belong to the caller's agency.
  const own = await prisma.vendorAssignment.findFirst({
    where: { id: snapshot.assignmentId, trip: { agencyId } },
    select: { id: true },
  });
  if (!own) throw new UserError("Assignment not found");

  // If the original token/number are still free (which they are, since we
  // hard-deleted), restore them so QR codes / share links keep working.
  const restored = await prisma.voucher.create({
    data: {
      assignmentId: snapshot.assignmentId,
      voucherNumber: snapshot.voucherNumber,
      // Keep the original link only if it looks like one we minted; the
      // snapshot comes from the browser, so never accept a guessable token.
      shareToken: /^[A-Za-z0-9_-]{32}$/.test(snapshot.shareToken ?? "") ? snapshot.shareToken : shareTokenFromBytes(),
      title: snapshot.title,
      content: snapshot.content as never,
      generatedAt: new Date(snapshot.generatedAt),
      sentAt: snapshot.sentAt ? new Date(snapshot.sentAt) : null,
      downloadCount: snapshot.downloadCount,
    },
  });
  if (snapshot.sentAt) {
    await prisma.vendorAssignment.update({
      where: { id: snapshot.assignmentId },
      data: { voucherSent: true },
    });
  }
  revalidatePath(`/trips/${snapshot.tripId}`);
  return { id: restored.id };
}
