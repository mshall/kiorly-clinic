# V22.2 repository CI/CD adoption matrix (sections 04, 30, 31)

**Date:** 2026-12-27 (collected 2026-12-26 17:44Z). **Author:** W865 (inventory part). **Mode:** READ-ONLY (no workflow, settings, billing or secret change).
**Evidence labels:** MEASURED (GitHub API read at collection time, n and window stated), CODE-READ (committed file on the default branch), DOC-READ, UNVERIFIED. Committed configuration and actual GitHub settings are kept in separate tables on purpose. A shared library or template existing is never counted as governance; only an observed `uses:` reference, an observed setting, or an observed run counts.

## 1. Scope and method

- Discovery: `gh repo list mshall --limit 100` returned 78 repositories. Kiorly-programme repositories assessed: **27** (16 public, 11 private). The other repositories are personal or sample projects outside the programme and were not assessed. Repositories excluded by instruction are not listed here. Local checkouts under `Work/` were cross-checked: every Kiorly remote found locally maps to a repository in the list above (some under old names that redirect).
- Settings (ACTUAL): `gh api repos/{r}` for merge settings, `branches/{default}/protection`, `rulesets`, `rules/branches/{default}`, `actions/permissions`, `actions/permissions/workflow`, `actions/permissions/selected-actions`, `actions/secrets` and `actions/variables` (names only, values never read or recorded), `environments`, `actions/workflows`.
- Committed configuration: every `.github/workflows/*.yml` and `.github/actions/*/action.yml` on the default branch was fetched and parsed (YAML parse errors: 0). Counts below come from parsed YAML (triggers, concurrency, job `timeout-minutes`, `uses:` refs, job ids).
- Runs (MEASURED): newest 50 completed `pull_request` runs and newest 50 completed `push` runs on the default branch per repository (workflow runs, not PRs: one PR produces several workflow runs), plus every run created in the last ~7 days (API cap 1,000 per query: truncated repositories are flagged and their window is shorter). Wall = `updated_at - run_started_at` for runs that concluded success or failure; cancelled and skipped runs are excluded from latency but counted in rates. Failure rate = failure or timed_out over completed runs. Rerun = `run_attempt > 1`.
- Queue time: the run object reports `run_started_at == created_at` for attempt 1 (run-level queue is therefore 0 s by construction and is **not** a queue measurement). Queue is measured at job level instead: `jobs[].started_at - jobs[].created_at` over the jobs of the 10 newest first-attempt PR runs of each repository's heaviest workflow (n jobs stated). This is the wait the API reports between a job being created and a runner starting it.
- Raw numbers are not copied from the earlier audits (`_docs/ci-cd/baseline-30d-2026-12-19.json`, `_docs/ci-speed/*`); everything in section 4 was re-read today.

## 2. Fleet summary (MEASURED / CODE-READ today)

| Question | Answer | Evidence |
|---|---|---|
| Repositories assessed | 27 (16 public, 11 private) | `gh repo list` |
| Real server-side branch protection on the default branch | **1 of 27** (pay-contract) | `branches/main/protection` |
| Repository rulesets | **0 of 27** (public: empty list; private: HTTP 403) | `rulesets` |
| Required status check that is an aggregate (`ci-required`) enforced by GitHub | **1 of 27** (pay-contract); required approving reviews = 0, enforce_admins = false | protection payload |
| A `ci-required` aggregate job is COMMITTED in a workflow | 17 of 27 (all but workspace, legacy-backend among repositories with workflows); on 16 of them nothing enforces it | parsed job ids |
| Shared workspace composite actions or reusable workflows actually referenced (`uses: mshall/kiorly-workspace/...`) | **17 repositories** reference them; they are pinned to **8 different workspace commits** fleet-wide (none equals the current workspace `main`, `ceec90a`) | `uses:` grep |
| `pull_request_target` anywhere | **0** workflows | parsed triggers |
| Default workflow token permissions | `read` on all 27; `can_approve_pull_request_reviews` false | `actions/permissions/workflow` |
| Repository setting `sha_pinning_required` | **false on all** public repositories; allowed actions = `all` on all 16 public repositories | `actions/permissions` |
| Private repositories with Actions enabled | **0 of 11** (all report `enabled: false`); local CI is the stated mechanism (`LOCAL_CI_PLATFORM.md`) and its MVP is a pilot on one private repository, UNVERIFIED for the others | `actions/permissions` |
| Formal GitHub reviews on merged PRs | **0 of 519** merged PRs sampled (newest up to 30 per repository) carry any review | `gh pr list --state merged` |

## 3. Repository matrices

### 3.1 ACTUAL GitHub settings (MEASURED, read via `gh api` today)

| Repo | Vis | Actions | Branch protection / required checks / reviews | Rulesets | Allowed actions / SHA pin required | Default token | Environments (protection rules) | Secrets (count: names) / variables (count) |
|---|---|---|---|---|---|---|---|---|
| clinic | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 6: AWS_DEPLOY_ROLE_ARN, AWS_REGION, CURSOR_API_KEY, KIORLY_IP_DENYLIST, SMOKE_LOGIN_EMAIL, SMOKE_LOGIN_PASSWORD / 2 |
| marketplace | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 1 |
| provider-services | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 1 |
| backend-components | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 1: KIORLY_IP_DENYLIST / 1 |
| workspace | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: KIORLY_IP_DENYLIST, WORKSPACE_READ_TOKEN / 1 |
| account | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 2 |
| lab | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 2 |
| pharmacy | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 2 |
| radiology | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 1 |
| dental | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 1 |
| ui-components | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 1: KIORLY_IP_DENYLIST / 1 |
| business-mobile | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 1: KIORLY_IP_DENYLIST / 1 |
| provider-sites | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 2: AWS_DEPLOY_ROLE_ARN, KIORLY_IP_DENYLIST / 1 |
| contracts | public | enabled | none (HTTP 404) | 0 | all / False | read | production (rules: none) | 1: KIORLY_IP_DENYLIST / 1 |
| pay-contract | public | enabled | YES: checks ['ci-required'], strict=False, approvals=0, enforce_admins=False | 0 | all / False | read | none | 1: KIORLY_IP_DENYLIST / 1 |
| patient-identity | public | enabled | none (HTTP 404) | 0 | all / False | read | none | 1: KIORLY_IP_DENYLIST / 1 |
| migration-hub | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| health-twin | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| erx-core | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| identity-ml-eval | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| premium-components | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| workspace-private | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| legacy-backend | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| legacy-ai-services | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| legacy-web | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| legacy-app-blueprint | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |
| legacy-backend-docs | private | DISABLED | NOT AVAILABLE (HTTP 403, private repo on Free) | n/a (403) | n/a (Actions disabled) / False | read | none | 0: - / 0 |

