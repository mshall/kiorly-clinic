-- W432 (G01 S15 gaps 1 and 2). Additive only: two nullable invoice columns and one new table. No existing row is touched.
ALTER TABLE "Invoice" ADD COLUMN "dueDate" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "paymentTermsDays" INTEGER;

CREATE TABLE "RevenueVoidRecord" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "revenueEntryId" TEXT NOT NULL,
    "voidedAmount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "revenuePostedAt" TIMESTAMP(3) NOT NULL,
    "voidedByUserId" TEXT,
    "reasonCode" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueVoidRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RevenueVoidRecord_tenantId_clinicId_revenuePostedAt_idx" ON "RevenueVoidRecord"("tenantId", "clinicId", "revenuePostedAt");
CREATE INDEX "RevenueVoidRecord_tenantId_revenueEntryId_idx" ON "RevenueVoidRecord"("tenantId", "revenueEntryId");
