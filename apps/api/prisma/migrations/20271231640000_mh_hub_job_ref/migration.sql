-- Q-332 Migration Hub handover step 2 (stacked on PR 999; flag migration.hub.delegate, default OFF). Strictly additive:
-- one new table with its unique/indexes. No existing table, column, constraint or row is altered; no backfill; no PHI.
-- A job created through the Hub keeps only its Hub job id here (Clinic job id = Idempotency-Key sent to the Hub).
-- No relation/FK to "MhMigrationJob": a delegated create writes no Clinic job row.

CREATE TABLE "MhHubJobRef" (
    "clinicJobId" TEXT NOT NULL,
    "hubJobId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "tenantId" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MhHubJobRef_pkey" PRIMARY KEY ("clinicJobId")
);

CREATE UNIQUE INDEX "MhHubJobRef_hubJobId_key" ON "MhHubJobRef"("hubJobId");
CREATE INDEX "MhHubJobRef_tenantId_createdAt_idx" ON "MhHubJobRef"("tenantId", "createdAt");
CREATE INDEX "MhHubJobRef_status_createdAt_idx" ON "MhHubJobRef"("status", "createdAt");
