-- Growth engine: attribution, funnel events, verified billing ledger, ad
-- spend, lifecycle email log, referrals, promo codes.
--
-- Additive only: seven new tables and five new nullable columns. No existing
-- column, row or constraint is changed or dropped, so the current app keeps
-- working before and after this runs. Safe to run more than once.
--
-- Order: run prisma/supplier-import-and-options.sql first (PR #29), then this
-- file, on a Neon branch, then on production, BEFORE deploying the code.
-- See docs/GROWTH_ENGINE.md.

BEGIN;

-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "marketingOptOutAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Agency" ADD COLUMN IF NOT EXISTS "referralCode" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "billingInterval" TEXT,
ADD COLUMN IF NOT EXISTS "pastDueAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "promoCode" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "MarketingAttribution" (
    "agencyId" TEXT NOT NULL,
    "firstSource" TEXT,
    "firstMedium" TEXT,
    "firstCampaign" TEXT,
    "firstContent" TEXT,
    "firstTerm" TEXT,
    "firstLanding" TEXT,
    "firstReferrer" TEXT,
    "firstAt" TIMESTAMP(3),
    "lastSource" TEXT,
    "lastMedium" TEXT,
    "lastCampaign" TEXT,
    "lastContent" TEXT,
    "lastTerm" TEXT,
    "lastLanding" TEXT,
    "lastReferrer" TEXT,
    "lastAt" TIMESTAMP(3),
    "clickIds" JSONB,
    "experiments" JSONB,
    "adConsent" BOOLEAN NOT NULL DEFAULT false,
    "referralCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingAttribution_pkey" PRIMARY KEY ("agencyId")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GrowthEvent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "agencyId" TEXT,
    "userId" TEXT,
    "anonId" TEXT,
    "path" TEXT,
    "value" INTEGER,
    "props" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrowthEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "BillingPayment" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "providerInvoiceId" TEXT,
    "providerSubId" TEXT,
    "plan" "PlanTier",
    "interval" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL,
    "amountRefunded" INTEGER NOT NULL DEFAULT 0,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "invoiceUrl" TEXT,
    "sequence" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AdSpend" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "campaign" TEXT,
    "amount" INTEGER NOT NULL,
    "note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdSpend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "EmailLog" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "userId" TEXT,
    "agencyId" TEXT,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "error" TEXT,
    "providerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Referral" (
    "id" TEXT NOT NULL,
    "referrerAgencyId" TEXT NOT NULL,
    "referredAgencyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SIGNED_UP',
    "flags" TEXT[],
    "qualifiedAt" TIMESTAMP(3),
    "rewardedAt" TIMESTAMP(3),
    "rewardNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PromoCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "providerOfferId" TEXT,
    "plans" TEXT[],
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "maxRedemptions" INTEGER,
    "redemptions" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromoCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MarketingAttribution_firstSource_idx" ON "MarketingAttribution"("firstSource");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MarketingAttribution_lastSource_idx" ON "MarketingAttribution"("lastSource");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "GrowthEvent_dedupeKey_key" ON "GrowthEvent"("dedupeKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GrowthEvent_name_createdAt_idx" ON "GrowthEvent"("name", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GrowthEvent_agencyId_createdAt_idx" ON "GrowthEvent"("agencyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "BillingPayment_providerPaymentId_key" ON "BillingPayment"("providerPaymentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BillingPayment_agencyId_paidAt_idx" ON "BillingPayment"("agencyId", "paidAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BillingPayment_paidAt_idx" ON "BillingPayment"("paidAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdSpend_month_idx" ON "AdSpend"("month");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "EmailLog_dedupeKey_key" ON "EmailLog"("dedupeKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailLog_userId_createdAt_idx" ON "EmailLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailLog_kind_createdAt_idx" ON "EmailLog"("kind", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailLog_status_createdAt_idx" ON "EmailLog"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Referral_referredAgencyId_key" ON "Referral"("referredAgencyId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Referral_referrerAgencyId_idx" ON "Referral"("referrerAgencyId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Referral_status_idx" ON "Referral"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PromoCode_code_key" ON "PromoCode"("code");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Agency_referralCode_key" ON "Agency"("referralCode");

-- AddForeignKey (guarded: safe to re-run)
DO $$ BEGIN
  ALTER TABLE "MarketingAttribution" ADD CONSTRAINT "MarketingAttribution_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