Notes: secret and variable values were never read. Several committed deploy and release workflows name `environment: staging` or `production` (account, clinic, lab, marketplace, pharmacy) but those GitHub environments **do not exist** in the repositories (only `contracts` has a `production` environment, with no protection rules, no required reviewers and no deployment branch policy). An environment created on first use has no reviewers, so these jobs have no environment gate today. Those workflows are all `workflow_dispatch` only. Merge settings: merge commit, squash and rebase are all allowed on every repository; auto-merge is allowed on 10 of 27.

### 3.2 COMMITTED configuration (CODE-READ on the default branch)

Legend: **agg** = job id `ci-required` present; **shared lib** = `.github/actions/*` or reusable workflows referenced from `mshall/kiorly-workspace` (count of `uses:`); **pins** = distinct workspace commits referenced; **unpinned** = third-party or first-party actions referenced by tag or branch rather than a 40-hex SHA (of N non-local `uses:`); **timeouts** = jobs with `timeout-minutes` / jobs.

| Repo | Hosted/local | Workflows | PR triggers | agg | shared lib (names) | pins | docs-only fast path | caching | sharding | PR cancel / deploy no-cancel | timeouts | unpinned | dependabot / CODEOWNERS |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| clinic | hosted | 17 (3 composite) | 7 | yes | changesx1, prisma-pinx1, wf:kiorly-security-scan.ymlx1 | 48179f4, 5824d6a, 9e8394b | own allowlist (`scripts/ci/docs-only`) + shared `changes` for classify | yes | yes | 7 PR workflows cancel; deploy: none cancel | 26/29 | 20 of 59 | yes / no |
| marketplace | hosted | 15 (3 composite) | 4 | yes | prisma-pinx1, wf:kx-test-release.ymlx3 | 9e8394b, 9ecb475 | own `changes` job (path-based affected-only via `scripts/ci-paths`, CODE-READ; docs-only skip not separately verified) | yes | yes | 4 PR workflows cancel; deploy: none cancel | 37/44 | 7 of 101 | yes / yes |
| provider-services | hosted | 8 (1 composite) | 2 | yes | aggregatex1, changesx1, prisma-pinx1, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 1486719, 188aee2, 88d1e5c, 9e8394b | shared `changes` + aggregate | yes | yes | 2 PR workflows cancel; deploy: none cancel | 16/19 | 0 of 39 | yes / yes |
| backend-components | hosted | 5 (1 composite) | 1 | yes | aggregatex1, changesx1, prisma-pinx1, wf:kiorly-gitleaks.ymlx1, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c, 9e8394b | shared `changes` + aggregate | none found | no | 1 PR workflows cancel; deploy: none cancel | 15/17 | 0 of 33 | yes / no |
| workspace | hosted | 27 (10 composite) | 17 | no | none | - | n/a (library repo; PR-path-filtered workflows) | yes | no | 17 PR workflows cancel; deploy: none cancel; no group: commerce-kernel-release.yml | 37/38 | 62 of 65 | yes / yes |
| account | hosted | 8 (0 composite) | 2 | yes | aggregatex1, changesx1, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 5824d6a, 88d1e5c, 9ecb475 | shared `changes` + aggregate | yes | no | 2 PR workflows cancel; deploy: none cancel | 15/17 | 8 of 45 | no / yes |
| lab | hosted | 8 (0 composite) | 2 | yes | aggregatex1, changesx1, prisma-pinx1, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 5824d6a, 88d1e5c, 9e8394b, 9ecb475 | shared `changes` + aggregate | yes | no | 2 PR workflows cancel; deploy: none cancel | 12/14 | 0 of 38 | no / yes |
| pharmacy | hosted | 8 (0 composite) | 2 | yes | aggregatex1, changesx1, prisma-pinx1, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 5824d6a, 88d1e5c, 9e8394b, 9ecb475 | shared `changes` + aggregate | yes | no | 2 PR workflows cancel; deploy: none cancel | 12/14 | 0 of 38 | no / yes |
| radiology | hosted | 7 (0 composite) | 4 | yes | aggregatex7, changesx1, playwright-cachex2, setup-node-cachedx3, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 48179f4, 5824d6a, 7f70538, 9ecb475 | shared `changes` + aggregate | yes | no | 4 PR workflows cancel; deploy: none cancel | 8/10 | 0 of 28 | no / no |
| dental | hosted | 7 (0 composite) | 4 | yes | aggregatex7, changesx1, playwright-cachex2, setup-node-cachedx3, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 48179f4, 5824d6a, 7f70538, 9ecb475 | shared `changes` + aggregate | yes | no | 4 PR workflows cancel; deploy: none cancel | 8/10 | 0 of 28 | no / no |
| ui-components | hosted | 6 (2 composite) | 2 | yes | changesx1, playwright-cachex2, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c | shared `changes` only | yes | no | 2 PR workflows cancel; deploy: none cancel | 14/15 | 0 of 22 | no / no |
| business-mobile | hosted | 3 (0 composite) | 1 | yes | aggregatex1, changesx1, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c | shared `changes` + aggregate | yes | no | 1 PR workflows cancel; deploy: none cancel | 6/7 | 0 of 12 | yes / no |
| provider-sites | hosted | 5 (0 composite) | 1 | yes | aggregatex1, changesx1, ci-baselinex1, dup-watchx1, naming-gatex1, setup-node-cachedx2, wf:kiorly-gitleaks.ymlx1, wf:kiorly-security-scan.ymlx1, wf:kx-test-release.ymlx1 | 1486719, 188aee2 | shared `changes` + aggregate | yes | yes | 1 PR workflows cancel; deploy: none cancel | 9/12 | 0 of 24 | yes / yes |
| contracts | hosted | 5 (0 composite) | 1 | yes | aggregatex1, changesx1, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c | shared `changes` + aggregate | yes | no | 1 PR workflows cancel; deploy: none cancel; no group: release.yml | 6/7 | 0 of 17 | no / yes |
| pay-contract | hosted | 3 (0 composite) | 1 | yes | aggregatex1, changesx1 | 88d1e5c | shared `changes` + aggregate | none found | no | 1 PR workflows cancel; deploy: none cancel | 7/7 | 0 of 14 | no / no |
| patient-identity | hosted | 3 (0 composite) | 1 | yes | aggregatex1, changesx1, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c | shared `changes` + aggregate | yes | no | 1 PR workflows cancel; deploy: none cancel | 4/5 | 0 of 9 | yes / no |
| migration-hub | file committed, Actions DISABLED (local CI) | 2 (0 composite) | 1 | yes | aggregatex1, changesx1, prisma-pinx1, wf:kiorly-security-scan.ymlx1 | 5824d6a, 88d1e5c, 9e8394b | shared `changes` + aggregate | yes | no | 1 PR workflows cancel; deploy: none cancel | 3/4 | 0 of 7 | no / no |
| health-twin | file committed, Actions DISABLED (local CI) | 1 (0 composite) | 1 | yes | aggregatex1, changesx1 | 88d1e5c | shared `changes` + aggregate | yes | no | 1 PR workflows cancel; deploy: none cancel | 3/3 | 3 of 5 | no / no |
| erx-core | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| identity-ml-eval | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| premium-components | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| workspace-private | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| legacy-backend | file committed, Actions DISABLED (local CI) | 1 (0 composite) | 0 | no | none | - | none found | yes | no | 0 PR workflows cancel; deploy: none cancel; no group: deploy.yml | 0/1 | 4 of 4 | no / no |
| legacy-ai-services | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| legacy-web | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| legacy-app-blueprint | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |
| legacy-backend-docs | no CI committed (Actions disabled: local CI) | 0 | - | no | - | - | - | - | - | - | - | - | no / no |

