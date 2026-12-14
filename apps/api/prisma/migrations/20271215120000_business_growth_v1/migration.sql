-- Kiorly for Business commercial growth (flag clinic.business_growth_v1 OFF). Additive only. No PHI.

CREATE TYPE "BgLeadStatus" AS ENUM (
  'IDENTIFIED', 'CONTACTED', 'QUALIFIED', 'DISCOVERY', 'DEMO_SCHEDULED', 'DEMO_COMPLETED',
  'TRIAL', 'PROPOSAL', 'NEGOTIATION', 'CONTRACT_SIGNED', 'VERIFICATION', 'MIGRATION', 'TRAINING',
  'ACTIVATION', 'PAID_CUSTOMER', 'RETENTION', 'EXPANSION', 'UNQUALIFIED', 'DUPLICATE',
  'CONTACT_RESTRICTED', 'LOST', 'DEFERRED', 'MIGRATION_BLOCKED', 'VERIFICATION_PENDING',
  'AWAITING_DECISION', 'CHURN_RISK', 'REACTIVATION_CANDIDATE'
);

CREATE TYPE "BgHealthcareVertical" AS ENUM (
  'CLINIC', 'DOCTOR', 'PHARMACY', 'LAB', 'RADIOLOGY', 'DENTAL', 'NURSING', 'MEDICAL_CENTER', 'MULTI_BRANCH'
);

CREATE TYPE "BgAcquisitionPriority" AS ENUM ('P1', 'P2', 'P3');

CREATE TYPE "BgSwitchStage" AS ENUM (
  'ASSESSMENT', 'PLANNING', 'EXTRACTION', 'TEST_MIGRATION', 'RECONCILIATION', 'UAT_TRAINING',
  'PARALLEL', 'CUTOVER', 'ROLLBACK_READY', 'HYPERCARE', 'COMPLETE', 'BLOCKED'
);

CREATE TYPE "BgMigrationComplexity" AS ENUM ('STANDARD', 'ADVANCED', 'COMPLEX', 'ENTERPRISE', 'BLOCKED');

CREATE TYPE "BgCsHealthBand" AS ENUM ('HEALTHY', 'GROWING', 'NEEDS_ATTENTION', 'AT_RISK', 'CRITICAL');

CREATE TYPE "BgPartnerTier" AS ENUM ('REGISTERED', 'CERTIFIED', 'SILVER', 'GOLD', 'PLATINUM', 'STRATEGIC');

CREATE TYPE "BgPartnerStatus" AS ENUM ('APPLIED', 'VERIFIED', 'ACTIVE', 'SUSPENDED', 'TERMINATED');

CREATE TYPE "BgAmbassadorStatus" AS ENUM ('APPLIED', 'ELIGIBLE', 'VERIFIED', 'ACTIVE', 'SUSPENDED', 'TERMINATED');

CREATE TYPE "BgCommissionStatus" AS ENUM ('PENDING', 'EARNED', 'APPROVED', 'PAID', 'REVERSED');

