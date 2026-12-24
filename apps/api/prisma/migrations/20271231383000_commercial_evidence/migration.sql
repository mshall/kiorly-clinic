-- D-AP Option B / D-AQ Option A (founder, 25 Dec 2026). ADDITIVE and backward compatible: new tables, one nullable column. No backfill, no data rewrite, no drops.
-- Rollback: stop reading the new objects (old code ignores them); the tables and the column can stay.

ALTER TABLE "KiorexCommissionCharge" ADD COLUMN IF NOT EXISTS "commercialEvidenceId" TEXT;

CREATE TABLE IF NOT EXISTS "KiorlyCommissionEvidence" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL,
    "agreementId" TEXT NOT NULL,
    "agreementVersion" TEXT,
    "agreementStatus" TEXT NOT NULL,
    "agreementHash" TEXT,
    "consentRef" TEXT,
    "agreementAcceptedAt" TIMESTAMP(3),
    "attributionSource" TEXT NOT NULL,
    "bookingChannel" TEXT NOT NULL,
    "attributionEvidenceRef" TEXT,
    "eligibility" TEXT NOT NULL,
    "eligibilityReason" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "ruleVersion" TEXT NOT NULL,
    "rateSource" TEXT,
    "rateId" TEXT,
    "rateVersion" INTEGER,
    "rateTreatment" TEXT,
    "calculationBaseMinor" INTEGER,
    "amount" DECIMAL(14,2),
    "currency" TEXT,
    "calculatedAt" TIMESTAMP(3) NOT NULL,
    "bookingRef" TEXT NOT NULL,
    "jurisdiction" TEXT,
    "commissionPolicyVersion" TEXT NOT NULL,
    "evidenceHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KiorlyCommissionEvidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KiorlyCommissionEvidence_hash_check" CHECK ("evidenceHash" ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS "KiorlyCommissionEvidence_decisionId_key" ON "KiorlyCommissionEvidence"("decisionId");
CREATE INDEX IF NOT EXISTS "KiorlyCommissionEvidence_tenantId_appointmentId_idx" ON "KiorlyCommissionEvidence"("tenantId", "appointmentId");
CREATE INDEX IF NOT EXISTS "KiorlyCommissionEvidence_tenantId_createdAt_idx" ON "KiorlyCommissionEvidence"("tenantId", "createdAt");

-- Immutable: UPDATE is refused. DELETE is refused except the cascade of an erasure of the whole tenant or appointment (nested trigger depth), as for the decision log.
CREATE OR REPLACE FUNCTION kiorly_commission_evidence_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'KiorlyCommissionEvidence is immutable: % is not allowed (corrections are new adjustment records)', TG_OP USING ERRCODE = '55000';
END $$;
DROP TRIGGER IF EXISTS kiorly_commission_evidence_immutable ON "KiorlyCommissionEvidence";
CREATE TRIGGER kiorly_commission_evidence_immutable BEFORE UPDATE OR DELETE ON "KiorlyCommissionEvidence" FOR EACH ROW EXECUTE FUNCTION kiorly_commission_evidence_guard();

CREATE TABLE IF NOT EXISTS "KiorlyAttributionCorrection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "fromOrigin" "AcquisitionOrigin",
    "toOrigin" "AcquisitionOrigin" NOT NULL,
    "reason" TEXT NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "authorizationRef" TEXT,
    "retroactiveCharge" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KiorlyAttributionCorrection_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "KiorlyAttributionCorrection_tenantId_appointmentId_idx" ON "KiorlyAttributionCorrection"("tenantId", "appointmentId");

CREATE OR REPLACE FUNCTION kiorly_attribution_correction_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'KiorlyAttributionCorrection is append-only: % is not allowed', TG_OP USING ERRCODE = '55000';
END $$;
DROP TRIGGER IF EXISTS kiorly_attribution_correction_immutable ON "KiorlyAttributionCorrection";
CREATE TRIGGER kiorly_attribution_correction_immutable BEFORE UPDATE OR DELETE ON "KiorlyAttributionCorrection" FOR EACH ROW EXECUTE FUNCTION kiorly_attribution_correction_guard();

-- Cascade from the appointment (same as the decision log), so erasure of an appointment or tenant removes its evidence; direct deletes stay refused by the triggers.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'KiorlyCommissionEvidence_appointmentId_fkey') THEN
    ALTER TABLE "KiorlyCommissionEvidence" ADD CONSTRAINT "KiorlyCommissionEvidence_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'KiorlyAttributionCorrection_appointmentId_fkey') THEN
    ALTER TABLE "KiorlyAttributionCorrection" ADD CONSTRAINT "KiorlyAttributionCorrection_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
