import type { Prisma } from "@prisma/client";

export function dueContacts(agencyId: string, now = new Date()): Prisma.ContactWhereInput {
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  return {
    agencyId, deletedAt: null,
    status: { notIn: ["WON", "LOST"] },
    nextFollowUpAt: { lt: tomorrow },
  };
}
