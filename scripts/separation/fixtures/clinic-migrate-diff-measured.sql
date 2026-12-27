-- DropForeignKey
ALTER TABLE "fi_action_event" DROP CONSTRAINT "fi_action_event_org_id_action_id_fkey";

-- AlterTable
ALTER TABLE "AccountingPeriod" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "AccountingPolicy" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "CommsOutbox" ALTER COLUMN "leaseUntil" SET DEFAULT 'epoch'::timestamp;

-- AlterTable
ALTER TABLE "CountryAccountingPolicy" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "FiscalCalendar" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "PassportPortalProfile" ALTER COLUMN "locationClinicIds" DROP DEFAULT;

-- AlterTable
ALTER TABLE "PeriodReopenRequest" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- DropTable
DROP TABLE "fi_action";

-- DropTable
DROP TABLE "fi_action_event";

-- DropTable
DROP TABLE "provider_audit";

-- DropTable
DROP TABLE "provider_idempotency";

-- DropTable
DROP TABLE "provider_settings";

-- DropTable
DROP TABLE "provider_webhook_receipt";

-- RenameIndex
ALTER INDEX "AccountingPeriod_tenantId_ledgerId_branchKey_kind_localStart_ke" RENAME TO "AccountingPeriod_tenantId_ledgerId_branchKey_kind_localStar_key";

-- RenameIndex
ALTER INDEX "DoctorSigningEnrolment_tenantId_userId_providerId_certificateRe" RENAME TO "DoctorSigningEnrolment_tenantId_userId_providerId_certifica_key";

-- RenameIndex
ALTER INDEX "PassportV2AssetRelease_tenantId_sourceType_sourceId_createdAt_i" RENAME TO "PassportV2AssetRelease_tenantId_sourceType_sourceId_created_idx";

-- RenameIndex
ALTER INDEX "PassportV2ChangeInbox_tenantId_recipient_subjectPatientId_field" RENAME TO "PassportV2ChangeInbox_tenantId_recipient_subjectPatientId_f_key";

-- RenameIndex
ALTER INDEX "PassportV2RegFieldRule_tenantId_market_service_channel_assuranc" RENAME TO "PassportV2RegFieldRule_tenantId_market_service_channel_assu_key";

-- RenameIndex
ALTER INDEX "PassportV2Relationship_tenantId_fromPatientId_toPatientId_statu" RENAME TO "PassportV2Relationship_tenantId_fromPatientId_toPatientId_s_idx";

