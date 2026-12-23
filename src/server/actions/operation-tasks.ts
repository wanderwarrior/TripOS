"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { logActivity } from "@/server/helpers/log-activity";

/** Resolve the agency of an operation task, scoped to the caller. */
async function ownTaskTripId(taskId: string, agencyId: string) {
  const t = await prisma.operationTask.findFirst({
    where: { id: taskId, trip: { agencyId } },
    select: { tripId: true },
  });
  return t?.tripId ?? null;
}

const TASK_TYPES = [
  "HOTEL_CONFIRMATION",
  "DRIVER_ASSIGNMENT",
  "PAYMENT_COLLECTION",
  "VOUCHER_SENT",
  "DOCUMENT_COLLECTION",
  "INTERNAL",
  "OTHER",
] as const;

const TASK_STATUSES = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "BLOCKED",
] as const;

const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

const createSchema = z.object({
  tripId: z.string(),
  bookingId: z.string().optional().nullable(),
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(2000).optional().nullable(),
  type: z.enum(TASK_TYPES).default("OTHER"),
  priority: z.enum(TASK_PRIORITIES).default("MEDIUM"),
  dueDate: z.string().optional().nullable(),
});

export type OperationTaskInput = z.input<typeof createSchema>;

function trimOrNull(s: string | null | undefined) {
  if (s === null || s === undefined) return null;
  const t = s.trim();
  return t.length === 0 ? null : t;
}
function toDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function createOperationTaskAction(input: OperationTaskInput) {
  const data = parseInput(createSchema, input);
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");

  const trip = await prisma.trip.findFirst({
    where: { id: data.tripId, agencyId, deletedAt: null },
    select: { id: true, contactId: true },
  });
  if (!trip) throw new UserError("Trip not found");

  const task = await prisma.operationTask.create({
    data: {
      tripId: data.tripId,
      bookingId: data.bookingId ?? null,
      title: data.title.trim(),
      description: trimOrNull(data.description),
      type: data.type,
      priority: data.priority,
      dueDate: toDate(data.dueDate),
    },
  });

  await logActivity({
    tripId: trip.id,
    contactId: trip.contactId,
    type: "OPS_TASK_CREATED",
    title: `Ops task: ${task.title}`,
    metadata: { taskId: task.id, type: task.type },
  });

  revalidatePath(`/trips/${trip.id}`);
  return { id: task.id };
}

const updateSchema = createSchema.partial().extend({
  status: z.enum(TASK_STATUSES).optional(),
});

export async function updateOperationTaskAction(
  taskId: string,
  patch: z.infer<typeof updateSchema>
) {
  const data = parseInput(updateSchema, patch);
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const tripId = await ownTaskTripId(taskId, agencyId);
  if (!tripId) throw new UserError("Task not found");
  const existing = { tripId };

  await prisma.operationTask.update({
    where: { id: taskId },
    data: {
      title: data.title?.trim(),
      description:
        data.description === undefined
          ? undefined
          : trimOrNull(data.description),
      type: data.type,
      priority: data.priority,
      status: data.status,
      dueDate:
        data.dueDate === undefined
          ? undefined
          : toDate(data.dueDate),
    },
  });

  revalidatePath(`/trips/${existing.tripId}`);
  return { ok: true as const };
}

export async function toggleOperationTaskAction(
  taskId: string,
  completed: boolean
) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const existing = await prisma.operationTask.findFirst({
    where: { id: taskId, trip: { agencyId } },
    include: {
      trip: { select: { id: true, contactId: true } },
    },
  });
  if (!existing) throw new UserError("Task not found");

  await prisma.operationTask.update({
    where: { id: taskId },
    data: {
      status: completed ? "COMPLETED" : "PENDING",
      completedAt: completed ? new Date() : null,
    },
  });

  if (completed) {
    await logActivity({
      tripId: existing.trip.id,
      contactId: existing.trip.contactId,
      type: "OPS_TASK_COMPLETED",
      title: `Completed: ${existing.title}`,
      metadata: { taskId: existing.id, type: existing.type },
    });
  }

  revalidatePath(`/trips/${existing.trip.id}`);
  return { ok: true as const };
}

export type DeletedOperationTaskSnapshot = {
  tripId: string;
  bookingId: string | null;
  title: string;
  description: string | null;
  type: OperationTaskInput["type"];
  priority: OperationTaskInput["priority"];
  dueDate: string | null;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
};

export async function deleteOperationTaskAction(taskId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  const existing = await prisma.operationTask.findFirst({
    where: { id: taskId, trip: { agencyId } },
  });
  if (!existing) throw new UserError("Task not found");
  await prisma.operationTask.delete({ where: { id: taskId } });
  revalidatePath(`/trips/${existing.tripId}`);

  const snapshot: DeletedOperationTaskSnapshot = {
    tripId: existing.tripId,
    bookingId: existing.bookingId,
    title: existing.title,
    description: existing.description,
    type: existing.type,
    priority: existing.priority,
    dueDate: existing.dueDate?.toISOString() ?? null,
    status: existing.status,
  };
  return { ok: true as const, snapshot };
}

export async function restoreOperationTaskAction(
  snapshot: DeletedOperationTaskSnapshot
) {
  const { agencyId } = await requireAgency();
  await assertCan("ops:update");
  // Only allow restoring into a trip the caller's agency owns.
  const trip = await prisma.trip.findFirst({
    where: { id: snapshot.tripId, agencyId },
    select: { id: true },
  });
  if (!trip) throw new UserError("Trip not found");
  // The snapshot comes from the browser: a booking must be on this same trip.
  if (snapshot.bookingId) {
    const booking = await prisma.booking.findFirst({ where: { id: snapshot.bookingId, tripId: snapshot.tripId }, select: { id: true } });
    if (!booking) throw new UserError("Booking not found");
  }

  const restored = await prisma.operationTask.create({
    data: {
      tripId: snapshot.tripId,
      bookingId: snapshot.bookingId,
      title: snapshot.title,
      description: snapshot.description,
      type: snapshot.type,
      priority: snapshot.priority,
      dueDate: snapshot.dueDate ? new Date(snapshot.dueDate) : null,
      status: snapshot.status,
    },
  });
  revalidatePath(`/trips/${snapshot.tripId}`);
  return { id: restored.id };
}
