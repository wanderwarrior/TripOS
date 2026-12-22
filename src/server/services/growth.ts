import "server-only";
// Server-side growth events and attribution.
//
// recordEvent() stores a GrowthEvent once per dedupeKey (a retried webhook
// or a double click is stored once). trackServerEvent() also forwards the
// conversions in SERVER_FORWARDED to Meta and GA4 (see ad-platforms.ts), using
// the dedupeKey as the shared event id, so a browser copy of the same event
// is counted once by the platforms. Nothing here throws into the caller:
// measurement must never break signup, checkout or a webhook.

import { cookies, headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  ATTRIBUTION_MAX_AGE,
  CLICK_ID_COOKIE,
  CONVERSION_COOKIE,
  FIRST_TOUCH_COOKIE,
  LAST_TOUCH_COOKIE,
  REFERRAL_COOKIE,
  cleanReferralCode,
  cleanTouch,
  decodeCookieJson,
  encodeCookieJson,
  type ClickIds,
} from "@/lib/attribution";
import { CONSENT_COOKIE, decodeConsent } from "@/lib/consent";
import { EXPERIMENT_COOKIE, decodeAssignments } from "@/lib/experiments";
import { SERVER_FORWARDED, type GrowthEventName } from "@/lib/growth-events";
import { sendToAdPlatforms } from "./ad-platforms";
import { recordReferralSignup } from "./referrals";

export type GrowthEventInput = {
  name: GrowthEventName;
  agencyId?: string | null;
  userId?: string | null;
  anonId?: string | null;
  path?: string | null;
  /** Rupees, revenue events only. */
  value?: number | null;
  props?: Record<string, string | number | boolean | null | undefined>;
  dedupeKey?: string | null;
  /** When it really happened (e.g. a payment found by the daily reconciliation). */
  occurredAt?: Date | null;
};

