-- V6 ops depth: migration jobs, recovery opportunities, clinical referrals.
-- Additive only. Writes gated by clinic.ops_depth_v4 (launch-locked OFF).

CREATE TABLE "OpsMigrationJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREVIEWED',
    "sourceFingerprint" TEXT,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "acceptedCount" INTEGER NOT NULL DEFAULT 0,
    "rejectedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "totalSourceMinor" INTEGER NOT NULL DEFAULT 0,
    "totalImportedMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "committedIds" JSONB NOT NULL DEFAULT '[]',
    "report" JSONB,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "rolledBackAt" TIMESTAMP(3),

    CONSTRAINT "OpsMigrationJob_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OpsMigrationJob_tenantId_createdAt_idx" ON "OpsMigrationJob"("tenantId", "createdAt");
CREATE INDEX "OpsMigrationJob_tenantId_status_idx" ON "OpsMigrationJob"("tenantId", "status");

ALTER TABLE "OpsMigrationJob" ADD CONSTRAINT "OpsMigrationJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpsMigrationJob" ADD CONSTRAINT "OpsMigrationJob_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OpsRecoveryOpportunity" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT,
    "transactionId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventVersion" INTEGER NOT NULL DEFAULT 1,
    "kind" TEXT NOT NULL,
    "eligible" BOOLEAN NOT NULL DEFAULT true,
    "consentActive" BOOLEAN NOT NULL DEFAULT true,
    "potentialMinor" INTEGER NOT NULL DEFAULT 0,
    "bookedMinor" INTEGER NOT NULL DEFAULT 0,
    "collectedMinor" INTEGER NOT NULL DEFAULT 0,
    "cancelledMinor" INTEGER NOT NULL DEFAULT 0,
    "refundedMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "assigneeUserId" TEXT,
    "nextAction" TEXT,
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpsRecoveryOpportunity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OpsRecoveryOpportunity_tenantId_transactionId_key" ON "OpsRecoveryOpportunity"("tenantId", "transactionId");
CREATE UNIQUE INDEX "OpsRecoveryOpportunity_tenantId_eventId_key" ON "OpsRecoveryOpportunity"("tenantId", "eventId");
CREATE INDEX "OpsRecoveryOpportunity_tenantId_status_kind_idx" ON "OpsRecoveryOpportunity"("tenantId", "status", "kind");
CREATE INDEX "OpsRecoveryOpportunity_tenantId_clinicId_idx" ON "OpsRecoveryOpportunity"("tenantId", "clinicId");

ALTER TABLE "OpsRecoveryOpportunity" ADD CONSTRAINT "OpsRecoveryOpportunity_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpsRecoveryOpportunity" ADD CONSTRAINT "OpsRecoveryOpportunity_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OpsClinicalReferral" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'requested',
    "requesterId" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "patientId" TEXT,
    "serviceCode" TEXT,
    "purpose" TEXT,
    "consentVersion" TEXT NOT NULL DEFAULT '1',
    "consentActive" BOOLEAN NOT NULL DEFAULT true,
    "history" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpsClinicalReferral_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OpsClinicalReferral_tenantId_state_idx" ON "OpsClinicalReferral"("tenantId", "state");
CREATE INDEX "OpsClinicalReferral_tenantId_destinationId_idx" ON "OpsClinicalReferral"("tenantId", "destinationId");
CREATE INDEX "OpsClinicalReferral_tenantId_patientId_idx" ON "OpsClinicalReferral"("tenantId", "patientId");

ALTER TABLE "OpsClinicalReferral" ADD CONSTRAINT "OpsClinicalReferral_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpsClinicalReferral" ADD CONSTRAINT "OpsClinicalReferral_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
