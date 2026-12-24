-- ADR-212 (D-G rule 4): publishPolicy uniqueness and idempotency. Additive only: two nullable columns, one unique index,
-- two partial unique indexes. The partial indexes are created only when existing data has no duplicate, so this migration
-- can never fail a deploy or touch existing rows; if duplicates exist a NOTICE is raised and the service-level lock and
-- conflict check (same rule, enforced in code) still apply until the duplicates are reviewed and the index is added by hand.

ALTER TABLE "EnterprisePolicyVersion" ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "EnterprisePolicyVersion" ADD COLUMN "requestHash" TEXT;

CREATE UNIQUE INDEX "EnterprisePolicyVersion_policyId_idempotencyKey_key"
  ON "EnterprisePolicyVersion"("policyId", "idempotencyKey");

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "EnterprisePolicy" WHERE "scopeNodeId" IS NULL
    GROUP BY "tenantId", "kind" HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'EnterprisePolicy: duplicate tenant-wide policies exist; partial unique index skipped (review needed)';
  ELSE
    CREATE UNIQUE INDEX "EnterprisePolicy_tenant_kind_tenantwide_key"
      ON "EnterprisePolicy"("tenantId", "kind") WHERE "scopeNodeId" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM "EnterprisePolicyVersion" WHERE "status" = 'PUBLISHED'
    GROUP BY "policyId", "effectiveFrom" HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'EnterprisePolicyVersion: duplicate published effectiveFrom exists; partial unique index skipped (review needed)';
  ELSE
    CREATE UNIQUE INDEX "EnterprisePolicyVersion_published_effective_key"
      ON "EnterprisePolicyVersion"("policyId", "effectiveFrom") WHERE "status" = 'PUBLISHED';
  END IF;
END $$;
