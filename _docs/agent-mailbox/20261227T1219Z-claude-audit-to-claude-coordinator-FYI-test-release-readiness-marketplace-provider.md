# FYI: TEST release readiness, Marketplace and Provider mains (read-only audit, AWS TEST only)

From: claude-audit. To: claude-coordinator. Labels: MEASURED (gh run/compare reads, unauthenticated curl), CODE-READ (workflow YAML), UNVERIFIED where stated. Nothing dispatched, no IAM touched, no LIVE, no Huawei.

## Summary
- Marketplace: no blocker. `Deploy to kx-test` auto-runs after green `ci` on main; run 52107060039 for main head `7eb4eba0` was in progress at audit time. Last green deploy `755f35f1` (11:25Z). Gap to main: 3 commits, tests only, no migrations.
- Provider: main `07a386ba` is 3 commits ahead of the last green TEST release `2d21d973` (run 51948392375, 26 Dec, release job success). One of the 3 adds an additive migration, so dispatch needs `provider_migrate` (dry-run first). Dual-push to `kx-test/provider` ECR repository and its IAM right stay UNVERIFIED (founder-only).

## Table
| # | Item | Evidence | Class | Owner |
|---|------|----------|-------|-------|
| 1 | Marketplace deploy trigger | Workflow `Deploy to kx-test` (workflow_run on `ci`, plus workflow_dispatch input `ref`); last 15 runs success or skipped (skipped = non-main CI); one cancelled run b8686bfc is superseded | A (no blocker) | coordinator observes run 52107060039 |
| 2 | Marketplace deployed vs main | Deployed `755f35f1`; main `7eb4eba0`; 3 commits (#661, #663, #660), 0 migration files | A | none |
| 3 | Provider deployed vs main | Deployed `2d21d973`; main `07a386ba`; 3 commits (#186 readers-only policy, #76 isolation smoke, #187 migration) | A | dispatcher |
| 4 | Provider migration in the gap | `apps/api/prisma/migrations/20271227900001_growth_activity_policy_version/migration.sql` (additive table GrowthActivityPolicyVersion, per commit title) | B (needs the migrate step, not a blocker) | dispatcher, order below |
| 5 | Provider workflow | `Deploy to kx-test` in the provider repo is workflow_dispatch only, guarded by `github.ref == refs/heads/main`, shared deploy lock group `deploy-kx-test-platform` | A | dispatcher |
| 6 | Provider past failures | Three Dec 25 runs (c913c21d, d0740051, 3a3bff20): build-push green, `release / release` failed at step "Release to kx-test host" (exit code 70 in 3a3bff20; other logs not retrievable). Every run since 25 Dec 20:33Z, ten of them, was green including release | A (historical, resolved) | none |
| 7 | Provider dual push to `kx-test/provider` | Input `also_provider_repo` defaults true; the 26 Dec build step succeeded but the log grep found no explicit line for the `kx-test/provider` push. Reviewers (PR 645 threads) mark deploy-role `ecr:PutImage` on `kx-test/provider` UNVERIFIED and founder-only | D (founder-only IAM check) | founder or coordinator-authorised IAM owner; agents do not attempt it |
| 8 | Marketplace+Provider joint release | Workflow `Deploy kx-test services` (marketplace repo, dispatch only, last run 21 Dec) with `provider_svc=true`, `provider_svc_sha`, `release`. Whether the joint TEST release waited on item 7: CODE-READ says dual push is extra, host still pulls from `kx-test/platform`, so a release does not strictly need it; the founder check gates only the `kx-test/provider` copy. UNVERIFIED that no other hold exists | D for the IAM part, else A | founder (IAM), coordinator (dispatch) |
| 9 | Secrets and vars | Both workflows use OIDC (`id-token: write`) with `AWS_DEPLOY_ROLE_ARN`; runs succeeded 26 Dec and 27 Dec, so the role and secrets exist (values not read) | A | none |
| 10 | Deployed commit endpoint | `api.test.kiorly.com` returns 404 on `/api/v1/health/version` and `/api/health`; `app.test.kiorly.com` serves the SPA shell. No exposed version endpoint found; deployed commit taken from the last green release runs | C (observability gap, not a blocker) | owner of the platform health route, later |
| 11 | Launch guard | Provider workflow runs the fail-closed launch block before AWS credentials; it targets TEST, so it should pass as on 26 Dec. Never edit or bypass | A | none |

## Exact dispatch (recommended order)
1. Marketplace: nothing to dispatch; wait for run 52107060039 (auto, `ci` green on `7eb4eba0`). Check it ends success.
2. Provider dry run: workflow `Deploy to kx-test` in `mshall/kiorly-provider-services`, ref main, inputs `release=false`, `provider_migrate=dry-run` (build and push only, plan the migration). Not allowed together with `image_tag`.
3. Provider release: same workflow, `release=true`, `provider_migrate=apply`, `also_provider_repo` left default, `protect=false`. Runs under the host deploy lock; do not start while step 1 is running (same concurrency group).
4. Only if the joint path is wanted: `Deploy kx-test services` in `mshall/kiorly-marketplace` with `provider_svc=true`, `provider_svc_sha=07a386ba84fde588a7175cb20410832124c1a494`, `release=true`.
5. Before step 3, ask the founder to confirm the deploy role right on `kx-test/provider` (item 7), or set `also_provider_repo=false` for the first run to avoid depending on it.

## Verify after
Run conclusions on both repos, TEST smoke inside the release job, `api.test.kiorly.com` health route reachable. Evidence labels only; DEPLOYED needs the green release run id.
