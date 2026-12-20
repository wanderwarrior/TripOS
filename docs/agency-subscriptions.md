# TripOS agency subscriptions

This branch is a release candidate. It requires a schema update and an independent TripOS Razorpay merchant account. Do not deploy it with missing credentials. In that case the checkout page directs owners to Contact and new agencies cannot self-activate.

## Customer experience

Each new agency signs up, answers three questions in /welcome and generates one free itinerary with either creation form. The trip page shows day 1 and blurs the rest (later days are trimmed on the server, not just hidden). Editing, proposal sharing, PDFs and new trips need a 7-day free trial or a plan.

The trial is an autopay mandate. The owner must pick Starter or Pro (nothing is preselected), tick the consent box and approve a Razorpay subscription whose start_at is now + 7 days. Razorpay may run a small refundable authentication charge; nothing else is charged until start_at. The approved ("authenticated") mandate grants the trial only once the webhook confirms it, capped at 7 days plus a minute. One trial per agency (an undated preview with no firstPaidAt). The trial includes Pro features with up to 100 AI itineraries (founder confirmed this cap on 20 Dec 2026); legacy dated trials keep unlimited generations. A reminder email goes to the owners about two days before the first charge. Cancelling during the trial costs nothing and keeps access to the trial end; restarting autopay keeps the original end date. On day 7 the first charge activates the plan. Access holds for 36 hours while that charge settles; a failed charge moves the agency to PAST_DUE and locks delivery. Deleting the itinerary does not reset the allowance. Existing dated trials retain access through their end date and may set up autopay early, with the first charge on that end date. Existing agencies without a plan get a launch grace window (BILLING_GRACE_UNTIL) and a one-time email; new signups never get the grace. Previously issued customer links remain available. Screen capture and manual copying are possible. The public demo is limited to a one-day sample with best-effort IP throttling.

Starter costs ₹1,499 monthly for up to three users and 100 full AI itinerary generations per calendar month in India. Pro costs ₹4,999 monthly for up to 15 users with unlimited itinerary generations. Checkout requests 60 monthly cycles, with cancellation available in Billing. Annual checkout is disabled. The owner must approve the mandate. Only a verified paid period, or a verified trial mandate, unlocks delivery.

## Self-service checks

The homepage and Help contain a four-step exercise. It uses local sample values and creates no CRM records. The offline guide is the same exercise with a replay button in place of the website signup link.

1. Try the demo on a phone and desktop. Set a ₹60,000 cost and 15% markup. The client total should be ₹69,000. Check that the agency retains the full preview allowance.
2. Submit an anonymous enquiry in the public sample widget, then use its signup button in the same tab. The brief should be editable in the new dashboard. It is handed off once through session storage, with a 30-minute expiry. Storage-disabled browsers can paste it again.
3. Generate a preview, select a style and reopen the trip. Check the design persists after signup, reload and upgrade. Existing trips keep their original branding until changed. The six presets use the three existing rendering layouts. Compare on-screen preview, public link and PDF.
4. On the first paid quote, set actual supplier costs and markup, save, review the client view and use Share link. No staff assistance or messaging integration should be necessary.
5. Confirm signup, saved preview, plan click, checkout and verified payment appear in the admin panel. Counts are unique agencies in a rolling 30-day signup group. Payment is counted even if the agency reached billing directly. Checkout over 24 hours without a first payment is a follow-up signal, not proof of abandonment. Revenue is a list-price estimate for renewing online plans. It excludes manual plans, scheduled cancellations and expired periods. Anonymous samples use existing consent-aware analytics only if configured. No automated outreach is enabled.

## Deployment sequence

