-- S02: bill the national-ID document upload to the tenant storage byte gauge
ALTER TABLE "Patient" ADD COLUMN "nationalIdDocSizeBytes" INTEGER;
