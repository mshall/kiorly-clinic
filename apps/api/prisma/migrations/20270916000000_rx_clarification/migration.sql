-- Depth Master 06.06 (contracts 1.87.0): pharmacy clarification requests on issued prescriptions. Additive; behind clinic.rx_clarification (default OFF).
CREATE TABLE "RxClarification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "rxId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "clarificationId" TEXT NOT NULL,
    "pharmacyRef" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "outcome" TEXT,
    "answeredAt" TIMESTAMP(3),
    "answeredByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RxClarification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RxClarification_tenantId_clarificationId_key" ON "RxClarification"("tenantId", "clarificationId");
CREATE INDEX "RxClarification_tenantId_encounterId_idx" ON "RxClarification"("tenantId", "encounterId");
CREATE INDEX "RxClarification_tenantId_status_idx" ON "RxClarification"("tenantId", "status");

ALTER TABLE "RxClarification" ADD CONSTRAINT "RxClarification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