1. Create a dedicated TripOS merchant account and enable Razorpay Subscriptions. Keep travel agency collection credentials separate. In test mode create two INR plans with monthly interval 1. Use ₹1,499 and ₹4,999. The API checks for 149900 and 499900 paise respectively. Confirm final tax treatment, invoice handling, cancellation policy and support details before accepting payments.
2. Apply prisma/subscription-preview.sql to an isolated staging database before running the new build. It adds preview, conversion and billing usage fields to Subscription and a per-trip proposalStyle to Trip. Confirm existing dated trials and paid rows are unchanged. Ensure both database URLs point to staging.
3. Set the following private environment variables in the hosting dashboard. Use test values in preview and separate live values in production. Never paste secrets into chat or commit them.

   - TRIPOS_RAZORPAY_KEY_ID
   - TRIPOS_RAZORPAY_KEY_SECRET
   - TRIPOS_RAZORPAY_STARTER_PLAN_ID
   - TRIPOS_RAZORPAY_PRO_PLAN_ID
   - TRIPOS_RAZORPAY_WEBHOOK_SECRET
   - CRON_SECRET (random string; Vercel Cron sends it as a Bearer token to /api/cron/billing, scheduled daily at 10:00 IST in vercel.json)
   - BILLING_GRACE_UNTIL (ISO date). Founder decision, 20 Dec 2026: launch day + 7 days, at 23:59 IST. For example, a 3 Jan 2027 launch gives 2027-01-10T18:29:00Z. Until then, existing agencies without a plan keep delivering and receive one notice email. If it is unset, they are locked immediately.
   - RESEND_API_KEY and EMAIL_FROM (already used; required for the trial reminder and launch notice)

4. Register /api/webhooks/subscriptions on the staging HTTPS origin, reachable by Razorpay. Subscribe to all subscription lifecycle events, including authenticated, activated, charged, pending, halted, cancelled, paused, resumed and completed. Use a separate signing secret. Production endpoint is https://thetripos.com/api/webhooks/subscriptions.
5. Test signup, the /welcome flow, the blurred first itinerary and the plan picker. In Razorpay test mode, approve a mandate and check: the trial starts only after the authenticated webhook; the subscription's start_at is 7 days out; Billing shows the first-charge date; cancel during the trial keeps access and charges nothing; a second checkout keeps the original end date; the reminder email (call /api/cron/billing with the Bearer secret after moving the test trial end to two days out on staging). Then test both creation forms, a second attempt, link generation, PDFs, Google and WhatsApp restrictions. Verify successful and abandoned checkout, first charge, renewal, duplicate callbacks, failed payment, recovery and cancellation using Razorpay test mode. Verify new paid access to the original trip and absence of duplicate subscriptions. Verify existing agency collection links separately.
6. After successful staging verification, back up the production database and apply the additive SQL. Set BILLING_GRACE_UNTIL to launch day + 7 days before promotion, so existing agencies are not locked the moment the build goes live. Confirm the cron appears under the Vercel project's Cron Jobs. Configure live plans, keys and the production webhook before promotion. Monitor webhook errors and verify the live domain. Never initiate a live charge without the account owner's approval.

## Recovery

An uncertain create response leaves a creating_ reference in Subscription.providerSubId. Match that reference to the Razorpay subscription notes and agencyId in the merchant dashboard. Restore the corresponding sub_ ID and refresh billing. Clear the reference only after confirming no subscription exists. Similarly, check for a saved trip before returning a preview credit after a server interruption. Reverting app code does not cancel mandates. Keep webhook reconciliation running for any paying agencies and retain the added columns.

## Reproduce local checks

Run npm ci, generate the Prisma client, then run npm test, npm run typecheck, npm run lint and npm run build. For the optional local database and DOM suites use a disposable checkout with no live secrets.

```sh
npm install --no-save --package-lock=false @electric-sql/pglite@0.4.3 jsdom@24.1.3
TZ=Asia/Kolkata QA_UPGRADE=1 node scripts/qa/run.mjs
TZ=UTC node_modules/.bin/vitest run --config scripts/qa/local.config.mjs
node_modules/.bin/vitest run --config scripts/qa/extended.config.mjs
```

The local adapter runs in memory. Provider responses and authentication are simulated. Staging tests with the actual payment provider are still required.
