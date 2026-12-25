-- W521 (G01 S15 FG-04). Additive only: two new tables. No existing table, row or column is touched; no backfill (existing expenses are not turned into bills).
CREATE TABLE "SupplierBill" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "supplierKey" TEXT NOT NULL,
    "billNumber" TEXT NOT NULL,
    "billDate" DATE NOT NULL,
    "dueDate" DATE,
    "currency" TEXT NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "expenseId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "voidedByUserId" TEXT,
    "voidReasonCode" TEXT,

    CONSTRAINT "SupplierBill_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SupplierBill_total_positive" CHECK ("totalAmount" > 0),
    CONSTRAINT "SupplierBill_paid_within_total" CHECK ("paidAmount" >= 0 AND "paidAmount" <= "totalAmount"),
    CONSTRAINT "SupplierBill_status_known" CHECK ("status" IN ('OPEN', 'PARTLY_PAID', 'PAID', 'VOID')),
    CONSTRAINT "SupplierBill_due_not_before_bill" CHECK ("dueDate" IS NULL OR "dueDate" >= "billDate"),
    CONSTRAINT "SupplierBill_void_has_no_payments" CHECK ("status" <> 'VOID' OR "paidAmount" = 0)
);

CREATE TABLE "SupplierBillPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "idempotencyKey" TEXT,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierBillPayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SupplierBillPayment_amount_positive" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "SupplierBill_tenantId_supplierKey_billNumber_key" ON "SupplierBill"("tenantId", "supplierKey", "billNumber");
CREATE INDEX "SupplierBill_tenantId_clinicId_billDate_idx" ON "SupplierBill"("tenantId", "clinicId", "billDate");
CREATE INDEX "SupplierBill_tenantId_currency_status_idx" ON "SupplierBill"("tenantId", "currency", "status");
CREATE UNIQUE INDEX "SupplierBillPayment_tenantId_idempotencyKey_key" ON "SupplierBillPayment"("tenantId", "idempotencyKey");
CREATE INDEX "SupplierBillPayment_tenantId_billId_idx" ON "SupplierBillPayment"("tenantId", "billId");
CREATE INDEX "SupplierBillPayment_tenantId_clinicId_paidAt_idx" ON "SupplierBillPayment"("tenantId", "clinicId", "paidAt");

ALTER TABLE "SupplierBillPayment" ADD CONSTRAINT "SupplierBillPayment_billId_fkey" FOREIGN KEY ("billId") REFERENCES "SupplierBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
