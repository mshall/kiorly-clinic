-- PASSPORT V2 g2: additive only.
CREATE TABLE "PassportV2Change" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "subjectPatientId" TEXT NOT NULL,
  "field" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "state" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PassportV2Change_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportV2Change_tenantId_subjectPatientId_createdAt_idx" ON "PassportV2Change"("tenantId", "subjectPatientId", "createdAt");
CREATE INDEX "PassportV2Change_tenantId_status_idx" ON "PassportV2Change"("tenantId", "status");

CREATE TABLE "PassportV2ChangeInbox" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subjectPatientId" TEXT NOT NULL,
  "field" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "changeId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassportV2ChangeInbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportV2ChangeInbox_tenantId_recipient_subjectPatientId_field_revision_key" ON "PassportV2ChangeInbox"("tenantId", "recipient", "subjectPatientId", "field", "revision");
CREATE INDEX "PassportV2ChangeInbox_tenantId_recipient_createdAt_idx" ON "PassportV2ChangeInbox"("tenantId", "recipient", "createdAt");
