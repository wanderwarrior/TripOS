// Browser-side event tracking. One call reports an event to:
//   - tripOS itself (/api/t, first-party, for the owner's dashboard; no
//     visitor id unless analytics consent was given), and
//   - Google Tag Manager / GA4 / Google Ads and Meta Pixel, only if they were
//     loaded, which happens only after consent (see marketing-tags.tsx).
// The same event id goes everywhere, so the server-side copy of a conversion
// (Conversions API, Measurement Protocol) is de-duplicated by the platforms.

import { BROWSER_EVENTS, GROWTH_EVENTS, type GrowthEventName } from "./growth-events";
import { getConsentState } from "./consent";
import { isTrackablePath } from "./attribution";
import type { MetaFbq } from "./meta-pixel";

type Props = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: MetaFbq;
    _fbq?: MetaFbq;
    __tcTags?: { gtm: boolean; gtag: boolean; meta: boolean };
  }
}

const ANON_KEY = "tc-anon-id";

export function newEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Random first-party visitor id; only exists with analytics consent. */
export function anonId(): string | undefined {
  if (typeof window === "undefined" || !getConsentState()?.analytics) return undefined;
  let id = window.localStorage.getItem(ANON_KEY);
  if (!id) {
    id = newEventId();
    window.localStorage.setItem(ANON_KEY, id);
  }
  return id;
}

/** Send an event to the platforms already loaded (after consent). */
export function sendToTags(name: GrowthEventName | "page_view", props: Props = {}, eventId?: string) {
  if (typeof window === "undefined") return;
  const tags = window.__tcTags;
  if (!tags) return;
  const def = name === "page_view" ? { ga4: "page_view", meta: "PageView" } : GROWTH_EVENTS[name];
  const id = eventId ?? newEventId();
  if (tags.gtm && window.dataLayer) window.dataLayer.push({ event: name, event_id: id, ...props });
  if (tags.gtag && window.gtag && def.ga4) window.gtag("event", def.ga4, { ...props, event_id: id });
  if (tags.meta && window.fbq && "meta" in def && def.meta) window.fbq("track", def.meta, props, { eventID: id });
}

function beacon(body: object) {
  const json = JSON.stringify(body);
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/t", new Blob([json], { type: "application/json" }));
    else void fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: json, keepalive: true });
  } catch {
    /* tracking never breaks the page */
  }
}

/**
 * Report a browser event. Only on public pages (never inside the app, on
 * proposal links or in the studio frame).
 */
export function track(name: GrowthEventName, props: Props = {}): void {
  if (typeof window === "undefined" || window.self !== window.top) return;
  if (!isTrackablePath(window.location.pathname)) return;
  const eventId = newEventId();
  sendToTags(name, props, eventId);
  if (BROWSER_EVENTS.has(name)) {
    beacon({ name, eventId, path: window.location.pathname, anonId: anonId(), props });
  }
}

/** Report once per browser session (e.g. the first landing page of a visit). */
export function trackOncePerSession(name: GrowthEventName, key: string, props: Props = {}): void {
  try {
    const k = `tc-once:${name}:${key}`;
    if (window.sessionStorage.getItem(k)) return;
    window.sessionStorage.setItem(k, "1");
  } catch {
    /* private mode: report anyway */
  }
  track(name, props);
}
