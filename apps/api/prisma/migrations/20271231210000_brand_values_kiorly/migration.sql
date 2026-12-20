-- Brand values: stored text values and JSON keys move to the Kiorly spelling. Additive and idempotent: no table, column or enum label is
-- renamed (the Prisma models, fields and enum members are mapped with @@map / @map), only values are rewritten, in batches, and only where a
-- row still carries the previous spelling, so the migration can be re-run safely (a second run changes 0 rows) and catches rows written by
-- an older release during a rolling deploy. NOT touched on purpose: "KiorexCommissionDecision" (append-only by trigger; its rateSource keeps
-- the value written at the time), "OutboxEvent"."payload" and "MarketAuditEvent" (contract-shaped / append-only history).

-- 1. Recursive JSON key rename (keys only): kiorex... -> kiorly..., Kiorex... -> Kiorly...
CREATE OR REPLACE FUNCTION kx_brand_rename_json_keys(j jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  r jsonb;
  k text;
  v jsonb;
BEGIN
  IF jsonb_typeof(j) = 'object' THEN
    r := '{}'::jsonb;
    FOR k, v IN SELECT key, value FROM jsonb_each(j) LOOP
      r := r || jsonb_build_object(replace(replace(k, 'kiorex', 'kiorly'), 'Kiorex', 'Kiorly'), kx_brand_rename_json_keys(v));
    END LOOP;
    RETURN r;
  ELSIF jsonb_typeof(j) = 'array' THEN
    SELECT COALESCE(jsonb_agg(kx_brand_rename_json_keys(e)), '[]'::jsonb) INTO r FROM jsonb_array_elements(j) AS e;
    RETURN r;
  END IF;
  RETURN j;
END $$;

-- 2. Batched exact-value backfills.
CREATE OR REPLACE FUNCTION kx_brand_backfill_value(tbl text, col text, old_value text, new_value text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  LOOP
    EXECUTE format('UPDATE %I SET %I = %L WHERE ctid IN (SELECT ctid FROM %I WHERE %I = %L LIMIT 5000)', tbl, col, new_value, tbl, col, old_value);
    GET DIAGNOSTICS n = ROW_COUNT;
    EXIT WHEN n = 0;
  END LOOP;
END $$;

SELECT kx_brand_backfill_value('OutboxEvent', 'target', 'KIOREX', 'KIORLY');
SELECT kx_brand_backfill_value('AppointmentWaitlistEntry', 'source', 'KIOREX', 'KIORLY');
SELECT kx_brand_backfill_value('PatientDeposit', 'source', 'KIOREX_PAY', 'KIORLY_PAY');
SELECT kx_brand_backfill_value('CommissionRule', 'payerKey', 'KIOREX_PAY', 'KIORLY_PAY');
SELECT kx_brand_backfill_value('LabSampleCollection', 'labStatus', 'RECEIVED_BY_KIOREX', 'RECEIVED_BY_KIORLY');
SELECT kx_brand_backfill_value('OnboardingEvent', 'origin', 'KIOREX', 'KIORLY');
SELECT kx_brand_backfill_value('VisitFeedback', 'source', 'KIOREX_SURVEY', 'KIORLY_SURVEY');
SELECT kx_brand_backfill_value('PatientExternalRef', 'system', 'kiorex-passport', 'kiorly-passport');
SELECT kx_brand_backfill_value('KiorexCommissionCharge', 'rateSource', 'KIOREX_DEFAULT', 'KIORLY_DEFAULT');
SELECT kx_brand_backfill_value('KiorexCommissionCharge', 'rateSource', 'KIOREX_OVERRIDE', 'KIORLY_OVERRIDE');

-- Column defaults follow the new value.
ALTER TABLE "OutboxEvent" ALTER COLUMN "target" SET DEFAULT 'KIORLY';

-- 3. AuditLog action / resource (plain table, no trigger): prefix and infix spellings, batched.
DO $$
DECLARE n integer;
BEGIN
  LOOP
    UPDATE "AuditLog" SET
      "action" = replace(replace(replace("action", 'kiorex', 'kiorly'), 'KIOREX', 'KIORLY'), 'Kiorex', 'Kiorly'),
      "resource" = replace(replace(replace("resource", 'kiorex', 'kiorly'), 'KIOREX', 'KIORLY'), 'Kiorex', 'Kiorly')
    WHERE ctid IN (
      SELECT ctid FROM "AuditLog"
      WHERE "action" ~* 'kiorex' OR "resource" ~* 'kiorex'
      LIMIT 5000);
    GET DIAGNOSTICS n = ROW_COUNT;
    EXIT WHEN n = 0;
  END LOOP;
END $$;

-- 4. Stored JSON keys: tenant provider settings (kiorexConnect ...) and market commercial config / feature defaults (kiorex ...).
UPDATE "Tenant" SET "providerSettings" = kx_brand_rename_json_keys("providerSettings") WHERE "providerSettings"::text ~ '[kK]iorex';
UPDATE "Market" SET "commercialConfig" = kx_brand_rename_json_keys("commercialConfig") WHERE "commercialConfig"::text ~ '[kK]iorex';
UPDATE "Market" SET "featureDefaults" = kx_brand_rename_json_keys("featureDefaults") WHERE "featureDefaults"::text ~ '[kK]iorex';

DROP FUNCTION kx_brand_backfill_value(text, text, text, text);
DROP FUNCTION kx_brand_rename_json_keys(jsonb);
