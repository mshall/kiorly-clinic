-- S02: bill the employee ID document upload to the tenant storage byte gauge
ALTER TABLE "Employee" ADD COLUMN "idDocSizeBytes" INTEGER;
