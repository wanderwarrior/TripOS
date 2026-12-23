import "server-only";
// Server-side conversions for ad platforms:
//   - Meta Conversions API (META_PIXEL_ID + META_CAPI_ACCESS_TOKEN), only if
//     the agency's owner gave advertising consent before signing up;
//   - GA4 Measurement Protocol (NEXT_PUBLIC_GA4_ID + GA4_API_SECRET), only if
//     they gave analytics consent (we then hold their GA client id).
// Google Ads counts these by importing the GA4 events as conversions.
//
// What leaves tripOS: the event name, time, our event id, a value for
// payments, a SHA-256 hash of the owner's email and of the agency id (Meta
// matching), ad click ids from the original visit, and for Meta the signup
// browser's user agent (required on website events). Never itinerary,
// supplier, traveller or invoice content. No env, no consent: nothing is sent.

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { BROWSER_REPORTED_TO_GA4, GROWTH_EVENTS, type GrowthEventName } from "@/lib/growth-events";
import type { ClickIds } from "@/lib/attribution";

const sha256 = (v: string) => createHash("sha256").update(v.trim().toLowerCase()).digest("hex");

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "https://thetripos.com").replace(/\/$/, "");
}

export type AdEvent = {
  name: GrowthEventName;
  agencyId: string;
  /** Shared with the browser copy of the event, for de-duplication. */
  eventId: string;
  value?: number;
  currency?: string;
  transactionId?: string;
  time?: Date;
};

export function metaConfigured() {
  return !!(process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID) && !!process.env.META_CAPI_ACCESS_TOKEN;
}
export function ga4Configured() {
  return !!process.env.NEXT_PUBLIC_GA4_ID && !!process.env.GA4_API_SECRET;
}

/** Request bodies, exported for tests. */
export function metaPayload(e: AdEvent, ctx: { email: string | null; ids: ClickIds }) {
  const meta = GROWTH_EVENTS[e.name].meta;
  if (!meta) return null;
  const user_data: Record<string, unknown> = { external_id: [sha256(e.agencyId)] };
  if (ctx.email) user_data.em = [sha256(ctx.email)];
  if (ctx.ids.fbc) user_data.fbc = ctx.ids.fbc;
  if (ctx.ids.fbp) user_data.fbp = ctx.ids.fbp;
  // Required by Meta for action_source "website".
  if (ctx.ids.ua) user_data.client_user_agent = ctx.ids.ua;
  const custom_data: Record<string, unknown> = {};
  if (e.value != null) {
    custom_data.value = e.value;
    custom_data.currency = e.currency ?? "INR";
  }
  return {
    data: [
      {
        event_name: meta,
        event_time: Math.floor((e.time ?? new Date()).getTime() / 1000),
        event_id: e.eventId,
        action_source: "website",
        event_source_url: `${appUrl()}/`,
        user_data,
        ...(Object.keys(custom_data).length ? { custom_data } : {}),
      },
    ],
    ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
  };
}

export function ga4Payload(e: AdEvent, clientId: string) {
  const ga4 = GROWTH_EVENTS[e.name].ga4;
  // The browser already sent this one to GA4, which would count a second copy.
  if (!ga4 || BROWSER_REPORTED_TO_GA4.has(e.name)) return null;
  const params: Record<string, unknown> = { engagement_time_msec: 1, event_id: e.eventId };
  if (e.value != null) {
    params.value = e.value;
    params.currency = e.currency ?? "INR";
  }
  if (e.transactionId) params.transaction_id = e.transactionId;
  return {
    client_id: clientId,
    timestamp_micros: (e.time ?? new Date()).getTime() * 1000,
    events: [{ name: ga4, params }],
  };
}

async function post(url: string, body: unknown, label: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
    cache: "no-store",
  });
  if (!res.ok) console.warn(`[ads] ${label} rejected`, res.status);
}

export async function sendToAdPlatforms(e: AdEvent): Promise<void> {
  if (!metaConfigured() && !ga4Configured()) return;
  const attr = await prisma.marketingAttribution.findUnique({
    where: { agencyId: e.agencyId },
    select: { adConsent: true, clickIds: true },
  });
  if (!attr) return;
  const ids = (attr.clickIds ?? {}) as ClickIds;
  const jobs: Promise<void>[] = [];
  if (metaConfigured() && attr.adConsent) {
    const owner = await prisma.membership.findFirst({
      where: { agencyId: e.agencyId, role: "OWNER" },
      orderBy: { createdAt: "asc" },
      select: { user: { select: { email: true } } },
    });
    const body = metaPayload(e, { email: owner?.user.email ?? null, ids });
    const pixel = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID;
    if (body) {
      jobs.push(post(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(process.env.META_CAPI_ACCESS_TOKEN!)}`, body, `meta ${e.name}`));
    }
  }
  if (ga4Configured() && ids.ga) {
    const body = ga4Payload(e, ids.ga);
    if (body) {
      const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(process.env.NEXT_PUBLIC_GA4_ID!)}&api_secret=${encodeURIComponent(process.env.GA4_API_SECRET!)}`;
      jobs.push(post(url, body, `ga4 ${e.name}`));
    }
  }
  await Promise.allSettled(jobs);
}
