-- PASSPORT_SCALE_01 (ps-02): claim of an existing profile, claim history, recovery cases, account freeze/cooling. Additive only: four new tables, no change to existing tables.
CREATE TABLE "PassportClaim" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "claimantRef" TEXT NOT NULL,
    "patientId" TEXT,
    "method" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reviewReason" TEXT,
    "linkRef" TEXT,
    "claimantAssurance" TEXT NOT NULL,
    "reviewVoters" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PassportClaim_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportClaim_tenantId_patientId_status_idx" ON "PassportClaim"("tenantId", "patientId", "status");
CREATE INDEX "PassportClaim_tenantId_claimantRef_createdAt_idx" ON "PassportClaim"("tenantId", "claimantRef", "createdAt");

CREATE TABLE "PassportClaimEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "actorRef" TEXT,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PassportClaimEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportClaimEvent_tenantId_claimId_createdAt_idx" ON "PassportClaimEvent"("tenantId", "claimId", "createdAt");

CREATE TABLE "PassportRecoveryCase" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountRef" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "coolingEndsAt" TIMESTAMP(3),
    "newContactBlind" TEXT,
    "notes" TEXT[],
    "reviewVoters" TEXT[],
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PassportRecoveryCase_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportRecoveryCase_tenantId_accountRef_status_idx" ON "PassportRecoveryCase"("tenantId", "accountRef", "status");

CREATE TABLE "PassportAccountSecurity" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountRef" TEXT NOT NULL,
    "frozen" BOOLEAN NOT NULL DEFAULT false,
    "frozenAt" TIMESTAMP(3),
    "coolingUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PassportAccountSecurity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportAccountSecurity_tenantId_accountRef_key" ON "PassportAccountSecurity"("tenantId", "accountRef");
