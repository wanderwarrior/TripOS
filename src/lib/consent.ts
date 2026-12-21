// Cookie consent, stored locally and mirrored to a first-party cookie so the
// server knows it too (for server-side conversion events). Two purposes:
//   analytics — product analytics (PostHog, Google Analytics)
//   ads       — advertising measurement (Google Ads, Meta Pixel / Conversions API)
// Nothing optional runs until the visitor chooses. Guarded by `typeof window`
// so it's safe to import anywhere.

export const CONSENT_KEY = "tc-cookie-consent";
/** Per-purpose choice. The old single "granted"/"denied" value predates ads. */
export const CONSENT_V2_KEY = "tc-consent-v2";
/** Cookie the server reads: "a1.d0" = analytics yes, ads no. */
export const CONSENT_COOKIE = "tc_consent";
export const CONSENT_EVENT = "tc-consent-change";

export type Consent = "granted" | "denied";
export type ConsentState = { analytics: boolean; ads: boolean };

export function encodeConsent(c: ConsentState): string {
  return `a${c.analytics ? 1 : 0}.d${c.ads ? 1 : 0}`;
}

export function decodeConsent(v: string | null | undefined): ConsentState | null {
  const m = v?.match(/^a([01])\.d([01])$/);
  return m ? { analytics: m[1] === "1", ads: m[2] === "1" } : null;
}

/** The visitor's choice, or null if they haven't made one for both purposes. */
export function getConsentState(): ConsentState | null {
  if (typeof window === "undefined") return null;
  return decodeConsent(window.localStorage.getItem(CONSENT_V2_KEY));
}

/** Analytics consent ("granted" | "denied" | null): what PostHog checks. */
export function getConsent(): Consent | null {
  if (typeof window === "undefined") return null;
  const v2 = getConsentState();
  if (v2) return v2.analytics ? "granted" : "denied";
  const v = window.localStorage.getItem(CONSENT_KEY);
  return v === "granted" || v === "denied" ? v : null;
}

export function setConsentState(state: ConsentState): void {
  if (typeof window === "undefined") return;
  const value = encodeConsent(state);
  window.localStorage.setItem(CONSENT_V2_KEY, value);
  window.localStorage.setItem(CONSENT_KEY, state.analytics ? "granted" : "denied");
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${365 * 86400}; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: state }));
}

/** Legacy setter: one answer for both purposes. */
export function setConsent(value: Consent): void {
  setConsentState({ analytics: value === "granted", ads: value === "granted" });
}
