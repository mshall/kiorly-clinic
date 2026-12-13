-- V4 ops depth: finance daily close record (flag clinic.ops_depth_v4, launch-locked OFF). Additive only.

CREATE TABLE "OpsDailyClose" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "fingerprint" TEXT NOT NULL,
    "closedBy" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "history" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpsDailyClose_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OpsDailyClose_tenantId_clinicId_day_key" ON "OpsDailyClose"("tenantId", "clinicId", "day");
CREATE INDEX "OpsDailyClose_tenantId_day_idx" ON "OpsDailyClose"("tenantId", "day");

ALTER TABLE "OpsDailyClose" ADD CONSTRAINT "OpsDailyClose_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpsDailyClose" ADD CONSTRAINT "OpsDailyClose_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;