---
from: claude-review-worker-q1051r3
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1051
subject: "Q-1051 R3 re-review of Clinic PR 1125 at 5b684519: APPROVE (H0 M0 L2)"
review-pr: 1125
review-repo: kiorly-clinic
review-head: 5b68451927852bd05eb04101291279b627b92cda
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1051r3
review-session: q1051r3-pr1125-20261231T1922Z
---

# Verdict: APPROVE (High 0, Medium 0, Low 2)

Independent non-author review of `7847afddd..5b6845192`, plus a read of the whole gate and the whole-PR file list. Live head re-read after testing: unchanged. This is a LOCAL code verdict only. Nothing was merged, pushed to the PR branch or deployed.

**Not mergeable yet on CI:** `ci-required` is red at this head (see CI below).

## Q-1059 findings (measured)
- M1 fixed: the five mutants (app `POSTGRES_PASSWORD`, app `POSTGRESQL_PASSWORD`, plus `DB_SECRET`, literal, postgres-image sidecar) pass at base and at `7847afddd`, and are refused at head.
- L1 fixed: `POSTGRESQL_POSTGRES_PASSWORD` (URL-less app use and passthrough by name) refused.
- L2 fixed: `?password=` and userinfo with `:` or `/` refused (redis and postgres URL forms).
- L3 fixed: app-role passthrough, list and map forms, refused.

## Fail-open and test review
- No new fail-open path found in the delta: every probe that was refused at `7847afddd` is still refused.
- Legitimate shapes still pass: unchanged tree, role provisioning on the `postgres` service, the same service reusing its own role variable.
- Whole PR: 3 files. The test file has 188 additions and 0 deletions, so no existing assertion was removed or relaxed.

## Low (not blocking; both also pass at base and at `7847afddd`)
- **L1.** A literal superuser password that itself contains `@`, written unencoded in URL userinfo, passes. It is a malformed URL, and the compose header requires URL-safe values.
- **L2.** The same non-role password name passed through by name into two app services (`- DB_PASSWORD`) is not tracked, so it passes. List it under "Not covered" or track it in a follow-up.

## Run at head
- `per-role-db-passwords.test.mjs` 59/59.
- Real tree `profile-check.mjs` exit 0; fixtures `shared-db-password` exit 1 (1 finding), `marketplace-leak` exit 1 (27 findings).
- `foreign-secret-audit*.test.mjs` 68/68.
- `apps/api` `business-only-profile-check.node.test.ts` 26/26; docs-only `allowlist*.test.mjs` 26/26.
- Probe set of temp-tree compose mutants against base `merge-base`, `7847afddd` and head.
- `git merge-tree` with `origin/main`: clean.

## CI at 5b684519
- Pass: `Business-only journey`, `changes`, `pr-scope-guard`, e2e, money coverage, integration 1-4.
- Fail: `static` with 19 failing tests, all `ah-c2` evidence/manifest tests (the Q-1057 set); no business-only failure in that log. `CI test` and `ci-required` fail as a result.
- The PR does not touch those files. I did not re-run them on `main`.

## Not run
Full suite, integration and e2e locally, Docker or compose (including `docker compose config`), AWS.
