-- PASSPORT_SCALE_01 (ps-04): family delegations and context, consent requests/grants/challenges/history, Health Vault, export jobs. Additive only: new tables, no change to existing tables.
-- CreateTable
CREATE TABLE "PassportDelegation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "holderAccountRef" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "temporary" BOOLEAN NOT NULL DEFAULT false,
    "permissions" TEXT[],
    "viewScopes" TEXT[],
    "authorityKind" TEXT,
    "authorityVerifiedBy" TEXT,
    "authorityVerifiedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "statusReason" TEXT,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "reverifiedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportDelegation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportContextSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountRef" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "activeSubjectPatientId" TEXT,
    "switchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "PassportContextSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportConsentSubject" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "epoch" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportConsentSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportConsentRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "requesterUserId" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "requesterRole" TEXT NOT NULL,
    "facilityId" TEXT,
    "facilityName" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "durations" TEXT[],
    "visitRef" TEXT,
    "visitEndsAt" TIMESTAMP(3),
    "impact" TEXT,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "decidedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportConsentRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportConsentGrant" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "requestId" TEXT,
    "granteeUserId" TEXT NOT NULL,
    "granteeRole" TEXT NOT NULL,
    "facilityId" TEXT,
    "purpose" TEXT NOT NULL,
    "legalBasis" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "duration" TEXT NOT NULL,
    "visitRef" TEXT,
    "expiresAt" TIMESTAMP(3),
    "usedKeys" TEXT[],
    "status" TEXT NOT NULL,
    "grantedByAccountRef" TEXT NOT NULL,
    "assistedBy" TEXT,
    "receiptHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "revokeReason" TEXT,

    CONSTRAINT "PassportConsentGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportShareChallenge" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "grantorAccountRef" TEXT NOT NULL,
    "sessionDigest" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "duration" TEXT NOT NULL,
    "visitRef" TEXT,
    "visitEndsAt" TIMESTAMP(3),
    "subjectVersion" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "grantId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportShareChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportConsentEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT,
    "kind" TEXT NOT NULL,
    "outcome" TEXT,
    "grantId" TEXT,
    "actorRef" TEXT,
    "channel" TEXT,
    "resource" TEXT,
    "action" TEXT,
    "reason" TEXT,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportConsentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportVaultItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "rootId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedesId" TEXT,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "sourceSystem" TEXT NOT NULL,
    "issuerName" TEXT,
    "issuerOrgId" TEXT,
    "uploadedByAccountRef" TEXT,
    "documentDate" TEXT,
    "status" TEXT NOT NULL,
    "quarantineReasons" TEXT[],
    "correctionNote" TEXT,
    "reviewStatus" TEXT NOT NULL DEFAULT 'NONE',
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "content" BYTEA,
    "structured" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportVaultItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportVaultRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "itemId" TEXT,
    "kind" TEXT NOT NULL,
    "category" TEXT,
    "requestedByAccountRef" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "resolutionNote" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resultItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportVaultRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportExportJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectPatientId" TEXT NOT NULL,
    "requestedByAccountRef" TEXT NOT NULL,
    "recipientUserId" TEXT,
    "selection" JSONB NOT NULL,
    "formats" TEXT[],
    "status" TEXT NOT NULL,
    "manifest" JSONB,
    "bundle" BYTEA,
    "bundleSha256" TEXT,
    "subjectVersion" INTEGER NOT NULL,
    "downloads" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "readyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportExportJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PassportDelegation_tenantId_holderAccountRef_status_idx" ON "PassportDelegation"("tenantId", "holderAccountRef", "status");

-- CreateIndex
CREATE INDEX "PassportDelegation_tenantId_subjectPatientId_status_idx" ON "PassportDelegation"("tenantId", "subjectPatientId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PassportContextSession_tenantId_accountRef_sessionId_key" ON "PassportContextSession"("tenantId", "accountRef", "sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "PassportConsentSubject_tenantId_patientId_key" ON "PassportConsentSubject"("tenantId", "patientId");

-- CreateIndex
CREATE INDEX "PassportConsentRequest_tenantId_subjectPatientId_status_idx" ON "PassportConsentRequest"("tenantId", "subjectPatientId", "status");

-- CreateIndex
CREATE INDEX "PassportConsentRequest_tenantId_requesterUserId_createdAt_idx" ON "PassportConsentRequest"("tenantId", "requesterUserId", "createdAt");

-- CreateIndex
CREATE INDEX "PassportConsentGrant_tenantId_subjectPatientId_granteeUserI_idx" ON "PassportConsentGrant"("tenantId", "subjectPatientId", "granteeUserId", "status");

-- CreateIndex
CREATE INDEX "PassportConsentGrant_tenantId_status_expiresAt_idx" ON "PassportConsentGrant"("tenantId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PassportShareChallenge_tokenHash_key" ON "PassportShareChallenge"("tokenHash");

-- CreateIndex
CREATE INDEX "PassportShareChallenge_tenantId_subjectPatientId_status_idx" ON "PassportShareChallenge"("tenantId", "subjectPatientId", "status");

-- CreateIndex
CREATE INDEX "PassportConsentEvent_tenantId_subjectPatientId_createdAt_idx" ON "PassportConsentEvent"("tenantId", "subjectPatientId", "createdAt");

-- CreateIndex
CREATE INDEX "PassportConsentEvent_tenantId_actorRef_kind_createdAt_idx" ON "PassportConsentEvent"("tenantId", "actorRef", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "PassportConsentEvent_tenantId_kind_createdAt_idx" ON "PassportConsentEvent"("tenantId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "PassportVaultItem_tenantId_subjectPatientId_status_category_idx" ON "PassportVaultItem"("tenantId", "subjectPatientId", "status", "category");

-- CreateIndex
CREATE INDEX "PassportVaultItem_tenantId_rootId_version_idx" ON "PassportVaultItem"("tenantId", "rootId", "version");

-- CreateIndex
CREATE INDEX "PassportVaultRequest_tenantId_subjectPatientId_status_idx" ON "PassportVaultRequest"("tenantId", "subjectPatientId", "status");

-- CreateIndex
CREATE INDEX "PassportExportJob_tenantId_subjectPatientId_status_idx" ON "PassportExportJob"("tenantId", "subjectPatientId", "status");

-- CreateIndex
CREATE INDEX "PassportExportJob_tenantId_status_expiresAt_idx" ON "PassportExportJob"("tenantId", "status", "expiresAt");

