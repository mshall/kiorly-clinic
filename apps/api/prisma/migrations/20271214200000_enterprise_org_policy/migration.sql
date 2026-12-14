-- Enterprise org hierarchy, versioned policies, and approval hooks (flag clinic.enterprise_org OFF). Additive only.

CREATE TYPE "OrgStructureNodeType" AS ENUM ('HOLDING', 'GROUP', 'LEGAL_ENTITY', 'BRANCH', 'DEPARTMENT');
CREATE TYPE "EnterprisePolicyKind" AS ENUM ('APPROVAL_THRESHOLDS');
CREATE TYPE "EnterprisePolicyVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'SUPERSEDED');
CREATE TYPE "EnterpriseApprovalKind" AS ENUM ('DISCOUNT', 'REFUND', 'PURCHASE_ORDER');
CREATE TYPE "EnterpriseApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "OrgStructureNode" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "parentId" TEXT,
    "nodeType" "OrgStructureNodeType" NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL DEFAULT '',
    "clinicId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "disabledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrgStructureNode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EnterprisePolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" "EnterprisePolicyKind" NOT NULL,
    "scopeNodeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EnterprisePolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EnterprisePolicyVersion" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "EnterprisePolicyVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "rules" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "publishedByUserId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EnterprisePolicyVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EnterpriseApprovalRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" "EnterpriseApprovalKind" NOT NULL,
    "status" "EnterpriseApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "subjectRef" TEXT NOT NULL,
    "amountMinor" INTEGER,
    "currency" TEXT,
    "clinicId" TEXT,
    "requesterUserId" TEXT NOT NULL,
    "approverUserId" TEXT,
    "workflowExecutionId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EnterpriseApprovalRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrgStructureNode_tenantId_clinicId_key" ON "OrgStructureNode"("tenantId", "clinicId");
CREATE INDEX "OrgStructureNode_tenantId_parentId_idx" ON "OrgStructureNode"("tenantId", "parentId");
CREATE INDEX "OrgStructureNode_tenantId_nodeType_idx" ON "OrgStructureNode"("tenantId", "nodeType");
CREATE UNIQUE INDEX "EnterprisePolicy_tenantId_kind_scopeNodeId_key" ON "EnterprisePolicy"("tenantId", "kind", "scopeNodeId");
CREATE INDEX "EnterprisePolicy_tenantId_kind_idx" ON "EnterprisePolicy"("tenantId", "kind");
CREATE UNIQUE INDEX "EnterprisePolicyVersion_policyId_version_key" ON "EnterprisePolicyVersion"("policyId", "version");
CREATE INDEX "EnterprisePolicyVersion_policyId_status_effectiveFrom_idx" ON "EnterprisePolicyVersion"("policyId", "status", "effectiveFrom");
CREATE UNIQUE INDEX "EnterpriseApprovalRequest_idempotencyKey_key" ON "EnterpriseApprovalRequest"("idempotencyKey");
CREATE INDEX "EnterpriseApprovalRequest_tenantId_kind_status_idx" ON "EnterpriseApprovalRequest"("tenantId", "kind", "status");
CREATE INDEX "EnterpriseApprovalRequest_tenantId_subjectRef_idx" ON "EnterpriseApprovalRequest"("tenantId", "subjectRef");

ALTER TABLE "OrgStructureNode" ADD CONSTRAINT "OrgStructureNode_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrgStructureNode" ADD CONSTRAINT "OrgStructureNode_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "OrgStructureNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrgStructureNode" ADD CONSTRAINT "OrgStructureNode_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EnterprisePolicy" ADD CONSTRAINT "EnterprisePolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EnterprisePolicy" ADD CONSTRAINT "EnterprisePolicy_scopeNodeId_fkey" FOREIGN KEY ("scopeNodeId") REFERENCES "OrgStructureNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EnterprisePolicyVersion" ADD CONSTRAINT "EnterprisePolicyVersion_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "EnterprisePolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EnterpriseApprovalRequest" ADD CONSTRAINT "EnterpriseApprovalRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;