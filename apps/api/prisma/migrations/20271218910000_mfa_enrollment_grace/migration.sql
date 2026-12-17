-- SC-04 safe rollout: per-account privileged-MFA enrollment grace start.
-- Additive, nullable, no backfill: existing accounts start their grace on the first affected
-- privileged request after this deploy (recorded once, audited as auth.mfa_grace_started).
ALTER TABLE "User" ADD COLUMN "mfaGraceStartedAt" TIMESTAMP(3);
