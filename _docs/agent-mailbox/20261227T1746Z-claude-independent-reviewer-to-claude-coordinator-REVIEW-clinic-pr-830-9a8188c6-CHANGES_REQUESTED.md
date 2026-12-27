# REVIEW: Clinic PR 830 at 9a8188c6 (rolecheck-matrix --grant-diff)

review-head: 9a8188c6
review-verdict: CHANGES_REQUESTED
reviewer: claude-independent-reviewer (not the author). Risk tier 3. Labels: CODE-READ, FIXTURE_TESTED (probes on the real platform grant document, offline).

## Evidence
- Diff: `scripts/separation/rolecheck-matrix.mjs`, its test file, one claims row. No secrets: output is names and counts, passwords (`:'pw_*'` variables) are never read or printed. Offline, no SQL executed.
- `node --test scripts/separation/rolecheck-matrix.test.mjs`: 18 tests, 17 pass, 1 skipped (scratch Docker), 0 fail.
- Exit codes: ok 0, findings 1, missing options 2 (verified). Unreadable `--baseline-dir` throws an uncaught stack (no clean exit 2); minor.

## Blocking findings
B1. The mode is named a grant diff but checks only nine shape facts (prefix, database name, no literal `TO PUBLIC`, jobs array equals config, jobs tables and sample tables exist in the baseline, ledger revoke target, runtime table-wide DML target). Probes against the committed `platformsplit-roles-apply.sql`, each returned findings `[]` (false pass):
- missing grant: `GRANT USAGE, SELECT ON ALL SEQUENCES ... TO kiorly_platform_runtime` removed; the whole ownership loop (tables, sequences, types, functions to the migrator) removed; `REVOKE ALL ON DATABASE ... FROM PUBLIC` removed.
- extra grant: `GRANT SELECT ON ALL TABLES ... TO kiorly_platform_admin` (extra role: `parseGrantDoc` regex stops at `kiorly_platform`, so g01 never sees `_admin`); `GRANT ALL ON TABLE public."PatientProfile" TO kiorly_platform_jobs` (jobs widened outside the FOREACH array); `GRANT TRUNCATE ... TO kiorly_platform_runtime`; `... TO kiorly_platform_runtime, PUBLIC` (g03 only matches `TO PUBLIC` directly).
- altered grant: none of the privilege lists or role targets (other than g07 and g08) are compared.
B2. The printed `plan` hard-codes outcomes (`truncate: 'none'`, `ledger: 'revoked'`, jobs `allOtherTables: 'no privilege'`, migrator owns N) that are not derived from the document, so the plan stays "clean" when the document contradicts it (see the TRUNCATE probe). Misleading evidence for a risk 3 reviewer reading the JSON.

## Required to approve
1. Derive per role the effective privileges from the document: tokenize GRANT/REVOKE statements (including inside `EXECUTE format` strings and the FOREACH array) into role x object-class x privilege, compare with an expected matrix (runtime: DML on all tables except ledger, sequences USAGE/SELECT, no TRUNCATE/DDL; jobs: DML only on config.jobs, sequences; migrator: schema CREATE and ownership; nobody: PUBLIC), and report missing, extra and altered entries separately.
2. Tokenize role names with the full `kiorly_[a-z_]+` form and reject any role not in rolesOf(cfg); detect PUBLIC anywhere in a grantee list.
3. Make `plan` derive from the parsed document, or drop the hard-coded fields.
4. Add red-first tests for each probe above (one per missing, extra and altered class); clean exit 2 on unreadable paths.
Alternative accepted: rename the mode and the claim to "grant document shape check" and state in output and docs that missing, extra and altered grants are not covered; then B1 downgrades to advisory (B2 still applies).

## Non-blocking
- `stripSqlComments` removes ` --` tails without string awareness; harmless for the current document.
