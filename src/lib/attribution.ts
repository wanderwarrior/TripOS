// Marketing attribution: which campaign or website brought a visitor, kept in
// first-party cookies until they sign up, then saved on their agency.
//
// - First touch (tc_ft): the first visit with a marketing signal. Never overwritten.
// - Last touch (tc_lt): the latest visit with a signal (direct visits don't
//   overwrite it: "last non-direct click").
// These hold campaign names only (e.g. google / cpc / supplier-pdf), never an
// identifier. Click ids (gclid, fbclid) go in tc_cid, and only with advertising
// consent. Pure functions here; the browser part lives in marketing-tags.tsx.

export const FIRST_TOUCH_COOKIE = "tc_ft";
export const LAST_TOUCH_COOKIE = "tc_lt";
export const CLICK_ID_COOKIE = "tc_cid";
export const REFERRAL_COOKIE = "tc_ref";
/** Conversion the browser should report once (same event id as the server's). */
export const CONVERSION_COOKIE = "tc_conv";
/** Attribution cookies last 90 days, like most ad platforms' click windows. */
export const ATTRIBUTION_MAX_AGE = 90 * 86400;

export type Touch = {
  source: string;
  medium: string;
  campaign?: string;
  content?: string;
  term?: string;
  landing: string;
  referrer?: string;
  /** ISO time of the visit. */
  at: string;
};

export type ClickIds = {
  gclid?: string; gbraid?: string; wbraid?: string; fbclid?: string; fbc?: string; fbp?: string; ga?: string;
  /**
   * The signup browser's user agent, saved at signup with advertising consent
   * only (never from a cookie). Meta requires it on website events, and trial
   * and payment events reach us later from Razorpay's servers.
   */
  ua?: string;
};

const cap = (v: string | null | undefined, n = 100) => {
  const t = v?.trim();
  return t ? t.slice(0, n) : undefined;
};

const SEARCH: Record<string, string> = {
  "google.": "google",
  "bing.com": "bing",
  "duckduckgo.com": "duckduckgo",
  "search.yahoo.": "yahoo",
  "yandex.": "yandex",
  "ecosia.org": "ecosia",
};
const SOCIAL: Record<string, string> = {
  "facebook.com": "facebook",
  "fb.com": "facebook",
  "instagram.com": "instagram",
  "linkedin.com": "linkedin",
  "lnkd.in": "linkedin",
  "t.co": "twitter",
  "twitter.com": "twitter",
  "x.com": "twitter",
  "youtube.com": "youtube",
  "reddit.com": "reddit",
  "wa.me": "whatsapp",
  "whatsapp.com": "whatsapp",
  "quora.com": "quora",
};
const AI: Record<string, string> = {
  "chatgpt.com": "chatgpt",
  "chat.openai.com": "chatgpt",
  "perplexity.ai": "perplexity",
  "gemini.google.com": "gemini",
  "copilot.microsoft.com": "copilot",
  "claude.ai": "claude",
};

function hostMatch(host: string, table: Record<string, string>): string | undefined {
  for (const [k, v] of Object.entries(table)) {
    if (k.endsWith(".") ? host.includes(k) : host === k || host.endsWith(`.${k}`)) return v;
  }
  return undefined;
}

/**
 * The marketing touch a page load represents, or null for a direct or
 * internal visit. UTM tags win; then ad click ids; then the referring site.
 */
export function touchFrom(url: string, referrer: string | null | undefined, ownHost: string, now = new Date()): Touch | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const q = u.searchParams;
  const landing = u.pathname.slice(0, 200);
  let refHost = "";
  try {
    refHost = referrer ? new URL(referrer).hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    refHost = "";
  }
  const own = ownHost.toLowerCase().replace(/^www\./, "");
  const external = refHost && refHost !== own && !refHost.endsWith(`.${own}`) ? refHost : undefined;
  const base = { landing, referrer: external, at: now.toISOString() };

  const utmSource = cap(q.get("utm_source"));
  if (utmSource) {
    return {
      ...base,
      source: utmSource.toLowerCase(),
      medium: (cap(q.get("utm_medium")) ?? "unknown").toLowerCase(),
      campaign: cap(q.get("utm_campaign")),
      content: cap(q.get("utm_content")),
      term: cap(q.get("utm_term")),
    };
  }
  if (q.get("gclid") || q.get("gbraid") || q.get("wbraid")) return { ...base, source: "google", medium: "cpc" };
  if (q.get("fbclid")) return { ...base, source: hostMatch(refHost, SOCIAL) ?? "facebook", medium: "social" };
  if (q.get("ref")) return { ...base, source: "referral-program", medium: "referral", campaign: cap(q.get("ref"), 40) };
  if (!external) return null;
  const search = hostMatch(external, SEARCH);
  if (search) return { ...base, source: search, medium: "organic" };
  const ai = hostMatch(external, AI);
  if (ai) return { ...base, source: ai, medium: "ai-assistant" };
  const social = hostMatch(external, SOCIAL);
  if (social) return { ...base, source: social, medium: "social" };
  return { ...base, source: external.slice(0, 100), medium: "referral" };
}

