# AH-V6: Concurrency groups and superseded-run cancellation audit

Date: 2026-12-23. Read-only. Addendum 01 sections 7 and 8 only. No changes were made.

## Scope

Workflow files read from `origin/main` (local checkouts after one `git fetch` each, or `gh api` raw for repos with no local checkout):
clinic, marketplace, provider-services, pharmacy, lab, radiology, dental, account, backend-components, ui-components, workspace, contracts (12 repos, about 80 workflow files).
The aggregate action at the pinned workspace SHA `88d1e5c7` and marketplace `.github/ci/aggregate.sh` were also read.
Run statistics: one `gh run list --limit 100` per repo for 11 repos (contracts and kfb-* skipped. `kfb-*` are extra local clones of the same repos as the product repos, so there are no extra workflows). About 30 GitHub API calls were used.
Deploy-job internals (cdk/tofu/ssh scripts) were not read. Whether cancellation leaves partial state in those is UNVERIFIED.
Raw data is in `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/ah/wf/` (workflow copies) and `.../ah/runs/` (run JSON).

## Findings (ranked)

### F1. `kiorly-clinic` `deploy-aws.yml` cancels an in-progress deploy and does not serialise across refs (P0)
- CODE-READ `kiorly-clinic/.github/workflows/deploy-aws.yml:42-45`: `group: deploy-aws-${{ github.ref }}`, `cancel-in-progress: true`. The comment says "avoid a stale deploy racing a newer main push".
- It is a CDK deploy of VPC, RDS, App Runner, S3 and CloudFront (header comment, lines 1-10), reachable by `workflow_dispatch` only.
- Two violations of section 8 and section 7:
  1. Cancelling an in-flight `cdk deploy` can leave a half-applied CloudFormation change. Section 8 forbids cancelling active production deploys. Whether this stack is production is UNVERIFIED.
  2. The group includes the ref, so a deploy from a feature branch and one from `main` run concurrently against the same stack. That is a conflicting-deployment risk.
- MEASURED: 1 `Deploy to AWS` run in the last 100 clinic runs, so the exposure is rare but the blast radius is high.

### F2. Marketplace `cutover-brand-test.yml` is not serialised with the TEST deploy workflows (P1)
- CODE-READ: `cutover-brand-test.yml:39-41` uses group `brand-cutover-test`. Its input text says "The API is taken offline for the duration". `deploy-kx-test.yml:21-23` and `deploy-kx-test-services.yml:35-37` use group `deploy-kx-test-platform`.
- Different groups, so a cutover and a deploy to the same TEST API can run at the same time.
- Related: `kiorly-provider-services/deploy-kx-test.yml:21` also uses group `deploy-kx-test-platform`, but concurrency groups are repo-scoped. The two repos therefore do not queue against each other. CODE-READ `kiorly-workspace/kx-test-release.yml:40-43` admits this: "best-effort within one caller repo; cross-repo races are blocked by the S3 lock in the script". The S3 lock is the real guard, and I did not verify it (UNVERIFIED).

### F3. `kiorly-workspace` `architecture.yml` cancels main and nightly runs (P1)
- CODE-READ `architecture.yml:17-19`: `group: architecture-${{ github.ref }}`, `cancel-in-progress: true`, unconditional. Triggers are push main, pull_request, workflow_dispatch and the nightly schedule `17 2 * * *`.
- MEASURED: 4 of 44 push runs on main were cancelled (`architecture:cancelled=4`, `architecture:success=40`). The nightly run, a dispatch and any push on `refs/heads/main` share one group, so each can cancel the others.
- A main commit with no completed architecture verdict violates "cancelled never counts as passed" in practice. The check is not an aggregate member, but it is evidence.
- Same pattern in `e2e.yml:25-27` (group `e2e-${{ github.ref }}`, cancel true). A manual dispatch cancels the nightly e2e, which produces the tested-commit evidence lines (CODE-READ lines 55-60). The e2e runs on its own runner and postgres container, so there is no shared-infra damage, but the evidence is lost. P2.

### F4. Main-branch pending-run replacement means some main commits never get a verdict (P2, accepted behaviour with a gap)
- `ci` on main uses `cancel-in-progress: false` in 10 repos (CODE-READ). With `false`, GitHub keeps one running and one pending run per group and cancels an older pending run when a newer one arrives. That pending run's conclusion is `cancelled`.
- MEASURED cancelled runs on `main` push: account 3 of 13 push runs, lab 1, provider-services 1, backend-components 1 (workspace 4, see F3). Marketplace, clinic, pharmacy, dental, radiology: 0.
- This is not a false green. All six `deploy-kx-test.yml` workflows (account, dental, lab, marketplace, pharmacy, radiology) require `workflow_run.conclusion == 'success'`, `head_branch == 'main'`, and `event` of push or dispatch (CODE-READ, e.g. marketplace `deploy-kx-test.yml:39-43`). A cancelled run therefore never deploys.
- The gap: an intermediate commit has no verdict. If a release candidate must be verified per SHA, the tip-only model is not enough. The marketplace `release.yml` (tag input) has no CI-result check in my grep of `ci|check|conclusion|workflow` (UNVERIFIED, the file was not fully read). Ask the owner whether tag deploys check that the tagged SHA has a green main run.

