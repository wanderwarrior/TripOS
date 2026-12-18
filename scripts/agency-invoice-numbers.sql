-- Apply once to a staging database using the original Prisma schema.
-- Keep the existing agency / fiscal year / sequence constraint.
BEGIN;
CREATE UNIQUE INDEX "Invoice_agencyId_invoiceNumber_key" ON "Invoice"("agencyId", "invoiceNumber");
DROP INDEX "Invoice_invoiceNumber_key";
COMMIT;
