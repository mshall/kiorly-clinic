-- PASSPORT V2 g2: additive only.
CREATE TABLE "PassportV2RegFieldRule" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "channel" TEXT NOT NULL DEFAULT '',
  "assurance" TEXT NOT NULL DEFAULT '',
  "add" TEXT[],
  "remove" TEXT[],
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassportV2RegFieldRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PassportV2RegFieldRule_tenantId_market_service_channel_assurance_key" ON "PassportV2RegFieldRule"("tenantId", "market", "service", "channel", "assurance");