### F5. Aggregates are correct for cancellation; one real false-green path exists in clinic (P1)
Aggregates that are safe (CODE-READ):
- Marketplace `ci-required` (`ci.yml:663-690`, `.github/ci/aggregate.sh`): `if: always()`, every job result must be `success`; a selectable job must be `success` when selected and exactly `skipped` when not. `cancelled`, `failure` and `missing` all fail. A cancelled `changes` job leaves its outputs empty, which makes the "not selected" branch expect `skipped`. The job reports `cancelled`, so it still fails.
- Workspace composite `aggregate` (used by pharmacy, backend-components and others): `success` passes; `skipped` passes only with `docs-only=true`; anything else fails, so `cancelled` fails. Pharmacy limits docs-only to `pull_request`.
- ui-components `scripts/ci-required.mjs`: requires `success` for every need, and empty needs fail.
- Marketplace `two-service` (`ci.yml:430-447`): `if: always()`, needs `two-service-shard`, requires `success`. A cancelled, failed or skipped shard fails it. It is deliberately not in `ci-required` "until green twice on main" (CODE-READ comment, line 258 and 429), so it is not a required check today.
- When a run is cancelled by concurrency, the run and its `ci-required` check end `cancelled`, which never satisfies a required check. Whether an `if: always()` job still starts after a concurrency cancel is UNVERIFIED, but either outcome is safe.

Gaps:
- **Clinic has no aggregate.** CODE-READ `kiorly-clinic/ci-test.yml:37-40`: job `ci_test` (reusable-workflow caller) `needs: changes` with no `if: always()`. If `changes` fails or is cancelled, `ci_test` is skipped, and a skipped job's check counts as passing for a required "CI test / CI test". That is the "skipped because broken = pass" case the AGENTS.md CI-speed rule forbids. Today there is no branch protection (founder decision 20 Dec, deferred), so the practical risk is a green-looking skipped check on a PR. `launch-gates`, `pr-synth-build` and `infra-plan` are single path-filtered workflows with no aggregate. Their path-filter skips, meaning no run, are the legitimate "not affected" case.
- Backend-components `ci-required` passes `docs-only: needs.changes.outputs.code != 'true'` with no `pull_request` guard (CODE-READ `ci.yml:100-111`), unlike pharmacy. On a docs-only push to main the heavy jobs may be skipped and still pass. The CI-speed rule says main always runs the full suite. P3.

### F6. `workflow_run` deploy workflows fire on every PR CI completion (P2, noise, no minutes)
- CODE-READ: six repos have `on: workflow_run: workflows: [ci|CI], types: [completed]` with no `branches:` filter. The `if:` guard skips non-main runs.
- MEASURED (marketplace, last 100 runs): 49 are `workflow_run`, 48 `skipped` and 1 `failure`. Lab: 53 of 100. Pharmacy: 49 of 100. Dental, radiology and account: 25, 25 and 46 of 100. Skipped jobs cost no runner minutes, but they hide real runs in `gh run list`, bury failures, and use API and list budget for every agent.

### F7. Cancellation volume (MEASURED, last 100 runs per repo)
| Repo | ci-like PR+push runs | Cancelled (all workflows) | Notes |
|---|---|---|---|
| marketplace | 46 over 5 branches | 15 (32% of ci runs), all `pull_request`, 0 on main | Superseding works. Only 1 of 100 runs was a main push. |
| ui-components | 30 | 9 (30%), all PR | `visual.yml` has no concurrency (see F8). |
| clinic | 46 `CI test` | 10 (CI test 7, Launch gates 1, PR synth 2), all PR | PR-only repo: no main push CI exists. |
| account | 45 | 7 (ci 5, deploy 2) | 3 on main, 2 are cancelled `Deploy to kx-test` runs. Cause UNVERIFIED (pending replacement, since `cancel-in-progress` is false). |
| provider-services | 94 ci | 10 | 89 of 100 runs are failures, 37 of 38 main pushes (cause UNVERIFIED, see AH-B7). |
| backend-components | 100 | 4 | |
| lab, pharmacy | 41, 48 | 2, 1 | |
| dental, radiology | 24, 25 | 0 | No cancellations in the sample window (about 1 day). |
| workspace | 88 architecture | 4, all on main | See F3. |
- Duplicate push + pull_request runs on the same head SHA: **0** in all 11 repos (MEASURED). Every repo restricts `push` to `main` or `branches: [main]`, so a feature branch with an open PR fires only `pull_request`. No change is needed.

