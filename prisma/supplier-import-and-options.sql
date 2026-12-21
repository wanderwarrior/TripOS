-- Supplier quote import + package options (Budget / Standard / Premium).
--
-- Additive only: new nullable / defaulted columns, one new table, one new
-- enum, new indexes. No existing column, row or constraint is changed or
-- dropped, so the current app keeps working before and after this runs.
-- Safe to run more than once (IF NOT EXISTS / duplicate_object guards).
--
-- Run it on a Neon branch first, then on production, BEFORE deploying the
-- code that reads these columns. See docs/SUPPLIER_IMPORT_AND_OPTIONS.md.

BEGIN;

DO $$ BEGIN
  CREATE TYPE "SupplierImportStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED', 'CONVERTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Monthly supplier-import allowance, metered like AI itineraries.
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "importMonth" TEXT,
  ADD COLUMN IF NOT EXISTS "importCount" INTEGER NOT NULL DEFAULT 0;

-- Pricing extras + package options + accepted snapshot.
ALTER TABLE "Quote"
  ADD COLUMN IF NOT EXISTS "markupFixed" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "roundTo" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "groupId" TEXT,
  ADD COLUMN IF NOT EXISTS "optionName" TEXT,
  ADD COLUMN IF NOT EXISTS "optionPosition" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "optionBadge" TEXT,
  ADD COLUMN IF NOT EXISTS "optionOverrides" JSONB,
  ADD COLUMN IF NOT EXISTS "acceptedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "acceptedSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "sourceImportId" TEXT;

-- Item-wise markup and foreign-currency / per-person provenance.
ALTER TABLE "QuoteItem"
  ADD COLUMN IF NOT EXISTS "markupPct" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "currency" TEXT,
  ADD COLUMN IF NOT EXISTS "fxRate" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "sourceAmount" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "units" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "basis" TEXT;

CREATE TABLE IF NOT EXISTS "SupplierImport" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "tripId" TEXT,
    "createdById" TEXT,
    "status" "SupplierImportStatus" NOT NULL DEFAULT 'PROCESSING',
    "sourceKind" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "pageCount" INTEGER,
    "storageKey" TEXT,
    "sourceText" TEXT,
    "extraction" JSONB,
    "draft" JSONB,
    "method" TEXT,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "error" TEXT,
    "convertedAt" TIMESTAMP(3),
    "quoteIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SupplierImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SupplierImport_agencyId_createdAt_idx" ON "SupplierImport"("agencyId", "createdAt");
CREATE INDEX IF NOT EXISTS "SupplierImport_tripId_idx" ON "SupplierImport"("tripId");
CREATE INDEX IF NOT EXISTS "Quote_groupId_idx" ON "Quote"("groupId");

DO $$ BEGIN
  ALTER TABLE "SupplierImport" ADD CONSTRAINT "SupplierImport_agencyId_fkey"
    FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "SupplierImport" ADD CONSTRAINT "SupplierImport_tripId_fkey"
    FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
