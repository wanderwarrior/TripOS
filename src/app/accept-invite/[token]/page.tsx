import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Logo } from "@/components/brand/mark";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { AcceptInviteForm } from "@/components/auth/accept-invite-form";
import { signOutToInviteAction } from "@/server/actions/auth";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = { title: "Accept invite", robots: { index: false, follow: false } };

const ROLE_LABEL: Record<string, string> = { OWNER: "an owner", STAFF: "staff", VIEWER: "a viewer" };
const ROLE_HINT: Record<string, string> = {
  OWNER: "Owners can do everything, including billing and team settings.",
  STAFF: "Staff create trips, send proposals and handle bookings.",
  VIEWER: "Viewers can see trips and proposals but not change them.",
};

export default async function AcceptInvitePage(
  props: {
    params: Promise<{ token: string }>;
  }
) {
  const params = await props.params;
  const invite = await prisma.invite.findUnique({
    where: { token: params.token },
    include: { agency: { select: { name: true } }, invitedBy: { select: { name: true } } },
  });

  const invalid =
    !invite ||
    invite.status !== "PENDING" ||
    invite.expiresAt < new Date();

  // An existing account joins by signing in as itself, never by setting a
  // password from this link (the inviting owner can see the link too).
  const existing = invite
    ? await prisma.user.findUnique({ where: { email: invite.email.trim().toLowerCase() }, select: { id: true } })
    : null;
  const sessionUserId = existing ? (await auth())?.user?.id : undefined;
  const signedInAsInvitee = !!existing && sessionUserId === existing.id;
  // Signed in, but as somebody else: sending them to /login would just bounce
  // back here, so offer to sign out first.
  const signedInAsOther = !!existing && !!sessionUserId && sessionUserId !== existing.id;

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center justify-center w-full mb-10 text-ink"
          aria-label="tripOS home"
        >
          <Logo size={34} wordClassName="text-2xl" />
        </Link>

        <div className="rounded-lg border border-line bg-paper p-8 shadow-soft">
          {invalid ? (
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[10px] bg-bad-soft text-bad border border-bad/20">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h1 className="font-display text-2xl text-ink">
                This invite isn't valid
              </h1>
              <p className="mt-2 text-sm text-muted">
                It may have been revoked, already used, or expired. Ask the
                agency owner for a fresh link.
              </p>
              <Link
                href="/login"
                className="mt-5 inline-block text-xs uppercase tracking-[0.18em] text-ink hover:underline"
              >
                Already have an account? Sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <p className="tc-eyebrow gold">You're invited</p>
                <h1 className="mt-2 font-display text-2xl text-ink">
                  Join {invite.agency.name}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  {invite.invitedBy.name ?? "An owner"} added you as{" "}
                  <span className="text-ink font-medium">{ROLE_LABEL[invite.role] ?? invite.role}</span>.
                </p>
                <p className="mt-1 text-xs text-muted">{ROLE_HINT[invite.role]}</p>
                <p className="mt-3 text-xs text-muted">
                  Signing in as{" "}
                  <span className="text-ink">{invite.email}</span>
                </p>
              </div>
              {signedInAsOther ? (
                <div className="text-center">
                  <p className="text-sm text-muted">
                    You&apos;re signed in with a different account. Sign out, then
                    sign in as <span className="text-ink">{invite.email}</span> to join.
                  </p>
                  <form action={signOutToInviteAction.bind(null, params.token)}>
                    <Button type="submit" className="mt-5 w-full">Sign out and continue</Button>
                  </form>
                </div>
              ) : existing && !signedInAsInvitee ? (
                <div className="text-center">
                  <p className="text-sm text-muted">
                    You already have a tripOS account for this email. Sign in
                    with it and you&apos;ll come straight back here to join.
                  </p>
                  <Button asChild className="mt-5 w-full">
                    <Link href={`/login?callbackUrl=${encodeURIComponent(`/accept-invite/${params.token}`)}`}>Sign in to join</Link>
                  </Button>
                </div>
              ) : (
                <AcceptInviteForm token={params.token} existingAccount={!!existing} />
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
