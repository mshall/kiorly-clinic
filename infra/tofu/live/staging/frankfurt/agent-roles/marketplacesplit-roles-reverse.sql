-- AH-C2 B1: rollback of marketplacesplit-roles-apply.sql. DRAFT, NOT APPLIED. Nothing is dropped (no DROP in any document): the three LOGIN roles lose LOGIN, ownership returns to the superuser that runs this file.
-- Use only when the new database must be frozen without dropping it; before the Marketplace switch the simpler rollback is dropping kiorly_marketplace, after the switch it is pointing Marketplace back at the shared database (design note).
-- Run as the host superuser connected to kiorly_marketplace, in one transaction.
\set ON_ERROR_STOP on
DO $$
DECLARE r record; tgt text := current_user;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO %I', r.schemaname, r.tablename, tgt);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequence_name, tgt);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO %I', r.typname, tgt);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO %I', r.sig, tgt);
  END LOOP;
  EXECUTE format('ALTER SCHEMA public OWNER TO %I', tgt);
  EXECUTE format('ALTER DATABASE kiorly_marketplace OWNER TO %I', tgt);
END $$;
ALTER ROLE kiorly_marketplace_migrator NOLOGIN;
ALTER ROLE kiorly_marketplace_runtime NOLOGIN;
ALTER ROLE kiorly_marketplace_jobs NOLOGIN;
SELECT 'reverse_owner' AS k, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
