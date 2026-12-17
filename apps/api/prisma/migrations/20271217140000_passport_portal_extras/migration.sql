-- ps-03 slice 3: additive columns for the branded portal (physicians, locations, social links, booking). No existing data changes.
ALTER TABLE "PassportPortalProfile" ADD COLUMN "physicians" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "PassportPortalProfile" ADD COLUMN "locationClinicIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PassportPortalProfile" ADD COLUMN "social" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "PassportPortalProfile" ADD COLUMN "booking" JSONB NOT NULL DEFAULT '{}';
