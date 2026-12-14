-- Additive evidence columns for SEC-02 completeness gates (no drops; Dr Ahmed / S3 safe).
ALTER TABLE "MhMigrationJob" ADD COLUMN IF NOT EXISTS "validationEvidenceAt" TIMESTAMP(3);
ALTER TABLE "MhMigrationJob" ADD COLUMN IF NOT EXISTS "reconciliationStatus" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "MhMigrationJob" ADD COLUMN IF NOT EXISTS "providerAcceptedAt" TIMESTAMP(3);

ALTER TABLE "BgSwitchProject" ADD COLUMN IF NOT EXISTS "validationEvidenceAt" TIMESTAMP(3);
