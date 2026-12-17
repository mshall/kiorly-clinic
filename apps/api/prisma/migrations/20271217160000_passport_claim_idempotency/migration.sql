-- Additive: retry key on claim submit so a retried request returns the first claim.
ALTER TABLE "PassportClaim" ADD COLUMN "idempotencyKey" TEXT;
CREATE UNIQUE INDEX "PassportClaim_tenantId_idempotencyKey_key" ON "PassportClaim"("tenantId", "idempotencyKey");
