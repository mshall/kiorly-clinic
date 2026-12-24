# CI baseline drift report, 24 Dec 2026 (AH-V14, W106)

Founder directive (24 Dec 2026, binding): every Kiorly repository, and every new one, inherits the approved CI/CD baseline. Checklist and checker: workspace PR [#541](https://github.com/mshall/kiorly-workspace/pull/541) (`ci-template/BASELINE.md`, `tools/ci-baseline/`, fitness row F-13, template `_templates/kiorly-repo-template`, new-repo checklist `_templates/NEW_REPO_CHECKLIST.md`). This report is the first fleet audit with that checker.

## Result in one paragraph

**0 of 23 repositories are verified fully compliant today.** One is one fix away: `kiorly-provider-sites` has 2 FAIL on main (CB-07 docker Dependabot group, CB-09 weekly scan). Its PR [#5](https://github.com/mshall/kiorly-provider-sites/pull/5) closes both and the checker shows 0 FAIL on that branch, but it counts as compliant only after its CI is green on the head (UNVERIFIED until then). The other 22 have 5 to 19 FAIL each. The fleet-wide gaps are the same few: grouped Dependabot (22 of 23 missing), dependency review (22), boundary check and dup-watch (20 and 21), PR-time secret scanning (19), naming check (21). Three private repositories (`kiorly-erx-core`, `kiorly-identity-ml-eval`, `kiorly-premium-components`) have **no workflows at all**.

## Method and evidence labels

- **MEASURED (workflow files):** `.github/workflows/*`, `.github/actions/*`, `dependabot.yml` and root config files read at each repository's `main` head. The audited short SHA is in the matrix and links to the workflow tree at that SHA. Read through shallow sparse clones (no GitHub API content calls). Checker: `node tools/ci-baseline/audit.mjs`.
- **MEASURED (run evidence):** `gh run list -b main -L 40` and `-e pull_request -L 40` per repository (about 95 GitHub API requests in total, under the 250 cap), summarised by `tools/ci-baseline/evidence.mjs`. The sample is the newest 40 runs of each kind, so "last 10 main runs" means the newest 10 completed push runs of the primary workflow inside that window (n shown). Wall time = run `startedAt` to `updatedAt`. Queue = run `createdAt` to `startedAt` (run level, not job level; job queue is in the AH-V5 capacity report). Cancelled rate = share of PR runs with conclusion cancelled. Overlap-not-cancelled = completed PR runs that overlapped a newer run of the same branch (cancellation not working). Dup-SHA = a head SHA that ran the primary workflow as both push and pull_request.
- **UNVERIFIED:** anything the sample cannot show. Clinic main pushes carry the skip token by rule, so Clinic has no main CI runs to judge (CB-21 UNVERIFIED). Repositories without workflows, cache hits and "docs-only PR skips tests" behaviour were not sampled. Nothing is PASS on guesswork.
- Rules apply to the PR CI workflow(s); deploy, scheduled and library workflows are checked by CB-15, CB-16, CB-18, CB-19, CB-20 where the row says so. CB-21..CB-23 are evidence rows (status from run data, not YAML).
- Out of scope, not audited: `kiorly-legacy-ai-services`, `kiorly-legacy-web`, `kiorly-legacy-backend-docs`, `kiorly-legacy-app-blueprint`, `shall-control-center-backups` (legacy or backup, no active CI programme), personal repos. `kiorly-legacy-backend` is in the table for completeness.

Legend: P = PASS, **F** = FAIL, n/a = not applicable, ? = UNVERIFIED, E = exempt.

## Counts per requirement (23 repos)

| Req | PASS | FAIL | N-A | UNVERIFIED |
|---|--:|--:|--:|--:|
| CB-01 | 19 | 0 | 4 | 0 |
| CB-02 | 19 | 4 | 0 | 0 |
| CB-03 | 18 | 5 | 0 | 0 |
| CB-04 | 18 | 5 | 0 | 0 |
| CB-05 | 11 | 4 | 7 | 1 |
| CB-06 | 11 | 12 | 0 | 0 |
| CB-07 | 1 | 22 | 0 | 0 |
| CB-08 | 4 | 19 | 0 | 0 |
| CB-09 | 13 | 10 | 0 | 0 |
| CB-10 | 1 | 22 | 0 | 0 |
| CB-11 | 2 | 21 | 0 | 0 |
| CB-12 | 3 | 20 | 0 | 0 |
| CB-13 | 2 | 21 | 0 | 0 |
| CB-14 | 16 | 7 | 0 | 0 |
| CB-15 | 11 | 12 | 0 | 0 |
| CB-16 | 16 | 7 | 0 | 0 |
| CB-17 | 20 | 3 | 0 | 0 |
| CB-18 | 20 | 3 | 0 | 0 |
| CB-19 | 8 | 7 | 8 | 0 |
| CB-20 | 17 | 6 | 0 | 0 |
| CB-21 | 18 | 0 | 0 | 5 |
| CB-22 | 13 | 6 | 0 | 4 |
| CB-23 | 19 | 0 | 0 | 4 |

## Matrix: repository x requirement

| Repo (audited head) | Fails | 01 | 02 | 03 | 04 | 05 | 06 | 07 | 08 | 09 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 |
|---|--:|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [account](https://github.com/mshall/kiorly-account/tree/adf12dcf/.github/workflows) `adf12dcf` | 8 | P | P | P | P | P | **F** | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | P | P | P | P | P | P | P | P |
| [backend-components](https://github.com/mshall/kiorly-backend-components/tree/706977c2/.github/workflows) `706977c2` | 5 | P | P | P | P | P | P | **F** | P | P | **F** | **F** | P | **F** | P | P | P | P | P | n/a | P | P | **F** | P |
| [business-mobile](https://github.com/mshall/kiorly-business-mobile/tree/13c8878c/.github/workflows) `13c8878c` | 6 | P | P | P | P | n/a | P | **F** | **F** | P | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | P | P |
| [clinic](https://github.com/mshall/kiorly-clinic/tree/3e6f8969/.github/workflows) `3e6f8969` | 9 | P | P | P | P | P | P | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | **F** | P | P | **F** | P | ? | P | P |
| [contracts](https://github.com/mshall/kiorly-contracts/tree/9066400d/.github/workflows) `9066400d` | 6 | P | P | P | P | n/a | P | **F** | **F** | P | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | P | P |
| [dental](https://github.com/mshall/kiorly-dental/tree/80d222fd/.github/workflows) `80d222fd` | 9 | P | P | P | P | P | **F** | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | P | P | P | P | P | P | **F** | P |
| [erx-core](https://github.com/mshall/kiorly-erx-core/tree/ec914967/.github/workflows) `ec914967` | 19 | n/a | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | ? | ? | ? |
| [health-twin](https://github.com/mshall/kiorly-health-twin/tree/8fa76d2f/.github/workflows) `8fa76d2f` | 7 | n/a | P | P | P | n/a | P | **F** | **F** | **F** | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | P | P |
| [identity-ml-eval](https://github.com/mshall/kiorly-identity-ml-eval/tree/d0dde1b1/.github/workflows) `d0dde1b1` | 19 | n/a | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | ? | ? | ? |
| [lab](https://github.com/mshall/kiorly-lab/tree/3e3f15c1/.github/workflows) `3e3f15c1` | 8 | P | P | P | P | P | **F** | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | P | P | P | P | P | P | P | P |
| [legacy-backend](https://github.com/mshall/kiorly-legacy-backend/tree/93d62071/.github/workflows) `93d62071` | 15 | P | **F** | **F** | **F** | ? | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | P | P | P | **F** | ? | ? | ? |
| [marketplace](https://github.com/mshall/kiorly-marketplace/tree/86b8c72b/.github/workflows) `86b8c72b` | 13 | P | P | **F** | P | P | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | P | P | P | **F** | P | P | P |
| [migration-hub](https://github.com/mshall/kiorly-migration-hub/tree/0145cda8/.github/workflows) `0145cda8` | 6 | P | P | P | P | n/a | P | **F** | **F** | P | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | P | P |
| [patient-identity](https://github.com/mshall/kiorly-patient-identity/tree/02982683/.github/workflows) `02982683` | 6 | P | P | P | P | n/a | P | **F** | **F** | P | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | P | P |
| [pay-contract](https://github.com/mshall/kiorly-pay-contract/tree/3faad366/.github/workflows) `3faad366` | 9 | P | P | P | **F** | n/a | P | **F** | **F** | **F** | **F** | **F** | **F** | **F** | P | P | P | P | P | n/a | P | P | **F** | P |
| [pharmacy](https://github.com/mshall/kiorly-pharmacy/tree/2a553b7d/.github/workflows) `2a553b7d` | 8 | P | P | P | P | P | **F** | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | P | P | P | P | P | P | P | P |
| [premium-components](https://github.com/mshall/kiorly-premium-components/tree/e5d1eb7f/.github/workflows) `e5d1eb7f` | 19 | n/a | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | **F** | ? | ? | ? |
| [provider-services](https://github.com/mshall/kiorly-provider-services/tree/4ed2e577/.github/workflows) `4ed2e577` | 9 | P | P | P | P | P | **F** | **F** | P | **F** | **F** | **F** | **F** | **F** | P | P | P | P | P | **F** | P | P | **F** | P |
| [provider-sites](https://github.com/mshall/kiorly-provider-sites/tree/0c6f1147/.github/workflows) `0c6f1147` | 2 | P | P | P | P | n/a | P | **F** | P | **F** | P | P | P | P | P | P | P | P | P | n/a | P | P | P | P |
| [radiology](https://github.com/mshall/kiorly-radiology/tree/0e9ceb2a/.github/workflows) `0e9ceb2a` | 10 | P | P | P | P | P | **F** | **F** | **F** | P | **F** | **F** | **F** | **F** | P | **F** | **F** | P | P | P | P | P | **F** | P |
| [ui-components](https://github.com/mshall/kiorly-ui-components/tree/3f0249fa/.github/workflows) `3f0249fa` | 6 | P | P | P | P | P | P | **F** | **F** | P | **F** | P | **F** | **F** | P | P | P | P | P | **F** | P | P | P | P |
| [workspace](https://github.com/mshall/kiorly-workspace/tree/9253fe7c/.github/workflows) `9253fe7c` | 8 | P | P | P | P | P | P | **F** | P | P | **F** | **F** | P | P | **F** | **F** | P | P | P | **F** | **F** | P | **F** | P |
| [shall-control-center](https://github.com/mshall/shall-control-center/tree/1f11c96e/.github/workflows) `1f11c96e` | 9 | P | P | P | P | **F** | **F** | P | **F** | **F** | **F** | **F** | **F** | **F** | **F** | P | P | P | P | P | P | P | P | P |

Requirement names: 01 public repo, 02 affected-only filtering, 03 same-PR cancel, 04 caching, 05 sharding/parallel, 06 pinned reusable workflows, 07 grouped Dependabot, 08 PR secret scan, 09 weekly full-history scan, 10 dependency review, 11 naming check, 12 boundary check, 13 no duplicated implementation, 14 `ci-required`, 15 job timeouts, 16 least-privilege token, 17 no redundant runs, 18 no cross-repo triggers, 19 independent deploy and rollback, 20 no gate reduction, 21 main green, 22 wall time within budget, 23 superseded runs cancelled. Full text: `ci-template/BASELINE.md`.

## Run evidence per repository

| Repo | Primary workflow | Main last-10 (success/fail/cancelled; newest) | Main median wall (min) | PR median wall (min) | Budget PR P50 | Queue median main/PR (min, run level) | PR cancelled rate | PR overlap-not-cancelled | Dup-SHA rate | Evidence |
|---|---|---|--:|--:|--:|---|--:|--:|--:|---|
| account | ci | 8/0/0; success (n=8) | 9.2 | 9.7 | 9.7 | 0/0 | 0.13 (n=31) | 0.04 | 0 | [runs](https://github.com/mshall/kiorly-account/actions?query=branch%3Amain) |
| backend-components | ci | 7/0/3; success (n=10) | 13.4 | 16.9 | 2.8 | 0/0 | 0.15 (n=40) | 0 | 0 | [runs](https://github.com/mshall/kiorly-backend-components/actions?query=branch%3Amain) |
| business-mobile | CI | 10/0/0; success (n=10) | 4.8 | 3.4 | 3.9 | 0/0 | 0.06 (n=34) | 0 | 0 | [runs](https://github.com/mshall/kiorly-business-mobile/actions?query=branch%3Amain) |
| clinic | CI test | 0/0/0; None (n=0) | None | 15.2 | 21.7 | None/0 | 0.13 (n=15) | 0 | 0 | [runs](https://github.com/mshall/kiorly-clinic/actions?query=branch%3Amain) |
| contracts | ci | 10/0/0; success (n=10) | 1.5 | 1.1 | 1.5 | 0/0 | 0.03 (n=37) | 0 | 0 | [runs](https://github.com/mshall/kiorly-contracts/actions?query=branch%3Amain) |
| dental | ci | 7/0/0; success (n=7) | 6.5 | 7.3 | 5.4 | 0/0 | 0 (n=13) | 0 | 0 | [runs](https://github.com/mshall/kiorly-dental/actions?query=branch%3Amain) |
| erx-core | none | UNVERIFIED (no runs found: no workflows) | | | | | | | | [runs](https://github.com/mshall/kiorly-erx-core/actions?query=branch%3Amain) |
| health-twin | ci | 10/0/0; success (n=10) | 0.6 | 2.1 | 5.0 | 0/0 | 0.09 (n=11) | 0 | 0 | [runs](https://github.com/mshall/kiorly-health-twin/actions?query=branch%3Amain) |
| identity-ml-eval | none | UNVERIFIED (no runs found: no workflows) | | | | | | | | [runs](https://github.com/mshall/kiorly-identity-ml-eval/actions?query=branch%3Amain) |
| lab | CI | 8/0/0; success (n=8) | 11.7 | 10.2 | 10.2 | 0/0 | 0.06 (n=36) | 0 | 0 | [runs](https://github.com/mshall/kiorly-lab/actions?query=branch%3Amain) |
| legacy-backend | none | UNVERIFIED (no runs found: no completed push runs in sample) | | | | | | | | [runs](https://github.com/mshall/kiorly-legacy-backend/actions?query=branch%3Amain) |
| marketplace | ci | 5/0/5; success (n=10) | 28.6 | 30.9 | 35.0 | 0/0 | 0.19 (n=36) | 0 | 0 | [runs](https://github.com/mshall/kiorly-marketplace/actions?query=branch%3Amain) |
| migration-hub | CI | 10/0/0; success (n=10) | 0.8 | 0.8 | 1.5 | 0/0 | 0.05 (n=22) | 0.05 | 0 | [runs](https://github.com/mshall/kiorly-migration-hub/actions?query=branch%3Amain) |
| patient-identity | ci | 10/0/0; success (n=10) | 0.7 | 1.7 | 1.6 | 0/0 | 0.09 (n=11) | 0.1 | 0 | [runs](https://github.com/mshall/kiorly-patient-identity/actions?query=branch%3Amain) |
| pay-contract | ci | 7/0/0; success (n=7) | 4.9 | 3.6 | 0.9 | 0/0 | 0.17 (n=12) | 0 | 0 | [runs](https://github.com/mshall/kiorly-pay-contract/actions?query=branch%3Amain) |
| pharmacy | CI | 9/1/0; success (n=10) | 14 | 10.2 | 10.1 | 0/0 | 0.03 (n=38) | 0 | 0 | [runs](https://github.com/mshall/kiorly-pharmacy/actions?query=branch%3Amain) |
| premium-components | none | UNVERIFIED (no runs found: no workflows) | | | | | | | | [runs](https://github.com/mshall/kiorly-premium-components/actions?query=branch%3Amain) |
| provider-services | ci | 4/0/6; success (n=10) | 34.2 | 23.6 | 16.0 | 0/0 | 0.15 (n=33) | 0 | 0 | [runs](https://github.com/mshall/kiorly-provider-services/actions?query=branch%3Amain) |
| provider-sites | ci | 4/0/0; success (n=4) | 7.1 | 5.4 | - | 0/0 | 0.13 (n=8) | 0 | 0 | [runs](https://github.com/mshall/kiorly-provider-sites/actions?query=branch%3Amain) |
| radiology | ci | 7/0/0; success (n=7) | 9.5 | 15.5 | 7.9 | 0/0 | 0 (n=13) | 0 | 0 | [runs](https://github.com/mshall/kiorly-radiology/actions?query=branch%3Amain) |
| ui-components | ci | 10/0/0; success (n=10) | 5.5 | 4.8 | 5.3 | 0/0 | 0.08 (n=24) | 0 | 0 | [runs](https://github.com/mshall/kiorly-ui-components/actions?query=branch%3Amain) |
| workspace | architecture | 10/0/0; success (n=10) | 2.2 | 5 | 1.4 | 0/0 | 0.14 (n=28) | 0 | 0 | [runs](https://github.com/mshall/kiorly-workspace/actions?query=branch%3Amain) |
| shall-control-center | ci | 4/0/6; success (n=10) | 10.4 | 9 | - | 0/0 | 0.47 (n=19) | 0 | 0 | [runs](https://github.com/mshall/shall-control-center/actions?query=branch%3Amain) |

Reading the evidence: marketplace, provider-services, backend-components and control center show many cancelled main runs (superseded-run drain logic; CB-21 counts completed runs only, and the cancelled share is shown, not hidden). PR wall median is over budget (CB-22 FAIL) for provider-services, pay-contract (3.6 vs 0.9), backend-components (16.9 vs 2.8), dental, radiology and the workspace `architecture` workflow. The budget file is the pre-optimisation baseline and is never loosened automatically. No repository shows a duplicate-SHA run, and overlap-not-cancelled is at most 10% everywhere (CB-23 passes where measured).

## Per-repository FAIL detail (checker output)

#### account (8 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: deploy-kx-test.yml:build-push, deploy.yml:deploy, release.yml:release

#### backend-components (5 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-13 FAIL**: no dup-watch;
- **CB-22 FAIL**: PR median 16.9 min over budget 2.8 x 1.10 and +1 min

#### business-mobile (6 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;

#### clinic (9 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: deploy-aws-demo.yml:deploy-demo, deploy-aws.yml:deploy, deploy.yml:deploy, release.yml:release
- **CB-16 FAIL**: missing top-level permissions or write-all: ci-test-reusable.yml
- **CB-19 FAIL**: deploy-aws-demo.yml: no rollback path (workflow_dispatch input ref/sha/version/build_id or rollback job); deploy-aws.yml: no rollback path (workflow_dispatch input ref/sha/version/build_id or rollback job)
- UNVERIFIED: CB-21

#### contracts (6 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;

#### dental (9 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: checkout-integrity.yml:csp, deploy-kx-test.yml:build-push, pay-compat.yml:compat
- **CB-22 FAIL**: PR median 7.3 min over budget 5.4 x 1.10 and +1 min

#### erx-core (19 FAIL)
- **CB-02 FAIL**: no .github/workflows in the repository
- **CB-03 FAIL**: no .github/workflows in the repository
- **CB-04 FAIL**: no .github/workflows in the repository
- **CB-05 FAIL**: no .github/workflows in the repository
- **CB-06 FAIL**: no .github/workflows in the repository
- **CB-07 FAIL**: no .github/workflows in the repository
- **CB-08 FAIL**: no .github/workflows in the repository
- **CB-09 FAIL**: no .github/workflows in the repository
- **CB-10 FAIL**: no .github/workflows in the repository
- **CB-11 FAIL**: no .github/workflows in the repository
- **CB-12 FAIL**: no .github/workflows in the repository
- **CB-13 FAIL**: no .github/workflows in the repository
- **CB-14 FAIL**: no .github/workflows in the repository
- **CB-15 FAIL**: no .github/workflows in the repository
- **CB-16 FAIL**: no .github/workflows in the repository
- **CB-17 FAIL**: no .github/workflows in the repository
- **CB-18 FAIL**: no .github/workflows in the repository
- **CB-19 FAIL**: no .github/workflows in the repository
- **CB-20 FAIL**: no .github/workflows in the repository
- UNVERIFIED: CB-21, CB-22, CB-23

#### health-twin (7 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;

#### identity-ml-eval (19 FAIL)
- **CB-02 FAIL**: no .github/workflows in the repository
- **CB-03 FAIL**: no .github/workflows in the repository
- **CB-04 FAIL**: no .github/workflows in the repository
- **CB-05 FAIL**: no .github/workflows in the repository
- **CB-06 FAIL**: no .github/workflows in the repository
- **CB-07 FAIL**: no .github/workflows in the repository
- **CB-08 FAIL**: no .github/workflows in the repository
- **CB-09 FAIL**: no .github/workflows in the repository
- **CB-10 FAIL**: no .github/workflows in the repository
- **CB-11 FAIL**: no .github/workflows in the repository
- **CB-12 FAIL**: no .github/workflows in the repository
- **CB-13 FAIL**: no .github/workflows in the repository
- **CB-14 FAIL**: no .github/workflows in the repository
- **CB-15 FAIL**: no .github/workflows in the repository
- **CB-16 FAIL**: no .github/workflows in the repository
- **CB-17 FAIL**: no .github/workflows in the repository
- **CB-18 FAIL**: no .github/workflows in the repository
- **CB-19 FAIL**: no .github/workflows in the repository
- **CB-20 FAIL**: no .github/workflows in the repository
- UNVERIFIED: CB-21, CB-22, CB-23

#### lab (8 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: deploy-kx-test.yml:build-push, deploy.yml:deploy, release.yml:release

#### legacy-backend (15 FAIL)
- **CB-02 FAIL**: no changes job gating other jobs and no paths filter
- **CB-03 FAIL**: no PR workflow
- **CB-04 FAIL**: no setup-node-cached, actions/cache or setup-node cache:
- **CB-06 FAIL**: no pinned library use (no reusable workflow or composite from the Kiorly CI library)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-14 FAIL**: no PR workflow has a ci-required job
- **CB-15 FAIL**: no valid timeout-minutes: deploy.yml:build-and-deploy
- **CB-16 FAIL**: missing top-level permissions or write-all: deploy.yml
- **CB-20 FAIL**: no PR workflow
- UNVERIFIED: CB-05, CB-21, CB-22, CB-23

#### marketplace (13 FAIL)
- **CB-03 FAIL**: .github/workflows/cross-browser.yml: no concurrency
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main, .github/workflows/kx-test-release.yml@main, .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no .gitleaks.toml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch; inline gitleaks/semgrep install duplicates the library
- **CB-14 FAIL**: .github/workflows/ci.yml: ci-required needs misses two-service-prepare,two-service-shard,two-service,openapi-compat
- **CB-15 FAIL**: no valid timeout-minutes: deploy-kx-test-services.yml:build-push, deploy-kx-test.yml:build-push, deploy.yml:deploy, release.yml:release
- **CB-16 FAIL**: missing top-level permissions or write-all: ci.yml, cross-browser.yml
- **CB-20 FAIL**: cross-browser.yml: continue-on-error

#### migration-hub (6 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;

#### patient-identity (6 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;

#### pay-contract (9 FAIL)
- **CB-04 FAIL**: no setup-node-cached, actions/cache or setup-node cache:
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch; inline gitleaks/semgrep install duplicates the library
- **CB-22 FAIL**: PR median 3.6 min over budget 0.9 x 1.10 and +1 min

#### pharmacy (8 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: deploy-kx-test.yml:build-push, deploy.yml:deploy, release.yml:release

#### premium-components (19 FAIL)
- **CB-02 FAIL**: no .github/workflows in the repository
- **CB-03 FAIL**: no .github/workflows in the repository
- **CB-04 FAIL**: no .github/workflows in the repository
- **CB-05 FAIL**: no .github/workflows in the repository
- **CB-06 FAIL**: no .github/workflows in the repository
- **CB-07 FAIL**: no .github/workflows in the repository
- **CB-08 FAIL**: no .github/workflows in the repository
- **CB-09 FAIL**: no .github/workflows in the repository
- **CB-10 FAIL**: no .github/workflows in the repository
- **CB-11 FAIL**: no .github/workflows in the repository
- **CB-12 FAIL**: no .github/workflows in the repository
- **CB-13 FAIL**: no .github/workflows in the repository
- **CB-14 FAIL**: no .github/workflows in the repository
- **CB-15 FAIL**: no .github/workflows in the repository
- **CB-16 FAIL**: no .github/workflows in the repository
- **CB-17 FAIL**: no .github/workflows in the repository
- **CB-18 FAIL**: no .github/workflows in the repository
- **CB-19 FAIL**: no .github/workflows in the repository
- **CB-20 FAIL**: no .github/workflows in the repository
- UNVERIFIED: CB-21, CB-22, CB-23

#### provider-services (9 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch; inline gitleaks/semgrep install duplicates the library
- **CB-19 FAIL**: deploy-kx-test-sites.yml: no rollback path (workflow_dispatch input ref/sha/version/build_id or rollback job)
- **CB-22 FAIL**: PR median 23.6 min over budget 16 x 1.10 and +1 min

#### provider-sites (2 FAIL)
- **CB-07 FAIL**: missing ecosystem: docker
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml

#### radiology (10 FAIL)
- **CB-06 FAIL**: unpinned library ref: .github/workflows/kx-test-release.yml@main
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-15 FAIL**: no valid timeout-minutes: checkout-integrity.yml:csp, deploy-kx-test.yml:build-push, pay-compat.yml:compat
- **CB-16 FAIL**: missing top-level permissions or write-all: checkout-integrity.yml, pay-compat.yml
- **CB-22 FAIL**: PR median 15.5 min over budget 7.9 x 1.10 and +1 min

#### ui-components (6 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-08 FAIL**: no .gitleaks.toml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch; inline gitleaks/semgrep install duplicates the library
- **CB-19 FAIL**: release-dry-run.yml: no rollback path (workflow_dispatch input ref/sha/version/build_id or rollback job)

#### workspace (8 FAIL)
- **CB-07 FAIL**: no .github/dependabot.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no .kiorly-naming-ceiling.json
- **CB-14 FAIL**: no PR workflow has a ci-required job
- **CB-15 FAIL**: no valid timeout-minutes: e2e.yml:e2e, kiorly-gitleaks.yml:gitleaks, public-sites-uptime.yml:check
- **CB-19 FAIL**: kx-test-release.yml: no rollback path (workflow_dispatch input ref/sha/version/build_id or rollback job)
- **CB-20 FAIL**: libs-skew-report.yml: continue-on-error; security-scan-selftest.yml: continue-on-error
- **CB-22 FAIL**: PR median 5 min over budget 1.4 x 1.10 and +1 min

#### shall-control-center (9 FAIL)
- **CB-05 FAIL**: primary PR median 9 min >= 8 and no matrix/shard/parallel test jobs
- **CB-06 FAIL**: no pinned library use (no reusable workflow or composite from the Kiorly CI library)
- **CB-08 FAIL**: no gitleaks job in a PR workflow; no .gitleaks.toml
- **CB-09 FAIL**: no scheduled call of kiorly-security-scan.yml
- **CB-10 FAIL**: no actions/dependency-review-action in a PR workflow
- **CB-11 FAIL**: no naming-gate or naming check in PR CI; no .kiorly-naming-ceiling.json
- **CB-12 FAIL**: no boundary, fitness, cycle or dup-watch check in PR CI
- **CB-13 FAIL**: no dup-watch;
- **CB-14 FAIL**: no PR workflow has a ci-required job

## Findings that are not just missing files

1. **Workspace PR #541 `fitness` job fails for a reason outside the PR.** `test/engine-architecture.test.ts` reports a NEW module-boundary violation in Clinic main, `apps/api/src/marketplace/direct-site-client.service.ts` (marketplace to integrations token), introduced by Clinic #492 (`9d3115b8`). The last green workspace `architecture` main run was before it. The owner of #492 should fix or baseline it; I did not touch it. The workspace CI reads Clinic main at run time, a cross-repository coupling that turns unrelated workspace PRs red (same family as CB-18).
2. **Three private repositories have no CI at all** (`kiorly-erx-core`, `kiorly-identity-ml-eval`, `kiorly-premium-components`; PRs are open there). Probably a private-repo minutes decision, but nothing records it. Needs a founder or coordinator decision: adopt the template (private minutes are metered on GitHub Free) or record a decision. CB-08 and CB-14 cannot be exempted. Not changed by me.
3. **Unpinned library references:** account, dental, lab, marketplace, pharmacy, radiology and provider-services call `.github/workflows/kx-test-release.yml@main` (CB-06). Pin by SHA. It is deploy-affecting, so owners do it with a deploy check.
4. **Marketplace `ci-required` omits `two-service-*` and `openapi-compat`** (CB-14). The CI speed log documents "not required until green twice on main". The baseline turns that into an explicit, dated decision: add them to `needs` once green twice (CB-14 is not exemptible).
5. **Missing job timeouts on deploy/release jobs** in account, clinic, dental, lab, marketplace, pharmacy, radiology and workspace (CB-15): a hung deploy holds a runner for up to 6 hours.
6. **Missing top-level `permissions`** in marketplace (`ci.yml`, `cross-browser.yml`), clinic (`ci-test-reusable.yml`) and radiology (CB-16): the default token scope applies.
7. **Rollback path not evidenced** for deploy workflows in clinic, provider-services (`deploy-kx-test-sites.yml`, build-only and opt-in: candidate for a dated exemption), ui-components (`release-dry-run.yml`) and workspace (CB-19).
8. **Checker precision.** CB-04, CB-05 and CB-12 use line-based YAML reading. A gate inside a local composite action is read through `.github/actions/*/action.yml`; a gate hidden in a script is not seen. A false FAIL is fixed in the checker with a negative fixture, never by weakening a row.

## Remediation plan (owner = the repo's claim holder; the coordinator assigns when unclaimed)

| Class | Rows | Repos | Action | State |
|---|---|---|---|---|
| provider-sites full compliance | 07, 09, baseline guard | provider-sites | PR [#5](https://github.com/mshall/kiorly-provider-sites/pull/5): weekly scan, docker group, baseline job, requiredJobs | OPEN; re-pin to the #541 merge SHA after it lands |
| Grouped Dependabot (additive file only) | 07 | backend-components, business-mobile, patient-identity | PRs [#108](https://github.com/mshall/kiorly-backend-components/pull/108), [#29](https://github.com/mshall/kiorly-business-mobile/pull/29), [#9](https://github.com/mshall/kiorly-patient-identity/pull/9) | OPEN, normal CI, coordinator merges |
| Grouped Dependabot, other repos | 07 | 18 repos | Mailbox REQUEST with deadline (open PRs touch workflows or code there, or the repo is private, or deploy-gated) | REQUEST sent |
| Weekly scan callers | 09 | pay-contract has PR #4 (existing); the rest via REQUEST | owner of `claude/security-scan-caller` | in flight elsewhere, not duplicated |
| PR secret scan, dependency review, naming, dup-watch, baseline guard | 08, 10, 11, 12, 13 | all product repos | adopt the template jobs (`gitleaks`, `dependency-review`, `guards`) in one CI PR per repo, shadow first | REQUEST (they change `ci.yml`, owned by active agents) |
| Pin, timeouts, permissions | 06, 15, 16 | account, dental, lab, pharmacy, radiology, marketplace, provider-services, clinic | pin `kx-test-release.yml@<sha>`, add `timeout-minutes`, add `permissions` | REQUEST |
| Private repos without CI | all | erx-core, identity-ml-eval, premium-components | founder or coordinator decision | DECISION NEEDED |
| Evidence rows | 21..23 | per repo | keep main green; budgets only lowered with a measured gain | ongoing |

## Governance in place

- Mandatory baseline text for the Clinic `AGENTS.md` and the workspace handoff: `_templates/AGENTS_CI_BASELINE_RULE.md` in #541. It is proposed in the PR and the mailbox, not pasted into the shared `AGENTS.md` here.
- New repositories: `_templates/NEW_REPO_CHECKLIST.md`. Founder OK before creation. The template folder plus `bootstrap.sh` works now. A GitHub template repository is free but needs the founder's OK. No repository was created.
- The template now ships the weekly security scan, grouped Dependabot, dependency review, dup-watch and the `ci-baseline` guard, so a new repo starts at 0 FAIL (unit-tested).
- Registry: fitness row F-13 (shadow, negative fixture) in `tools/fitness/registry.json`; enforce per repo once its rows are clean.

## Update 24 Dec (later): merged baseline, remediation PRs, policy coverage

Workspace #541 merged (squash `188aee2a`). Row **CB-24** (AGENTS.md references GAOP v1.0, local grep only) is added by workspace PR [#543](https://github.com/mshall/kiorly-workspace/pull/543) (open); the matrix above has 23 rows and was measured before CB-24 existed. Checker false positive fixed by workspace PR [#542](https://github.com/mshall/kiorly-workspace/pull/542): a trailing `# comment` after `timeout-minutes` was read as an invalid value, so the CB-15 FAIL counts above are overstated for repos that comment their timeouts (dental `csp`/`compat`, others); re-run the audit after #542 merges.

Remediation PRs (one repo at a time, one CI run at a time, merged by the coordinator): provider-sites [#5](https://github.com/mshall/kiorly-provider-sites/pull/5) re-pinned to the merged SHA, green at `5a2ff690`; dental [#64](https://github.com/mshall/kiorly-dental/pull/64) (`kx-test-release.yml` pinned to `188aee2a`, build-push timeout 90 to 45, observed max 20 min) green at `a2264d41`; account [#127](https://github.com/mshall/kiorly-account/pull/127) (same pin, kx-test build 30 min, deploy and release 60 min with no run history, UNVERIFIED) green at `bda11382`. Merged by the coordinator: backend-components #108, business-mobile #29, patient-identity #9. Next in queue, nobody else touching `.github`: lab, pharmacy, radiology; marketplace and provider-services have open code PRs (REQUEST only).

### Policy coverage (GAOP v1.0, policy section 7)

1 of 23 repositories reference GAOP v1.0 in AGENTS.md (MEASURED from each repo main, local file read).

| Repo | Existing instruction files | GAOP v1.0 reference in AGENTS.md | Gap |
|---|---|---|---|
| account | AGENTS.md | no | add the line to AGENTS.md |
| backend-components | AGENTS.md | no | add the line to AGENTS.md |
| business-mobile | AGENTS.md | no | add the line to AGENTS.md |
| clinic | AGENTS.md | yes | none |
| contracts | AGENTS.md | no | add the line to AGENTS.md |
| dental | AGENTS.md | no | add the line to AGENTS.md |
| erx-core | AGENTS.md | no | add the line to AGENTS.md |
| health-twin | none | no | no AGENTS.md: create it with the line |
| identity-ml-eval | none | no | no AGENTS.md: create it with the line |
| lab | AGENTS.md | no | add the line to AGENTS.md |
| legacy-backend | none | no | no AGENTS.md: create it with the line |
| marketplace | AGENTS.md | no | add the line to AGENTS.md |
| migration-hub | none | no | no AGENTS.md: create it with the line |
| patient-identity | AGENTS.md | no | add the line to AGENTS.md |
| pay-contract | AGENTS.md | no | add the line to AGENTS.md |
| pharmacy | AGENTS.md | no | add the line to AGENTS.md |
| premium-components | none | no | no AGENTS.md: create it with the line |
| provider-services | AGENTS.md | no | add the line to AGENTS.md |
| provider-sites | AGENTS.md | no | add the line to AGENTS.md |
| radiology | AGENTS.md | no | add the line to AGENTS.md |
| ui-components | none | no | no AGENTS.md: create it with the line |
| workspace | AGENTS.md + CLAUDE.md | no | add the line to AGENTS.md |
| shall-control-center | AGENTS.md | no | add the line to AGENTS.md |

Closing the gaps: one line per repo (the line is in the workspace template `AGENTS.md`); repos without `AGENTS.md` need the file created. CB-24 then keeps it from drifting.

## Re-audit after #542, #543 and the first remediation merges (24 Dec, later)

MEASURED from workflow files at each repo's `main` (checker at workspace `aa18890`, includes the comment fix #542 and CB-24). Run-evidence rows (CB-21..CB-23, CB-05 wall-time branch) were NOT re-sampled in this pass (API budget): the evidence table above still stands as of its sample time, and CB-05 shows FAIL/PASS only from YAML here. The earlier CB-15 overstatement is gone: CB-15 FAIL fell from 12 to 10 and CB-06 from 12 to 10 after the merged account and dental PRs, CB-07 from 22 to 18 after Dependabot merges (backend-components, business-mobile, patient-identity, provider-sites). **Repositories with 0 FAIL on rows 01..20 and 24: none yet.** provider-sites is at 1 FAIL (CB-24 only); PR [#8](https://github.com/mshall/kiorly-provider-sites/pull/8) adds the line.

| Req | PASS | FAIL | N-A |
|---|--:|--:|--:|
| CB-01 | 19 | 0 | 4 |
| CB-02 | 19 | 4 | 0 |
| CB-03 | 18 | 5 | 0 |
| CB-04 | 18 | 5 | 0 |
| CB-05 | 11 | 3 | 0 |
| CB-06 | 13 | 10 | 0 |
| CB-07 | 5 | 18 | 0 |
| CB-08 | 4 | 19 | 0 |
| CB-09 | 14 | 9 | 0 |
| CB-10 | 1 | 22 | 0 |
| CB-11 | 2 | 21 | 0 |
| CB-12 | 3 | 20 | 0 |
| CB-13 | 2 | 21 | 0 |
| CB-14 | 16 | 7 | 0 |
| CB-15 | 13 | 10 | 0 |
| CB-16 | 16 | 7 | 0 |
| CB-17 | 20 | 3 | 0 |
| CB-18 | 20 | 3 | 0 |
| CB-19 | 8 | 7 | 8 |
| CB-20 | 17 | 6 | 0 |
| CB-24 | 1 | 22 | 0 |

| Repo | FAIL rows (CB-01..CB-20, CB-24) |
|---|---|
| account | 7: 07 08 10 11 12 13 24 |
| backend-components | 4: 10 11 13 24 |
| business-mobile | 6: 08 10 11 12 13 24 |
| clinic | 9: 07 08 10 11 12 13 15 16 19 |
| contracts | 7: 07 08 10 11 12 13 24 |
| dental | 7: 07 08 10 11 12 13 24 |
| erx-core | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 |
| health-twin | 8: 07 08 09 10 11 12 13 24 |
| identity-ml-eval | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 |
| lab | 9: 06 07 08 10 11 12 13 15 24 |
| legacy-backend | 16: 02 03 04 06 07 08 09 10 11 12 13 14 15 16 20 24 |
| marketplace | 14: 03 06 07 08 09 10 11 12 13 14 15 16 20 24 |
| migration-hub | 7: 07 08 10 11 12 13 24 |
| patient-identity | 6: 08 10 11 12 13 24 |
| pay-contract | 9: 04 07 08 09 10 11 12 13 24 |
| pharmacy | 9: 06 07 08 10 11 12 13 15 24 |
| premium-components | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 |
| provider-services | 9: 06 07 09 10 11 12 13 19 24 |
| provider-sites | 1: 24 |
| radiology | 10: 06 07 08 10 11 12 13 15 16 24 |
| ui-components | 7: 07 08 10 12 13 19 24 |
| workspace | 8: 07 10 11 14 15 19 20 24 |
| shall-control-center | 9: 06 08 09 10 11 12 13 14 24 |

Open remediation PRs (green heads, coordinator merges): lab [#54](https://github.com/mshall/kiorly-lab/pull/54) `03f98826`, pharmacy [#64](https://github.com/mshall/kiorly-pharmacy/pull/64) `0ce6eb2f`, radiology [#64](https://github.com/mshall/kiorly-radiology/pull/64) `d3470019` (pin `kx-test-release.yml@188aee2a`, deploy timeouts, radiology also `permissions`), legacy-backend [#3](https://github.com/mshall/kiorly-legacy-backend/pull/3) `836b267f` (new AGENTS.md; the repo has no PR CI, so there is no check to be green). Policy-line REQUESTs (comment with the exact line) on the existing AGENTS.md PRs of health-twin #9, identity-ml-eval #1, premium-components #32, migration-hub #14, ui-components #18: another agent (W50) already has those PRs open, so I did not open duplicates. Remaining deploy-timeout and pin work (marketplace, provider-services, clinic, workspace) has open code PRs by other agents: REQUEST only.

## Re-audit 3 (after the merges of lab #54, pharmacy #64, radiology #64, provider-sites #8; checker from workspace main + PR #550)

Source: ACTUAL workflow files at origin/main of each repo (sparse clones) and one `gh run list` call per repo (last 40 runs, split into push-on-main and pull_request). Rows CB-21..CB-23 are sampled, not exhaustive; repos with fewer than 5 matching runs stay UNVERIFIED. Evidence label: FIXTURE_TESTED for the checker, BUILT for the workflow state; nothing here is DEPLOYED or VERIFIED.

**Result: 1 of 23 repos has 0 FAIL rows (kiorly-provider-sites). Fix PRs for the others are open or listed as owner requests.**

| Req | PASS | FAIL | N-A | UNVERIFIED |
|---|--:|--:|--:|--:|
| CB-01 | 19 | 0 | 4 | 0 |
| CB-02 | 19 | 4 | 0 | 0 |
| CB-03 | 18 | 5 | 0 | 0 |
| CB-04 | 18 | 5 | 0 | 0 |
| CB-05 | 11 | 4 | 7 | 1 |
| CB-06 | 16 | 7 | 0 | 0 |
| CB-07 | 5 | 18 | 0 | 0 |
| CB-08 | 4 | 19 | 0 | 0 |
| CB-09 | 14 | 9 | 0 | 0 |
| CB-10 | 1 | 22 | 0 | 0 |
| CB-11 | 2 | 21 | 0 | 0 |
| CB-12 | 3 | 20 | 0 | 0 |
| CB-13 | 2 | 21 | 0 | 0 |
| CB-14 | 16 | 7 | 0 | 0 |
| CB-15 | 16 | 7 | 0 | 0 |
| CB-16 | 17 | 6 | 0 | 0 |
| CB-17 | 20 | 3 | 0 | 0 |
| CB-18 | 20 | 3 | 0 | 0 |
| CB-19 | 8 | 7 | 8 | 0 |
| CB-20 | 17 | 6 | 0 | 0 |
| CB-21 | 17 | 1 | 0 | 5 |
| CB-22 | 12 | 7 | 0 | 4 |
| CB-23 | 19 | 0 | 0 | 4 |
| CB-24 | 2 | 21 | 0 | 0 |

| Repo | FAIL rows | CB-21 | CB-22 | CB-23 |
|---|---|---|---|---|
| account | 8: 07 08 10 11 12 13 22 24 | PASS | FAIL | PASS |
| backend-components | 5: 10 11 13 22 24 | PASS | FAIL | PASS |
| business-mobile | 6: 08 10 11 12 13 24 | PASS | PASS | PASS |
| clinic | 9: 07 08 10 11 12 13 15 16 19 | UNVERIFIED | PASS | PASS |
| contracts | 7: 07 08 10 11 12 13 24 | PASS | PASS | PASS |
| dental | 7: 07 08 10 11 12 13 24 | PASS | PASS | PASS |
| erx-core | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| health-twin | 8: 07 08 09 10 11 12 13 24 | PASS | PASS | PASS |
| identity-ml-eval | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| lab | 8: 07 08 10 11 12 13 22 24 | PASS | FAIL | PASS |
| legacy-backend | 16: 02 03 04 06 07 08 09 10 11 12 13 14 15 16 20 24 | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| marketplace | 15: 03 06 07 08 09 10 11 12 13 14 15 16 20 21 24 | FAIL | PASS | PASS |
| migration-hub | 7: 07 08 10 11 12 13 24 | PASS | PASS | PASS |
| patient-identity | 6: 08 10 11 12 13 24 | PASS | PASS | PASS |
| pay-contract | 10: 04 07 08 09 10 11 12 13 22 24 | PASS | FAIL | PASS |
| pharmacy | 8: 07 08 10 11 12 13 22 24 | PASS | FAIL | PASS |
| premium-components | 20: 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 24 | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| provider-services | 10: 06 07 09 10 11 12 13 19 22 24 | PASS | FAIL | PASS |
| provider-sites | 0:  | PASS | PASS | PASS |
| radiology | 7: 07 08 10 11 12 13 24 | PASS | PASS | PASS |
| ui-components | 7: 07 08 10 12 13 19 24 | PASS | PASS | PASS |
| workspace | 9: 07 10 11 14 15 19 20 22 24 | PASS | FAIL | PASS |
| shall-control-center | 10: 05 06 08 09 10 11 12 13 14 24 | PASS | PASS | PASS |

CB-22 FAIL repos (PR median wall time over budget x1.10 and +1 min): account, backend-components, lab, pay-contract, pharmacy, provider-services, workspace. CB-21 FAIL: marketplace (newest main run failed).

### Open fix PRs (W106, additive, none merged by W106)

| Repo | PR | Head | Rows addressed |
|---|---|---|---|
| marketplace | #507 | 302f5d58 | CB-06 (3 pins), CB-07, CB-15 (4 jobs), CB-24; not touched: ci.yml permissions (CB-16), ci-required needs two-service-* (CB-14), cross-browser (CB-03/16/20, its job fails on main for a missing module) |
| provider-services | #91 | eb916164 | CB-06, CB-07, CB-09, CB-24; left to owner: CB-10..13, CB-19 |
| clinic | #505 | cb67a8a0 | CB-07, CB-15 (3 jobs), CB-16; deploy-aws deploy job stays 90 (observed 53 min); CB-19 rollback is an owner decision |
| workspace | #550 | 703b8770 | CB-07, CB-15, CB-20, CB-24 plus checker precision (negative tests); left: CB-10, CB-11, CB-14, CB-19 |

Timeouts are derived from run history (observed max, last 15 runs) or capped at 60 where there is none. Pins reference merged squash SHA 188aee2a on workspace main.
