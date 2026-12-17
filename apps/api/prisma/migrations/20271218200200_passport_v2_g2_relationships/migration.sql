-- PASSPORT V2 g2: additive only.
CREATE TABLE "PassportV2Relationship" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "fromPatientId" TEXT NOT NULL,
  "toPatientId" TEXT NOT NULL,
  "market" TEXT NOT NULL DEFAULT 'TENANT',
  "type" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "scope" TEXT[],
  "grantRefs" TEXT[],
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "lastPermittedInteractionAt" TIMESTAMP(3),
  "revocations" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PassportV2Relationship_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportV2Relationship_tenantId_fromPatientId_toPatientId_status_idx" ON "PassportV2Relationship"("tenantId", "fromPatientId", "toPatientId", "status");
CREATE INDEX "PassportV2Relationship_tenantId_toPatientId_idx" ON "PassportV2Relationship"("tenantId", "toPatientId");

CREATE TABLE "PassportV2MergeReconcile" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "lineageId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "actions" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassportV2MergeReconcile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportV2MergeReconcile_tenantId_lineageId_kind_key" ON "PassportV2MergeReconcile"("tenantId", "lineageId", "kind");