Triggers and deployment workflows (CODE-READ):

| Repo | Deploy / release workflows (trigger; concurrency; environment) |
|---|---|
| clinic | `deploy-aws-demo.yml` (workflow_dispatch; deploy-aws-demo cancel=False; env none)<br>`deploy-aws.yml` (workflow_dispatch; deploy-aws cancel=False; env none)<br>`deploy.yml` (workflow_dispatch; deploy-staging cancel=False; env ['staging'])<br>`release.yml` (workflow_dispatch; release-prod cancel=False; env ['production']) |
| marketplace | `cutover-brand-test.yml` (workflow_dispatch; deploy-kx-test-platform cancel=False; env ['kx-test'])<br>`deploy-kx-test-services.yml` (workflow_dispatch; deploy-kx-test-platform cancel=False; env none)<br>`deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-platform cancel=False; env none)<br>`deploy.yml` (workflow_dispatch; deploy-staging cancel=False; env ['staging'])<br>`release.yml` (workflow_dispatch; release-prod cancel=False; env ['production']) |
| provider-services | `deploy-kx-test-sites.yml` (workflow_dispatch; deploy-kx-test-platform cancel=False; env none)<br>`deploy-kx-test.yml` (workflow_dispatch; deploy-kx-test-platform cancel=False; env none) |
| backend-components | `release-platform-artifact.yml` (workflow_dispatch/push; release-platform-artifact-${{ github.ref }} cancel=False; env none)<br>`release-schema-source.yml` (workflow_dispatch; release-schema-source-${{ github.ref }} cancel=False; env none) |
| workspace | `commerce-kernel-release.yml` (workflow_dispatch; no group; env none)<br>`kx-test-release.yml` (workflow_call; kx-test-release cancel=False; env none)<br>`live-release-selftest.yml` (pull_request; live-release-selftest-${{ github.ref }} cancel=True; env none)<br>`live-release.yml` (workflow_dispatch/workflow_call; live-release-${{ inputs.target }} cancel=False; env none)<br>`release-protect-selftest.yml` (pull_request/push; release-protect-selftest-${{ github.event_name == 'pull_request' && github.ref || github.run_id }} cancel=${{ github.event_name == 'pull_request' }}; env none) |
| account | `deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-account cancel=False; env none)<br>`deploy.yml` (workflow_dispatch; deploy-staging cancel=False; env ['staging'])<br>`release.yml` (workflow_dispatch; release-prod cancel=False; env ['production']) |
| lab | `deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-lab cancel=False; env none)<br>`deploy.yml` (workflow_dispatch; deploy-staging cancel=False; env ['staging'])<br>`release.yml` (workflow_dispatch; release-prod cancel=False; env ['production']) |
| pharmacy | `deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-pharmacy cancel=False; env none)<br>`deploy.yml` (workflow_dispatch; deploy-staging cancel=False; env ['staging'])<br>`release.yml` (workflow_dispatch; release-prod cancel=False; env ['production']) |
| radiology | `deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-radiology cancel=False; env none) |
| dental | `deploy-kx-test.yml` (workflow_run/workflow_dispatch; deploy-kx-test-dental cancel=False; env none) |
| ui-components | `release-dry-run.yml` (workflow_dispatch; release-dry-run-${{ github.ref }} cancel=False; env none)<br>`release.yml` (push; release-${{ github.ref }} cancel=False; env none) |
| provider-sites | `deploy-kx-test.yml` (workflow_dispatch; deploy-kx-test-platform cancel=False; env none) |
| contracts | `publish.yml` (workflow_dispatch; publish-${{ github.ref }} cancel=False; env ['production'])<br>`release.yml` (workflow_dispatch; no group; env none) |
| legacy-backend | `deploy.yml` (push; no group; env none) |

Findings: no deploy, release or migration workflow cancels in progress. The only deploy-adjacent workflows that cancel are PR-triggered `infra-plan` (OpenTofu plan, read-only) and the workspace `live-release-selftest` and `release-protect-selftest` self-tests. Workflows with **no concurrency group**: every `drift.yml` (dispatch only), `contracts/release.yml`, `workspace/commerce-kernel-release.yml` (two parallel releases possible), and the inert `legacy-backend/deploy.yml` (push-triggered, Actions disabled in that repository). `Deploy to kx-test` workflows in account, dental, lab, pharmacy, radiology and marketplace are chained with `workflow_run` and `workflow_dispatch`; a `workflow_run` deploy is skipped whenever the upstream main CI run is not a success, which is the skip pattern measured in section 4.

### 3.3 Shared library adoption: real references versus template existence (CODE-READ)

| Repo | Shared pieces referenced from `kiorly-workspace` | Pins |
|---|---|---|
| clinic | changes x1, prisma-pin x1, wf:kiorly-security-scan.yml x1 | 48179f4, 5824d6a, 9e8394b |
| marketplace | prisma-pin x1, wf:kx-test-release.yml x3 | 9e8394b, 9ecb475 |
| provider-services | aggregate x1, changes x1, prisma-pin x1, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 1486719, 188aee2, 88d1e5c, 9e8394b |
| backend-components | aggregate x1, changes x1, prisma-pin x1, wf:kiorly-gitleaks.yml x1, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c, 9e8394b |
| workspace | library source (defines the pieces; also references `kiorly-ui-components` ip-exposure-gate) | - |
| account | aggregate x1, changes x1, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 5824d6a, 88d1e5c, 9ecb475 |
| lab | aggregate x1, changes x1, prisma-pin x1, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 5824d6a, 88d1e5c, 9e8394b, 9ecb475 |
| pharmacy | aggregate x1, changes x1, prisma-pin x1, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 5824d6a, 88d1e5c, 9e8394b, 9ecb475 |
| radiology | aggregate x7, changes x1, playwright-cache x2, setup-node-cached x3, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 48179f4, 5824d6a, 7f70538, 9ecb475 |
| dental | aggregate x7, changes x1, playwright-cache x2, setup-node-cached x3, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 48179f4, 5824d6a, 7f70538, 9ecb475 |
| ui-components | changes x1, playwright-cache x2, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c |
| business-mobile | aggregate x1, changes x1, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c |
| provider-sites | aggregate x1, changes x1, ci-baseline x1, dup-watch x1, naming-gate x1, setup-node-cached x2, wf:kiorly-gitleaks.yml x1, wf:kiorly-security-scan.yml x1, wf:kx-test-release.yml x1 | 1486719, 188aee2 |
| contracts | aggregate x1, changes x1, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c |
| pay-contract | aggregate x1, changes x1 | 88d1e5c |
| patient-identity | aggregate x1, changes x1, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c |
| migration-hub | aggregate x1, changes x1, prisma-pin x1, wf:kiorly-security-scan.yml x1 | 5824d6a, 88d1e5c, 9e8394b |
| health-twin | aggregate x1, changes x1 | 88d1e5c |
| erx-core | **none** (no reference) | - |
| identity-ml-eval | **none** (no reference) | - |
| premium-components | **none** (no reference) | - |
| workspace-private | **none** (no reference) | - |
| legacy-backend | **none** (no reference) | - |
| legacy-ai-services | **none** (no reference) | - |
| legacy-web | **none** (no reference) | - |
| legacy-app-blueprint | **none** (no reference) | - |
| legacy-backend-docs | **none** (no reference) | - |

`ci-template/` exists in both `kiorly-workspace` (`BASELINE.md`) and `kiorly-marketplace` (README, `scripts/aggregate.sh`, `scripts/detect-changes.mjs`, `ci.example.yml`). Marketplace does not reference the shared `changes` or `aggregate` actions: it implements `ci-required` and change detection in its own `ci.yml` (so it is governed by its own copy, not by the library). Clinic references `changes`, `prisma-pin` and the security-scan workflow only, and implements its aggregate (`scripts/ci/ci-required-aggregate.*`) in-repo. Adoption of the full library (changes + aggregate + setup/cache actions) is observed in account, backend-components, business-mobile, contracts, dental, health-twin (Actions disabled), lab, migration-hub (Actions disabled), patient-identity, pay-contract, pharmacy, provider-services, provider-sites, radiology. `ui-components` references `changes` and `playwright-cache` but has its own aggregate. The 8 different pinned workspace commits (1486719, 188aee2, 48179f4, 5824d6a, 7f70538, 88d1e5c, 9e8394b, 9ecb475) mean the library is not at one version across the fleet.

### 3.4 Cross-repository dependencies (CODE-READ, root `package.json` only)

| Repo | `@kiorly/*` dependency specs in root package.json |
|---|---|
| marketplace | `@kiorly/contracts`: `file:vendor/kiorly-contracts-2.0.0.tgz`; `@kiorly/engines`: `file:vendor/kiorly-engines-1.0.0.tgz`; `@kiorly/patient-identity`: `file:vendor/kiorly-patient-identity-0.5.0.tgz`; `@kiorly/pay-contract`: `file:vendor/kiorly-pay-contract-2.2.0.tgz`; `@kiorly/platform`: `file:vendor/kiorly-platform`; `@kiorly/prisma-client`: `file:vendor/kiorly-prisma-client`; `@kiorly/ui-components`: `file:vendor/kiorly-ui-components-0.11.0.tgz` |
| provider-services | `@kiorly/contracts`: `file:vendor/kiorly-contracts`; `@kiorly/engines`: `file:vendor/kiorly-engines`; `@kiorly/patient-identity`: `file:vendor/kiorly-patient-identity`; `@kiorly/pay-contract`: `file:vendor/kiorly-pay-contract`; `@kiorly/platform`: `file:vendor/kiorly-platform`; `@kiorly/prisma-client`: `file:vendor/kiorly-prisma-client`; `@kiorly/ui-components`: `file:vendor/kiorly-ui-components` |
| backend-components | `@kiorly/contracts`: `*`; `@kiorly/engines`: `*`; `@kiorly/patient-identity`: `*`; `@kiorly/pay-contract`: `*`; `@kiorly/prisma-client`: `*` |
| radiology | `@kiorly/engines`: `file:vendor/kiorly-engines-1.0.0.tgz`; `@kiorly/ui-components`: `file:vendor/kiorly-ui-components-0.10.1.tgz` |
| dental | `@kiorly/engines`: `file:vendor/kiorly-engines-1.0.0.tgz`; `@kiorly/ui-components`: `file:vendor/kiorly-ui-components-0.10.1.tgz` |
| business-mobile | `@kiorly/barcode`: `file:vendor/kiorly-barcode-0.2.1.tgz`; `@kiorly/contracts`: `file:vendor/kiorly-contracts-2.15.0.tgz`; `@kiorly/deep-links`: `file:vendor/kiorly-deep-links-0.1.1.tgz`; `@kiorly/field-visit`: `file:vendor/kiorly-field-visit-0.1.0.tgz`; `@kiorly/mobile-foundation`: `file:vendor/kiorly-mobile-foundation-0.1.0.tgz`; `@kiorly/offline`: `file:vendor/kiorly-offline-0.1.1.tgz`; `@kiorly/ui-components`: `file:vendor/kiorly-ui-components-0.10.1.tgz` |

Findings: consumers pin shared packages as **vendored tarballs** (`file:vendor/kiorly-*-X.Y.Z.tgz`), so there is no registry-level drift but the version in use differs per repository: `@kiorly/contracts` 2.0.0 in marketplace versus 2.15.0 in business-mobile; `@kiorly/ui-components` 0.10.1 in business-mobile, dental and radiology versus 0.11.0 in marketplace; provider-services consumes unversioned directories (`file:vendor/kiorly-contracts`, etc.). `backend-components` declares its siblings as `*` (workspace-internal). Clinic, lab, pharmacy and account have no `@kiorly/*` dependency in the root manifest; their per-app manifests were not read (UNVERIFIED). The `libs-skew` composite action exists in the workspace library, but no other repository references it (grep; the workspace uses it locally).

### 3.5 Review and merge enforcement (MEASURED)

| Repo | Merged PRs sampled | With any GitHub review | Open PRs | Window of sample |
|---|---|---|---|---|
| clinic | 30 | 0 | 1 | 2026-12-26 to 2026-12-26 |
| marketplace | 30 | 0 | 4 | 2026-12-25 to 2026-12-26 |
| provider-services | 30 | 0 | 2 | 2026-12-25 to 2026-12-26 |
| backend-components | 30 | 0 | 3 | 2026-12-25 to 2026-12-26 |
| workspace | 30 | 0 | 2 | 2026-12-25 to 2026-12-26 |
| account | 30 | 0 | 1 | 2026-12-21 to 2026-12-26 |
| lab | 30 | 0 | 0 | 2026-12-24 to 2026-12-26 |
| pharmacy | 30 | 0 | 0 | 2026-12-24 to 2026-12-26 |
| radiology | 30 | 0 | 2 | 2026-12-23 to 2026-12-26 |
| dental | 30 | 0 | 1 | 2026-12-23 to 2026-12-26 |
| ui-components | 30 | 0 | 1 | 2026-12-24 to 2026-12-26 |
| business-mobile | 30 | 0 | 0 | 2026-12-25 to 2026-12-26 |
| provider-sites | 30 | 0 | 0 | 2026-12-24 to 2026-12-25 |
| contracts | 30 | 0 | 1 | 2026-12-24 to 2026-12-26 |
| pay-contract | 15 | 0 | 1 | 2026-12-12 to 2026-12-25 |
| patient-identity | 15 | 0 | 0 | 2026-12-11 to 2026-12-25 |
| migration-hub | 23 | 0 | 5 | 2026-12-15 to 2026-12-25 |
| health-twin | 7 | 0 | 1 | 2026-12-10 to 2026-12-20 |
| erx-core | 4 | 0 | 1 | 2026-12-12 to 2026-12-25 |
| identity-ml-eval | 1 | 0 | 0 | 2026-12-25 to 2026-12-25 |
| premium-components | 29 | 0 | 0 | 2026-12-10 to 2026-12-25 |
| workspace-private | 2 | 0 | 0 | 2026-12-24 to 2026-12-24 |
| legacy-backend | 3 | 0 | 0 | 2026-12-23 to 2026-12-25 |

There is no required review anywhere (`required_approving_review_count` is 0 on the single protected repository, and no repository has CODEOWNERS enforcement because `require_code_owner_reviews` is not set anywhere). Review is by mailbox and PR comment convention (V22 cross-agent review), which GitHub does not see. Note GitHub does not allow an account to approve its own PR; with one account owning every PR, a GitHub-native approval requirement cannot be satisfied without a second identity.

## 4. Measured run numbers (MEASURED, refreshed today)

### 4.1 Pull-request runs per repository (newest 50 completed `pull_request` workflow runs)

Latency is wall minutes of runs that concluded success or failure. Mixed workflows: the sample spans every PR workflow of the repository (for example clinic mixes `CI test` with the fast `pr-scope-guard`), so section 4.2 gives the heaviest workflow on its own.

| Repo | n | Window (created) | P50 min | P95 min | Failure | Cancelled | Reruns (attempt>1) |
|---|---|---|---|---|---|---|---|
| clinic | 50 | 2026-12-26 to 2026-12-26 | 3.7 | 21.2 | 0% | 20% | 0 |
| marketplace | 50 | 2026-12-26 to 2026-12-26 | 23.7 | 38.7 | 20% | 42% | 1 |
| provider-services | 50 | 2026-12-25 to 2026-12-26 | 16.3 | 23.6 | 6% | 14% | 1 |
| backend-components | 50 | 2026-12-25 to 2026-12-26 | 6.9 | 12.7 | 4% | 12% | 0 |
| workspace | 50 | 2026-12-26 to 2026-12-26 | 2.2 | 3.8 | 6% | 0% | 0 |
| account | 50 | 2026-12-20 to 2026-12-26 | 10.2 | 40.3 | 14% | 6% | 3 |
| lab | 50 | 2026-12-24 to 2026-12-26 | 13.4 | 21.0 | 6% | 8% | 5 |
| pharmacy | 50 | 2026-12-24 to 2026-12-25 | 14.7 | 22.6 | 6% | 16% | 2 |
| radiology | 50 | 2026-12-24 to 2026-12-26 | 3.2 | 13.1 | 2% | 4% | 0 |
| dental | 50 | 2026-12-24 to 2026-12-26 | 2.9 | 11.9 | 0% | 8% | 0 |
| ui-components | 50 | 2026-12-24 to 2026-12-26 | 6.0 | 31.7 | 2% | 6% | 0 |
| business-mobile | 50 | 2026-12-24 to 2026-12-26 | 5.6 | 11.3 | 0% | 0% | 0 |
| provider-sites | 46 | 2026-12-23 to 2026-12-25 | 7.2 | 22.9 | 4% | 4% | 0 |
| contracts | 50 | 2026-12-24 to 2026-12-26 | 3.5 | 8.6 | 0% | 6% | 0 |
| pay-contract | 23 | 2026-12-12 to 2026-12-25 | 4.5 | 39.0 | 9% | 9% | 0 |
| patient-identity | 20 | 2026-12-11 to 2026-12-25 | 3.7 | 34.9 | 5% | 10% | 0 |
| migration-hub | 39 | 2026-12-14 to 2026-12-24 | 2.8 | 16.7 | 8% | 10% | 0 |
| health-twin | 10 | 2026-12-10 to 2026-12-20 | 1.1 | 20.0 | 0% | 10% | 0 |
| erx-core | 0 | no PR runs found | - | - | - | - | - |
| identity-ml-eval | 0 | no PR runs found | - | - | - | - | - |
| premium-components | 0 | no PR runs found | - | - | - | - | - |
| workspace-private | 0 | no PR runs found | - | - | - | - | - |
| legacy-backend | 0 | no PR runs found | - | - | - | - | - |
| legacy-ai-services | 0 | no PR runs found | - | - | - | - | - |
| legacy-web | 0 | no PR runs found | - | - | - | - | - |
| legacy-app-blueprint | 0 | no PR runs found | - | - | - | - | - |
| legacy-backend-docs | 0 | no PR runs found | - | - | - | - | - |

### 4.2 Heaviest workflow per repository, last ~7 days of runs (PR and default-branch push separately)

Window = runs created since 2026-12-19 00:00Z, capped at the newest 1,000 runs of the repository; `trunc` marks repositories where the cap cut the window short.

| Repo | Workflow | PR n | PR P50 | PR P95 | PR fail | PR cancel | PR reruns | Main n | Main P50 | Main P95 | Main fail | Main cancel |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| clinic (trunc) | CI test | 274 | 15.2 | 51.4 | 3% | 19% | 5 | 0 | - | - | - | - |
| marketplace (trunc) | ci | 332 | 24.8 | 87.2 | 23% | 32% | 26 | 131 | 28.8 | 95.8 | 11% | 27% |
| provider-services | ci | 269 | 20.7 | 44.8 | 33% | 17% | 6 | 196 | 22.0 | 46.6 | 34% | 17% |
| backend-components | ci | 291 | 7.1 | 32.3 | 5% | 13% | 2 | 181 | 5.3 | 28.6 | 1% | 4% |
| workspace (trunc) | architecture | 184 | 3.1 | 8.7 | 29% | 3% | 13 | 155 | 2.6 | 8.7 | 21% | 0% |
| account | ci | 59 | 10.7 | 40.1 | 7% | 8% | 3 | 39 | 10.1 | 25.1 | 5% | 3% |
| lab | CI | 75 | 12.7 | 22.1 | 11% | 8% | 9 | 54 | 13.6 | 28.7 | 0% | 2% |
| pharmacy | CI | 95 | 13.6 | 22.6 | 7% | 9% | 3 | 72 | 15.3 | 31.9 | 7% | 7% |
| radiology | ci | 64 | 11.4 | 37.8 | 5% | 3% | 0 | 49 | 9.8 | 24.4 | 0% | 4% |
| dental | ci | 56 | 9.2 | 17.7 | 4% | 4% | 1 | 44 | 8.8 | 17.9 | 0% | 2% |
| ui-components | ci | 88 | 8.8 | 48.6 | 7% | 19% | 0 | 48 | 7.8 | 33.2 | 2% | 8% |
| business-mobile | CI | 100 | 5.7 | 13.9 | 2% | 1% | 0 | 81 | 5.9 | 19.9 | 0% | 10% |
| provider-sites | ci | 46 | 7.2 | 22.9 | 4% | 4% | 0 | 36 | 8.0 | 22.9 | 3% | 6% |
| contracts | ci | 67 | 3.6 | 12.9 | 1% | 6% | 0 | 44 | 3.5 | 8.3 | 0% | 0% |
| pay-contract | ci | 22 | 4.0 | 39.0 | 9% | 9% | 0 | 14 | 5.5 | 8.5 | 0% | 0% |
| patient-identity | ci | 14 | 5.0 | 37.8 | 0% | 14% | 0 | 10 | 4.8 | 20.6 | 0% | 0% |
| migration-hub | CI | 25 | 7.3 | 20.0 | 4% | 16% | 0 | 13 | 5.4 | 17.0 | 0% | 8% |
| health-twin | ci | 3 | 6.6 | 8.1 | 0% | 33% | 0 | 1 | 2.1 | 2.1 | 0% | 0% |

Small samples (n below 30) are not percentile-grade: health-twin, migration-hub, patient-identity and pay-contract rows are indicative only. `erx-core` and `legacy-backend` have no usable CI runs (only an inert `w57-probe` workflow registered in the API but absent from the default branch tree).

### 4.3 Job-level queue and runner time (10 newest first-attempt PR runs of the heaviest workflow)

| Repo | Workflow | Runs | Jobs n | Job queue P50 s | Job queue P95 s | Max s | Runner-min per run P50 (sum of jobs) | Wall P50 min |
|---|---|---|---|---|---|---|---|---|
| clinic | CI test | 10 | 86 | 88 | 463 | 527 | 35.6 | 12.9 |
| marketplace | ci | 10 | 286 | 230 | 732 | 864 | 105.1 | 20.1 |
| provider-services | ci | 10 | 90 | 6 | 153 | 256 | 25.2 | 20.5 |
| backend-components | ci | 10 | 110 | 92 | 440 | 522 | 6.6 | 7.7 |
| workspace | architecture | 10 | 20 | 32 | 255 | 289 | 1.7 | 2.1 |
| account | ci | 10 | 80 | 87 | 283 | 343 | 14.9 | 10.6 |
| lab | CI | 10 | 50 | 7 | 234 | 296 | 19.9 | 12.1 |
| pharmacy | CI | 10 | 50 | 7 | 69 | 119 | 17.0 | 12.5 |
| radiology | ci | 10 | 30 | 38 | 232 | 254 | 7.7 | 11.4 |
| dental | ci | 10 | 30 | 62 | 206 | 207 | 5.6 | 9.2 |
| ui-components | ci | 10 | 100 | 94 | 297 | 460 | 2.0 | 6.9 |
| business-mobile | CI | 10 | 50 | 6 | 153 | 321 | 5.0 | 4.5 |
| provider-sites | ci | 10 | 66 | 90 | 701 | 887 | 2.5 | 6.7 |
| contracts | ci | 10 | 30 | 52 | 188 | 369 | 1.1 | 4.8 |
| pay-contract | ci | 10 | 30 | 52 | 150 | 228 | 0.6 | 4.1 |
| patient-identity | ci | 10 | 29 | 60 | 1089 | 2330 | 0.7 | 5.0 |
| migration-hub | CI | 10 | 30 | 101 | 405 | 440 | 1.2 | 7.7 |
| health-twin | ci | 2 | 6 | 82 | 138 | 144 | 1.0 | 6.6 |

Reading: the ratio of runner-minutes to wall minutes is the parallelism cost. Queue values are the API's job `created_at` to `started_at`; on this account they are tens of seconds to several minutes, with P95 above 10 minutes in marketplace and provider-sites. The cause (account-level concurrent job cap on the Free plan versus dependent-job scheduling) is not distinguishable from this data (UNVERIFIED); the plan name is not returned to the token.

### 4.4 Compute consumers, all workflows, runs since 2026-12-19 (wall minutes of success or failure runs, per day of covered window)

Wall minutes understate runner minutes when jobs run in parallel (section 4.3). Cancelled runs are excluded. This is a ranking aid, not a bill.

| Rank | Repo | Runs in window | Window covered (first run to latest update) | Wall-min total | Wall-min per day | Top workflow (wall-min) | Cancelled share of that workflow |
|---|---|---|---|---|---|---|---|
| 1 | clinic (trunc) | 1000 of 1585 | 2.2 d from 2026-12-24 | 5973 | 2756 | CI test (4359) | 19% |
| 2 | marketplace (trunc) | 1000 of 1704 | 5.2 d from 2026-12-21 | 13856 | 2677 | ci (10675) | 31% |
| 3 | provider-services | 633 of 633 | 6.2 d from 2026-12-20 | 10889 | 1756 | ci (10096) | 17% |
| 4 | workspace (trunc) | 1000 of 1421 | 3.1 d from 2026-12-23 | 2852 | 923 | architecture (1225) | 1% |
| 5 | backend-components | 519 of 519 | 5.9 d from 2026-12-20 | 4582 | 771 | ci (4501) | 10% |
| 6 | pharmacy | 351 of 351 | 7.1 d from 2026-12-19 | 2840 | 398 | CI (2395) | 8% |
| 7 | radiology | 464 of 464 | 7.1 d from 2026-12-19 | 2615 | 366 | ci (1443) | 4% |
| 8 | lab | 286 of 286 | 7.1 d from 2026-12-19 | 2133 | 299 | CI (1742) | 5% |
| 9 | provider-sites | 106 of 106 | 2.8 d from 2026-12-23 | 836 | 294 | ci (732) | 5% |
| 10 | ui-components | 216 of 216 | 5.9 d from 2026-12-20 | 1718 | 289 | ci (1485) | 15% |
| 11 | dental | 411 of 411 | 7.1 d from 2026-12-19 | 1936 | 271 | ci (963) | 3% |
| 12 | business-mobile | 200 of 200 | 5.9 d from 2026-12-20 | 1278 | 215 | CI (1256) | 5% |
| 13 | account | 213 of 213 | 7.2 d from 2026-12-19 | 1531 | 214 | ci (1277) | 6% |
| 14 | contracts | 119 of 119 | 7.0 d from 2026-12-19 | 538 | 77 | ci (530) | 4% |
| 15 | migration-hub | 41 of 41 | 7.6 d from 2026-12-19 | 294 | 39 | CI (294) | 12% |
| 16 | pay-contract | 40 of 40 | 6.0 d from 2026-12-20 | 224 | 37 | ci (218) | 6% |
| 17 | patient-identity | 29 of 29 | 5.9 d from 2026-12-20 | 206 | 35 | ci (197) | 8% |
| 18 | health-twin | 5 of 5 | 5.9 d from 2026-12-20 | 15 | 3 | ci (15) | 25% |

### 4.5 Workflow-level hot spots (same window)

| Repo | Workflow | Runs | Wall-min | Conclusions |
|---|---|---|---|---|
| marketplace | ci | 465 | 10675 | {"cancelled": 142, "failure": 89, "success": 232} |
| marketplace | cross-browser | 114 | 1674 | {"success": 59, "cancelled": 35, "failure": 20} |
| marketplace | Deploy to kx-test | 222 | 1199 | {"skipped": 131, "success": 72, "failure": 17, "cancelled": 1} |
| marketplace | drain-superseded-ci | 132 | 173 | {"success": 124, "cancelled": 8} |
| provider-services | ci | 467 | 10096 | {"success": 232, "failure": 156, "cancelled": 78, "startup_failure": 1} |
| provider-services | Deploy to kx-test | 46 | 378 | {"success": 32, "failure": 12, "cancelled": 2} |
| provider-services | site-renderer | 76 | 174 | {"success": 74, "cancelled": 2} |
| provider-services | docker in /. - Update #1819509036 | 1 | 24 | {"success": 1} |
| clinic | CI test | 275 | 4359 | {"success": 215, "cancelled": 51, "failure": 9} |
| clinic | PR synth and build | 169 | 534 | {"success": 157, "cancelled": 12} |
| clinic | pr-scope-guard | 244 | 336 | {"success": 227, "cancelled": 17} |
| clinic | Deploy Demo test environment | 15 | 204 | {"success": 15} |
| account | ci | 98 | 1277 | {"success": 86, "failure": 6, "cancelled": 6} |
| account | Deploy to kx-test | 101 | 212 | {"success": 27, "skipped": 63, "cancelled": 4, "failure": 7} |
| account | Infra plan (OpenTofu) | 10 | 38 | {"failure": 9, "success": 1} |
| account | ip-exposure | 4 | 5 | {"success": 3, "failure": 1} |
| workspace | architecture | 353 | 1225 | {"success": 258, "failure": 90, "cancelled": 5} |
| workspace | docker-image-cache-selftest | 32 | 142 | {"success": 31, "cancelled": 1} |
| workspace | release-protect-selftest | 53 | 134 | {"success": 51, "failure": 2} |
| workspace | ci-library-selftest | 54 | 118 | {"success": 52, "failure": 1, "cancelled": 1} |

Skipped `Deploy to kx-test` runs (workflow_run chain): marketplace 131 of 222, account 63 of 101 in the window (MEASURED); the deploy only proceeds when the upstream CI run on main concluded success.

## 5. Bottlenecks (ranked, with evidence)

1. **No server-side merge enforcement on 26 of 27 repositories.** Only `pay-contract` has branch protection (required check `ci-required`, 0 required approvals, `enforce_admins` false). The other 15 public repositories (clinic, marketplace, provider-services and the rest) have no protection and no ruleset even though GitHub offers both on public repositories; the 11 private repositories cannot have either on this plan (HTTP 403). Result: 17 repositories commit a `ci-required` job but nothing makes it binding, and 0 of 519 sampled merged PRs carry any review. Branch protection was recorded as deferred in coordinator notes of 20 Dec 2026 (not re-verified here); this is a governance gap, not an engineering fault.
2. **Marketplace CI cost and latency.** PR `ci`: P50 24.8 min, P95 87.2 min wall, 23% failure, 32% cancelled, 26 reruns, n 332 runs in the window. Per run about 105 runner-minutes against 20 wall minutes (n 10 runs), job queue P50 230 s and P95 732 s (n 286 jobs). It is the largest consumer (about 10.7k wall-minutes for `ci` and 13.9k for all workflows in the window since 2026-12-21, truncated at 1,000 runs). On main, 27% of `ci` runs are cancelled and 59% of the chained `Deploy to kx-test` runs are skipped, so main throughput into TEST is low.
3. **Runner wait on the shared account.** Job queue P50 is 87 to 230 s for clinic, marketplace, account, backend-components, ui-components, provider-sites and migration-hub, with P95 of 7 to 12 minutes (`provider-sites`, `backend-components`, `marketplace`) and a 39-minute outlier in patient-identity. This adds directly to every wall-clock figure above; it is plausibly linked to the number of parallel PR pushes (UNVERIFIED, section 6).
4. **Red-rate hot spots that burn compute without delivering signal.** provider-services `ci`: 33% failure on PRs (n 269) and 34% on main (n 196), about 10.1k wall-minutes; workspace `architecture`: 29% PR failure (n 184), 21% on main; lab 11% PR failure with 9 reruns. Reruns (attempt above 1) in the heaviest-workflow window: marketplace 26, workspace 13, lab 9.
5. **Clinic main has no hosted validation of the merged tip, and the only push workflow is failing half the time.** `CI test` (P50 15.2, P95 51.4 min, 19% cancelled, about 35.6 runner-minutes per run versus 12.9 wall) triggers on `pull_request` only (there is no `push` trigger by design), while the push-triggered `ip-exposure` gate failed on 24 of the last 48 completed main runs (post-merge detection, not prevention). Separately, action pinning is incomplete: 20 of the clinic's non-local `uses:` and 62 in the workspace library reference tags, `sha_pinning_required` is false on every repository, and the library is pinned at 8 different commits.

## 6. Enforcement limitations GitHub does not expose or does not allow on this account

- **Private repositories: no branch protection, rulesets, required checks or merge queue** (HTTP 403 "Upgrade to GitHub Pro or make this repository public"). Any merge gate for the 11 private repositories is cooperative (local CI evidence plus `kci gate`), not server-enforced; the single admin login can always push and merge (documented in `LOCAL_CI_PLATFORM.md` section 2).
- **Actions disabled is observable but not auditable**: `enabled: false` shows the current state; history of who toggled it is not exposed to this token. `health-twin` and `migration-hub` still carry committed `ci.yml` files that do not run.
- **Required reviewers cannot be satisfied by the PR author's own account**: self-approval is not permitted, so an approval requirement needs a second GitHub identity (not present).
- **Plan, billing and minutes consumed are not returned** to this token (`user.plan` is empty; the billing usage endpoints were not called, no billing read was made). Wall-minutes here are a ranking aid, not billed minutes. Private-repository minutes are zero because Actions is disabled there (inferred, UNVERIFIED against a bill).
- **Job queue cause is not exposed**: the API reports `created_at` and `started_at` per job but not whether the delay is the concurrency cap, runner shortage or `needs` scheduling.
- **Run history is capped**: the runs API returns at most 1,000 results per query (clinic, marketplace and workspace windows are therefore shorter than 7 days); rerun count only reflects runs still retained; `run_attempt` records attempts, not who triggered them.
- **Secrets and variables**: only names are visible; whether a secret is current, scoped correctly or used by a given workflow is not verifiable by API. Environment-scoped secrets cannot be listed because the referenced environments do not exist.
- **Effective required-check enforcement** (that a ruleset is not bypassable by admin) cannot be proven from the REST read alone; for `pay-contract` `enforce_admins` is false, so the admin can bypass the required check.
- **Third-party action allow-listing**: allowed actions = `all` and `sha_pinning_required` = false on every public repository; whether a pinned SHA is reachable from the upstream default branch (the impostor-commit check) is not exposed.
- **Cache and cost metrics**: cache hit rate, cache size and eviction are not exposed per repository by the REST API token used (caching was assessed from committed configuration only, CODE-READ). Artifact storage was not measured.
- **Merge queue** is not available on this plan for any repository in the list.
- **Not assessed**: per-app `package.json` dependency specs in monorepos, the four `kiorly-legacy-*` repositories beyond their settings (no workflows), and local-checkout CI settings that live outside GitHub (for example `scripts/local-ci` profiles, which exist in the clinic repository and in one private repository, UNVERIFIED for execution).

## 7. Recommendations (not executed; no setting was changed)

1. Enable branch protection or a ruleset on the default branch of the 15 unprotected hosted-CI public repositories requiring the `ci-required` check (as `pay-contract` already does), with `strict` false to avoid a rebase queue; decision class and approval belong to the coordinator and founder register (not done here).
2. Turn on the Actions setting `sha_pinning_required` after pinning the 20 clinic and 62 workspace tag references; re-pin the 8 distinct workspace library SHAs to one.
3. Marketplace: split `ci` shards by changed area, cap reruns, and review the 32% PR cancellation (supersession by `drain-superseded-ci` and new pushes) against the 105 runner-minutes per run.
4. Investigate the provider-services 33% PR failure rate and the workspace `architecture` 29% rate before adding more checks.
5. Add a main-tip validation for clinic (post-merge) or accept the PR run as the evidence record and document it; investigate why `ip-exposure` fails on main after merge when it passes on PRs.

Evidence files: raw JSON from this collection is kept in the session scratchpad only (not committed).
