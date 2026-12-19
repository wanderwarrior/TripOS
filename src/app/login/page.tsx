import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthSplit } from "@/components/auth/auth-split";
import { LoginForm } from "@/components/auth/login-form";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { getSessionUser } from "@/lib/session";
import { isGoogleConfigured } from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const u = await getSessionUser();
  if (u) redirect("/dashboard");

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
      <LoginForm />
      <p className="mt-6 text-center text-xs text-muted">
        New to tripOS?{" "}
        <Link href="/signup" className="text-ink underline">
          Create an agency account
        </Link>
      </p>
    </AuthSplit>
  );
}
