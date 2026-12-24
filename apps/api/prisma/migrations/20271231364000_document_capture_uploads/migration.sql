-- W364 DC-07: Document Capture uploads (additive: three new tables, indexes and foreign keys; no existing table or column is touched).

-- CreateTable
CREATE TABLE "CaptureUpload" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "patientId" TEXT,
    "mode" TEXT NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "partCount" INTEGER NOT NULL,
    "dataRegion" TEXT NOT NULL,
    "sidecar" JSONB,
    "consentState" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    "consentRevokedAt" TIMESTAMP(3),
    "retentionClass" TEXT NOT NULL DEFAULT 'STANDARD',
    "retainUntil" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaptureUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaptureUploadPart" (
    "id" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "partIndex" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "declaredMime" TEXT NOT NULL,
    "declaredBytes" INTEGER NOT NULL,
    "declaredSha256" TEXT NOT NULL,
    "chunkCount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "sha256" TEXT,
    "storageKey" TEXT,
    "pageCount" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaptureUploadPart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaptureUploadChunk" (
    "partId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "byteOffset" INTEGER NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaptureUploadChunk_pkey" PRIMARY KEY ("partId","chunkIndex")
);

-- CreateIndex
CREATE INDEX "CaptureUpload_tenantId_status_idx" ON "CaptureUpload"("tenantId", "status");

-- CreateIndex
CREATE INDEX "CaptureUpload_tenantId_patientId_idx" ON "CaptureUpload"("tenantId", "patientId");

-- CreateIndex
CREATE INDEX "CaptureUpload_status_expiresAt_idx" ON "CaptureUpload"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaptureUpload_tenantId_createdById_idempotencyKey_key" ON "CaptureUpload"("tenantId", "createdById", "idempotencyKey");

-- CreateIndex
CREATE INDEX "CaptureUploadPart_tenantId_idx" ON "CaptureUploadPart"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "CaptureUploadPart_uploadId_partIndex_key" ON "CaptureUploadPart"("uploadId", "partIndex");

-- CreateIndex
CREATE INDEX "CaptureUploadChunk_tenantId_idx" ON "CaptureUploadChunk"("tenantId");

-- AddForeignKey
ALTER TABLE "CaptureUpload" ADD CONSTRAINT "CaptureUpload_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureUploadPart" ADD CONSTRAINT "CaptureUploadPart_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "CaptureUpload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureUploadChunk" ADD CONSTRAINT "CaptureUploadChunk_partId_fkey" FOREIGN KEY ("partId") REFERENCES "CaptureUploadPart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