### F8. Workflows with no `concurrency:` block (P2)
- CODE-READ, no `concurrency:` at all: marketplace `cross-browser.yml` (pull_request, paths); ui-components `visual.yml` (pull_request, paths; 11 runs in the sample, no cancellations possible), `release.yml` (tag push), `release-dry-run.yml`, `visual-update-baselines.yml` (this one commits baselines, so it should be serialised); contracts `publish.yml` (npm publish by dispatch, should be serialised, never cancelled); drift workflows (dispatch only); provider `gitleaks.yml`; workspace `public-sites-uptime.yml` (every 15 minutes, can overlap if slow).
- Only `visual.yml`, `cross-browser.yml`, `contracts/publish.yml`, `ui-components/release.yml` and `visual-update-baselines.yml` matter.

### F9. `infra-plan.yml` (marketplace, clinic, pharmacy, lab, account) cancels `tofu plan` (P3)
- CODE-READ: group `infra-plan-${{ github.ref }}`, cancel true; the plan runs with `-lock-timeout=5m` (clinic `infra-plan.yml:93`), so it takes the state lock. Runner cancel sends SIGINT first, and OpenTofu normally releases the lock on interrupt, but a forced kill can leave a stale lock (UNVERIFIED). The plan role is read-only. Cancelling a PR plan is otherwise safe and wanted.

### F10. Custom scheduler-like logic (marketplace only)
- `drain-superseded-ci.yml` (CODE-READ) polls open PRs on every main push and cancels `ci` runs of closed PRs via the API. It exists because "agent hosts cannot `gh run cancel` (403)". It covers only the marketplace and uses `actions: write`.
- A native alternative exists: let the `closed` PR event enter the same concurrency group (proposal below). Section 7 says to use platform-native features first.

### F11. What already conforms (CODE-READ)
- All deploy, release, cutover and security-scan workflows use `cancel-in-progress: false` (account, lab, pharmacy, dental, radiology, marketplace, provider-services, clinic `deploy.yml`, `deploy-aws-demo.yml`, `release.yml`) except F1.
- PR runs cancel and main runs do not, through `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` in ci workflows of account, backend-components, contracts, dental, lab, pharmacy, provider-services, radiology, ui-components and marketplace. Marketplace additionally keys by PR number.
- Deploy workflows are single-slot per product (`deploy-kx-test-<product>`), and the `workflow_run` guard requires green CI on `main`.

## Risks
1. F1 is the only finding that touches real infrastructure state. A cancelled `cdk deploy` can leave a CloudFormation stack in `UPDATE_ROLLBACK_*`. A concurrent branch deploy can also race the same stack.
2. F2 can take the TEST API offline in the middle of a deploy, and can corrupt the TEST evidence for the two-service and cutover work.
3. F3 and F5 can produce "green-looking" or missing verdicts for commits that agents then treat as verified (evidence-label risk).
4. At 20 agents, per-PR cancellation is working (30 to 32% of marketplace and ui-components runs were superseded). Capacity risk comes from main-queue depth (one running plus one pending, no starvation controls) and from the `pull_request` events of 20 agents on one repo. That is not covered by a single repo-level concurrency group, and I did not measure runner saturation.
5. Do not add a repo-wide `cancel-in-progress: true` default. It would cancel main CI that deploy-kx-test hangs off (explained in the dental, radiology and marketplace comments).

## Recommended next actions (proposed owner, priority)

