-- S02: bill onboarding import file and error report uploads to the tenant storage byte gauge
ALTER TABLE "ImportJob" ADD COLUMN "fileSizeBytes" INTEGER;
ALTER TABLE "ImportJob" ADD COLUMN "reportSizeBytes" INTEGER;
