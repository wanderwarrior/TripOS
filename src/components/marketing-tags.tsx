"use client";

// Marketing tags and attribution, mounted once in the root layout.
//
// - Remembers which campaign or site brought the visitor (first and last
//   touch, campaign names only) and a referral code from ?ref=.
// - Loads Google Tag Manager (or GA4 + Google Ads directly) only with consent,
//   with Google Consent Mode v2 set from the visitor's choice, and the Meta
//   Pixel only with advertising consent. Nothing loads without an ID in env.
// - Sends page views only on public pages (see isTrackablePath): never inside
//   the app, on traveller proposal links or in the studio frame.
// - Reports a conversion the server already recorded (signup) with the same
//   event id, so the platforms count it once.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ATTRIBUTION_MAX_AGE,
  CLICK_ID_COOKIE,
  CONVERSION_COOKIE,
  FIRST_TOUCH_COOKIE,
  LAST_TOUCH_COOKIE,
  REFERRAL_COOKIE,
  clickIdsFrom,
  cleanReferralCode,
  decodeCookieJson,
  encodeCookieJson,
  isConversionPath,
  isTrackablePath,
  touchFrom,
  type ClickIds,
} from "@/lib/attribution";
import { CONSENT_EVENT, getConsentState, type ConsentState } from "@/lib/consent";
import { newEventId, sendToTags, trackOncePerSession } from "@/lib/track";
import { installMetaBaseCode, metaPixelInitialised } from "@/lib/meta-pixel";
import type { GrowthEventName } from "@/lib/growth-events";

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;
const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;
const ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
const ADS_SIGNUP_LABEL = process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL;
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string, maxAge = ATTRIBUTION_MAX_AGE) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function captureAttribution(consent: ConsentState | null) {
  const href = window.location.href;
  const touch = touchFrom(href, document.referrer, window.location.hostname);
  if (touch) {
    if (!readCookie(FIRST_TOUCH_COOKIE)) writeCookie(FIRST_TOUCH_COOKIE, encodeCookieJson(touch));
    writeCookie(LAST_TOUCH_COOKIE, encodeCookieJson(touch));
  }
  const ref = cleanReferralCode(new URL(href).searchParams.get("ref"));
  if (ref) writeCookie(REFERRAL_COOKIE, ref);
  // Click ids identify an ad click: stored only with advertising consent.
  if (consent?.ads) {
    const prev = decodeCookieJson<ClickIds>(readCookie(CLICK_ID_COOKIE)) ?? {};
    const ids: ClickIds = { ...prev, ...clickIdsFrom(href) };
    if (ids.fbclid && !prev.fbclid) ids.fbc = `fb.1.${Date.now()}.${ids.fbclid}`;
    const fbp = readCookie("_fbp");
    if (fbp) ids.fbp = fbp.slice(0, 100);
    if (consent.analytics) {
      // GA4's client id ("GA1.1.123.456" → "123.456") lets server events join the visit.
      const ga = readCookie("_ga")?.split(".").slice(-2).join(".");
      if (ga && /^\d+\.\d+$/.test(ga)) ids.ga = ga;
    }
    if (Object.keys(ids).length) writeCookie(CLICK_ID_COOKIE, encodeCookieJson(ids));
  } else if (consent?.analytics) {
    const ga = readCookie("_ga")?.split(".").slice(-2).join(".");
    if (ga && /^\d+\.\d+$/.test(ga)) writeCookie(CLICK_ID_COOKIE, encodeCookieJson({ ga }));
  }
}

function addScript(src: string) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function googleConsent(c: ConsentState) {
  return {
    analytics_storage: c.analytics ? "granted" : "denied",
    ad_storage: c.ads ? "granted" : "denied",
    ad_user_data: c.ads ? "granted" : "denied",
    ad_personalization: c.ads ? "granted" : "denied",
  };
}

