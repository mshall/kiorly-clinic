-- Migration Hub v1 (clinic.migration_hub_v1). Additive only. No PHI tables.

CREATE TABLE "MhMigrationJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "organizationName" TEXT NOT NULL,
    "vertical" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'REQUESTED',
    "readinessScore" INTEGER NOT NULL DEFAULT 0,
    "switchProjectId" TEXT,
    "authorizedAt" TIMESTAMP(3),
    "marketplaceIndependent" BOOLEAN NOT NULL DEFAULT true,
    "scopeJson" JSONB NOT NULL DEFAULT '{}',
    "assessmentJson" JSONB NOT NULL DEFAULT '{}',
    "reconciliationJson" JSONB NOT NULL DEFAULT '{}',
    "criticalClinicalFailures" INTEGER NOT NULL DEFAULT 0,
    "criticalFinancialFailures" INTEGER NOT NULL DEFAULT 0,
    "criticalInventoryFailures" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "MhMigrationJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhJobLink" (
    "id" TEXT NOT NULL,
    "migrationJobId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PRIMARY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhJobLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhStageEvent" (
    "id" TEXT NOT NULL,
    "migrationJobId" TEXT NOT NULL,
    "fromStage" TEXT NOT NULL,
    "toStage" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "blockersJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhStageEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhAuthorization" (
    "id" TEXT NOT NULL,
    "migrationJobId" TEXT NOT NULL,
    "attestationsJson" JSONB NOT NULL DEFAULT '{}',
    "lawfulBasis" TEXT NOT NULL,
    "signedBy" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "artifactRef" TEXT,
    CONSTRAINT "MhAuthorization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhMappingTemplate" (
    "id" TEXT NOT NULL,
    "connectorId" TEXT NOT NULL,
    "vertical" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "mappingJson" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhMappingTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhConnectorPackage" (
    "id" TEXT NOT NULL,
    "connectorId" TEXT NOT NULL,
    "vendor" TEXT NOT NULL DEFAULT '',
    "productName" TEXT NOT NULL,
    "productVersion" TEXT NOT NULL DEFAULT '',
    "connectorVersion" TEXT NOT NULL DEFAULT '0.1.0',
    "verticals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extractionMethod" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "capabilitiesJson" JSONB NOT NULL DEFAULT '[]',
    "limitationsJson" JSONB NOT NULL DEFAULT '[]',
    "lastTestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhConnectorPackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhReconciliationReport" (
    "id" TEXT NOT NULL,
    "migrationJobId" TEXT NOT NULL,
    "reportJson" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhReconciliationReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhHistoricalArchiveItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "migrationJobId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "storageKey" TEXT,
    "metadataJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhHistoricalArchiveItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhPortabilityExportJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scopeJson" JSONB NOT NULL DEFAULT '{}',
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "storageKey" TEXT,
    "checksum" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "MhPortabilityExportJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MhAuditEvent" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "beforeJson" JSONB,
    "afterJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MhAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MhJobLink_migrationJobId_kind_externalId_key" ON "MhJobLink"("migrationJobId", "kind", "externalId");
CREATE UNIQUE INDEX "MhMappingTemplate_connectorId_vertical_version_key" ON "MhMappingTemplate"("connectorId", "vertical", "version");
CREATE UNIQUE INDEX "MhConnectorPackage_connectorId_key" ON "MhConnectorPackage"("connectorId");

CREATE INDEX "MhMigrationJob_tenantId_stage_idx" ON "MhMigrationJob"("tenantId", "stage");
CREATE INDEX "MhMigrationJob_stage_createdAt_idx" ON "MhMigrationJob"("stage", "createdAt");
CREATE INDEX "MhMigrationJob_switchProjectId_idx" ON "MhMigrationJob"("switchProjectId");
CREATE INDEX "MhMigrationJob_createdBy_createdAt_idx" ON "MhMigrationJob"("createdBy", "createdAt");
CREATE INDEX "MhJobLink_kind_externalId_idx" ON "MhJobLink"("kind", "externalId");
CREATE INDEX "MhStageEvent_migrationJobId_createdAt_idx" ON "MhStageEvent"("migrationJobId", "createdAt");
CREATE INDEX "MhAuthorization_migrationJobId_signedAt_idx" ON "MhAuthorization"("migrationJobId", "signedAt");
CREATE INDEX "MhMappingTemplate_connectorId_status_idx" ON "MhMappingTemplate"("connectorId", "status");
CREATE INDEX "MhConnectorPackage_status_extractionMethod_idx" ON "MhConnectorPackage"("status", "extractionMethod");
CREATE INDEX "MhReconciliationReport_migrationJobId_createdAt_idx" ON "MhReconciliationReport"("migrationJobId", "createdAt");
CREATE INDEX "MhHistoricalArchiveItem_tenantId_createdAt_idx" ON "MhHistoricalArchiveItem"("tenantId", "createdAt");
CREATE INDEX "MhHistoricalArchiveItem_migrationJobId_idx" ON "MhHistoricalArchiveItem"("migrationJobId");
CREATE INDEX "MhPortabilityExportJob_tenantId_status_createdAt_idx" ON "MhPortabilityExportJob"("tenantId", "status", "createdAt");
CREATE INDEX "MhAuditEvent_entityType_entityId_createdAt_idx" ON "MhAuditEvent"("entityType", "entityId", "createdAt");
CREATE INDEX "MhAuditEvent_actorUserId_createdAt_idx" ON "MhAuditEvent"("actorUserId", "createdAt");

ALTER TABLE "MhJobLink" ADD CONSTRAINT "MhJobLink_migrationJobId_fkey" FOREIGN KEY ("migrationJobId") REFERENCES "MhMigrationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MhStageEvent" ADD CONSTRAINT "MhStageEvent_migrationJobId_fkey" FOREIGN KEY ("migrationJobId") REFERENCES "MhMigrationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MhAuthorization" ADD CONSTRAINT "MhAuthorization_migrationJobId_fkey" FOREIGN KEY ("migrationJobId") REFERENCES "MhMigrationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MhReconciliationReport" ADD CONSTRAINT "MhReconciliationReport_migrationJobId_fkey" FOREIGN KEY ("migrationJobId") REFERENCES "MhMigrationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MhHistoricalArchiveItem" ADD CONSTRAINT "MhHistoricalArchiveItem_migrationJobId_fkey" FOREIGN KEY ("migrationJobId") REFERENCES "MhMigrationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
