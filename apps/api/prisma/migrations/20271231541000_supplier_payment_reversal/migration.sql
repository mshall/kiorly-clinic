-- G01 S15 FG-12. Strictly additive: ONE new table, its indexes and its foreign key. No existing table, column, constraint or row is altered; no backfill.
-- Original SupplierBillPayment rows stay append-only and untouched. A reversal stores a negative signed amount (effect on bill paid total).
CREATE TABLE "SupplierPaymentReversal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "reversedByUserId" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierPaymentReversal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SupplierPaymentReversal_amount_negative" CHECK ("amount" < 0),
    CONSTRAINT "SupplierPaymentReversal_reason_known" CHECK ("reasonCode" IN ('ENTERED_IN_ERROR', 'DUPLICATE_PAYMENT', 'WRONG_BILL', 'AMOUNT_ERROR'))
);

CREATE UNIQUE INDEX "SupplierPaymentReversal_tenantId_paymentId_key" ON "SupplierPaymentReversal"("tenantId", "paymentId");
CREATE UNIQUE INDEX "SupplierPaymentReversal_tenantId_idempotencyKey_key" ON "SupplierPaymentReversal"("tenantId", "idempotencyKey");
CREATE INDEX "SupplierPaymentReversal_tenantId_billId_idx" ON "SupplierPaymentReversal"("tenantId", "billId");

ALTER TABLE "SupplierPaymentReversal" ADD CONSTRAINT "SupplierPaymentReversal_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "SupplierBillPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
