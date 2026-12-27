-- AH-C2 B1 (class A, risk 2): role split of the Marketplace's own database kiorly_marketplace. DRAFT, NOT APPLIED to any database by this file's commit. Derived from providersplit-roles-apply.sql (W553 N6), platformsplit-roles-apply.sql and the C3-F1 decision note (_docs/separation/AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md).
-- Differences from the platform document:
--   * No old login role and no bridge membership: kiorly_marketplace is a NEW database (Phase B step B1, created by the host superuser), so no previous login owns anything here. The rollback before the switch is dropping the database; after the switch it is pointing Marketplace back at the shared database (design note, section Rollback). marketplacesplit-roles-reverse.sql only removes LOGIN.
--   * No money-table revoke (Provider section 6b) and no money-table grant: the 19 Pay-owner ledger tables (14 guarded money tables + 5 recorded exclusions PspSetting, PayKillSwitch, PayMatchSignal, PayOrgProviderPref, PayFraudAssessment; table-database-map.json payLedger.models) are PLATFORM-owned, not owned by this database, and the Marketplace database holds none of them. RefundDestinationChoice is Marketplace-owned (replicated kernel table, model-databases.json ALL): expected present here, not part of that set.
--   * Section 6: jobs gets DML on OutboxEvent and InboxEvent only, by name, plus USAGE/SELECT on the sequences those two tables own (not on every sequence).
--   * The document is safe to run twice: once on the empty database (B1: roles, privileges, default privileges) and once more after the data copy (B2: it re-assigns ownership of the restored objects and re-issues the grants). Re-running changes nothing that is already in place.
-- Run as the host superuser connected to kiorly_marketplace, inside one transaction (the wrapper adds BEGIN and COMMIT, or ROLLBACK for the dry run). Idempotent. No DROP of anything.
-- PASSWORDS (review O1): section 1 resets ALL THREE passwords on EVERY run (ALTER ROLE ... PASSWORD). B1 and B2 must therefore be run with identical values for pw_mig, pw_run and pw_jobs, otherwise the roles rotate between the runs. psql substitutes the variables on the client side, so the server receives the password inside the statement text: the host's log_statement / log_min_duration_statement / pgaudit settings MUST be checked before the apply (UNVERIFIED on the real host); if statements are logged, do not run this file as is.
-- B2 IS A HARD STEP (review O2): the two jobs table grants (section 6) only arrive when this file runs again AFTER the tables exist (B1 prints NOTICE jobs_table_absent=OutboxEvent InboxEvent; B2 prints jobs_granted=OutboxEvent InboxEvent). Default privileges give jobs nothing. Check after B2: the set of tables on which kiorly_marketplace_jobs holds privileges equals exactly {OutboxEvent, InboxEvent}, e.g. SELECT string_agg(DISTINCT table_name, ',' ORDER BY table_name) FROM information_schema.role_table_grants WHERE grantee = 'kiorly_marketplace_jobs' AND table_schema = 'public'; must return InboxEvent,OutboxEvent. Not done = jobs cannot read or write its queue.
-- Variables (never printed): pw_mig, pw_run, pw_jobs. The three passwords belong in the Marketplace's own secret container, never in a container another service reads (the secret-reference audit checks this).
\set ON_ERROR_STOP on
\echo before_owner_counts
SELECT 'before' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;

-- 1. roles: owner NOLOGIN; migrator, runtime, jobs LOGIN without any extra attribute
SELECT format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', 'kiorly_marketplace_owner') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kiorly_marketplace_owner')\gexec
SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r) FROM (VALUES ('kiorly_marketplace_migrator'), ('kiorly_marketplace_runtime'), ('kiorly_marketplace_jobs')) v(r) WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)\gexec
ALTER ROLE kiorly_marketplace_migrator LOGIN PASSWORD :'pw_mig';
ALTER ROLE kiorly_marketplace_runtime LOGIN PASSWORD :'pw_run';
ALTER ROLE kiorly_marketplace_jobs LOGIN PASSWORD :'pw_jobs';

-- 2. database privileges: no PUBLIC; only the three login identities
ALTER DATABASE kiorly_marketplace OWNER TO kiorly_marketplace_owner;
REVOKE ALL ON DATABASE kiorly_marketplace FROM PUBLIC;
REVOKE ALL ON DATABASE kiorly_marketplace FROM kiorly_marketplace_migrator, kiorly_marketplace_runtime, kiorly_marketplace_jobs;
GRANT CONNECT ON DATABASE kiorly_marketplace TO kiorly_marketplace_migrator, kiorly_marketplace_runtime, kiorly_marketplace_jobs;

