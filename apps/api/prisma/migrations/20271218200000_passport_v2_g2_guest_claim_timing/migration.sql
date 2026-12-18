-- PASSPORT V2 g2: additive only.
CREATE TABLE "PassportV2GuestClaim" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "assetKind" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "claimantRef" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "history" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PassportV2GuestClaim_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportV2GuestClaim_tenantId_state_idx" ON "PassportV2GuestClaim"("tenantId", "state");
CREATE INDEX "PassportV2GuestClaim_tenantId_sourceType_sourceId_idx" ON "PassportV2GuestClaim"("tenantId", "sourceType", "sourceId");

CREATE TABLE "PassportV2RegTiming" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "product" TEXT NOT NULL,
  "cohort" TEXT NOT NULL,
  "outcome" TEXT NOT NULL,
  "totalMs" INTEGER,
  "verificationMs" INTEGER NOT NULL DEFAULT 0,
  "blocker" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassportV2RegTiming_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportV2RegTiming_tenantId_sessionId_key" ON "PassportV2RegTiming"("tenantId", "sessionId");
CREATE INDEX "PassportV2RegTiming_tenantId_product_cohort_createdAt_idx" ON "PassportV2RegTiming"("tenantId", "product", "cohort", "createdAt");
