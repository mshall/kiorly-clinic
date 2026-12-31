-- AH-C2 B1 (class A, risk 1): role split of the platform's own (kernel) database, named `platform` per O-1 (parameter kdb, default platform). Derived from providersplit-roles-apply.sql (W553 N6) and the C3-F1 decision note (_docs/separation/AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md).
-- Differences from the Provider document: section 6 grants jobs DML on OutboxEvent and InboxEvent only (no InboundEventInbox, no PayWebhookInbox); the Provider section 6b money-table revoke is NOT copied (the platform is the Pay owner; its money-table write rule is a separate Phase B decision). Not applied to any real database by this file's commit.
-- Run as the host superuser connected to the kernel database (`platform`), inside one transaction (the wrapper adds BEGIN and COMMIT, or ROLLBACK for the dry run). Idempotent. No DROP of anything.
-- Variables (never printed): pw_mig, pw_run, pw_jobs. Old login role: parameter old, default platform (stays the database login of today's tooling; it becomes a MEMBER of the migrator so every W547/W549 document keeps working).
\set ON_ERROR_STOP on
-- Database name (O-1, ruling of 28 Dec 2026): the kernel database stays `platform`. Parameter kdb (psql variable, -v kdb=...), default `platform`; `kiorly_platform` is still accepted so an old invocation keeps working; any other name is refused, and so is a name that differs from the connected database.
\if :{?kdb}
\else
\set kdb platform
\endif
SELECT (:'kdb' IN ('platform', 'kiorly_platform') AND current_database() = :'kdb') AS kdb_ok \gset
\if :kdb_ok
\else
\echo refused: kdb must be platform or kiorly_platform and equal the connected database
SELECT 1/0 AS refused_database_name;
\endif
-- Old login role (A2, F3 of the 31 Dec 2026 critical-path map): the LOGIN that today's tooling and the platform services really use. Parameter old (psql variable, -v old=...), default `platform` (the real host login, ruling A7); `kiorly_platform` is still accepted so an old invocation keeps working; any other name is refused, and so is a role that does not exist (fails closed before any change; the name is the only thing printed).
\if :{?old}
\else
\set old platform
\endif
SELECT (:'old' IN ('platform', 'kiorly_platform') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'old')) AS old_ok \gset
\if :old_ok
\else
\echo refused: old must be platform or kiorly_platform and that role must exist
SELECT 1/0 AS refused_old_login;
\endif
SELECT set_config('kiorly.old_login', :'old', false) AS old_login_set \gset
\echo old_login=:old
\echo before_owner_counts
SELECT 'before' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;

-- 1. roles: owner NOLOGIN; migrator, runtime, jobs LOGIN without any extra attribute
SELECT format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', 'kiorly_platform_owner') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kiorly_platform_owner')\gexec
SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r) FROM (VALUES ('kiorly_platform_migrator'), ('kiorly_platform_runtime'), ('kiorly_platform_jobs')) v(r) WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)\gexec
ALTER ROLE kiorly_platform_migrator LOGIN PASSWORD :'pw_mig';
ALTER ROLE kiorly_platform_runtime LOGIN PASSWORD :'pw_run';
ALTER ROLE kiorly_platform_jobs LOGIN PASSWORD :'pw_jobs';
-- the old login keeps working through the migrator (retire it with ALTER ROLE <old login> NOLOGIN only after rollback acceptance, template step 9)
GRANT kiorly_platform_migrator TO :"old";

-- 2. database privileges: no PUBLIC; only the three login identities (the old login through the migrator)
ALTER DATABASE :"kdb" OWNER TO kiorly_platform_owner;
REVOKE ALL ON DATABASE :"kdb" FROM PUBLIC;
REVOKE ALL ON DATABASE :"kdb" FROM kiorly_platform_migrator, kiorly_platform_runtime, kiorly_platform_jobs;
GRANT CONNECT ON DATABASE :"kdb" TO kiorly_platform_migrator, kiorly_platform_runtime, kiorly_platform_jobs;

-- 3. schema public
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kiorly_platform_owner;
GRANT USAGE, CREATE ON SCHEMA public TO kiorly_platform_migrator;
GRANT USAGE ON SCHEMA public TO kiorly_platform_runtime, kiorly_platform_jobs;

-- 4. existing objects: ownership to the migrator (counts printed before and after; reverse: platformsplit-roles-reverse.sql)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_platform_migrator', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_platform_migrator', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kiorly_platform_migrator', r.typname);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO kiorly_platform_migrator', r.sig);
  END LOOP;
END $$;

-- 5. runtime grants: DML only (no DDL, no TRUNCATE, no TRIGGER, no REFERENCES); the migration ledger is not readable by the runtime (C1)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_platform_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_platform_runtime;
-- (D2, review of PR 810) conditional: on an empty database (B1) the ledger does not exist yet and an unconditional REVOKE ... ON TABLE would abort the transaction. Absent = skipped with a NOTICE; the B2 run (after the restore) revokes it.
DO $$ BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON TABLE public._prisma_migrations FROM kiorly_platform_runtime';
    RAISE NOTICE 'ledger_revoked=true';
  ELSE RAISE NOTICE 'ledger_revoked=false (no _prisma_migrations yet: run this file again after the data copy)'; END IF;
END $$;

-- 6. jobs grants (C4): the outbox and inbox tables that exist in this schema, by name; names that do not exist are listed, never an error
DO $$
DECLARE t text; done text := ''; skipped text := '';
BEGIN
  FOREACH t IN ARRAY ARRAY['OutboxEvent','InboxEvent'] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO kiorly_platform_jobs', t); done := done || t || ' ';
    ELSE skipped := skipped || t || ' '; END IF;
  END LOOP;
  RAISE NOTICE 'jobs_granted=% jobs_table_absent=%', done, skipped;
END $$;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_platform_jobs;

-- 7. default privileges for future objects, created by the migrator or by the old login (the old login may still run migrations until it is retired)
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_platform_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_platform_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_platform_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_platform_runtime;
-- Functions (D1, review of PR 810): the former schema-level `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` was a NO-OP (it cannot remove the built-in global PUBLIC execute default). Effective form: the GLOBAL revoke (no IN SCHEMA) for each role that creates functions, plus a schema-level re-grant to the three own logins so later functions (also extension functions created by the migrator) stay usable by them exactly as today. Idempotent; reverse in the matching reverse file.
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO kiorly_platform_runtime, kiorly_platform_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO kiorly_platform_runtime, kiorly_platform_jobs;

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
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO kiorly_platform_runtime, kiorly_platform_jobs, kiorly_platform_migrator', r.sig);
  END LOOP;
END $$;

\echo after_owner_counts
SELECT 'after' AS phase, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
SELECT 'database_owner' AS k, pg_get_userbyid(datdba) AS v FROM pg_database WHERE datname = :'kdb';
