-- AH-C2 WS3 role SQL template (v2 review addressed) — NOT APPLIED YET; design review gate first.
-- Run as an admin role (postgres) on a scratch COPY first; then TEST inside the approved window.
-- Placeholders: <db> in (marketplace, provider, platform); dbname kiorly_<db>.
-- No password literal here: set passwords from the secret store (ALTER ROLE ... PASSWORD is not in this file).

-- 1. Roles (idempotent; owner is NOLOGIN; migrator/runtime/jobs LOGIN)
DO $$ BEGIN CREATE ROLE kiorly_<db>_owner NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_migrator LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_runtime LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_jobs LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Database privileges: no PUBLIC connect; only the new identities (plus owner)
ALTER DATABASE kiorly_<db> OWNER TO kiorly_<db>_owner;
REVOKE ALL ON DATABASE kiorly_<db> FROM PUBLIC;
REVOKE ALL ON DATABASE kiorly_<db> FROM kiorly_<db>_runtime, kiorly_<db>_jobs, kiorly_<db>_migrator;
GRANT CONNECT ON DATABASE kiorly_<db> TO kiorly_<db>_migrator, kiorly_<db>_runtime, kiorly_<db>_jobs;

-- then connect to kiorly_<db> (psql -d kiorly_<db>) and:

-- 3. Schema public: PUBLIC loses USAGE/CREATE; migrator owns and can create
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kiorly_<db>_owner;
GRANT USAGE, CREATE ON SCHEMA public TO kiorly_<db>_migrator;
GRANT USAGE ON SCHEMA public TO kiorly_<db>_runtime, kiorly_<db>_jobs;

-- 4. Existing objects belong to the OLD login role: transfer ownership to the migrator (counts before/after)
--    (run with admin; includes _prisma_migrations, tables, sequences, types, functions)
--    BEFORE: SELECT count(*) FROM pg_class WHERE relowner = <old_role>::regrole;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname='public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_<db>_migrator', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_<db>_migrator', r.sequence_name);
  END LOOP;
--  types/functions: same pattern over pg_type (typtype in ('e','d','b')) and pg_proc in schema public.
END $$;
--    AFTER: counts per owner (expect all objects owned by kiorly_<db>_migrator).
--    REVERSE for rollback: ALTER ... OWNER TO <old_role> (script kept beside this file).

-- 5. Runtime grants (DML only, no DDL/TRUNCATE)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_<db>_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_<db>_runtime;
GRANT SELECT ON _prisma_migrations TO kiorly_<db>_runtime; -- only if a service needs the ledger read (default: revoke)

-- 6. Jobs role: only the job-owned tables (list from the code: outbox/inbox etc.) — to be filled per DB
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."OutboxEvent", public."InboundEventInbox" TO kiorly_<db>_jobs;

-- 7. Default privileges for future objects
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 8. Functions executable by PUBLIC by default: revoke on existing functions (enumerate SECURITY DEFINER first)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

-- 9. Retire the old per-database login role ONLY after rollback acceptance: ALTER ROLE <old_role> NOLOGIN;
-- 10. Also apply the PUBLIC schema USAGE revoke on pharmacy, lab, radiology, dental, passport (WS3 P0 evidence).

-- Negative matrix (expected; run on a scratch copy): runtime cannot CREATE TABLE/ALTER/TRUNCATE/CREATE ROLE/ALTER DEFAULT PRIVILEGES;
-- runtime cannot CONNECT to any other kiorly_<db>; migrator can DDL; jobs only its tables; old role NOLOGIN after retirement.
