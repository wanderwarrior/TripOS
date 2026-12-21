// SaaS plan catalogue for tripOS itself — the tiers agencies subscribe
// to. Pure config (no server imports) so the pricing page, billing page and
// gating engine all read from one source of truth. Prices are in INR.

import type { PlanTier } from "@prisma/client";

export const TRIAL_DAYS = 14;

/** New agencies: free days after the owner approves the autopay mandate. */
export const TRIAL_MANDATE_DAYS = 7;
/** Courtesy reminder this many days before the first charge. */
export const TRIAL_REMINDER_DAYS_BEFORE = 2;

export type PlanFeatures = {
  /** Analytics dashboard (/reports). */
  reports: boolean;
  /** WhatsApp automation rules — custom plans only (see lib/features). */
  automations: boolean;
};

export type PlanDef = {
  tier: PlanTier;
  name: string;
  tagline: string;
  /** Monthly price in INR. 0 for trial. */
  priceMonthly: number;
  /** Annual price in INR (per year) — two months free vs monthly. */
  priceAnnual: number;
  /** Max active team members (seats). */
  seats: number;
  /** AI itinerary generations allowed per month. null = unlimited. */
  aiItinerariesPerMonth: number | null;
  /** Supplier quotes read by AI per month (PDF / scan / text import). */
  supplierImportsPerMonth: number;
  features: PlanFeatures;
  highlights: string[];
};

export const PLANS: Record<PlanTier, PlanDef> = {
  // Legacy, dated trials only. Undated previews are limited by the entitlement service.
  TRIAL: {
    tier: "TRIAL",
    name: "Trial",
    tagline: "Full access while you explore.",
    priceMonthly: 0,
    priceAnnual: 0,
    seats: 15,
    aiItinerariesPerMonth: null,
    supplierImportsPerMonth: 200,
    features: { reports: true, automations: false },
    highlights: [
      "Everything in Pro",
      `${TRIAL_DAYS} days free`,
    ],
  },
  STARTER: {
    tier: "STARTER",
    name: "Starter",
    tagline: "For solo agents and small teams.",
    priceMonthly: 1499,
    priceAnnual: 14990,
    seats: 3,
    aiItinerariesPerMonth: 100,
    supplierImportsPerMonth: 30,
    features: { reports: false, automations: false },
    highlights: [
      "Up to 3 team members",
      "100 AI itineraries / month",
      "30 supplier quote imports / month",
      "Budget · Standard · Premium options",
      "Branded proposals & PDFs",
      "Quotes, bookings & GST invoices",
      "One-tap WhatsApp sharing",
      "Online payment collection",
    ],
  },
  PRO: {
    tier: "PRO",
    name: "Pro",
    tagline: "For growing agencies that run on data.",
    priceMonthly: 4999,
    priceAnnual: 49990,
    seats: 15,
    aiItinerariesPerMonth: null,
    supplierImportsPerMonth: 200,
    features: { reports: true, automations: false },
    highlights: [
      "Up to 15 team members",
      "Everything in Starter, plus:",
      "Unlimited AI itineraries",
      "200 supplier quote imports / month",
      "Reports & analytics dashboard",
      "Priority support",
    ],
  },
};

/** Supplier imports an undated preview agency may try before picking a plan. */
export const PREVIEW_SUPPLIER_IMPORTS = 2;
/** Autopay free trials: capped like Starter so a ₹0 mandate can't buy unlimited AI reads. */
export const TRIAL_SUPPLIER_IMPORTS = 10;

/** Tiers an agency can actually pay for (excludes TRIAL). */
export const PAID_PLANS: PlanTier[] = ["STARTER", "PRO"];

/** Plans shown on the public pricing page, in display order. */
export const PRICING_ORDER: PlanTier[] = ["STARTER", "PRO"];

/** A monthly price per day of a 30-day month, rounded (₹1,499 → ₹50). */
export function perDayPrice(monthlyRupees: number): number {
  return Math.round(monthlyRupees / 30);
}

/** Factual plan recommendation, by team size (Starter has 3 seats). */
export const RECOMMENDED_BADGE: Partial<Record<PlanTier, string>> = { PRO: "Best for 4+ people" };

export function formatPlanPrice(rupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}

export const standardStarterPrice = formatPlanPrice(PLANS.STARTER.priceMonthly);
export const standardProPrice = formatPlanPrice(PLANS.PRO.priceMonthly);
