-- PASSPORT_SCALE_01 (ps-03): branded portal, personal check-in codes, patient inbox, activation touchpoints. Additive only: three enums, four tables, no change to existing tables.
CREATE TYPE "PassportPortalStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED');
CREATE TYPE "PassportInboxState" AS ENUM ('QUEUED', 'DELIVERED', 'READ', 'ACTION_COMPLETED', 'EXPIRED', 'FAILED');
CREATE TYPE "PassportInviteOutcome" AS ENUM ('SENT', 'DECLINED', 'ACCEPTED', 'EXPIRED');

CREATE TABLE "PassportPortalProfile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "PassportPortalStatus" NOT NULL DEFAULT 'DRAFT',
    "displayName" TEXT NOT NULL,
    "primaryColor" TEXT NOT NULL DEFAULT '#4338CA',
    "logoAssetPath" TEXT,
    "poweredBy" BOOLEAN NOT NULL DEFAULT true,
    "services" JSONB NOT NULL DEFAULT '[]',
    "hours" TEXT,
    "directions" TEXT,
    "publicContact" TEXT,
    "allowedWidgetOrigins" TEXT[],
    "returnHosts" TEXT[],
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PassportPortalProfile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportPortalProfile_tenantId_key" ON "PassportPortalProfile"("tenantId");
CREATE UNIQUE INDEX "PassportPortalProfile_slug_key" ON "PassportPortalProfile"("slug");

CREATE TABLE "PassportCheckinCode" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PassportCheckinCode_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportCheckinCode_codeHash_key" ON "PassportCheckinCode"("codeHash");
CREATE INDEX "PassportCheckinCode_tenantId_appointmentId_idx" ON "PassportCheckinCode"("tenantId", "appointmentId");

CREATE TABLE "PassportInboxItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "state" "PassportInboxState" NOT NULL DEFAULT 'QUEUED',
    "dedupeKey" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'ar',
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "actions" JSONB NOT NULL DEFAULT '[]',
    "snoozedUntil" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "actionCompletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PassportInboxItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportInboxItem_tenantId_patientId_dedupeKey_key" ON "PassportInboxItem"("tenantId", "patientId", "dedupeKey");
CREATE INDEX "PassportInboxItem_tenantId_patientId_createdAt_idx" ON "PassportInboxItem"("tenantId", "patientId", "createdAt");

CREATE TABLE "PassportTouchpointInvite" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "touchpoint" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "outcome" "PassportInviteOutcome" NOT NULL DEFAULT 'SENT',
    "source" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PassportTouchpointInvite_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportTouchpointInvite_tenantId_patientId_createdAt_idx" ON "PassportTouchpointInvite"("tenantId", "patientId", "createdAt");
