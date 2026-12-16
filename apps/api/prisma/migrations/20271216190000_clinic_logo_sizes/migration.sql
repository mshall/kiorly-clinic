-- S02: bill invoice and prescription logo uploads to the tenant storage byte gauge
ALTER TABLE "Clinic" ADD COLUMN "invoiceLogoSizeBytes" INTEGER;
ALTER TABLE "Clinic" ADD COLUMN "prescriptionLogoSizeBytes" INTEGER;
