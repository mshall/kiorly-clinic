-- S02: bill the front-desk transfer receipt upload to the tenant storage byte gauge
ALTER TABLE "RevenueEntry" ADD COLUMN "transferReceiptSizeBytes" INTEGER;
