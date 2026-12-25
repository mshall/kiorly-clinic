-- W432 (G01 S15 gap 8). Additive only: one new append-only history table. No existing row or table is touched.
CREATE TABLE "RevenueAmendmentHistory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "revenueEntryId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "beforeJson" JSONB NOT NULL,
    "afterJson" JSONB NOT NULL,
    "actorUserId" TEXT,
    "reasonCode" TEXT NOT NULL,
    "revenuePostedAt" TIMESTAMP(3) NOT NULL,
    "amendedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueAmendmentHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RevenueAmendmentHistory_tenantId_revenueEntryId_amendedAt_idx" ON "RevenueAmendmentHistory"("tenantId", "revenueEntryId", "amendedAt");
CREATE INDEX "RevenueAmendmentHistory_tenantId_clinicId_amendedAt_idx" ON "RevenueAmendmentHistory"("tenantId", "clinicId", "amendedAt");
