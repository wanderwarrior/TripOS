// Where to send someone after they sign in: the page they were trying to open
// (middleware passes it as ?callbackUrl=), but only ever a path on this site.

// /accept-invite is allowed: an existing account is sent to sign in and must come
// back to the invite to join (joining still needs a click while signed in).
const NO_RETURN = /^\/(login|signup|forgot-password|reset-password|api)(\/|$|\?)/;

// Pages a new account may open first instead of /welcome (e.g. the supplier
// quote page's sign-up goes straight to importing a quote).
const SIGNUP_LANDINGS = new Set(["/imports/new"]);

/** Where a new account opens: one of SIGNUP_LANDINGS, or null for the default. */
export function signupLanding(raw: unknown): string | null {
  return typeof raw === "string" && SIGNUP_LANDINGS.has(raw) ? raw : null;
}

export function safeCallbackPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string" || raw.length > 2000) return null;
  let url: URL;
  try {
    // Absolute URLs are reduced to their path, so another host can't be targeted.
    url = new URL(raw, "http://local.invalid");
  } catch {
    return null;
  }
  const path = `${url.pathname}${url.search}${url.hash}`;
  // "//evil.com" and "/\evil.com" would be read as another host.
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
  if (NO_RETURN.test(path)) return null;
  return path;
}
