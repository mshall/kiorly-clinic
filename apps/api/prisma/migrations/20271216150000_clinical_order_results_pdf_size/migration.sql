-- S02: bill the clinical-order results PDF upload to the tenant storage byte gauge
ALTER TABLE "ClinicalOrder" ADD COLUMN "resultsPdfSizeBytes" INTEGER;