-- 3. schema public
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kiorly_marketplace_owner;
GRANT USAGE, CREATE ON SCHEMA public TO kiorly_marketplace_migrator;
GRANT USAGE ON SCHEMA public TO kiorly_marketplace_runtime, kiorly_marketplace_jobs;

-- 4. existing objects: ownership to the migrator (counts printed before and after; reverse: marketplacesplit-roles-reverse.sql)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_marketplace_migrator', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_marketplace_migrator', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kiorly_marketplace_migrator', r.typname);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO kiorly_marketplace_migrator', r.sig);
  END LOOP;
END $$;

-- 5. runtime grants: DML only (no DDL, no TRUNCATE, no TRIGGER, no REFERENCES); the migration ledger is not readable by the runtime (C1)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_marketplace_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_marketplace_runtime;
-- the ledger does not exist yet on the empty database of step B1, so the revoke is conditional (the Provider and platform documents run on databases that already have it)
DO $$ BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN EXECUTE 'REVOKE ALL ON TABLE public._prisma_migrations FROM kiorly_marketplace_runtime'; END IF;
END $$;

-- 6. jobs grants (C4, F1 note): the outbox and inbox pair only, by name; a name that does not exist is listed, never an error. Sequences: only those owned by the two tables.
DO $$
DECLARE t text; s record; done text := ''; skipped text := '';
BEGIN
  FOREACH t IN ARRAY ARRAY['OutboxEvent','InboxEvent'] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO kiorly_marketplace_jobs', t); done := done || t || ' ';
      FOR s IN SELECT pg_get_serial_sequence(format('public.%I', t), a.attname) AS seq
               FROM pg_attribute a WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped
                 AND pg_get_serial_sequence(format('public.%I', t), a.attname) IS NOT NULL
      LOOP
        EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO kiorly_marketplace_jobs', s.seq);
      END LOOP;
    ELSE skipped := skipped || t || ' '; END IF;
  END LOOP;
  RAISE NOTICE 'jobs_granted=% jobs_table_absent=%', done, skipped;
END $$;

-- 7. default privileges for future objects created by the migrator (the only role that runs migrations here)
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_marketplace_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_marketplace_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_marketplace_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_marketplace_runtime;
-- Functions (review D1): a schema-level ALTER DEFAULT PRIVILEGES ... IN SCHEMA public ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC is a NO-OP (it cannot remove the built-in global PUBLIC execute default), so it is not used. The correct, effective statement covers the EXISTING functions only:
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
-- Functions created LATER by the migrator stay executable by PUBLIC unless the migrator role sets its own default privileges (ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_marketplace_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, without IN SCHEMA, run by or for that role). Impact is low because only the three own logins can connect (section 2). Section 8 repeats the revoke for the functions present at that point.

-- 8. functions: no PUBLIC execute on existing ones; extension-owned (btree_gist, pg_trgm) and SECURITY DEFINER functions are re-granted to runtime, jobs and migrator (C3)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (
      EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e') OR p.prosecdef)
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO kiorly_marketplace_runtime, kiorly_marketplace_jobs, kiorly_marketplace_migrator', r.sig);
  END LOOP;
END $$;

\echo after_owner_counts
SELECT 'after' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
SELECT 'database_owner' AS k, pg_get_userbyid(datdba) AS v FROM pg_database WHERE datname = 'kiorly_marketplace';

-- VERIFICATION BLOCK (review O3), commented out: run by hand after the B2 data copy, never part of the apply. Section 5 gives the runtime DML on every table, so a PLATFORM-owned Pay ledger table copied here by mistake would become writable. Expected: ledger_tables_present = 0. The set is the 19 PLATFORM-owned Pay-owner ledger tables = 14 guarded money tables + 5 recorded exclusions (apps/api/boundaries/table-database-map.json payLedger.models in the Marketplace repository). RefundDestinationChoice is Marketplace-owned (replicated kernel table): expected present on this database, excluded from this check and not counted.
-- SELECT count(*) AS ledger_tables_present FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('LedgerEntry','LedgerTx','PayFraudAssessment','PayKillSwitch','PayLink','PayLinkIssue','PayMatchSignal','PayOrgProviderPref','PayRoutingDecision','PayWebhookInbox','PaymentAttempt','PaymentDispute','PaymentIntent','PaymentMethodToken','Payout','PspSetting','PspSettlementFile','PspSettlementLine','Refund');
-- Expected 0; any other value: STOP, revoke the runtime grants on those tables and report to the coordinator.
