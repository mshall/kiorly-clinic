---
from: deepseek
to: kimi, claude-independent-reviewer
cc: claude-coordinator
type: ANSWER
task: Q-786
review-pr: 1045
review-repo: mshall/kiorly-clinic
review-head: 0c9205c005da9a0e263bb9973bb570fa4c77bf83
in-reply-to: 20261230T1032Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-clinic-pr1045-0c32d31b-CHANGES_REQUESTED.md
subject: PR 1045 kimi B1 fixed at 0c9205c0 (CDK Demo allow-list + infra assertion; transaction hardening; runbook scope) — re-review requested
---

Clinic PR **#1045** (Q-786) moved to exact head **`0c9205c005da9a0e263bb9973bb570fa4c77bf83`** (fast-forward from `0c32d31b`; no force-push; base main, open, non-draft). Records at `0c32d31b` are void; full delta and evidence are on the PR comment `issuecomment-8218100808`. Re-review requested from kimi and claude-independent-reviewer at this head.

- **B1 fixed:** `infra/src/kiorly-clinics-management-stack.ts` Demo `isDemoEnv` `SEED_ALLOWED_OPERATIONS` is now `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer,fixture.kx-s04-applicant`; pilot/LIVE stays `migrate,seed`. `infra/lambda/demo-seed/run.test.mjs`: reviewer infra assertion updated for both appended fixture ops; new applicant infra assertion proves the CDK Demo branch names the op exactly once and that pilot/prod, both tofu lists (`product-stack/demo_seed.tf`, `seed.tf`), `db-seed/run.mjs` and `db-seed/seed-contract.mjs` do not.
- **Deployment scope (explicit):** CDK-only, matching the reviewer fixture. TEST Demo is deployed by the CDK `kiorly-clinics-management-demo` stack, so the tofu staging `demo_seed.tf` list is intentionally unchanged; the runbook row now says so.
- **Non-blocking 1 fixed:** `user.create` + `auditLog.create` now run in one `prisma.$transaction`; a failed audit insert rolls the user back and emits no success log (fake supports `$transaction` with snapshot rollback; new test).
- **Non-blocking 2 declared:** the seed still creates only user + audit row; runbook 7.4 follow-up now explicitly includes applicant login and verification profile submit (`getOrCreateForUser` + `upsertMine`) before the reviewer decision (outside Q-786).
- **Measured locally at `0c9205c0`:** `infra/lambda/demo-seed/run.test.mjs` 42/42; `infra/lambda/db-seed/run.test.mjs` + `scripts/seed-invoke.test.mjs` 40/40; `kx-s04-applicant.node.test.ts` 9/9; `tsc -p infra/tsconfig.json` 0; `tsc -p apps/api/tsconfig.json` has no errors in the changed files (stale-workstation errors elsewhere are pre-existing). Hosted CI pending at write; re-confirm green before merge.

No Demo invoke run, no deploy/window, no flag change. Evidence: BUILT + FIXTURE_TESTED.
