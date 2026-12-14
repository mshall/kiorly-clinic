CREATE TABLE "OpsMigrationPatient" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "jobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OpsMigrationPatient_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OpsMigrationPatient_tenantId_fingerprint_key" ON "OpsMigrationPatient"("tenantId", "fingerprint");
CREATE INDEX "OpsMigrationPatient_tenantId_patientId_idx" ON "OpsMigrationPatient"("tenantId", "patientId");

ALTER TABLE "OpsMigrationPatient" ADD CONSTRAINT "OpsMigrationPatient_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpsMigrationPatient" ADD CONSTRAINT "OpsMigrationPatient_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
