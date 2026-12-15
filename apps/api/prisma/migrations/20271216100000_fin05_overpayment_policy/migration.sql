-- V5 FIN-05 wiring (additive only): per-clinic overpayment policy and the per-payment overpayment row.
-- Flag clinic.overpayment_policy_v1 is OFF by default; with the flag OFF every clinic behaves as REJECT.
ALTER TABLE "Clinic" ADD COLUMN "overpaymentPolicy" TEXT NOT NULL DEFAULT 'REJECT';

CREATE TABLE "BillingOverpayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "policy" TEXT NOT NULL,
    "receivedAmount" DECIMAL(14,2) NOT NULL,
    "appliedAmount" DECIMAL(14,2) NOT NULL,
    "excessAmount" DECIMAL(14,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "owner" TEXT NOT NULL,
    "resolution" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingOverpayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingOverpayment_paymentId_key" ON "BillingOverpayment"("paymentId");
CREATE INDEX "BillingOverpayment_tenantId_clinicId_createdAt_idx" ON "BillingOverpayment"("tenantId", "clinicId", "createdAt");
CREATE INDEX "BillingOverpayment_tenantId_patientId_status_idx" ON "BillingOverpayment"("tenantId", "patientId", "status");
