-- N7: end the sessions of the three legacy login roles (NOLOGIN does not end an existing session). Run by the retire document ONLY after the NOLOGIN transaction committed, never in a dry run.
-- Safety invariant inside the file: refuses unless all three roles are already NOLOGIN, so it can never end a session of a role that could simply reconnect. Own session excluded. No other role is ever matched.
\set ON_ERROR_STOP on
SELECT count(*) = 0 AS all_nologin FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') AND rolcanlogin \gset
\if :all_nologin
\else
\echo refused: a legacy role can still log in, sessions are not ended
SELECT 1/0 AS refused_role_can_login;
\endif
\echo legacy_sessions_before
SELECT usename, state, count(*) AS sessions FROM pg_stat_activity WHERE usename IN ('platform', 'kiorly_provider', 'kiorly_marketplace') AND pid <> pg_backend_pid() GROUP BY 1, 2 ORDER BY 1, 2;
\echo legacy_sessions_terminated
SELECT count(*) FILTER (WHERE pg_terminate_backend(pid)) AS legacy_sessions_terminated FROM pg_stat_activity WHERE usename IN ('platform', 'kiorly_provider', 'kiorly_marketplace') AND pid <> pg_backend_pid();
