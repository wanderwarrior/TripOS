import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  task: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  contact: { findFirst: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireAgency: async () => ({ agencyId: "agency-1" }),
  assertCan: async () => ({ id: "user-1", activeAgencyId: "agency-1" }),
}));

import { completeTaskAction, createTaskAction, deleteTaskAction, snoozeTaskAction } from "./tasks";

const due = (iso: string) => new Date(iso);

beforeEach(() => {
  vi.clearAllMocks();
  db.task.findFirst.mockImplementation(async (args: { where: { id?: string } }) =>
    args.where.id ? { id: args.where.id, contactId: "c1" } : null
  );
});

describe("follow-up tasks keep the contact's next follow-up in step", () => {
  it("completing the only open task clears the contact's follow-up date", async () => {
    db.task.update.mockResolvedValue({ id: "t1", contactId: "c1" });
    await completeTaskAction("t1");
    expect(db.contact.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { nextFollowUpAt: null } });
  });

  it("completing one task moves the follow-up to the earliest remaining open task", async () => {
    db.task.update.mockResolvedValue({ id: "t1", contactId: "c1" });
    db.task.findFirst.mockImplementation(async (args: { where: { id?: string } }) =>
      args.where.id ? { id: "t1", contactId: "c1" } : { dueAt: due("2027-01-05") }
    );
    await completeTaskAction("t1");
    const nextQuery = db.task.findFirst.mock.calls.find((c) => !c[0].where.id)?.[0];
    expect(nextQuery).toMatchObject({ where: { contactId: "c1", completedAt: null }, orderBy: { dueAt: "asc" } });
    expect(db.contact.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { nextFollowUpAt: due("2027-01-05") } });
  });

  it("deleting the last open task clears the follow-up date", async () => {
    db.task.delete.mockResolvedValue({ id: "t1", contactId: "c1" });
    await deleteTaskAction("t1");
    expect(db.contact.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { nextFollowUpAt: null } });
  });

  it("snoozing keeps the earliest open task, not just the snoozed one", async () => {
    db.task.update.mockResolvedValue({ id: "t1", contactId: "c1", dueAt: due("2027-02-01") });
    db.task.findFirst.mockImplementation(async (args: { where: { id?: string } }) =>
      args.where.id ? { id: "t1", contactId: "c1" } : { dueAt: due("2027-01-10") }
    );
    await snoozeTaskAction("t1", "2027-02-01");
    expect(db.contact.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { nextFollowUpAt: due("2027-01-10") } });
  });

  it("rejects a task without a contact or a due date", async () => {
    await expect(createTaskAction({ contactId: "", title: "Call", dueAt: "2027-01-01" } as never)).rejects.toThrow();
    await expect(createTaskAction({ contactId: "c1", title: "Call", dueAt: "" })).rejects.toThrow();
    await expect(snoozeTaskAction("t1", "")).rejects.toThrow();
    expect(db.task.create).not.toHaveBeenCalled();
  });

  it("a task for another agency's contact is refused", async () => {
    db.contact.findFirst.mockResolvedValue(null);
    await expect(createTaskAction({ contactId: "foreign", title: "Call", dueAt: "2027-01-01" })).rejects.toThrow("Contact not found");
    expect(db.contact.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "foreign", agencyId: "agency-1", deletedAt: null } }));
  });
});