/** Load (or update) the tags the visitor agreed to. Idempotent. */
function applyConsent(c: ConsentState) {
  const tags = (window.__tcTags ??= { gtm: false, gtag: false, meta: false });
  const wantGoogle = (c.analytics || c.ads) && !!(GTM_ID || GA4_ID || ADS_ID);
  if (wantGoogle || tags.gtm || tags.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag ??= function gtag() {
      // gtag.js expects the Arguments object itself, not an array.
      window.dataLayer!.push(arguments);
    };
    if (!tags.gtm && !tags.gtag) {
      window.gtag("consent", "default", { ...googleConsent({ analytics: false, ads: false }), wait_for_update: 500 });
    }
    window.gtag("consent", "update", googleConsent(c));
    if (wantGoogle && GTM_ID && !tags.gtm) {
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`);
      tags.gtm = true;
    } else if (wantGoogle && !GTM_ID && !tags.gtag) {
      const first = GA4_ID ?? ADS_ID!;
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(first)}`);
      window.gtag("js", new Date());
      // Page views are sent by hand, only on public pages.
      if (GA4_ID) window.gtag("config", GA4_ID, { send_page_view: false });
      if (ADS_ID) window.gtag("config", ADS_ID, { send_page_view: false });
      tags.gtag = true;
    }
  }
  if (c.ads && META_PIXEL_ID && !tags.meta) {
    // Meta's official base code (lib/meta-pixel): defines fbq and _fbq, loads fbevents.js once.
    installMetaBaseCode();
    const fbq = window.fbq!;
    // Page views are sent by hand on route changes (MarketingTags below), so
    // fbevents.js must not add its own on history changes. No automatic event
    // detection either.
    fbq.disablePushState = true;
    fbq("set", "autoConfig", false, META_PIXEL_ID);
    // One init per page load, even if something else already initialised it.
    if (!metaPixelInitialised(fbq, META_PIXEL_ID)) fbq("init", META_PIXEL_ID);
    tags.meta = true;
  }
  // The footer's "Cookie settings" can change advertising consent at any time.
  if (tags.meta && window.fbq) window.fbq("consent", c.ads ? "grant" : "revoke");
}

export function MarketingTags() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<ConsentState | null>(null);
  // The last page view sent, and whether Meta was loaded to receive it.
  const lastPage = useRef<{ path: string; meta: boolean } | null>(null);

  useEffect(() => {
    if (window.self !== window.top) return;
    setConsent(getConsentState());
    const on = (e: Event) => setConsent((e as CustomEvent<ConsentState>).detail ?? getConsentState());
    window.addEventListener(CONSENT_EVENT, on);
    return () => window.removeEventListener(CONSENT_EVENT, on);
  }, []);

  useEffect(() => {
    if (window.self !== window.top) return;
    // Tags load only on public pages (and /welcome, to report the signup).
    if (consent && isConversionPath(window.location.pathname)) applyConsent(consent);
  }, [consent, pathname]);

  useEffect(() => {
    if (window.self !== window.top) return;
    const path = window.location.pathname;
    if (isTrackablePath(path)) {
      captureAttribution(consent);
      trackOncePerSession("landing_page_viewed", "visit", { landing: path });
      if (path === "/pricing") trackOncePerSession("pricing_viewed", path);
      if (consent) {
        const props = { page_location: window.location.href, page_path: path, page_title: document.title };
        const meta = !!window.__tcTags?.meta;
        if (lastPage.current?.path !== path) {
          sendToTags("page_view", props);
        } else if (meta && !lastPage.current.meta) {
          // Advertising was allowed after this page's view was sent: Meta still needs its PageView.
          window.fbq?.("track", "PageView", props, { eventID: newEventId() });
        }
        lastPage.current = { path, meta };
      }
    }
    if (!isConversionPath(path)) return;
    // A conversion the server recorded (e.g. signup): report it once, same id.
    const conv = decodeCookieJson<{ name: GrowthEventName; id: string }>(readCookie(CONVERSION_COOKIE));
    if (conv?.name && conv.id && consent) {
      sendToTags(conv.name, {}, conv.id);
      if (conv.name === "registration_completed" && ADS_ID && ADS_SIGNUP_LABEL && window.gtag && consent.ads) {
        window.gtag("event", "conversion", { send_to: `${ADS_ID}/${ADS_SIGNUP_LABEL}`, transaction_id: conv.id });
      }
      writeCookie(CONVERSION_COOKIE, "", 0);
    }
  }, [pathname, consent]);

  return null;
}