CREATE TABLE "BgTerritory" (
    "id" TEXT NOT NULL,
    "marketId" TEXT,
    "countryCode" TEXT NOT NULL DEFAULT 'EG',
    "region" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "district" TEXT NOT NULL DEFAULT '',
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL DEFAULT '',
    "parentId" TEXT,
    "ownerUserId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "networkTargets" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgTerritory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgLead" (
    "id" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "organizationNameAr" TEXT NOT NULL DEFAULT '',
    "organizationKey" TEXT NOT NULL,
    "vertical" "BgHealthcareVertical" NOT NULL,
    "specialty" TEXT NOT NULL DEFAULT '',
    "status" "BgLeadStatus" NOT NULL DEFAULT 'IDENTIFIED',
    "priority" "BgAcquisitionPriority" NOT NULL DEFAULT 'P2',
    "score" INTEGER NOT NULL DEFAULT 0,
    "scoreJson" JSONB NOT NULL DEFAULT '{}',
    "territoryId" TEXT,
    "ownerUserId" TEXT,
    "ownerSalesRepId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceCampaign" TEXT,
    "city" TEXT NOT NULL DEFAULT '',
    "district" TEXT NOT NULL DEFAULT '',
    "branchCount" INTEGER NOT NULL DEFAULT 1,
    "employeeCount" INTEGER,
    "doctorCount" INTEGER,
    "estimatedPatientVolume" INTEGER,
    "businessMaturity" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "existingSystem" TEXT NOT NULL DEFAULT '',
    "currentSoftwareCost" DECIMAL(14,2),
    "digitalReadiness" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "migrationComplexity" "BgMigrationComplexity",
    "decisionAuthority" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "estimatedRevenuePotential" DECIMAL(14,2),
    "marketplaceReadiness" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "commercialPriority" TEXT NOT NULL DEFAULT '',
    "lostReason" TEXT,
    "competitorName" TEXT,
    "convertedTenantId" TEXT,
    "duplicateOfLeadId" TEXT,
    "attributionJson" JSONB NOT NULL DEFAULT '{}',
    "segmentationJson" JSONB NOT NULL DEFAULT '{}',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgLead_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgLeadContact" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "email" TEXT,
    "phone" TEXT,
    "isDecisionMaker" BOOLEAN NOT NULL DEFAULT false,
    "contactPermission" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "preferredChannel" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgLeadContact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgLeadActivity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "outcome" TEXT NOT NULL DEFAULT '',
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BgLeadActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgOpportunity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stage" "BgLeadStatus" NOT NULL DEFAULT 'QUALIFIED',
    "amountMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "probabilityPercent" INTEGER NOT NULL DEFAULT 10,
    "expectedCloseAt" TIMESTAMP(3),
    "competitorName" TEXT,
    "lostReason" TEXT,
    "ownerUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgOpportunity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgProposal" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "title" TEXT NOT NULL,
    "planKey" TEXT NOT NULL DEFAULT '',
    "amountMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "programKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "termsJson" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgProposal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgSwitchProject" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "tenantId" TEXT,
    "organizationName" TEXT NOT NULL,
    "vertical" "BgHealthcareVertical" NOT NULL,
    "stage" "BgSwitchStage" NOT NULL DEFAULT 'ASSESSMENT',
    "complexity" "BgMigrationComplexity" NOT NULL DEFAULT 'STANDARD',
    "percentComplete" INTEGER NOT NULL DEFAULT 0,
    "connectorId" TEXT NOT NULL DEFAULT '',
    "assessmentJson" JSONB NOT NULL DEFAULT '{}',
    "reconciliationJson" JSONB NOT NULL DEFAULT '{}',
    "criticalValidationFailures" INTEGER NOT NULL DEFAULT 0,
    "totalSourceRecords" INTEGER NOT NULL DEFAULT 0,
    "successfulRecords" INTEGER NOT NULL DEFAULT 0,
    "failedRecords" INTEGER NOT NULL DEFAULT 0,
    "duplicateRecords" INTEGER NOT NULL DEFAULT 0,
    "missingRecords" INTEGER NOT NULL DEFAULT 0,
    "dataQualityScore" INTEGER,
    "providerAcceptedAt" TIMESTAMP(3),
    "importJobId" TEXT,
    "opsMigrationJobId" TEXT,
    "specialistUserId" TEXT,
    "hypercareUntil" TIMESTAMP(3),
    "blockersJson" JSONB NOT NULL DEFAULT '[]',
    "authorizedAccessAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "BgSwitchProject_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgPartner" (
    "id" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "tier" "BgPartnerTier" NOT NULL DEFAULT 'REGISTERED',
    "status" "BgPartnerStatus" NOT NULL DEFAULT 'APPLIED',
    "territoryId" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "agreementJson" JSONB NOT NULL DEFAULT '{}',
    "commissionJson" JSONB NOT NULL DEFAULT '{}',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgPartner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgPartnerDeal" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "organizationKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REGISTERED',
    "leadId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgPartnerDeal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgAmbassador" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "profession" TEXT NOT NULL,
    "status" "BgAmbassadorStatus" NOT NULL DEFAULT 'APPLIED',
    "territoryId" TEXT,
    "tenantId" TEXT,
    "referralCode" TEXT NOT NULL,
    "disclosureOk" BOOLEAN NOT NULL DEFAULT false,
    "agreementJson" JSONB NOT NULL DEFAULT '{}',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgAmbassador_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgAcquisitionReferral" (
    "id" TEXT NOT NULL,
    "referrerTenantId" TEXT,
    "referrerCode" TEXT NOT NULL,
    "referredOrgName" TEXT NOT NULL,
    "referredOrgKey" TEXT NOT NULL,
    "referredLeadId" TEXT,
    "referredTenantId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ATTRIBUTED',
    "activatedAt" TIMESTAMP(3),
    "rewardMonths" INTEGER NOT NULL DEFAULT 0,
    "rewardStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "attributionExpiresAt" TIMESTAMP(3),
    "fraudFlagsJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgAcquisitionReferral_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgCommissionEntry" (
    "id" TEXT NOT NULL,
    "beneficiaryUserId" TEXT,
    "beneficiarySalesRepId" TEXT,
    "beneficiaryPartnerId" TEXT,
    "opportunityId" TEXT,
    "tenantId" TEXT,
    "milestoneKey" TEXT NOT NULL,
    "portionPercent" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "status" "BgCommissionStatus" NOT NULL DEFAULT 'PENDING',
    "earnedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "reversedAt" TIMESTAMP(3),
    "ruleVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgCommissionEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgCustomerSuccessAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "csmUserId" TEXT,
    "healthScore" INTEGER NOT NULL DEFAULT 50,
    "healthBand" "BgCsHealthBand" NOT NULL DEFAULT 'NEEDS_ATTENTION',
    "healthSignalsJson" JSONB NOT NULL DEFAULT '[]',
    "adoptionJson" JSONB NOT NULL DEFAULT '{}',
    "renewalAt" TIMESTAMP(3),
    "expansionOpportunity" TEXT NOT NULL DEFAULT '',
    "lastReviewAt" TIMESTAMP(3),
    "atRiskSince" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BgCustomerSuccessAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgCommercialConfig" (
    "id" TEXT NOT NULL,
    "marketId" TEXT,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "payloadJson" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BgCommercialConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BgAuditEvent" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "beforeJson" JSONB,
    "afterJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BgAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BgLead_organizationKey_key" ON "BgLead"("organizationKey");
CREATE INDEX "BgLead_status_priority_idx" ON "BgLead"("status", "priority");
CREATE INDEX "BgLead_ownerUserId_status_idx" ON "BgLead"("ownerUserId", "status");
CREATE INDEX "BgLead_ownerSalesRepId_idx" ON "BgLead"("ownerSalesRepId");
CREATE INDEX "BgLead_territoryId_idx" ON "BgLead"("territoryId");
CREATE INDEX "BgLead_vertical_city_idx" ON "BgLead"("vertical", "city");
CREATE INDEX "BgLead_convertedTenantId_idx" ON "BgLead"("convertedTenantId");
CREATE INDEX "BgLead_createdAt_idx" ON "BgLead"("createdAt");

CREATE INDEX "BgTerritory_countryCode_city_idx" ON "BgTerritory"("countryCode", "city");
CREATE INDEX "BgTerritory_ownerUserId_idx" ON "BgTerritory"("ownerUserId");
CREATE INDEX "BgTerritory_parentId_idx" ON "BgTerritory"("parentId");

CREATE INDEX "BgLeadContact_leadId_idx" ON "BgLeadContact"("leadId");
CREATE INDEX "BgLeadContact_email_idx" ON "BgLeadContact"("email");
CREATE INDEX "BgLeadContact_phone_idx" ON "BgLeadContact"("phone");

CREATE INDEX "BgLeadActivity_leadId_createdAt_idx" ON "BgLeadActivity"("leadId", "createdAt");
CREATE INDEX "BgLeadActivity_scheduledAt_idx" ON "BgLeadActivity"("scheduledAt");

CREATE INDEX "BgOpportunity_leadId_stage_idx" ON "BgOpportunity"("leadId", "stage");
CREATE INDEX "BgOpportunity_ownerUserId_idx" ON "BgOpportunity"("ownerUserId");
CREATE INDEX "BgOpportunity_expectedCloseAt_idx" ON "BgOpportunity"("expectedCloseAt");

CREATE INDEX "BgProposal_leadId_idx" ON "BgProposal"("leadId");
CREATE INDEX "BgProposal_opportunityId_idx" ON "BgProposal"("opportunityId");

CREATE INDEX "BgSwitchProject_stage_complexity_idx" ON "BgSwitchProject"("stage", "complexity");
CREATE INDEX "BgSwitchProject_leadId_idx" ON "BgSwitchProject"("leadId");
CREATE INDEX "BgSwitchProject_tenantId_idx" ON "BgSwitchProject"("tenantId");
CREATE INDEX "BgSwitchProject_specialistUserId_idx" ON "BgSwitchProject"("specialistUserId");
CREATE INDEX "BgSwitchProject_createdAt_idx" ON "BgSwitchProject"("createdAt");

CREATE INDEX "BgPartner_status_tier_idx" ON "BgPartner"("status", "tier");
CREATE INDEX "BgPartner_category_idx" ON "BgPartner"("category");
CREATE INDEX "BgPartner_territoryId_idx" ON "BgPartner"("territoryId");

CREATE INDEX "BgPartnerDeal_partnerId_status_idx" ON "BgPartnerDeal"("partnerId", "status");
CREATE INDEX "BgPartnerDeal_organizationKey_idx" ON "BgPartnerDeal"("organizationKey");
CREATE UNIQUE INDEX "BgPartnerDeal_partnerId_organizationKey_key" ON "BgPartnerDeal"("partnerId", "organizationKey");

CREATE UNIQUE INDEX "BgAmbassador_referralCode_key" ON "BgAmbassador"("referralCode");
CREATE INDEX "BgAmbassador_status_idx" ON "BgAmbassador"("status");
CREATE INDEX "BgAmbassador_territoryId_idx" ON "BgAmbassador"("territoryId");
CREATE INDEX "BgAmbassador_tenantId_idx" ON "BgAmbassador"("tenantId");

CREATE INDEX "BgAcquisitionReferral_referrerCode_status_idx" ON "BgAcquisitionReferral"("referrerCode", "status");
CREATE INDEX "BgAcquisitionReferral_referredOrgKey_idx" ON "BgAcquisitionReferral"("referredOrgKey");
CREATE INDEX "BgAcquisitionReferral_referrerTenantId_idx" ON "BgAcquisitionReferral"("referrerTenantId");
CREATE UNIQUE INDEX "BgAcquisitionReferral_referrerCode_referredOrgKey_key" ON "BgAcquisitionReferral"("referrerCode", "referredOrgKey");

CREATE INDEX "BgCommissionEntry_beneficiaryUserId_status_idx" ON "BgCommissionEntry"("beneficiaryUserId", "status");
CREATE INDEX "BgCommissionEntry_beneficiarySalesRepId_status_idx" ON "BgCommissionEntry"("beneficiarySalesRepId", "status");
CREATE INDEX "BgCommissionEntry_opportunityId_idx" ON "BgCommissionEntry"("opportunityId");
CREATE INDEX "BgCommissionEntry_tenantId_idx" ON "BgCommissionEntry"("tenantId");

CREATE UNIQUE INDEX "BgCustomerSuccessAccount_tenantId_key" ON "BgCustomerSuccessAccount"("tenantId");
CREATE INDEX "BgCustomerSuccessAccount_healthBand_csmUserId_idx" ON "BgCustomerSuccessAccount"("healthBand", "csmUserId");
CREATE INDEX "BgCustomerSuccessAccount_renewalAt_idx" ON "BgCustomerSuccessAccount"("renewalAt");

CREATE UNIQUE INDEX "BgCommercialConfig_marketId_version_key" ON "BgCommercialConfig"("marketId", "version");
CREATE INDEX "BgCommercialConfig_status_effectiveFrom_idx" ON "BgCommercialConfig"("status", "effectiveFrom");

CREATE INDEX "BgAuditEvent_entityType_entityId_createdAt_idx" ON "BgAuditEvent"("entityType", "entityId", "createdAt");
CREATE INDEX "BgAuditEvent_actorUserId_createdAt_idx" ON "BgAuditEvent"("actorUserId", "createdAt");

ALTER TABLE "BgTerritory" ADD CONSTRAINT "BgTerritory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BgTerritory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgLead" ADD CONSTRAINT "BgLead_territoryId_fkey" FOREIGN KEY ("territoryId") REFERENCES "BgTerritory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgLeadContact" ADD CONSTRAINT "BgLeadContact_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "BgLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BgLeadActivity" ADD CONSTRAINT "BgLeadActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "BgLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BgOpportunity" ADD CONSTRAINT "BgOpportunity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "BgLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BgProposal" ADD CONSTRAINT "BgProposal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "BgLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BgProposal" ADD CONSTRAINT "BgProposal_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "BgOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgSwitchProject" ADD CONSTRAINT "BgSwitchProject_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "BgLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgPartner" ADD CONSTRAINT "BgPartner_territoryId_fkey" FOREIGN KEY ("territoryId") REFERENCES "BgTerritory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgPartnerDeal" ADD CONSTRAINT "BgPartnerDeal_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "BgPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BgAmbassador" ADD CONSTRAINT "BgAmbassador_territoryId_fkey" FOREIGN KEY ("territoryId") REFERENCES "BgTerritory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BgCommissionEntry" ADD CONSTRAINT "BgCommissionEntry_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "BgOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
