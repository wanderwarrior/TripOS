"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";

const createSchema = z.object({
  // Required: a task without a contact belongs to no agency, so nobody could
  // ever see, complete or delete it.
  contactId: z.string().min(1),
  title: z.string().min(1).max(200),
  notes: z.string().max(2000).optional().nullable(),
  dueAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Pick a due date"),
});

/** Confirms a task belongs to the caller's agency (via its contact). */
async function requireOwnTask(taskId: string, agencyId: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, contact: { agencyId } },
    select: { id: true, contactId: true },
  });
  if (!task) throw new UserError("Task not found");
  return task;
}

/**
 * A contact's "next follow-up" is the earliest open task. Recomputed after
 * every task change, so completing or deleting the last follow-up clears the
 * reminder (it used to stay overdue on the board, the dashboard and the
 * "due" list after the work was done).
 */
async function syncNextFollowUp(contactId: string | null) {
  if (!contactId) return;
  const next = await prisma.task.findFirst({
    where: { contactId, completedAt: null },
    orderBy: { dueAt: "asc" },
    select: { dueAt: true },
  });
  await prisma.contact.update({
    where: { id: contactId },
    data: { nextFollowUpAt: next?.dueAt ?? null },
  });
}

export async function createTaskAction(input: z.infer<typeof createSchema>) {
  const data = parseInput(createSchema, input);
  const { agencyId } = await requireAgency();
  await assertCan("contact:update");
  // A task must hang off a contact in this agency.
  const contact = await prisma.contact.findFirst({
    where: { id: data.contactId, agencyId, deletedAt: null },
    select: { id: true },
  });
  if (!contact) throw new UserError("Contact not found");

  const task = await prisma.task.create({
    data: {
      contactId: contact.id,
      title: data.title.trim(),
      notes: data.notes ?? null,
      dueAt: new Date(data.dueAt),
    },
  });
  await syncNextFollowUp(task.contactId);
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
  revalidatePath("/follow-ups");
  revalidatePath("/contacts");
  return { id: task.id };
}

export async function completeTaskAction(taskId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("contact:update");
  await requireOwnTask(taskId, agencyId);
  const task = await prisma.task.update({
    where: { id: taskId },
    data: { completedAt: new Date() },
  });
  await syncNextFollowUp(task.contactId);
  revalidatePath("/contacts");
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
  revalidatePath("/follow-ups");
  revalidatePath("/");
  return { ok: true as const };
}

export async function uncompleteTaskAction(taskId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("contact:update");
  await requireOwnTask(taskId, agencyId);
  const task = await prisma.task.update({
    where: { id: taskId },
    data: { completedAt: null },
  });
  await syncNextFollowUp(task.contactId);
  revalidatePath("/contacts");
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
  revalidatePath("/follow-ups");
  revalidatePath("/");
  return { ok: true as const };
}

export async function snoozeTaskAction(taskId: string, dueAt: string) {
  if (Number.isNaN(Date.parse(dueAt))) throw new UserError("Pick a date to snooze to");
  const { agencyId } = await requireAgency();
  await assertCan("contact:update");
  await requireOwnTask(taskId, agencyId);
  const task = await prisma.task.update({
    where: { id: taskId },
    data: { dueAt: new Date(dueAt) },
  });
  await syncNextFollowUp(task.contactId);
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
  revalidatePath("/follow-ups");
  revalidatePath("/contacts");
  return { ok: true as const };
}

export async function deleteTaskAction(taskId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("contact:update");
  await requireOwnTask(taskId, agencyId);
  const task = await prisma.task.delete({ where: { id: taskId } });
  await syncNextFollowUp(task.contactId);
  revalidatePath("/contacts");
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
  revalidatePath("/follow-ups");
  return { ok: true as const };
}
