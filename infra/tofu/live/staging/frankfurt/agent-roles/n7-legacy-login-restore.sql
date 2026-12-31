-- N7 rollback: give the three legacy login roles their LOGIN back (the reverse of n7-legacy-login-retire.sql). FIXED list, no parameter. The retire step never changed a secret, so the old credentials work again as they were.
-- Fails closed when a role is missing, or when a role has no stored secret at all (a LOGIN without a secret would not restore anything). Run by the wrapper inside BEGIN and ROLLBACK (dry) or COMMIT (restore). Idempotent.
\set ON_ERROR_STOP on
SELECT count(*) = 3 AS legacy_roles_ok FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') \gset
\if :legacy_roles_ok
\else
\echo refused: one of the three legacy login roles does not exist
SELECT 1/0 AS refused_missing_legacy_role;
\endif
SELECT count(*) = 3 AS secrets_ok FROM pg_authid WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') AND rolpassword IS NOT NULL \gset
\if :secrets_ok
\else
\echo refused: a legacy role has no stored secret, a restored LOGIN would not restore the old access
SELECT 1/0 AS refused_no_secret;
\endif
\echo legacy_before
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') ORDER BY rolname;
ALTER ROLE platform LOGIN;
ALTER ROLE kiorly_provider LOGIN;
ALTER ROLE kiorly_marketplace LOGIN;
\echo legacy_after_in_this_transaction
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('platform', 'kiorly_provider', 'kiorly_marketplace') ORDER BY rolname;
