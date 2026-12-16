-- V5 accounting-period handling (additive only): dated adjustment entries for corrections to a closed clinic day.
-- Flag clinic.period_adjustments_v1 is OFF by default. OpsDailyClose rows are never modified by this table.
CREATE TABLE "FinancialPeriodAdjustment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "kind" TEXT NOT NULL,
    "originalDay" TEXT NOT NULL,
    "originalCloseVersion" INTEGER NOT NULL,
    "originalCloseFingerprint" TEXT NOT NULL,
    "originalRefType" TEXT NOT NULL,
    "originalRefId" TEXT NOT NULL,
    "postedDay" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "idempotencyKeyHash" TEXT NOT NULL,
    "idempotencyBodyHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialPeriodAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FinancialPeriodAdjustment_tenantId_idempotencyKeyHash_key" ON "FinancialPeriodAdjustment"("tenantId", "idempotencyKeyHash");
CREATE INDEX "FinancialPeriodAdjustment_tenantId_clinicId_postedDay_idx" ON "FinancialPeriodAdjustment"("tenantId", "clinicId", "postedDay");
CREATE INDEX "FinancialPeriodAdjustment_tenantId_clinicId_originalDay_idx" ON "FinancialPeriodAdjustment"("tenantId", "clinicId", "originalDay");
CREATE INDEX "FinancialPeriodAdjustment_originalRefType_originalRefId_idx" ON "FinancialPeriodAdjustment"("originalRefType", "originalRefId");
