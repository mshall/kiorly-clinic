-- W553 (AH-C2 N6): role split of the Provider's own database kiorly_provider on TEST. Based on the WS3 template v3 (AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql), fixed to this one database.
-- Run as the host superuser connected to kiorly_provider, inside one transaction (the wrapper adds BEGIN and COMMIT, or ROLLBACK for the dry run). Idempotent. No DROP of anything.
-- Variables (never printed): pw_mig, pw_run, pw_jobs. Old login role: kiorly_provider (stays the database login of today's tooling; it becomes a MEMBER of the migrator so every W547/W549 document keeps working).
\set ON_ERROR_STOP on
\echo before_owner_counts
SELECT 'before' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;

-- 1. roles: owner NOLOGIN; migrator, runtime, jobs LOGIN without any extra attribute
SELECT format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', 'kiorly_provider_owner') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kiorly_provider_owner')\gexec
SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r) FROM (VALUES ('kiorly_provider_migrator'), ('kiorly_provider_runtime'), ('kiorly_provider_jobs')) v(r) WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)\gexec
ALTER ROLE kiorly_provider_migrator LOGIN PASSWORD :'pw_mig';
ALTER ROLE kiorly_provider_runtime LOGIN PASSWORD :'pw_run';
ALTER ROLE kiorly_provider_jobs LOGIN PASSWORD :'pw_jobs';
-- the old login keeps working through the migrator (retire it with ALTER ROLE kiorly_provider NOLOGIN only after rollback acceptance, template step 9)
GRANT kiorly_provider_migrator TO kiorly_provider;

-- 2. database privileges: no PUBLIC; only the three login identities (the old login through the migrator)
ALTER DATABASE kiorly_provider OWNER TO kiorly_provider_owner;
REVOKE ALL ON DATABASE kiorly_provider FROM PUBLIC;
REVOKE ALL ON DATABASE kiorly_provider FROM kiorly_provider_migrator, kiorly_provider_runtime, kiorly_provider_jobs;
GRANT CONNECT ON DATABASE kiorly_provider TO kiorly_provider_migrator, kiorly_provider_runtime, kiorly_provider_jobs;

-- 3. schema public
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kiorly_provider_owner;
GRANT USAGE, CREATE ON SCHEMA public TO kiorly_provider_migrator;
GRANT USAGE ON SCHEMA public TO kiorly_provider_runtime, kiorly_provider_jobs;

-- 4. existing objects: ownership to the migrator (counts printed before and after; reverse: providersplit-roles-reverse.sql)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_provider_migrator', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_provider_migrator', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kiorly_provider_migrator', r.typname);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO kiorly_provider_migrator', r.sig);
  END LOOP;
END $$;

-- 5. runtime grants: DML only (no DDL, no TRUNCATE, no TRIGGER, no REFERENCES); the migration ledger is not readable by the runtime (C1)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_provider_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_provider_runtime;
-- (D2, review of PR 810) conditional: on an empty database (B1) the ledger does not exist yet and an unconditional REVOKE ... ON TABLE would abort the transaction. Absent = skipped with a NOTICE; the B2 run (after the restore) revokes it.
DO $$ BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public._prisma_migrations FROM kiorly_provider_runtime';
    RAISE NOTICE 'ledger_revoked=true';
  ELSE RAISE NOTICE 'ledger_revoked=false (no _prisma_migrations yet: run this file again after the data copy)'; END IF;
END $$;

-- 6. jobs grants (C4): the outbox and inbox tables that exist in this schema, by name; names that do not exist are listed, never an error
DO $$
DECLARE t text; done text := ''; skipped text := '';
BEGIN
  FOREACH t IN ARRAY ARRAY['OutboxEvent','InboxEvent'] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO kiorly_provider_jobs', t); done := done || t || ' ';
    ELSE skipped := skipped || t || ' '; END IF;
  END LOOP;
  RAISE NOTICE 'jobs_granted=% jobs_table_absent=%', done, skipped;
