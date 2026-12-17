-- PASSPORT V2 g2: additive only.
CREATE TABLE "PassportV2AssetRelease" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PassportV2AssetRelease_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportV2AssetRelease_tenantId_sourceType_sourceId_createdAt_idx" ON "PassportV2AssetRelease"("tenantId", "sourceType", "sourceId", "createdAt");