| # | Workflow | Problem | Exact proposed change | Safety exclusions (never cancelled or changed) | Owner | Pri |
|---|---|---|---|---|---|---|
| 1 | `kiorly-clinic/.github/workflows/deploy-aws.yml` | Deploy cancelled in flight, per-ref groups | `concurrency:`<br>`  group: deploy-aws-stack`<br>`  cancel-in-progress: false` | Never cancel an active deploy. Put `deploy-aws-demo.yml` in the same group only if it touches the same stack (check first, UNVERIFIED). | Clinic infra owner (claim the workflow path first) | P0 |
| 2 | `kiorly-marketplace/.github/workflows/cutover-brand-test.yml` | Not serialised with `deploy-kx-test*.yml` | Change group to `deploy-kx-test-platform`, keep `cancel-in-progress: false` | Never cancel the cutover. Founder pre-approval of cutover and the "type CUTOVER-TEST" input stay. | Marketplace separation owner | P1 |
| 3 | `kiorly-workspace/.github/workflows/architecture.yml` | Cancels main and nightly runs | `concurrency:`<br>`  group: architecture-${{ github.event.pull_request.number \|\| github.ref }}-${{ github.event_name }}`<br>`  cancel-in-progress: ${{ github.event_name == 'pull_request' }}` | Main, schedule and dispatch runs never cancelled. Required-check names unchanged. | CI owner | P1 |
| 4 | `kiorly-workspace/.github/workflows/e2e.yml` | Dispatch cancels the nightly (evidence loss) | `cancel-in-progress: false` and `group: e2e-${{ github.ref }}-${{ github.event_name }}` | Evidence-producing runs not cancelled. | QA owner | P2 |
| 5 | `kiorly-clinic/.github/workflows/ci-test.yml` | Skipped-on-broken `ci_test` counts as pass; no aggregate | Add job `ci-required` with `if: always()`, `needs: [changes, ci_test]`, using `mshall/kiorly-workspace/.github/actions/aggregate@<pinned SHA>` with `needs: ${{ toJSON(needs) }}` and `docs-only: ${{ github.event_name == 'pull_request' && needs.changes.outputs.code == 'false' }}`. Keep the existing job names. | `cancelled`, `failure` and `skipped` (unless docs-only) fail. Do not weaken the existing gate; pin by SHA like the other repos. | Clinic CI owner | P1 |
| 6 | `deploy-kx-test.yml` in marketplace, account, lab, pharmacy, dental, radiology | Skipped `workflow_run` noise on every PR (48 of 100 marketplace runs) | Under `workflow_run:` add `branches: [main]`; keep the existing `if:` guard (belt and braces) | Dispatch path unchanged. Deploy group and `cancel-in-progress: false` unchanged. | Each product owner (one small PR per repo) | P2 |
| 7 | `ci.yml` in marketplace, pharmacy, lab, account, provider, backend, dental, radiology, ui-components | Closed PR leaves its last run going; marketplace uses custom drain script | Add `closed` to `pull_request.types` (`[opened, synchronize, reopened, closed]`) and put `if: github.event.action != 'closed'` on the first job (`gate`/`changes`); keep the group and `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`. The closed event enters the group and cancels the running PR run, then its jobs skip. Then retire `drain-superseded-ci.yml` after one measured week. | Aggregates must still need only the real jobs. A closed-event run is skipped and is not a candidate. Main push runs are untouched. | CI owner (prove on marketplace first) | P2 |
| 8 | `kiorly-contracts/publish.yml`, `kiorly-ui-components/release.yml`, `visual-update-baselines.yml` | No concurrency | `concurrency: { group: <workflow>-${{ github.ref }}, cancel-in-progress: false }` | Never cancel publish/release. | Library owners | P2 |
| 9 | `kiorly-ui-components/visual.yml`, `kiorly-marketplace/cross-browser.yml` | PR-only, no supersede | `concurrency: { group: <name>-${{ github.event.pull_request.number \|\| github.ref }}, cancel-in-progress: true }` | PR-only workflows, no deploy or release effect. | UI and marketplace owners | P3 |
| 10 | `kiorly-backend-components/ci.yml` | `docs-only` not limited to PR | `docs-only: ${{ github.event_name == 'pull_request' && needs.changes.outputs.code != 'true' }}` | Main runs the full suite, as the CI-speed rule requires. | Backend owner | P3 |
| 11 | `infra-plan.yml` (5 repos) | `tofu plan` cancelled while holding the lock | Keep cancel true. Verify (do not assume) that a cancelled plan releases the lock, e.g. by an observed cancelled run, before changing. | Never apply from this workflow. | Infra owner | P3 |

Also (docs, no YAML): document "main tip is the only verified commit" in the CI standard and decide whether release tags must check a green main run for the tagged SHA.

## Open questions
1. Is `deploy-aws.yml` the production pipeline, and does `deploy-aws-demo.yml` deploy to the same stack? (Decides F1 group scope.)
2. Do the S3 lock and `deploy.sh` actually block a parallel marketplace plus provider deploy to the same kx-test host? (Only the comment says so.)
3. Do release tags (`release.yml` in each repo) verify a green main CI run for the tagged SHA?
4. Do the 2 cancelled `Deploy to kx-test` runs in account come from pending replacement or from manual cancel? (Run detail needed, one `gh run view`.)
5. Does the `if: always()` aggregate start after a concurrency-cancelled run, or is it skipped? Either way the result is non-green, so low priority.
6. Why are 37 of 38 provider-services main pushes failing? (Owned by AH-B7. Noted only because failed main runs hold the single queue slot.)
