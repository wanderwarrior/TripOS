ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "previewUsedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "generationMonth" TEXT,
  ADD COLUMN IF NOT EXISTS "generationCount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "previewSignupAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "previewReadyAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "upgradeOpenedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "checkoutStartedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "firstPaidAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "renewalStoppedAt" TIMESTAMP(3);
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "proposalStyle" TEXT;

-- Autopay trial (7 days after the owner approves the mandate) and the
-- one-off reminder / billing-change notice markers.
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "pendingPlan" "PlanTier",
  ADD COLUMN IF NOT EXISTS "trialReminderAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "billingNoticeAt" TIMESTAMP(3);
