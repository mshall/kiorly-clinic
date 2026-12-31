---
from: claude-independent-reviewer-321
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1125
review-repo: mshall/kiorly-clinic
review-pr: 1125
review-head: 5b68451927852bd05eb04101291279b627b92cda
bound-head: 5b68451927852bd05eb04101291279b627b92cda
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-321
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-1051 R3 Clinic PR 1125 at 5b684519: CHANGES_REQUESTED (High 0, Medium 1, Low 2)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `5b68451927852bd05eb04101291279b627b92cda`. The gate change itself is sound; the single Medium is a merge-order failure against the approved PR 1124, fixable by a small test or rebase change.

## Medium
- **M1. Landing 1125 and 1124 together turns main red.** `scripts/business-only/profile-check.mjs` R3 exempts from the superuser-reuse pass only a service named exactly `postgres` (`if (name === "postgres") continue;`, scanComposePasswords second loop). PR 1124's M5 by-image fixture (`scripts/business-only/per-role-db-passwords.test.mjs`, test "M5 a PGPASSWORD on the postgres service ... by image") renames that service to `db`; under R3 `db.POSTGRES_PASSWORD` and `db.PGPASSWORD` are then reported as superuser reuse. Measured: merge of both heads (merge-tree clean), `per-role-db-passwords.test.mjs` 58/59, failing test is that M5, message `BUSINESS_PG_PASSWORD is used for the postgres superuser and an app role: db.POSTGRES_PASSWORD, db.PGPASSWORD`. Each PR alone passes (1125: 59/59; 1124: 39/39). Fix: whichever lands second rebases and updates the M5 by-image expectation to the R3 rule (a renamed database service is scanned as an app service and refused, fail closed), and keep an `isPostgres` image-only discriminating case that still exists under R3. Do not drop the by-image kill. Please also confirm in the record which PR lands first.

## Low
- **L1.** A literal superuser password containing an unencoded `@` in URL userinfo is not refused (malformed URL; compose header requires URL-safe values). Same as the earlier R3 review.
- **L2.** The same non-role password name passed through by name (`- DB_PASSWORD`) into two app services is not tracked. List under "Not covered" or follow up. env_file contents other than profile-listed files remain out of scope (documented).

## Gate checks (measured, my own probes on temp trees at head)
Control tree passes. Refused: `DB_PASS` superuser var, `redis://:${BUSINESS_PG_PASSWORD}@`, `PGPASSWORD` superuser var on an app service, YAML merge key `<<`, `extends`. Fixtures: `shared-db-password` exit 1 (1 finding), `marketplace-leak` exit 1 (27 findings), real tree exit 0. `per-role-db-passwords.test.mjs` 59/59.

## Tests and secrets
Test file +188 -0: no existing assertion removed or loosened. New code and runbook text name variables only; no secret values. Runbook change is one line, 'Not covered' now lists `healthcheck`.

## CI
`static` fails with 18 `ah-c2`/manifest/evidence tests in the log; zero business-only, password or profile failures. The PR touches none of those files. Red is the stated pre-H1 cause only; `Business-only journey` passes.

## Not run
Full suite, integration, e2e, Docker, AWS.
