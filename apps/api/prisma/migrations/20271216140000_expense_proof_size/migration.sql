-- S02: bill the expense proof upload to the tenant storage byte gauge
ALTER TABLE "Expense" ADD COLUMN "proofSizeBytes" INTEGER;
