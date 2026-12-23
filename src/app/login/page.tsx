import Link from "next/link";
import { pageMeta } from "@/lib/seo-meta";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthSplit } from "@/components/auth/auth-split";
import { LoginForm } from "@/components/auth/login-form";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { getSessionUser } from "@/lib/session";
import { isGoogleConfigured } from "@/lib/google/oauth";
import { safeCallbackPath } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Sign in",
  description:
    "Sign in to your tripOS account to build itineraries, send proposals and run your travel agency.",
  path: "/login",
});

export default async function LoginPage(props: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await props.searchParams;
  const back = safeCallbackPath(callbackUrl);
  const u = await getSessionUser();
  if (u) redirect(back ?? "/dashboard");

  const googleEnabled = isGoogleConfigured();

  return (
    <AuthSplit mode="login">
      <p className="tc-eyebrow gold">Welcome back</p>
      <h1 className="mt-2 mb-7 font-display text-[34px] leading-tight text-ink">
        Sign in to tripOS
      </h1>
      {googleEnabled ? (
        <div className="mb-5">
          <GoogleAuthButton label="Sign in with Google" />
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[11px] uppercase tracking-[0.2em] text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
        </div>
      ) : null}
      <LoginForm callbackUrl={back} />
      <p className="mt-6 text-center text-xs text-muted">
        New to tripOS?{" "}
        <Link href="/signup" className="text-ink underline">
          Create an agency account
        </Link>
      </p>
    </AuthSplit>
  );
}
