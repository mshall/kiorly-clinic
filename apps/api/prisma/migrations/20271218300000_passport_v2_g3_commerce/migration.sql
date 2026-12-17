-- PASSPORT_V2 g3 (sections 07, 08, 14, 15): receipts, QR registry, package definitions, entitlement ledger. Additive only: new tables, no change to existing tables.
-- CreateTable
CREATE TABLE "PassportV2Receipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "vertical" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "totalMinor" INTEGER NOT NULL,
    "paidMinor" INTEGER NOT NULL,
    "refundedMinor" INTEGER NOT NULL,
    "state" TEXT NOT NULL,
    "issuedBy" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportV2Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2ReceiptPrint" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "paper" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "copyNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "jobKey" TEXT NOT NULL,
    "claimReissued" BOOLEAN NOT NULL DEFAULT false,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "PassportV2ReceiptPrint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2QrToken" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT,
    "type" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "resourceRef" TEXT,
    "subjectPatientId" TEXT,
    "recipientDigest" TEXT,
    "claimedByAccount" TEXT,
    "status" TEXT NOT NULL,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "maxUses" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "redeemedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "PassportV2QrToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2QrEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "tokenId" TEXT,
    "type" TEXT,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "handle" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportV2QrEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2PackageDefinition" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "names" JSONB NOT NULL,
    "totalUnits" INTEGER NOT NULL,
    "priceMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "services" TEXT[],
    "branches" TEXT[],
    "validityDays" INTEGER,
    "transferable" BOOLEAN NOT NULL DEFAULT false,
    "familyAllowed" BOOLEAN NOT NULL DEFAULT false,
    "publicationConsent" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportV2PackageDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2Entitlement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "definitionVersion" INTEGER NOT NULL,
    "ownerPatientId" TEXT NOT NULL,
    "familyPatientIds" TEXT[],
    "status" TEXT NOT NULL,
    "totalUnits" INTEGER NOT NULL,
    "redeemedUnits" INTEGER NOT NULL DEFAULT 0,
    "heldUnits" INTEGER NOT NULL DEFAULT 0,
    "voidedUnits" INTEGER NOT NULL DEFAULT 0,
    "priceMinor" INTEGER NOT NULL,
    "paidMinor" INTEGER NOT NULL DEFAULT 0,
    "refundedMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL,
    "services" TEXT[],
    "branches" TEXT[],
    "payRef" TEXT,
    "activatedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "frozenAt" TIMESTAMP(3),
    "rev" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportV2Entitlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2EntitlementEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entitlementId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "holdId" TEXT,
    "clinicId" TEXT,
    "appointmentRef" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportV2EntitlementEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportV2EntitlementRefund" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entitlementId" TEXT NOT NULL,
    "payRefundRef" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "unitsVoided" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportV2EntitlementRefund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PassportV2Receipt_tenantId_invoiceId_idx" ON "PassportV2Receipt"("tenantId", "invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2Receipt_tenantId_kind_sourceRef_key" ON "PassportV2Receipt"("tenantId", "kind", "sourceRef");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2Receipt_tenantId_clinicId_receiptNumber_key" ON "PassportV2Receipt"("tenantId", "clinicId", "receiptNumber");

-- CreateIndex
CREATE INDEX "PassportV2ReceiptPrint_tenantId_receiptId_idx" ON "PassportV2ReceiptPrint"("tenantId", "receiptId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2ReceiptPrint_tenantId_jobKey_key" ON "PassportV2ReceiptPrint"("tenantId", "jobKey");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2QrToken_tokenHash_key" ON "PassportV2QrToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PassportV2QrToken_tenantId_type_status_idx" ON "PassportV2QrToken"("tenantId", "type", "status");

-- CreateIndex
CREATE INDEX "PassportV2QrToken_tenantId_resourceRef_idx" ON "PassportV2QrToken"("tenantId", "resourceRef");

-- CreateIndex
CREATE INDEX "PassportV2QrEvent_tenantId_tokenId_idx" ON "PassportV2QrEvent"("tenantId", "tokenId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2PackageDefinition_tenantId_key_version_key" ON "PassportV2PackageDefinition"("tenantId", "key", "version");

-- CreateIndex
CREATE INDEX "PassportV2Entitlement_tenantId_ownerPatientId_idx" ON "PassportV2Entitlement"("tenantId", "ownerPatientId");

-- CreateIndex
CREATE INDEX "PassportV2EntitlementEntry_entitlementId_holdId_idx" ON "PassportV2EntitlementEntry"("entitlementId", "holdId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2EntitlementEntry_tenantId_idempotencyKey_key" ON "PassportV2EntitlementEntry"("tenantId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2EntitlementEntry_entitlementId_seq_key" ON "PassportV2EntitlementEntry"("entitlementId", "seq");

-- CreateIndex
CREATE INDEX "PassportV2EntitlementRefund_entitlementId_idx" ON "PassportV2EntitlementRefund"("entitlementId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportV2EntitlementRefund_tenantId_payRefundRef_key" ON "PassportV2EntitlementRefund"("tenantId", "payRefundRef");

