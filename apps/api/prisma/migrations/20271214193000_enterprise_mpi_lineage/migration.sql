-- Enterprise MPI: merge lineage and historical patient IDs (flag clinic.enterprise_mpi OFF). Additive only.

CREATE TABLE "PatientMergeLineage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "survivorPatientId" TEXT NOT NULL,
    "mergedPatientId" TEXT NOT NULL,
    "mergedMrn" TEXT NOT NULL,
    "mergeAuditId" TEXT NOT NULL,
    "clinicalMoveCounts" JSONB NOT NULL,
    "mergedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unmergedAt" TIMESTAMP(3),
    "unmergeAuditId" TEXT,

    CONSTRAINT "PatientMergeLineage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PatientMergeLineage_tenantId_mergedPatientId_key" ON "PatientMergeLineage"("tenantId", "mergedPatientId");
CREATE INDEX "PatientMergeLineage_tenantId_survivorPatientId_idx" ON "PatientMergeLineage"("tenantId", "survivorPatientId");
CREATE INDEX "PatientMergeLineage_tenantId_mergeAuditId_idx" ON "PatientMergeLineage"("tenantId", "mergeAuditId");

ALTER TABLE "PatientMergeLineage" ADD CONSTRAINT "PatientMergeLineage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientMergeLineage" ADD CONSTRAINT "PatientMergeLineage_survivorPatientId_fkey" FOREIGN KEY ("survivorPatientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientMergeLineage" ADD CONSTRAINT "PatientMergeLineage_mergedPatientId_fkey" FOREIGN KEY ("mergedPatientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
