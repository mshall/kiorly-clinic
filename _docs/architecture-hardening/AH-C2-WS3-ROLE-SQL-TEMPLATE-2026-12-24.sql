-- AH-C2 WS3 role SQL template v3 (25 Dec 2026) — conditions C1-C5 of the coordinator verdict (ANSWER 20261227T0710Z) addressed.
-- NOT APPLIED to TEST yet; one scratch rehearsal first (see AH-C2-WS3-NEGATIVE-MATRIX-RESULT-2026-12-25.md).
-- Run as an admin role on a scratch COPY first; then TEST inside the approved window.
-- Placeholders: <db> in (marketplace, provider, platform); <admin> = the role that runs this SQL.
-- No password literal here: set passwords from the secret store (ALTER ROLE ... PASSWORD is not in this file).

-- 1. Roles (idempotent; owner is NOLOGIN; migrator/runtime/jobs LOGIN)
DO $$ BEGIN CREATE ROLE kiorly_<db>_owner NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_migrator LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_runtime LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_jobs LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 0. (C5) managed Postgres: the admin is not a true superuser -> membership lets it ALTER OWNER (roles must exist first). REVOKE after the run.
GRANT kiorly_<db>_owner, kiorly_<db>_migrator TO <admin>;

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
--    BEFORE: SELECT count(*) FROM pg_class WHERE relowner = <old_role>::regrole;
--    Includes tables, sequences, types (C2; enum/domain/base, no array types) and functions (C2; not extension-owned).
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname='public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_<db>_migrator', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_<db>_migrator', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname='public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_type'::regclass AND d.objid=t.oid AND d.deptype='e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kiorly_<db>_migrator', r.typname);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname='public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO kiorly_<db>_migrator', r.sig);
  END LOOP;
END $$;
--    AFTER: counts per owner (expect all non-extension objects owned by kiorly_<db>_migrator).
--    REVERSE: AH-C2-WS3-ROLE-SQL-REVERSE-2026-12-25.sql (run it with the same <db>/<old_role> substitution).

-- 5. Runtime grants (DML only, no DDL/TRUNCATE)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_<db>_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_<db>_runtime;
-- C1: the ALL TABLES grant also covers _prisma_migrations -> revoke explicitly; runtime cannot read the ledger (default: no)
REVOKE ALL ON TABLE public._prisma_migrations FROM kiorly_<db>_runtime;

-- 6. Jobs role (C4): the job-owned outbox/inbox tables, by name from the schema (both provider and marketplace have them)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."OutboxEvent", public."InboundEventInbox", public."InboxEvent", public."PayWebhookInbox" TO kiorly_<db>_jobs;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_<db>_jobs;

-- 7. Default privileges for future objects (C4 adds jobs)
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_<db>_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kiorly_<db>_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 8. Functions executable by PUBLIC by default: revoke on existing functions; (C3) re-grant EXECUTE to runtime and jobs on
--    extension-owned functions and SECURITY DEFINER functions (otherwise uuid/pgcrypto/trigram break for runtime)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname='public' AND (
      EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')
      OR p.prosecdef)
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO kiorly_<db>_runtime, kiorly_<db>_jobs', r.sig);
  END LOOP;
END $$;

-- 9. Retire the old per-database login role ONLY after rollback acceptance: ALTER ROLE <old_role> NOLOGIN;
-- 10. Also apply steps 3/5/8 (schema public USAGE/CREATE revoke, function EXECUTE revoke) to pharmacy, lab, radiology, dental, passport.
-- 11. After the run: REVOKE kiorly_<db>_owner, kiorly_<db>_migrator FROM <admin>; (C5)
