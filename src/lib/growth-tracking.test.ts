import { describe, expect, it } from "vitest";
import {
  cleanReferralCode,
  cleanTouch,
  clickIdsFrom,
  decodeCookieJson,
  encodeCookieJson,
  isConversionPath,
  isClientFacingPath,
  isTrackablePath,
  touchFrom,
} from "./attribution";
import { decodeConsent, encodeConsent } from "./consent";
import { EXPERIMENTS, decodeAssignments, encodeAssignments, pickVariant } from "./experiments";
import { BROWSER_EVENTS, GROWTH_EVENTS, SERVER_FORWARDED } from "./growth-events";
import { perDayPrice, PLANS } from "./plans";

const HOST = "thetripos.com";

describe("touchFrom", () => {
  it("prefers UTM tags", () => {
    const t = touchFrom("https://thetripos.com/lp/supplier-pdf?utm_source=Google&utm_medium=CPC&utm_campaign=pdf_dec&gclid=x", "https://www.google.com/", HOST);
    expect(t).toMatchObject({ source: "google", medium: "cpc", campaign: "pdf_dec", landing: "/lp/supplier-pdf", referrer: "google.com" });
  });
  it("reads ad click ids without UTM", () => {
    expect(touchFrom("https://thetripos.com/?gclid=abc", null, HOST)).toMatchObject({ source: "google", medium: "cpc" });
    expect(touchFrom("https://thetripos.com/?fbclid=abc", "https://l.instagram.com/", HOST)).toMatchObject({ source: "instagram", medium: "social" });
  });
  it("classifies referrers", () => {
    expect(touchFrom("https://thetripos.com/", "https://www.bing.com/search?q=x", HOST)).toMatchObject({ source: "bing", medium: "organic" });
    expect(touchFrom("https://thetripos.com/", "https://chatgpt.com/", HOST)).toMatchObject({ source: "chatgpt", medium: "ai-assistant" });
    expect(touchFrom("https://thetripos.com/", "https://someblog.in/post", HOST)).toMatchObject({ source: "someblog.in", medium: "referral" });
  });
  it("treats direct and internal visits as no touch", () => {
    expect(touchFrom("https://thetripos.com/pricing", null, HOST)).toBeNull();
    expect(touchFrom("https://thetripos.com/pricing", "https://www.thetripos.com/", HOST)).toBeNull();
  });
  it("tags referral links", () => {
    expect(touchFrom("https://thetripos.com/?ref=AB12CD34", null, HOST)).toMatchObject({ source: "referral-program", campaign: "AB12CD34" });
  });
  it("caps long values", () => {
    const t = touchFrom(`https://thetripos.com/?utm_source=${"x".repeat(500)}`, null, HOST)!;
    expect(t.source.length).toBeLessThanOrEqual(100);
  });
});

describe("cookies and cleaning", () => {
  it("round-trips cookie JSON and rejects junk", () => {
    const v = encodeCookieJson({ a: 1, b: "₹" });
    expect(decodeCookieJson(v)).toEqual({ a: 1, b: "₹" });
    expect(decodeCookieJson("%%%")).toBeNull();
    expect(decodeCookieJson(undefined)).toBeNull();
  });
  it("only accepts well-formed touches and referral codes", () => {
    expect(cleanTouch({ source: "google" })).toBeNull();
    expect(cleanTouch({ source: "google", medium: "cpc", at: new Date().toISOString() })).toMatchObject({ source: "google" });
    expect(cleanReferralCode("ab12cd34")).toBe("AB12CD34");
    expect(cleanReferralCode("AB")).toBeNull();
    expect(cleanReferralCode("AB12;DROP")).toBeNull();
  });
  it("extracts click ids", () => {
    expect(clickIdsFrom("https://thetripos.com/?gclid=g1&fbclid=f1&x=1")).toEqual({ gclid: "g1", fbclid: "f1" });
  });
});

describe("where tags may run", () => {
  it("allows the public site", () => {
    for (const p of ["/", "/pricing", "/blog/a-post", "/compare/x", "/lp/supplier-pdf", "/tools/package-cost-calculator", "/signup", "/travel-agency-crm"]) {
      expect(isTrackablePath(p), p).toBe(true);
    }
  });
  it("never runs inside the app or on client links", () => {
    for (const p of ["/dashboard", "/trips/abc/preview", "/welcome", "/share/tok", "/v/tok", "/settings/billing", "/imports/new", "/admin", "/api/t", "/unsubscribe"]) {
      expect(isTrackablePath(p), p).toBe(false);
    }
  });
  it("reports the signup conversion on /welcome only", () => {
    expect(isConversionPath("/welcome")).toBe(true);
    expect(isConversionPath("/dashboard")).toBe(false);
  });
});

describe("consent", () => {
  it("encodes both purposes", () => {
    expect(decodeConsent(encodeConsent({ analytics: true, ads: false }))).toEqual({ analytics: true, ads: false });
    expect(decodeConsent("junk")).toBeNull();
  });
});

describe("experiments", () => {
  it("keeps only known experiments and variants", () => {
    const enc = encodeAssignments({ hero_headline: "supplier", nope: "x" });
    expect(decodeAssignments(enc)).toEqual({ hero_headline: "supplier" });
    expect(decodeAssignments("hero_headline:evil")).toEqual({});
  });
  it("splits by weight", () => {
    const exp = EXPERIMENTS.find((e) => e.id === "hero_headline")!;
    expect(pickVariant(exp, 0.1)).toBe("control");
    expect(pickVariant(exp, 0.9)).toBe("supplier");
  });
  it("every experiment has a control first and positive weights", () => {
    for (const e of EXPERIMENTS) {
      expect(e.variants.length).toBeGreaterThanOrEqual(2);
      expect(e.variants.every((v) => v.weight > 0)).toBe(true);
    }
  });
});

describe("event catalogue", () => {
  it("never lets the browser report revenue or billing events", () => {
    for (const n of ["subscription_first_payment", "subscription_renewed", "refund_completed", "checkout_started", "trial_started"] as const) {
      expect(BROWSER_EVENTS.has(n)).toBe(false);
    }
  });
  it("forwards a purchase conversion once, server-side", () => {
    expect(SERVER_FORWARDED.has("subscription_first_payment")).toBe(true);
    expect(GROWTH_EVENTS.subscription_first_payment.meta).toBe("Purchase");
    // Renewals are revenue, not new customers: never a Purchase conversion.
    expect(SERVER_FORWARDED.has("subscription_renewed")).toBe(false);
  });
});

it("prices per day honestly", () => {
  expect(perDayPrice(PLANS.STARTER.priceMonthly)).toBe(50);
  expect(PLANS.STARTER.priceMonthly / 30).toBeCloseTo(49.97, 1);
});

describe("isClientFacingPath", () => {
  it("marks an agency's proposal and voucher links as client pages", () => {
    expect(isClientFacingPath("/share/bali-ananya-rohan")).toBe(true);
    expect(isClientFacingPath("/v/abc123")).toBe(true);
  });
  it("leaves the marketing site and the app alone", () => {
    for (const p of ["/", "/pricing", "/blog/x", "/dashboard", "/trips/t1", "/shared", "/vendors"]) {
      expect(isClientFacingPath(p)).toBe(false);
    }
  });
});
