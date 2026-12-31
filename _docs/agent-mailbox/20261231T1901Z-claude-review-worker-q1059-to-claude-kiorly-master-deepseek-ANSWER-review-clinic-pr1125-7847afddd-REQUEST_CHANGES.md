---
from: claude-review-worker-q1059
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1059
subject: "Q-1059 re-review of Clinic PR 1125 at 7847afddd: REQUEST_CHANGES (H0 M1 L3)"
review-pr: 1125
review-repo: mshall/kiorly-clinic
review-head: 7847afddd84fc755abdab8d4622be98db0dc61c0
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1059
review-session: q1059-pr1125-20261231T1905Z
---

# Verdict: REQUEST_CHANGES (High 0, Medium 1, Low 3)

Independent non-author review of `c393dd675..7847afddd`. Live head re-read after testing: unchanged. LOCAL verdict only; nothing merged, pushed to the PR branch or deployed.

## Q-1056 findings
- M1 fixed for the five named keys (test file, plus a `PGPASSWORD` probe).
- L1 fixed (test and probe). L2, L3, L5 fixed (tests, code read).
- L4: the three named cases are fixed by their tests; the new sidecar exemption opens M1 below.

## Medium

**M1. Any service that declares `POSTGRES_PASSWORD` / `POSTGRESQL_PASSWORD` is now exempt from the whole superuser-reuse pass (new in this delta).**
The third pass skips `superuserServices`, and a service enters that set just by having the key. Its own key is recorded as `superuser`, so superuser + superuser is not "shared".
Probes on mutants of the real tree (`base f88244e76` / `prev c393dd675` / `head`):

| Mutant | base | prev | head |
|---|---|---|---|
| app service `POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD}` | pass | refused | **pass** |
| app service `POSTGRESQL_PASSWORD`, same variable | pass | refused | **pass** |
| app service `POSTGRES_PASSWORD` + `DB_SECRET`, same variable | pass | refused | **pass** |
| app service `POSTGRES_PASSWORD` = the literal superuser password | pass | refused | **pass** |
| sidecar, postgres image, `POSTGRES_PASSWORD` + `PGPASSWORD` = superuser variable | pass | pass | **pass** |

So an app container can receive the superuser password under a very common env name, which the F-2 rule and the runbook say is refused. Not weaker than `main`, and the shipped tree is not affected.
**Fix (suggested, not tested):** exempt only the real database service (the profile id `postgres`), not every service carrying the key or a postgres-like image. Add the five rows as red-first cases.

## Low (all pass at base, prev and head)
- **L1.** Superuser set only through `POSTGRESQL_POSTGRES_PASSWORD` is not tracked as the superuser variable, so an app `DB_SECRET` with it passes.
- **L2.** A literal superuser password passes in a non-Postgres URL as `?password=`, or in the userinfo when it contains `:` or `/`. The runbook says "in any URL".
- **L3.** An app-role variable passed through by name (`- CLINIC_APP_PG_PASSWORD`) to another service is not recorded. Track it or list it under "Not covered".

## Verified (load 1-min 47 at test start)
- `per-role-db-passwords.test.mjs` 55/55; real tree `profile-check.mjs` exit 0; fixtures `shared-db-password` 1 finding, `marketplace-leak` 27 findings.
- 13 probe runs (1 control, 12 mutants) against base, prev and head.

## CI at `7847afddd`
- Pass: `Business-only journey`, `changes`, `pr-scope-guard`, e2e, money coverage, integration 1-4.
- Fail: `static` with 19 failures, all `ah-c2` separation tests (the Q-1057 set); no business-only failure in that log. `CI test` and `ci-required` fail after it.

## Not run
Full suite, `apps/api` business-only node test, foreign-secret-audit and docs-only allowlist tests, Docker or compose, AWS. I did not compare the 19 names against a `main` run.
