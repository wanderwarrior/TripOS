"use server";

import { createHash, randomBytes } from "crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth, signIn, signOut } from "@/lib/auth";
import { getSessionUser } from "@/lib/session";
import { brandedEmail, sendEmail } from "@/lib/email";
import { clientIpFrom, rateLimit } from "@/lib/rate-limit";
import { notifyAdmin } from "@/lib/notify";
import { recordSignup } from "@/server/services/growth";
import { safeCallbackPath, signupLanding } from "@/lib/safe-redirect";
import { isCommonPassword, isPhoneNumber } from "@/lib/signup-validation";

function publicBase(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name (at least 2 letters).").max(120),
  email: z.string().trim().email("Enter a valid email address, like you@gmail.com."),
  password: z
    .string()
    .min(8, "Use at least 8 characters for your password.")
    .refine((p) => !isCommonPassword(p), "That password is too easy to guess. Add a word or a symbol."),
  agencyName: z.string().trim().min(2, "Enter your agency's name (at least 2 letters).").max(160),
  // Required so the platform admin can vet + contact the trial requester.
  phone: z
    .string()
    .trim()
    .max(20, "Enter a valid phone number, like +91 98470 12345.")
    .refine(isPhoneNumber, "Enter a valid phone number, like +91 98470 12345."),
});

export type SignupInput = z.input<typeof signupSchema>;

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "agency"
  );
}

async function uniqueSlug(base: string) {
  let candidate = base;
  for (let attempt = 0; attempt < 6; attempt++) {
    const existing = await prisma.agency.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${base}-${randomBytes(2).toString("hex")}`;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

/**
 * Fresh signup — creates a User + Agency + OWNER Membership atomically,
 * then signs the new user in.
 */
export async function signupAction(input: SignupInput & { next?: string | null }) {
  const result = signupSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    // Every field's first problem, so the form can mark them all at once.
    const fields: Record<string, string> = {};
    for (const i of result.error.issues) fields[String(i.path[0])] ??= i.message;
    return { ok: false as const, error: issue.message, field: String(issue.path[0]), fields };
  }
  const data = result.data;
  const email = data.email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return {
      ok: false as const,
      error: "An account already exists with that email. Try signing in.",
      field: "email",
    };
  }

  const slug = await uniqueSlug(slugify(data.agencyName));
  const hashedPassword = await bcrypt.hash(data.password, 10);

  const created = await prisma.$transaction(async (tx) => {
    // Existing identities must use sign-in or verified recovery.
    const user = await tx.user.create({
      data: { email, name: data.name, hashedPassword },
    });

    const agency = await tx.agency.create({
      // Open signup — active immediately on a single preview. Phone is still
      // captured as a sales lead for the owner console.
      data: {
        name: data.agencyName.trim(),
        slug,
        status: "APPROVED",
        requestPhone: data.phone.trim(),
      },
    });

    await tx.membership.create({
      data: { userId: user.id, agencyId: agency.id, role: "OWNER" },
    });

    // Every new agency starts with one free itinerary, then the 7-day autopay trial.
    await tx.subscription.create({
      data: {
        agencyId: agency.id,
        plan: "TRIAL",
        status: "TRIALING",
        trialEndsAt: null,
        previewSignupAt: new Date(),
      },
    });
    return { userId: user.id, agencyId: agency.id };
  });

  // FYI ping to the founder on every new signup (webhook).
  await notifyAdmin(
    `🆕 New signup\n${data.agencyName} · ${data.name}\n${email} · ${data.phone}`
  );
  // Where they came from, referral, experiments, and the conversion (never throws).
  await recordSignup(created.agencyId, created.userId, { email, phone: data.phone, method: "password" });

  await signIn("credentials", {
    email,
    password: data.password,
    // Signed up from the supplier quote page: straight to importing one.
    redirectTo: signupLanding(input.next) ?? "/welcome",
  });
  return { ok: true as const };
}

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1),
  callbackUrl: z.string().max(2000).nullable().optional(),
});

export async function loginAction(input: z.input<typeof loginSchema>) {
  const parsed = loginSchema.safeParse(input);
  // A malformed email can't match an account: same answer as a wrong password.
  if (!parsed.success) return { ok: false as const, error: "Invalid email or password." };
  const data = parsed.data;
  try {
    await signIn("credentials", {
      email: data.email.trim().toLowerCase(),
      password: data.password,
      // Back to the page they were opening when the session ran out.
      redirectTo: safeCallbackPath(data.callbackUrl) ?? "/dashboard",
    });
    return { ok: true as const };
  } catch (err) {
    // Auth.js throws a redirect "error" on success — let it bubble.
    if (err instanceof Error && err.message === "NEXT_REDIRECT") throw err;
    if ((err as { code?: string } | null)?.code === "rate_limited") {
      return { ok: false as const, error: "Too many sign-in attempts. Please wait 15 minutes and try again." };
    }
    return { ok: false as const, error: "Invalid email or password." };
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

/**
 * Invite opened while signed in with a different account: sign out, then sign
 * in as the invited account and come straight back to the invite.
 */
export async function signOutToInviteAction(token: string) {
  const safe = /^[A-Za-z0-9_-]{8,128}$/.test(token) ? token : "";
  await signOut({ redirectTo: safe ? `/login?callbackUrl=${encodeURIComponent(`/accept-invite/${safe}`)}` : "/login" });
}

/**
 * Save a phone number against the signed-in user's (still-PENDING) agency —
 * used on the /pending screen when a trial was requested via Google sign-in,
 * which doesn't collect a phone up front. The platform admin needs it to vet
 * and contact the requester.
 */
export async function submitTrialPhoneAction(input: { phone: string }) {
  const user = await getSessionUser();
  if (!user) return { ok: false as const, error: "Please sign in again." };
  const parsed = z.string().trim().min(7).max(20).safeParse(input.phone);
  if (!parsed.success) {
    return { ok: false as const, error: "Enter a valid phone number." };
  }
  await prisma.agency.update({
    where: { id: user.activeAgencyId },
    data: { requestPhone: parsed.data },
  });
  return { ok: true as const };
}

/**
 * Start the Google OAuth sign-in flow. `signIn` throws a redirect to Google's
 * consent screen (and, on return, to /dashboard) — that NEXT_REDIRECT is the
 * success path, so we let it bubble.
 */
export async function googleSignInAction(formData?: FormData) {
  // A known first page (see signupLanding), else the dashboard.
  await signIn("google", { redirectTo: signupLanding(formData?.get("next")) ?? "/dashboard" });
}

// === Password reset =======================================================

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Request a reset link. Always resolves with the same shape regardless of
 * whether the email exists — no account enumeration. A token is only minted
 * for accounts that actually have a password (credentials users).
 */
export async function requestPasswordResetAction(input: { email: string }) {
  // Throttle reset requests per IP — 5 per 15 min. Always return ok so we
  // never leak whether an account or the throttle was hit (no enumeration).
  const rl = rateLimit(`pwreset:${clientIpFrom(await headers())}`, 5, 15 * 60_000);
  if (!rl.ok) return { ok: true as const };

  const parsed = z.string().email().safeParse(input.email?.trim().toLowerCase());
  if (!parsed.success) return { ok: true as const };
  const email = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, hashedPassword: true },
  });

  if (user?.hashedPassword) {
    // Burn any outstanding tokens so only the newest link works.
    await prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, usedAt: null },
    });
    const raw = randomBytes(32).toString("base64url");
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
    const url = `${publicBase()}/reset-password?token=${raw}`;
    const firstName = user.name?.trim().split(/\s+/)[0] ?? "there";
    await sendEmail({
      to: email,
      subject: "Reset your tripOS password",
      text: `Hi ${firstName},\n\nReset your tripOS password using this link (valid for 1 hour):\n${url}\n\nIf you didn't request this, you can safely ignore this email.`,
      html: brandedEmail({
        heading: "Reset your password",
        bodyHtml: `<p>Hi ${firstName},</p><p>Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p><p style="color:#9A9A9A;font-size:12px">If you didn't request this, you can safely ignore this email — your password won't change.</p>`,
        cta: { label: "Reset password", url },
      }),
    });
  }

  return { ok: true as const };
}

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8, "Use at least 8 characters"),
});