END $$;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_provider_jobs;
-- 6a. (C3 finding F1, Provider) jobs does NOT need InboundEventInbox: its writers run in the inbound webhook request (runtime role) and the ops dashboards only read it as runtime; no timer drains it as jobs (decision note AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28, section 5).
--     The grant above no longer lists it. A database that already carries the old grant loses it here (idempotent, absent table skipped). Inverse if a jobs drain is ever designed (class-gated, matrix config changes in the same PR):
--     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."InboundEventInbox" TO kiorly_provider_jobs;
DO $$ BEGIN
  IF to_regclass('public."InboundEventInbox"') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public."InboundEventInbox" FROM kiorly_provider_jobs';
    RAISE NOTICE 'jobs_inbound_event_inbox_revoked=true';
  END IF;
END $$;

-- 6b. money tables: the 14 tables guarded by the row triggers of migration 20271225900001 (database setting kiorly.pay_ledger_guard=deny) are READ ONLY for runtime and jobs. A session can switch a custom setting off
--     by itself (MEASURED in the W553 fixture: SET kiorly.pay_ledger_guard = 'allow' changes the runtime role's error from the guard to a NOT NULL check), so the trigger alone is not a boundary against the runtime role;
--     the missing write privilege is. The triggers stay as the second layer (and the only one against the owner roles). Inverse, if the own database must own money again after RESET of the setting:
--     GRANT INSERT, UPDATE, DELETE ON <the 14 tables> TO kiorly_provider_runtime;  (runtime only; jobs holds no privilege on any money table, Q-436)
DO $$
DECLARE t text; n int := 0;
BEGIN
  FOREACH t IN ARRAY ARRAY['PaymentIntent','PaymentAttempt','PaymentDispute','PaymentMethodToken','Refund','Payout','LedgerTx','LedgerEntry','PayLink','PayLinkIssue','PayRoutingDecision','PayWebhookInbox','PspSettlementFile','PspSettlementLine'] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.%I FROM kiorly_provider_runtime, kiorly_provider_jobs', t); n := n + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'money_tables_made_read_only=%', n;
END $$;

-- 6c. (Q-436, V22.5-D3) jobs does NOT need PayWebhookInbox: the Pay inbox drain is a 30s timer inside the Pay owner process, which uses the PrismaService
--     connection (the runtime credential on the Provider), not a jobs login. It creates, claims, updates and reads PayWebhookInbox and writes AuditLog and
--     money tables through PrismaService; no code path selects a jobs login. SELECT alone on PayWebhookInbox could not run that drain anyway.
--     Section 6 no longer lists PayWebhookInbox. A database that already carries the old SELECT grant loses it here (idempotent, absent table skipped).
--     Inverse only if a jobs drain is ever designed (class-gated, matrix config changes in the same PR): GRANT SELECT ON TABLE public."PayWebhookInbox" TO kiorly_provider_jobs;
DO $$ BEGIN
  IF to_regclass('public."PayWebhookInbox"') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public."PayWebhookInbox" FROM kiorly_provider_jobs';
    RAISE NOTICE 'jobs_pay_webhook_inbox_revoked=true';
  END IF;
END $$;

-- 7. default privileges for future objects, created by the migrator or by the old login (provider-migrate still runs as the old login today)
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_provider_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_provider_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_provider_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_provider_runtime;
-- Functions (D1, review of PR 810): the former schema-level `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` was a NO-OP (it cannot remove the built-in global PUBLIC execute default). Effective form: the GLOBAL revoke (no IN SCHEMA) for each role that creates functions, plus a schema-level re-grant to the three own logins so later functions (also extension functions created by the migrator) stay usable by them exactly as today. Idempotent; reverse in the matching reverse file.
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO kiorly_provider_runtime, kiorly_provider_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO kiorly_provider_runtime, kiorly_provider_jobs;

-- 8. functions: no PUBLIC execute on existing ones; extension-owned and SECURITY DEFINER functions are re-granted to runtime and jobs (C3)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (
      EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e') OR p.prosecdef)
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO kiorly_provider_runtime, kiorly_provider_jobs, kiorly_provider_migrator', r.sig);
  END LOOP;
END $$;

\echo after_owner_counts
SELECT 'after' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
SELECT 'database_owner' AS k, pg_get_userbyid(datdba) AS v FROM pg_database WHERE datname = 'kiorly_provider';
