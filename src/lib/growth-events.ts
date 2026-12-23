// The funnel and billing events tripOS records, in one place. Each event has
// a first-party name (stored in GrowthEvent for the owner's dashboard) and,
// where it helps ad optimisation, the name Google Analytics 4 and Meta use.
//
// Revenue events come only from verified server-side payment data
// (BillingPayment), never from the browser.

export type GrowthEventName =
  | "landing_page_viewed"
  | "cta_clicked"
  | "pricing_viewed"
  | "registration_started"
  | "registration_completed"
  | "agency_profile_completed"
  | "first_itinerary_generated"
  | "supplier_pdf_imported"
  | "supplier_pdf_converted"
  | "proposal_previewed"
  | "proposal_shared"
  | "trial_started"
  | "checkout_started"
  | "subscription_first_payment"
  | "subscription_renewed"
  | "subscription_upgraded"
  | "subscription_downgraded"
  | "subscription_cancelled"
  | "payment_failed"
  | "refund_completed"
  | "experiment_exposure"
  | "tool_used"
  | "referral_signup";

type EventDef = {
  label: string;
  /** May be sent from the browser to /api/t (no account needed, no value). */
  browser?: boolean;
  /** GA4 event name (recommended names where one exists). */
  ga4?: string;
  /** Meta standard event; omitted = not sent to Meta at all. */
  meta?: string;
};

export const GROWTH_EVENTS: Record<GrowthEventName, EventDef> = {
  landing_page_viewed: { label: "Landing page viewed", browser: true },
  cta_clicked: { label: "CTA clicked", browser: true, ga4: "cta_click" },
  pricing_viewed: { label: "Pricing viewed", browser: true, ga4: "view_pricing", meta: "ViewContent" },
  registration_started: { label: "Registration started", browser: true, ga4: "sign_up_start", meta: "Lead" },
  registration_completed: { label: "Registration completed", ga4: "sign_up", meta: "CompleteRegistration" },
  agency_profile_completed: { label: "Agency profile completed", ga4: "agency_profile_completed" },
  first_itinerary_generated: { label: "First itinerary generated", ga4: "first_itinerary" },
  supplier_pdf_imported: { label: "Supplier PDF imported", ga4: "supplier_import" },
  supplier_pdf_converted: { label: "Supplier PDF converted", ga4: "supplier_import_converted" },
  proposal_previewed: { label: "Proposal previewed", ga4: "proposal_preview" },
  proposal_shared: { label: "Proposal shared", ga4: "proposal_share" },
  trial_started: { label: "Trial started", ga4: "trial_start", meta: "StartTrial" },
  checkout_started: { label: "Checkout started", ga4: "begin_checkout", meta: "InitiateCheckout" },
  subscription_first_payment: { label: "First verified payment", ga4: "purchase", meta: "Purchase" },
  subscription_renewed: { label: "Subscription renewed", ga4: "subscription_renewed" },
  subscription_upgraded: { label: "Subscription upgraded", ga4: "subscription_upgraded" },
  subscription_downgraded: { label: "Subscription downgraded", ga4: "subscription_downgraded" },
  subscription_cancelled: { label: "Subscription cancelled", ga4: "subscription_cancelled" },
  payment_failed: { label: "Payment failed", ga4: "payment_failed" },
  refund_completed: { label: "Refund completed", ga4: "refund" },
  experiment_exposure: { label: "Experiment exposure", browser: true },
  tool_used: { label: "Free tool used", browser: true, ga4: "tool_used" },
  referral_signup: { label: "Referred signup" },
};

export const BROWSER_EVENTS = new Set(
  (Object.keys(GROWTH_EVENTS) as GrowthEventName[]).filter((n) => GROWTH_EVENTS[n].browser)
);

/** Sent server-side to ad platforms (Meta Conversions API, GA4 Measurement Protocol). */
export const SERVER_FORWARDED = new Set<GrowthEventName>([
  "registration_completed",
  "first_itinerary_generated",
  "supplier_pdf_converted",
  "proposal_shared",
  "trial_started",
  "checkout_started",
  "subscription_first_payment",
  "refund_completed",
]);

/**
 * Conversions the browser also reports to GA4 (marketing-tags.tsx reads the
 * conversion cookie on /welcome). GA4 does not de-duplicate by event id, so the
 * server must not send these through the Measurement Protocol as well, or every
 * signup counts twice. Meta still gets both copies: it de-duplicates by event id.
 */
export const BROWSER_REPORTED_TO_GA4 = new Set<GrowthEventName>(["registration_completed"]);

/** Reasons offered when an owner cancels (optional; stored on the event). */
export const CANCEL_REASONS = [
  { id: "too_expensive", label: "Too expensive for us right now" },
  { id: "not_enough_use", label: "We don't create enough itineraries" },
  { id: "missing_feature", label: "A feature we need is missing" },
  { id: "hard_to_use", label: "Too hard to set up or use" },
  { id: "switched_tool", label: "Switching to another tool" },
  { id: "business_paused", label: "Business is paused or closed" },
  { id: "other", label: "Something else" },
] as const;
