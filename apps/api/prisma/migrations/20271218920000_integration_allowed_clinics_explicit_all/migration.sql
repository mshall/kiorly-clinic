-- D-50 — audit existing integrations before making the clinic allowlist fail closed.
--
-- Before this change an empty/omitted "allowedClinicIds" meant "every active clinic in the
-- organization". After it, empty means NO clinic access and all-branch access requires the
-- explicit wildcard scope "*" (only a tenant-wide administrator can grant it).
--
-- Preserve the effective access of existing integration clients by making their previously
-- implicit all-branch grant explicit. Explicit clinic lists are untouched; new clients created
-- without a clinic list start with no clinic access.
UPDATE "IntegrationClient"
SET "allowedClinicIds" = ARRAY['*']::TEXT[]
WHERE COALESCE(cardinality("allowedClinicIds"), 0) = 0;
