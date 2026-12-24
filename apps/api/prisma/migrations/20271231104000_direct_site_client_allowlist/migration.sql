-- W104: additive. Allowlists for DIRECT_SITE integration clients (empty arrays for every existing row = no change in behaviour).
ALTER TABLE "PlatformIntegrationClient" ADD COLUMN IF NOT EXISTS "allowedClinicIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PlatformIntegrationClient" ADD COLUMN IF NOT EXISTS "allowedTenantIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
