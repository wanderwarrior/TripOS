# Growth engine: tracking, revenue, onboarding, lifecycle

What this branch adds to tripOS, how to switch each part on, and how to deploy
and roll it back. Written for the founder.

Ground rules, enforced in code and copy:

- **Revenue is only what Razorpay confirmed.** The payment ledger reads paid
  invoices back from Razorpay with our own keys. Nothing from the browser
  counts as revenue. The purchase conversion is sent once per payment id.
- **Numbers say what they are.** The owner dashboard tags every figure as
  *Actual* (ledger or live subscription rows), *Counted* (events we logged) or
  *Estimate* (derived, with its inputs). Thin data shows "Not enough data".
- **No fabricated proof.** No invented testimonials, customer counts, scarcity
  or time savings. Samples are fictional and labelled. The "Popular" badge on
  Pro is now "Best for 4+ people" (Starter has 3 seats).
- **Privacy.** Ad and analytics tags load only after consent, only on the
  public site (an allowlist), never in the app or on client proposal links.
  Ad platforms never receive trip contents, supplier documents or anything
  about an agency's clients.

## 1. Audit: what was already there, and what changed

| Area | Before this branch | Now |
|---|---|---|
| Supplier PDF → proposal, package options | Built (PR #29, draft) | Marketed on ad pages, use cases, SEO pages, onboarding, lifecycle email |
| Homepage, designs gallery, comparison, FAQ | Present | Hero headline + CTA A/B tests (off until enabled); ₹50/day framing; factual plan badge |
| Pricing page | Present | About ₹50 a day (₹1,499 ÷ 30), "Which plan fits?", risk reducers tied to real billing behaviour, tracked CTAs |
| Billing (Razorpay subscriptions, verified webhooks, trial mandate) | Present, live | Payment ledger (first payment, renewals, refunds), payment history with Razorpay receipts, failed-payment tracking (`pastDueAt`), cancellation reason, promo codes via Razorpay offers |
| Analytics | PostHog only, one consent switch | Consent per purpose (analytics / advertising), Consent Mode v2, GTM or GA4 + Google Ads + Meta Pixel, server-side Meta CAPI and GA4 Measurement Protocol, first-party funnel events |
| Attribution | None | First and last touch (UTM, click ids, referrer class incl. AI assistants), campaign/content/term, saved per agency at signup |
| Onboarding | /welcome questions → first itinerary; checklist | Sample WhatsApp enquiries, supplier PDF shortcut, one-step logo upload on the first itinerary |
| Owner console | Platform stats, 30-day funnel, feature usage | `/admin/growth`: revenue, funnel, sources, campaigns, ad spend, estimates, cohorts, quiet agencies, cancel reasons, experiments, referrals, promo codes |
| Lifecycle email | Trial reminder, plans notice | 10 lifecycle emails with dedupe, frequency limit, daily cap, retries, unsubscribe (off until enabled) |
| Referrals / promos | None | Referral codes and links, self-referral flags, rewards only after a verified first payment, given by hand; promo codes tied to Razorpay offers with real dates |
| SEO | 26 landing pages, compare hub, blog, help, sitemap, llms.txt | +4 pages (itinerary builder, AI itinerary generator, quotation software, package costing), 3 use-case pages, 3 free tools |
| Company pages | About, contact, security, changelog, legal | Status (real checks), roadmap (no dates), Academy (learning path over help articles), privacy policy section on cookies and ad measurement |

Not built (on purpose, or needs a founder decision): see section 8.

## 2. How the pieces fit

- **Events** (`GrowthEvent`, `src/lib/growth-events.ts`): one row per
  real-world event (`dedupeKey` unique). Browser events go through `/api/t`
  (bots ignored, rate-limited, whitelisted names, no identifier without
  analytics consent). Server events are written where they happen: signup,
  first itinerary, supplier PDF imported/converted, proposal previewed/shared,
  trial started, checkout started, first payment, renewal, payment failed,
  cancellation, refund. Milestones count once per agency.
- **Ad platforms** (`src/server/services/ad-platforms.ts`): conversions in
  `SERVER_FORWARDED` go to Meta CAPI (only if the agency allowed advertising
  cookies at signup; hashed email + hashed agency id) and GA4 MP (only with a
  GA client id, i.e. analytics consent). The event id equals the dedupe key
  and the browser copy uses the same id, so platforms count it once. Purchase
  is server-only. Events older than 48 hours (e.g. found by the daily
  reconciliation) are stored but not forwarded.
- **Attribution** (`src/lib/attribution.ts`, `MarketingAttribution`): set
  first-party cookies hold campaign names only (90 days); click ids only with
  advertising consent. At signup they're copied to the agency and cleared.
- **Payment ledger** (`BillingPayment`, `src/server/services/billing-ledger.ts`):
  read-only towards Razorpay. Runs on `subscription.charged` /
  `subscription.activated` webhooks, on "Refresh status" in Billing, and daily
  (also catches refunds made in the Razorpay dashboard for 60 days). The ₹1–5
  mandate authentication charge is ignored (under ₹100).
- **Experiments** (`src/lib/experiments.ts`): variant chosen on the server
  (no flicker), saved in a cookie, exposure logged once per session, copied to
  the agency at signup. The dashboard compares variants by **paid agencies**.
  All are off until switched on in `/admin/growth`.
- **Lifecycle emails** (`src/server/jobs/lifecycle-emails.ts`): see section 5.
- **Status** (`/status`, `/api/status`): database round trip, service
  configuration, and heartbeats written by the daily job and the payment
  webhook. `/api/status` returns 503 when something is down.

## 3. Database change (run before deploying)

`prisma/growth-engine.sql`: additive and idempotent (new tables, new
nullable columns, no data rewritten). It must run **after**
`prisma/supplier-import-and-options.sql` (PR #29).

1. In Neon, create a branch from production and run the file in its SQL
   editor. Check it finishes with `COMMIT`.
2. Run it on production.
3. Deploy.

Rollback of the schema is not needed for a code rollback: the old code ignores
the new tables and columns.

## 4. Environment variables

All optional; without them the related feature stays off.

| Variable | Where | What it does |
|---|---|---|
| `NEXT_PUBLIC_GTM_ID` | Vercel (all envs) | Loads Google Tag Manager after consent. If set, configure GA4/Ads/Meta inside GTM and leave the direct IDs below empty. |
| `NEXT_PUBLIC_GA4_ID` | Vercel | GA4 via gtag (when no GTM). |
| `NEXT_PUBLIC_GOOGLE_ADS_ID`, `NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL` | Vercel | Google Ads sign-up conversion (browser, advertising consent). |
| `NEXT_PUBLIC_META_PIXEL_ID` | Vercel | Meta Pixel (advertising consent). |
| `META_CAPI_ACCESS_TOKEN` | Vercel (Production only) | Meta Conversions API from the server. Secret. |
| `META_TEST_EVENT_CODE` | Vercel (Preview) | Sends CAPI events to Events Manager → Test events. Remove after testing. |
| `GA4_API_SECRET` | Vercel (Production only) | GA4 Measurement Protocol (server-side sign-up, trial, purchase, refund). Secret. |
| `LIFECYCLE_EMAILS_ENABLED` | Vercel | `true` turns lifecycle emails on. |
| `LIFECYCLE_DAILY_CAP` | Vercel | Max lifecycle emails a day (default 40; Resend free is 100/day for everything). |

Existing variables these features rely on: `AUTH_SECRET` (signs unsubscribe
links), `RESEND_API_KEY`, `CRON_SECRET`, `PLATFORM_ADMIN_EMAILS`, the
`TRIPOS_RAZORPAY_*` keys and plan ids, `NEXT_PUBLIC_APP_URL`.

## 5. Lifecycle emails

Off until `LIFECYCLE_EMAILS_ENABLED=true`. Then the daily cron sends, to agency
owners only:

| Email | Who | When |
|---|---|---|
| Getting started | New agencies | Within 2 days of signup |
| First itinerary nudge | No trip yet | Days 2–6 |
| Supplier PDF intro | Has trips, no supplier import, trial or paid | Day 4+ |
| Checkout reminder | Picked a plan, didn't approve autopay | 1–7 days after |
| Payment failed (billing) | Subscription past due | Within 10 days |
| Options discovery | 3+ trips, never used options | Once |
| Seats upgrade | Starter with all 3 seats used | At most monthly |
| Quiet paying agency | Paid, no trip in 21 days | At most monthly |
| Cancellation feedback | Paid agency stopped renewal | Once per stop |
| Referral invite | Paid for 30+ days | Once |

Safeguards: one email per kind per agency (or period) through `EmailLog`,
claimed before sending; at most one product email per person every 3 days;
the daily cap; failed sends retried up to 3 times; signed unsubscribe link and
RFC 8058 one-click header. The payment-failed notice is a billing email and is
sent even to people who unsubscribed from tips. Trial and renewal reminders
stay in the existing billing job; Razorpay also emails customers about
charges (`customer_notify: 1`).

**WhatsApp lifecycle messages are not built.** They need the WhatsApp Business
API (currently behind `NEXT_PUBLIC_ENABLE_WHATSAPP_API`) and Meta-approved
templates for each message. Click-to-chat links (`wa.me`) are used for sharing
only.

## 6. Founder setup outside tripOS

1. **Google Analytics 4**: create a property and web stream for
   thetripos.com; copy the measurement id (`G-…`). Under the stream, create a
   Measurement Protocol API secret (`GA4_API_SECRET`). Mark `sign_up`,
   `trial_start` and `purchase` as key events. Turn off "Enhanced measurement →
   page changes based on browser history events" (tripOS sends page views
   itself, only on public pages).
2. **Google Ads**: link GA4 and import the `purchase` key event as the main
   conversion (value from the event). Optionally create a "Sign-up"
   conversion action and copy its label (`NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL`)
   and the `AW-…` id. Turn on auto-tagging (gclid).
3. **Meta**: in Events Manager create a dataset/pixel (`NEXT_PUBLIC_META_PIXEL_ID`),
   generate a Conversions API access token (`META_CAPI_ACCESS_TOKEN`), use the
   Test events code on a preview deploy first. Events used: `Lead`
   (sign-up started), `CompleteRegistration`, `StartTrial`, `InitiateCheckout`,
   `Purchase`, `ViewContent` (pricing). Check deduplication in Events Manager
   (browser + server share the event id).
4. **GTM (optional instead of 3 direct tags)**: set `NEXT_PUBLIC_GTM_ID`; tripOS
   pushes `page_view` and the events above to the dataLayer with `event_id`.
   Keep Consent Mode on in GTM; do not add history-change triggers.
5. **Razorpay**: keep the subscription webhook subscribed to
   `subscription.authenticated`, `activated`, `charged`, `pending`, `halted`,
   `cancelled`, `completed`. For a promo, create an offer "applicable on
   subscriptions" and copy its `offer_…` id into Owner console → Growth →
   Promo codes, with a real end date.
6. **Resend**: thetripos.com is already verified. Watch the 100/day limit
   before raising `LIFECYCLE_DAILY_CAP`.
7. **Uptime**: point a free monitor (e.g. UptimeRobot) at
   `https://thetripos.com/api/status` with keyword `"status":"operational"`.
8. **Search Console**: resubmit `https://thetripos.com/sitemap.xml` (new
   pages: tools, use cases, academy, roadmap, 4 SEO pages).

## 7. Marketing setup you do by hand

- **Ad landing pages**: send Google/Meta ads to `/lp/supplier-pdf`,
  `/lp/whatsapp-enquiry` or `/lp/package-options` (not indexed). Tag every ad
  URL: `utm_source=google|meta`, `utm_medium=cpc|paid_social`,
  `utm_campaign=<name>`, `utm_content=<creative>`. Paid media are recognised by
  medium `cpc`, `ppc`, `paid`, `paid_social`, `display` or `cpm`.
- **Ad spend**: enter each month's spend per channel in Owner console →
  Growth → Ad spend. CAC and ROI use only what you enter.
- **Experiments**: switch on one at a time; judge by paid agencies, not clicks.
- **Referral reward**: set the wording in Owner console → Growth → Referrals;
  give rewards by hand (e.g. a Razorpay offer or a manual credit) only for
  referrals marked Qualified, and look at the flags first.
- **Roadmap**: `/roadmap` lists only work in progress or being explored, with
  no dates. Review it before launch and keep it current.

## 8. Not built, and why

- **Annual plans and self-serve plan switching**: annual prices exist in
  `PLANS`, but billing verifies monthly Razorpay plans only. Adding them changes
  live billing (new Razorpay plans, `verifyPlan`, proration) and should be
  tested end to end in Razorpay test mode with the founder. Listed as
  "Exploring" on the roadmap.
- **WhatsApp lifecycle messages**: see section 5.
- **Automatic ad spend import** from Google/Meta APIs: needs API access and
  developer tokens; manual entry keeps cost at ₹0.
- **Google Ads offline conversion upload by API**: GA4 import covers it
  without extra credentials.
- **Founding Agency Program**: unchanged. Its deadline (31 July 2026) has
  passed and its prices (₹2,499/₹4,999) are above the standard Starter price,
  so it doesn't show. Decide whether to retire or relaunch it; the files have
  uncommitted work in the main checkout.

## 9. Deploy and roll back

Deploy (after PR #29 is merged and its SQL has run):

1. Run `prisma/growth-engine.sql` (section 3).
2. Merge the PR; Vercel deploys.
3. Smoke test on production: `/`, `/pricing`, `/status`, `/api/status`, one
   `/lp/…`, `/tools/package-cost-calculator`, sign-in, `/settings/billing`,
   `/admin/growth`.
4. Add the env vars from section 4 one group at a time (redeploy after
   `NEXT_PUBLIC_*` changes), checking GA4 DebugView / Meta Test events.
5. Turn on lifecycle emails last.

Roll back: Vercel → Deployments → promote the previous deployment. No data
migration is needed; the new tables are simply unused. To stop only the
tracking, remove the `NEXT_PUBLIC_*` tag ids and redeploy; to stop lifecycle
emails, unset `LIFECYCLE_EMAILS_ENABLED`.

## 10. Production readiness checklist

- [ ] `supplier-import-and-options.sql`, then `growth-engine.sql`, ran on a Neon branch, then production
- [ ] PR #29 merged first; this PR rebased and green
- [ ] Smoke test passed on the production deploy (section 9)
- [ ] Razorpay webhook events include `subscription.charged`
- [ ] First real payment appears in Billing → Payment history and in `/admin/growth` as Actual revenue
- [ ] Consent banner: Decline loads no tags (check the Network tab); Accept loads them
- [ ] GA4 DebugView / Meta Test events show sign-up with matching event ids
- [ ] `/status` all green; uptime monitor set
- [ ] Privacy policy reviewed (section "Cookies, analytics & advertising measurement")
- [ ] Roadmap wording reviewed
- [ ] Lifecycle emails: preview one of each in Resend after enabling, with `LIFECYCLE_DAILY_CAP` low at first

## 11. What was tested

Unit tests (`npm test`, 228 passing) cover consent parsing, attribution
cookies, the experiment split, the payment ledger (first payment, renewal,
refund, duplicate webhooks, other subscriptions' invoices ignored), event
dedupe, lifecycle email eligibility and caps, and checkout with a promo offer.

A local browser run against a production build (`next build && next start`,
demo database, every request to Google or Meta blocked and recorded) checked:

- all new public pages return 200; ad landing pages are `noindex` and left out
  of the sitemap; the calculator matches the app's pricing maths
- no tag requests before consent or after Decline; Accept requests GA4 and the
  Meta pixel; client proposal links load no tags even with consent
- a visit from a Google ad through a referral link, then sign-up: first touch,
  click id, experiment variant and referral saved on the agency; referral
  flagged for a shared company email domain; attribution cookies cleared; the
  browser sign-up conversion fires once on `/welcome`
- welcome step: three labelled sample enquiries fill the brief; supplier PDF
  shortcut present
- Billing → Payment history renders from the ledger; `/admin/growth` shows it
  as Actual revenue; ad spend, experiments and promo codes save and clean up
- unsubscribe: bad token refused, one-click POST opts out, page opts back in
- daily job runs with the right secret only; `/status` shows its heartbeat
- the beacon refuses revenue events, bots and duplicates, and drops query strings

The existing supplier-import, Kashmir and showcase browser suites were re-run
against the same build with no regressions (75, 15 and 14 checks).
