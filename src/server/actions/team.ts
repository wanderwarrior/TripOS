"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { MembershipRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseInput } from "@/lib/action-error";
import { sendEmail, teamInviteEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { assertCan, requireAgency, type SessionUser } from "@/lib/session";
import { assertSeatAvailable } from "@/server/services/subscription";

const ROLES = ["OWNER", "STAFF", "VIEWER"] as const;

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(ROLES).default("STAFF"),
});

function publicBase(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

const INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
// Invite emails per agency per hour; past this the link is still shown to copy.
const INVITE_EMAILS_PER_HOUR = 20;

/** Email the invite link. Returns false (never throws) if it wasn't sent. */
async function emailInvite(
  user: SessionUser,
  invite: { email: string; role: MembershipRole; token: string }
): Promise<boolean> {
  if (!rateLimit(`invite-email:${user.activeAgencyId}`, INVITE_EMAILS_PER_HOUR, 60 * 60_000).ok) {
    return false;
  }
  const mail = teamInviteEmail({
    agencyName: user.activeAgencyName,
    inviterName: user.name,
    role: invite.role,
    url: `${publicBase()}/accept-invite/${invite.token}`,
  });
  const res = await sendEmail({ to: invite.email, ...mail }).catch(() => ({ ok: false }));
  return res.ok;
}

/**
 * Send a team invite. The recipient email is the unique key per agency —
 * re-inviting the same address refreshes the token + expiry instead of
 * creating duplicates. The link is emailed and also returned, so the owner
 * can share it another way if the email doesn't arrive.
 */
export async function inviteTeamMemberAction(input: z.input<typeof inviteSchema>) {
  const data = parseInput(inviteSchema, input);
  const { agencyId, user } = await requireAgency();
  await assertCan("team:invite");

  const email = data.email.trim().toLowerCase();
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  // Reject re-invites for emails already on the team.
  const existingMember = await prisma.user.findUnique({
    where: { email },
    include: { memberships: { where: { agencyId }, select: { id: true } } },
  });
  if (existingMember?.memberships.length) {
    return { ok: false as const, error: "That email is already on your team." };
  }

  // Enforce the plan's seat allowance (counts members + pending invites).
  try {
    await assertSeatAvailable(agencyId);
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Seat limit reached.",
    };
  }

  const invite = await prisma.invite.upsert({
    where: { agencyId_email: { agencyId, email } },
    create: {
      agencyId,
      email,
      role: data.role,
      token,
      invitedById: user.id,
      expiresAt,
    },
    update: {
      role: data.role,
      token,
      status: "PENDING",
      expiresAt,
      acceptedAt: null,
      invitedById: user.id,
    },
  });

  const url = `${publicBase()}/accept-invite/${invite.token}`;
  const emailed = await emailInvite(user, invite);

  revalidatePath("/settings/team");
  return { ok: true as const, inviteUrl: url, emailed };
}

/** Email a pending invite again and give it a fresh 14 days. Same link. */
export async function resendInviteAction(inviteId: string) {
  const { agencyId, user } = await requireAgency();
  await assertCan("team:invite");
  const invite = await prisma.invite.findFirst({
    where: { id: inviteId, agencyId, status: "PENDING" },
    select: { id: true, email: true, role: true, token: true },
  });
  if (!invite) return { ok: false as const, error: "That invite is no longer pending." };

  await prisma.invite.update({
    where: { id: invite.id },
    data: { expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
  });
  const emailed = await emailInvite(user, invite);
  revalidatePath("/settings/team");
  return emailed
    ? { ok: true as const }
    : { ok: false as const, error: "Couldn't send the email. Copy the link and share it instead." };
}

export async function revokeInviteAction(inviteId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("team:invite");
  await prisma.invite.updateMany({
    where: { id: inviteId, agencyId, status: "PENDING" },
    data: { status: "REVOKED" },
  });
  revalidatePath("/settings/team");
  return { ok: true as const };
}

const roleSchema = z.object({
  membershipId: z.string(),
  role: z.enum(ROLES),
});

export async function setMemberRoleAction(input: z.input<typeof roleSchema>) {
  const data = parseInput(roleSchema, input);
  const { agencyId, user } = await requireAgency();
  await assertCan("team:setRole");

  // Can't demote yourself if you're the only Owner — that would lock
  // everyone out of admin actions on this agency.
  const target = await prisma.membership.findFirst({
    where: { id: data.membershipId, agencyId },
    select: { userId: true, role: true },
  });
  if (!target) {
    return { ok: false as const, error: "Member not found." };
  }
  if (target.userId === user.id && target.role === "OWNER" && data.role !== "OWNER") {
    const ownerCount = await prisma.membership.count({
      where: { agencyId, role: "OWNER" },
    });
    if (ownerCount <= 1) {
      return {
        ok: false as const,
        error: "Promote another teammate to Owner first — every agency needs at least one.",
      };
    }
  }

  await prisma.membership.update({
    where: { id: data.membershipId },
    data: { role: data.role as MembershipRole },
  });
  revalidatePath("/settings/team");
  return { ok: true as const };
}

export async function removeMemberAction(membershipId: string) {
  const { agencyId, user } = await requireAgency();
  await assertCan("team:remove");

  const target = await prisma.membership.findFirst({
    where: { id: membershipId, agencyId },
    select: { userId: true, role: true },
  });
  if (!target) return { ok: false as const, error: "Member not found." };
  if (target.userId === user.id) {
    return {
      ok: false as const,
      error: "You can't remove yourself — ask another Owner to do it.",
    };
  }
  if (target.role === "OWNER") {
    const ownerCount = await prisma.membership.count({
      where: { agencyId, role: "OWNER" },
    });
    if (ownerCount <= 1) {
      return {
        ok: false as const,
        error: "This is the last Owner — promote someone else first.",
      };
    }
  }

  await prisma.membership.delete({ where: { id: membershipId } });
  revalidatePath("/settings/team");
  return { ok: true as const };
}