/** Consume a reset token and set the new password. Single-use. */
export async function resetPasswordAction(input: z.input<typeof resetSchema>) {
  const data = resetSchema.parse(input);
  const tokenHash = hashToken(data.token);

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, usedAt: true, expiresAt: true },
  });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return {
      ok: false as const,
      error: "This reset link is invalid or has expired. Request a new one.",
    };
  }

  const hashedPassword = await bcrypt.hash(data.password, 10);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { hashedPassword },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    // Invalidate any other live tokens for this user.
    prisma.passwordResetToken.deleteMany({
      where: { userId: record.userId, usedAt: null, id: { not: record.id } },
    }),
  ]);

  return { ok: true as const };
}

const acceptInviteSchema = z.object({
  token: z.string().min(8),
  // New accounts only: an existing account never gets a password from an invite.
  name: z.string().trim().min(2).max(120).optional(),
  password: z.string().min(8).optional(),
});

/**
 * Accept a pending invite. If no User exists for the invite's email,
 * create one; otherwise just attach a new Membership. Idempotent on the
 * token (re-accepting marks the invite ACCEPTED no-op).
 */
export async function acceptInviteAction(
  input: z.input<typeof acceptInviteSchema>
) {
  const parsed = acceptInviteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "This invite link is incomplete. Open it again from the message you were sent." };
  }
  const data = parsed.data;

  const invite = await prisma.invite.findUnique({
    where: { token: data.token },
    include: { agency: { select: { id: true, name: true } } },
  });
  if (!invite) return { ok: false as const, error: "Invite not found." };
  if (invite.status !== "PENDING") {
    return { ok: false as const, error: "This invite has already been used." };
  }
  if (invite.expiresAt < new Date()) {
    await prisma.invite.update({
      where: { id: invite.id },
      data: { status: "EXPIRED" },
    });
    return { ok: false as const, error: "This invite has expired." };
  }

  const email = invite.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });

  // The inviting owner also sees this link, so the link alone must never
  // unlock an existing account (e.g. set a password on a Google sign-in, or
  // add a membership without its owner). An existing account accepts only
  // while signed in as itself.
  if (existing) {
    const session = await auth();
    if (session?.user?.id !== existing.id) {
      return {
        ok: false as const,
        error: `You already have a tripOS account for ${email}. Sign in with it, then open this invite link again.`,
      };
    }
  } else if (!data.name || !data.password) {
    return { ok: false as const, error: "Enter your name and a password of at least 8 characters." };
  }

  const hashedPassword = existing ? null : await bcrypt.hash(data.password!, 10);

  await prisma.$transaction(async (tx) => {
    const user = existing
      ? existing
      : await tx.user.create({
          data: {
            email,
            name: data.name!,
            hashedPassword,
            emailVerified: new Date(),
          },
        });

    await tx.membership.upsert({
      where: { userId_agencyId: { userId: user.id, agencyId: invite.agencyId } },
      create: { userId: user.id, agencyId: invite.agencyId, role: invite.role },
      update: { role: invite.role, suspendedAt: null },
    });

    await tx.invite.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
  });

  if (existing) redirect("/dashboard");
  await signIn("credentials", {
    email,
    password: data.password,
    redirectTo: "/dashboard",
  });
  return { ok: true as const };
}
