// Keeps a package-option group consistent when an option leaves it: the
// customer's share link moves to a remaining option, and a group of one
// becomes an ordinary single quote again.

import type { Prisma } from "@prisma/client";

export async function removeFromGroup(
  tx: Prisma.TransactionClient,
  quote: { id: string; groupId: string | null; tripId: string; shareToken: string | null },
  mode: "delete" | "detach",
) {
  const siblings = quote.groupId
    ? await tx.quote.findMany({
        where: { groupId: quote.groupId, tripId: quote.tripId, id: { not: quote.id } },
        orderBy: { optionPosition: "asc" },
        select: { id: true, shareToken: true },
      })
    : [];
  if (mode === "delete") await tx.quote.delete({ where: { id: quote.id } });
  else await tx.quote.update({ where: { id: quote.id }, data: { groupId: null, optionName: null, optionBadge: null, optionPosition: 0, ...(quote.shareToken && siblings.length ? { shareToken: null } : {}) } });

  if (!siblings.length) return;
  const heir = siblings[0];
  // The link the customer already has must keep working.
  if (quote.shareToken && !siblings.some((s) => s.shareToken)) {
    await tx.quote.update({ where: { id: heir.id }, data: { shareToken: quote.shareToken } });
  }
  if (siblings.length === 1) {
    await tx.quote.update({ where: { id: heir.id }, data: { groupId: null, optionName: null, optionBadge: null, optionPosition: 0 } });
  } else if (quote.groupId === quote.id) {
    // The group was keyed by the removed quote: re-key it to the heir.
    await tx.quote.updateMany({ where: { groupId: quote.groupId, tripId: quote.tripId }, data: { groupId: heir.id } });
  }
  for (const [i, s] of siblings.entries()) {
    if (siblings.length > 1) await tx.quote.update({ where: { id: s.id }, data: { optionPosition: i } });
  }
}