/** Stores the event; false if this dedupeKey was already stored. */
export async function recordEvent(e: GrowthEventInput): Promise<boolean> {
  try {
    await prisma.growthEvent.create({
      data: {
        name: e.name,
        agencyId: e.agencyId ?? null,
        userId: e.userId ?? null,
        anonId: e.anonId ?? null,
        path: e.path ?? null,
        value: e.value == null ? null : Math.round(e.value),
        props: e.props ? (JSON.parse(JSON.stringify(e.props)) as Prisma.InputJsonValue) : undefined,
        dedupeKey: e.dedupeKey ?? null,
        ...(e.occurredAt ? { createdAt: e.occurredAt } : {}),
      },
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
    console.warn("[growth] event not stored", e.name, err instanceof Error ? err.message : "");
    return false;
  }
}

/**
 * Record a product or billing event and, for conversions, tell the ad
 * platforms (only with the agency's advertising consent at signup).
 */
export async function trackServerEvent(e: GrowthEventInput & { currency?: string; transactionId?: string }): Promise<boolean> {
  const fresh = await recordEvent(e);
  // Ad platforms only take recent events (GA4: 72 hours); older finds are stored only.
  const recent = !e.occurredAt || Date.now() - e.occurredAt.getTime() < 48 * 3600_000;
  if (fresh && recent && e.agencyId && SERVER_FORWARDED.has(e.name)) {
    await sendToAdPlatforms({
      name: e.name,
      agencyId: e.agencyId,
      eventId: e.dedupeKey ?? `${e.name}:${e.agencyId}:${Date.now()}`,
      value: e.value ?? undefined,
      currency: e.currency ?? "INR",
      transactionId: e.transactionId,
    }).catch((err) => console.warn("[growth] ad platforms", e.name, err instanceof Error ? err.message : ""));
  }
  return fresh;
}

/** Record the first occurrence of a milestone per agency (e.g. first itinerary). */
export async function trackMilestone(name: GrowthEventName, agencyId: string, userId?: string | null, props?: GrowthEventInput["props"]) {
  const dedupeKey = `${name}:${agencyId}`;
  try {
    // Most calls are repeats: a cheap read avoids a failing insert each time.
    if (await prisma.growthEvent.findUnique({ where: { dedupeKey }, select: { id: true } })) return false;
  } catch {
    return false;
  }
  return trackServerEvent({ name, agencyId, userId, props, dedupeKey });
}

/**
 * At signup: saves where the agency came from (from the visitor's cookies),
 * the referral that brought it, and the experiments it saw, then records
 * registration_completed and asks the browser to report it with the same id.
 */
export async function recordSignup(agencyId: string, userId: string, meta: { email: string; phone?: string | null; method: "password" | "google" }) {
  try {
    const jar = await cookies();
    const consent = decodeConsent(jar.get(CONSENT_COOKIE)?.value) ?? { analytics: false, ads: false };
    const first = cleanTouch(decodeCookieJson(jar.get(FIRST_TOUCH_COOKIE)?.value));
    const last = cleanTouch(decodeCookieJson(jar.get(LAST_TOUCH_COOKIE)?.value)) ?? first;
    const rawIds = decodeCookieJson<ClickIds>(jar.get(CLICK_ID_COOKIE)?.value) ?? {};
    const ids: ClickIds = {};
    for (const k of ["gclid", "gbraid", "wbraid", "fbclid", "fbc", "fbp", "ga"] as const) {
      const v = rawIds[k];
      if (typeof v !== "string" || v.length > 200) continue;
      if (k === "ga" ? consent.analytics : consent.ads) ids[k] = v;
    }
    // Meta requires the browser's user agent on website events. Trial and
    // payment events come later from Razorpay's servers, so keep this one.
    if (consent.ads) {
      const ua = (await headers()).get("user-agent")?.trim();
      if (ua) ids.ua = ua.slice(0, 400);
    }
    const referral = cleanReferralCode(jar.get(REFERRAL_COOKIE)?.value);
    const experiments = decodeAssignments(jar.get(EXPERIMENT_COOKIE)?.value);
    const at = (t: typeof first) => (t ? new Date(t.at) : null);
    await prisma.marketingAttribution.upsert({
      where: { agencyId },
      update: {},
      create: {
        agencyId,
        firstSource: first?.source ?? "direct",
        firstMedium: first?.medium ?? "none",
        firstCampaign: first?.campaign,
        firstContent: first?.content,
        firstTerm: first?.term,
        firstLanding: first?.landing,
        firstReferrer: first?.referrer,
        firstAt: at(first),
        lastSource: last?.source ?? "direct",
        lastMedium: last?.medium ?? "none",
        lastCampaign: last?.campaign,
        lastContent: last?.content,
        lastTerm: last?.term,
        lastLanding: last?.landing,
        lastReferrer: last?.referrer,
        lastAt: at(last),
        clickIds: Object.keys(ids).length ? ids : undefined,
        experiments: Object.keys(experiments).length ? experiments : undefined,
        adConsent: consent.ads,
        referralCode: referral,
      },
    });
    if (referral) await recordReferralSignup({ code: referral, agencyId, email: meta.email, phone: meta.phone ?? null });
    const eventId = `registration_completed:${agencyId}`;
    await trackServerEvent({
      name: "registration_completed",
      agencyId,
      userId,
      dedupeKey: eventId,
      props: { method: meta.method, source: last?.source ?? "direct", medium: last?.medium ?? "none", campaign: last?.campaign ?? null },
    });
    // The browser reports the same conversion (pixel / gtag) with this id.
    jar.set(CONVERSION_COOKIE, encodeCookieJson({ name: "registration_completed", id: eventId }), {
      path: "/",
      maxAge: 3600,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    // Attribution cookies have done their job.
    for (const c of [FIRST_TOUCH_COOKIE, LAST_TOUCH_COOKIE, CLICK_ID_COOKIE, REFERRAL_COOKIE]) jar.set(c, "", { path: "/", maxAge: 0 });
  } catch (err) {
    console.warn("[growth] signup attribution not saved", err instanceof Error ? err.message : "");
  }
}

export { ATTRIBUTION_MAX_AGE };
