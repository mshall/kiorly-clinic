-- Wave 1b: persist obligationMinor / obligationVoided on OpsRecoveryOpportunity (additive).
ALTER TABLE "OpsRecoveryOpportunity" ADD COLUMN IF NOT EXISTS "obligationMinor" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OpsRecoveryOpportunity" ADD COLUMN IF NOT EXISTS "obligationVoided" BOOLEAN NOT NULL DEFAULT false;