/** Ad click ids in a URL (only stored with advertising consent). */
export function clickIdsFrom(url: string): ClickIds {
  try {
    const q = new URL(url).searchParams;
    const out: ClickIds = {};
    for (const k of ["gclid", "gbraid", "wbraid", "fbclid"] as const) {
      const v = cap(q.get(k), 200);
      if (v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Cookie-safe encoding (base64url of JSON). */
export function encodeCookieJson(v: unknown): string {
  const json = JSON.stringify(v);
  const b64 = typeof btoa === "function" ? btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCookieJson<T>(v: string | null | undefined): T | null {
  if (!v || v.length > 3000) return null;
  try {
    const b64 = v.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? decodeURIComponent(escape(atob(b64))) : Buffer.from(b64, "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as T) : null;
  } catch {
    return null;
  }
}

/** Validates a decoded touch: only short strings survive (cookies are user input). */
export function cleanTouch(t: unknown): Touch | null {
  if (!t || typeof t !== "object") return null;
  const o = t as Record<string, unknown>;
  const s = (k: string, n = 100) => (typeof o[k] === "string" ? cap(o[k] as string, n) : undefined);
  const source = s("source");
  const medium = s("medium");
  if (!source || !medium) return null;
  const at = s("at", 40);
  return {
    source,
    medium,
    campaign: s("campaign"),
    content: s("content"),
    term: s("term"),
    landing: s("landing", 200) ?? "/",
    referrer: s("referrer"),
    at: at && !Number.isNaN(Date.parse(at)) ? at : new Date(0).toISOString(),
  };
}

/** A referral code from a cookie or URL: letters and digits only. */
export function cleanReferralCode(v: string | null | undefined): string | null {
  const t = v?.trim().toUpperCase();
  return t && /^[A-Z0-9]{4,16}$/.test(t) ? t : null;
}

/**
 * Pages where marketing tags may run: the public site, signup and login.
 * Never the app (agency and traveller data), proposal/voucher links sent to
 * travellers (their tokens are secrets), or embedded frames.
 */
// Analytics and ad tags run only on the public marketing site. An allowlist,
// so a new app page is private by default. Single-segment paths not used by
// the app are the SEO landing pages (app/[slug]).
const PUBLIC_SECTIONS = new Set([
  "pricing", "blog", "compare", "about", "contact", "security", "changelog", "roadmap", "status",
  "academy", "help", "legal", "login", "signup", "lp", "tools", "for",
]);
const APP_SECTIONS = new Set([
  "dashboard", "trips", "contacts", "customers", "bookings", "invoices", "imports", "settings", "reports",
  "operations", "vendors", "follow-ups", "admin", "communications", "share", "v", "accept-invite",
  "reset-password", "forgot-password", "api", "pending", "welcome", "unsubscribe", "quotes", "team",
]);
/**
 * Pages an agency's own clients open: proposal links (/share/…) and vouchers
 * (/v/…). They are the agency's, white-label: no tripOS cookie banner, no tags.
 */
export function isClientFacingPath(path: string): boolean {
  const first = path.split("/").filter(Boolean)[0];
  return first === "share" || first === "v";
}

export function isTrackablePath(path: string): boolean {
  if (path === "/") return true;
  const parts = path.split("/").filter(Boolean);
  if (!parts.length || APP_SECTIONS.has(parts[0])) return false;
  if (PUBLIC_SECTIONS.has(parts[0])) return true;
  return parts.length === 1 && /^[a-z0-9-]{3,80}$/.test(parts[0]);
}

/** Where the browser may report a conversion the server recorded (signup lands on /welcome). */
export function isConversionPath(path: string): boolean {
  return isTrackablePath(path) || path === "/welcome";
}
