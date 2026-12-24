import Link from "next/link";
import { pageMeta } from "@/lib/seo-meta";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { AuthSplit } from "@/components/auth/auth-split";
import { SignupForm } from "@/components/auth/signup-form";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { getSessionUser } from "@/lib/session";
import { isGoogleConfigured } from "@/lib/google/oauth";
import { signupLanding } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Create account",
  description:
    "Create your tripOS account. Build your first proposal and send it to a client free, then try everything for 7 days with ₹0 today.",
  path: "/signup",
});

export default async function SignupPage(props: { searchParams: Promise<{ next?: string }> }) {
  // Only a known first page (e.g. /imports/new from the supplier quote page).
  const next = signupLanding((await props.searchParams).next);
  const u = await getSessionUser();
  if (u) redirect(next ?? "/dashboard");

  const googleEnabled = isGoogleConfigured();

  return (
    <AuthSplit mode="signup">
      <p className="tc-eyebrow gold inline-flex items-center gap-1.5">
        <Sparkles className="h-3 w-3" />
        Start free
      </p>
      <h1 className="mt-2 font-display text-[34px] leading-tight text-ink">
        Create your agency account
      </h1>
      <p className="mt-1.5 mb-7 text-sm text-muted">
        Build your first proposal and send it to a client free, no sales
        call. For more trips, a 7-day free trial: ₹0 today, cancel anytime.
      </p>
      {googleEnabled ? (
        <div className="mb-5">
          <GoogleAuthButton label="Sign up with Google" next={next} />
          <p className="mt-2 text-center text-[11px] text-muted">
            We&apos;ll set up your agency automatically. Rename it anytime in
            settings.
          </p>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[11px] uppercase tracking-[0.2em] text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
        </div>
      ) : null}
      <SignupForm next={next} />
      <p className="mt-6 text-center text-xs text-muted">
        Already onboard?{" "}
        <Link href="/login" className="text-ink underline">
          Sign in
        </Link>
      </p>
    </AuthSplit>
  );
}
