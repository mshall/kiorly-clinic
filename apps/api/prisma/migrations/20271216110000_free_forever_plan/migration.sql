-- Free Forever plan (flag clinic.free_forever_v1, default OFF). Additive only: two new tables, no change to existing data.
CREATE TABLE "FreeForeverEnrolment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "downgradedFromPlan" TEXT,
    "downgradeSnapshotJson" JSONB,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FreeForeverEnrolment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FreeForeverUpgradeIntent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "targetPlan" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "paymentStep" TEXT NOT NULL DEFAULT 'BLOCKED_BY_PAYMENT_GATE',
    "reasonsJson" JSONB,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FreeForeverUpgradeIntent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FreeForeverEnrolment_tenantId_key" ON "FreeForeverEnrolment"("tenantId");
CREATE INDEX "FreeForeverUpgradeIntent_tenantId_status_idx" ON "FreeForeverUpgradeIntent"("tenantId", "status");

ALTER TABLE "FreeForeverEnrolment" ADD CONSTRAINT "FreeForeverEnrolment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FreeForeverUpgradeIntent" ADD CONSTRAINT "FreeForeverUpgradeIntent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
