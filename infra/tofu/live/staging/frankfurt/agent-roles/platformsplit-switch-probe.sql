-- A5 platform switch probe (31 Dec 2026, TEST only, READ ONLY in effect): run by the switch documents as the INDEPENDENT login of ONE platform service (psql -v svc=api|jobs -v old=<old login>),
-- inside BEGIN ... ROLLBACK added by the caller, so nothing is ever committed. Every write statement is `WHERE false`: PostgreSQL checks the table privilege when the statement starts, so the
-- result proves the grant without changing a row. The tables and grants are exactly those of platformsplit-roles-apply.sql (runtime: DML on every table; jobs: DML on OutboxEvent and InboxEvent only);
-- no grant is assumed beyond that document. Prints names, words and counts only, never a value or a password.
\set ON_ERROR_STOP on
SELECT (:'svc' IN ('api', 'jobs')) AS svc_ok \gset
\if :svc_ok
\else
\echo refused: svc must be api or jobs
SELECT 1/0 AS refused_service;
\endif
SELECT (:'old' IN ('platform', 'kiorly_platform')) AS old_ok \gset
\if :old_ok
\else
\echo refused: old must be platform or kiorly_platform
SELECT 1/0 AS refused_old_login;
\endif
SELECT 'probe identity user=' || current_user || ' session=' || session_user || ' database=' || current_database()
  || ' old_member=' || CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'old') THEN pg_has_role(current_user, :'old', 'member')::text ELSE 'absent' END;
SELECT (:'svc' = 'api') AS is_api \gset
\if :is_api
SELECT 'probe step=read_PatientProfile ok' FROM (SELECT count(*) FROM public."PatientProfile") s;
SELECT 'probe step=read_FlagValue ok' FROM (SELECT count(*) FROM public."FlagValue") s;
UPDATE public."PatientProfile" SET id = id WHERE false;
SELECT 'probe step=write_PatientProfile ok';
DELETE FROM public."PatientProfile" WHERE false;
SELECT 'probe step=delete_PatientProfile ok';
\else
SELECT 'probe step=read_OutboxEvent ok' FROM (SELECT count(*) FROM public."OutboxEvent") s;
SELECT 'probe step=read_InboxEvent ok' FROM (SELECT count(*) FROM public."InboxEvent") s;
UPDATE public."InboxEvent" SET id = id WHERE false;
SELECT 'probe step=write_InboxEvent ok';
DELETE FROM public."OutboxEvent" WHERE false;
SELECT 'probe step=delete_OutboxEvent ok';
\endif
SELECT 'probe done svc=' || :'svc';
