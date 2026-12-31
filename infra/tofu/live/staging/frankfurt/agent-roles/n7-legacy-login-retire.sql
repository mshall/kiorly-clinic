-- N7 (SEP-N7-H0, founder decision of 31 Dec 2026): retire the three legacy per-database LOGIN roles. FIXED list, no parameter, no variable: platform (kernel database login, also shared through platform.env), kiorly_provider, kiorly_marketplace.
-- The only mutation is NOLOGIN. A login that is not permitted is observable (SQLSTATE 28000 with the right secret); nothing here touches a secret, an owner, a membership or a grant, and nothing is removed.
-- Run as the host superuser by the document wrapper: the wrapper adds BEGIN and then ROLLBACK for `dry` or COMMIT for `apply`. Running sessions are NOT ended by NOLOGIN: the separate terminate file does that after this one is committed.
-- Idempotent: a role that is already NOLOGIN stays so. Fails closed (ON_ERROR_STOP, then no COMMIT) when any of the three roles is missing.
\set ON_ERROR_STOP on
SELECT count(*) = 3 AS legacy_roles_ok FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') \gset
\if :legacy_roles_ok
\else
\echo refused: one of the three legacy login roles does not exist
SELECT 1/0 AS refused_missing_legacy_role;
\endif
\echo legacy_before
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') ORDER BY rolname;
ALTER ROLE platform NOLOGIN;
ALTER ROLE kiorly_provider NOLOGIN;
ALTER ROLE kiorly_marketplace NOLOGIN;
\echo legacy_after_in_this_transaction
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') ORDER BY rolname;
