# Deploy and CI duplicate-run design (28 Dec 2026)

Class A, risk 1, design only: no workflow edit pushed anywhere, no dispatch, no rerun, no deploy.
Input finding: `_docs/platform/D7_CI_QUEUE_MEASUREMENT_2026-12-28.md` section 5.
Labels: CODE_READ (workflow file read through `gh api` on 28 Dec 2026), MEASURED (`gh` JSON, same day), INFERRED, UNVERIFIED.
Budget: 15 of 15 `gh` calls, no 403 or 429. `[creative-tools]` not applicable: CI design, no UI work.
Founder rules respected: GitHub Free, zero spend, no gate weakening, required check names and `ci-required` semantics unchanged (skipped because unaffected is pass, skipped because broken is fail), no cancel of a deploy-relevant main run beyond the existing drain logic, same-PR-only cancellation of superseded runs. Clinic `Deploy to AWS` (manual dispatch) and its launch guard are untouched.

## 1. Root causes (summary)

| # | Finding in D7 | Result of this read | Label |
|---|---|---|---|
| 1 | Marketplace `Deploy to kx-test` ran twice for 2 shas, about 27 min wasted | **Not reproduced as a duplicate deploy.** The D7 grouping key was `headSha`. For a `workflow_run` run, `headSha` is the main tip at trigger time, not the built commit (the workflow comment says so, `run-name` carries the real one). One `headSha` (`43173168`) covers three runs that built three different commits. Each built commit deployed once. The 27 minutes are three real deploys of three different main merges, serialised | MEASURED |
| 1b | (new) a real duplicate trigger source exists | A CI run that fails on attempt 1 and passes on attempt 2 fires `workflow_run completed` twice. The failed one starts a Deploy run that is skipped by the `conclusion == 'success'` gate (cost: at most 1 s, no build). Seen at `bc2f8d0` (skipped 52226757759, success 52227900495, 970 s) and `7d37e0f` on 27 Dec (skipped 52183062570, success 52186994205, 638 s). Q-458 verified both attempt-1 failures and adds that a skipped run can also follow a cancelled CI run (52220296740 after CI 52219115757 was cancelled; detail in `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`) | MEASURED |
| 1c | (new) real gap: stale deploy | The deploy builds `workflow_run.head_sha`. A late CI re-run of an OLDER main commit that finishes after a newer commit deployed would build and deploy the older commit over the newer. No guard exists. Not observed in the sample | CODE_READ + INFERRED |
| 2 | Pharmacy `Deploy to kx-test` built and deployed for a test-only merge (Q-207 FAILED) | Confirmed by code: `on.workflow_run` has `workflows: ["CI"]`, no `branches:` filter, no changed-paths step; job `if` only checks conclusion, branch main, event push or dispatch. The pharmacy `ci.yml` already has a `changes` job (docs-regex `(^\|/)[^/]+\.md$` only), so test-only PRs run CI, then the deploy always runs. Existing row: Q-417 (cursor, CLAIMED) | CODE_READ |
| 2b | (new) pharmacy deploy starts on every PR CI completion | Marketplace has `branches: [main]` on the `workflow_run` trigger (comment: every PR run started and skipped the workflow). Pharmacy lacks it, so each PR CI completion starts a Deploy run that skips. Noise, not cost | CODE_READ |
| 3 | Clinic 5 extra `CI test` runs on 4 shas | All 4 shas have 2 or 3 runs, every run `run_attempt` 1, event `pull_request`, no cancelled run. In all 4 pairs the earlier run **failed** and a later run on the same head sha (15 to 25 min later) passed (`b6f24f52`, `0249c72f`, `bf0f1127`; `c19e46b0` failed twice then passed). This is a fresh `pull_request` event on an unchanged head, not queue duplication. `ci-test.yml` triggers on `opened, synchronize, reopened`, and its concurrency group is per PR number with `cancel-in-progress` true for PRs; concurrency cannot dedupe a run that already finished. **Trigger CONFIRMED by Q-458: `reopened`.** The PRs are 906 (`b6f24f52`), 907 (`bf0f1127`), 908 (`c19e46b0`) and 911 (`0249c72f`); a `closed` event 4 to 21 s before each `reopened` started nothing, and each of the 5 `reopened` events (actor `mshall`) started a new `CI test` run 1 to 3 s later plus a new `pr-scope-guard` run. Run `triggering_actor` is `mshall` on all 18 runs. Correction: 5 follow-up `CI test` runs on 4 PRs, not 8; evidence table in `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md` | MEASURED + CODE_READ; trigger CONFIRMED |

Evidence ids. Marketplace deploy: 52222594721 (built `43173168`, 848 s), 52220589243 (built `87c9599f`, 776 s), 52220296740 (built `1e507572`, skipped), 52227900495 (built `bc2f8d0a`, 970 s), 52226757759 (skipped), CI 52223942794 (attempt 2 of `bc2f8d0a`). Clinic `CI test`: 52265618805 then 52269590532; 52267056805 then 52270834855; 52266976954, 52269615715, 52273934828; 52265693379 then 52276399504.

Correction to D7: the "2 redundant deploys, about 1,626 s" line is a grouping artefact (UNVERIFIED as waste). Real avoidable work is smaller: the cost of serialised deploys of superseded main commits, which GitHub already collapses (a new pending run replaces an older pending run in the same concurrency group, `cancel-in-progress: false`, CODE_READ of the workflow plus documented Actions behaviour, not observed here).

## 2. Proposal 1: serialise (already present) plus a stale and duplicate gate

### 2.1 Current state (CODE_READ)

| Workflow | Concurrency block today |
|---|---|
| Marketplace `deploy-kx-test.yml` | `group: deploy-kx-test-platform`, `cancel-in-progress: false` (same group as `deploy-kx-test-services.yml`) |
| Pharmacy `deploy-kx-test.yml` | `group: deploy-kx-test-pharmacy`, `cancel-in-progress: false` |

So a `concurrency` group keyed on the target exists in both and needs no change. What is missing is the state check.

### 2.2 Change (file: Marketplace `.github/workflows/deploy-kx-test.yml`, then the same in pharmacy)

State source: the last **successful** run of this same workflow. Its `run-name` carries the built sha (`Deploy to kx-test @ <40-char sha> (...)`). No cloud credential is needed; `actions: read` on the job. Because the gate job lives in the same workflow it runs inside the same concurrency group, so it reads the state after the previous deploy finished.

```yaml
jobs:
  gate:
    # same event condition as build-push; reads state only
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' &&
       github.event.workflow_run.head_branch == 'main' &&
       (github.event.workflow_run.event == 'push' || github.event.workflow_run.event == 'workflow_dispatch'))
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions: { contents: read, actions: read }
    outputs:
      proceed: ${{ steps.g.outputs.proceed }}
    steps:
      - uses: actions/checkout@<pinned, same as build-push>
        with: { fetch-depth: 0 }
      - id: g
        env:
          GH_TOKEN: ${{ github.token }}
          EVENT_NAME: ${{ github.event_name }}
          REF_SHA: ${{ github.event.workflow_run.head_sha || inputs.ref || github.sha }}
          REPO: ${{ github.repository }}
        run: node scripts/ci/deploy-gate.mjs   # prints proceed=true|false and a ::notice:: reason to GITHUB_OUTPUT

  build-push:
    needs: gate
    if: needs.gate.outputs.proceed == 'true'   # skipped, never failed, when stale or already deployed
    # ... existing steps unchanged
  release:
    needs: build-push        # unchanged; skipped automatically when build-push is skipped
```

Decision table (pure function in `scripts/ci/deploy-gate.mjs`, exported for tests):

| Input | proceed | Reason printed |
|---|---|---|
| `workflow_dispatch` | true | manual force always allowed (rollback, redeploy) |
| no previous successful run found, or sha not parsable | true | fail safe, deploy |
| `ref == deployed` | false | already deployed |
| `ref` is a proper ancestor of `deployed` (`git merge-base --is-ancestor ref deployed`) | false | newer commit already deployed (stale re-run) |
| otherwise | true | |

Gate step sketch:

```js
// deployed = newest successful run of this workflow: gh api repos/$REPO/actions/workflows/deploy-kx-test.yml/runs?status=success&per_page=5
// sha = /@ ([0-9a-f]{40}) /.exec(run.display_title)[1]
export function decide({ event, ref, deployed, refIsAncestorOfDeployed }) {
  if (event === 'workflow_dispatch') return { proceed: true, reason: 'manual dispatch' };
  if (!deployed) return { proceed: true, reason: 'no deployed sha known' };
  if (ref === deployed) return { proceed: false, reason: 'already deployed' };
  if (refIsAncestorOfDeployed) return { proceed: false, reason: 'newer commit already deployed' };
  return { proceed: true, reason: 'new commit' };
}
```

Risk (Marketplace and pharmacy, risk 3 because it edits a deploy workflow):
- A false skip leaves TEST on an older build. Mitigation: only skip on exact equality or proven ancestry; every doubt (API error, missing title, shallow clone) proceeds. A manual dispatch bypasses the gate.
- The state is "last successful deploy run", not the host. A host rolled back by hand outside the workflow is not seen. Accepted for TEST (UNVERIFIED impact, no LIVE use: Marketplace and pharmacy kx-test are TEST targets; the launch guard step stays and is not touched).
- A skipped job in `build-push` makes `release` skip; the run ends `success` with jobs skipped, the same appearance as today's skipped runs.

How required checks stay valid: `Deploy to kx-test` is a `workflow_run` workflow, not a PR check; the required PR checks are in `ci.yml` / `CI test` and are not edited (CODE_READ: neither file is in the change set). The `ci-required` aggregate is unchanged. If any branch rule lists a deploy job as required (UNVERIFIED, not read), the owner must check before merge; skipped-because-already-deployed would then need the "skipped = pass" mapping.

Test plan (fixtures, no real deploy): `scripts/ci/deploy-gate.test.mjs` with `node --test`, feeding `decide()` the table above (7 cases incl. dispatch, empty state, equal sha, ancestor, descendant, unrelated), and one fixture git repo created in a temp dir (3 commits) to prove `refIsAncestorOfDeployed`. A workflow-lint step (`actionlint`, already available locally via the repo's workflow drift tests where present) and a fixture YAML check that `build-push.needs` contains `gate`. Real proof after merge: the next main merge deploys (gate true) and a manual `gh run rerun` of an older green CI shows a skipped deploy (owner action, evidence by run id).

Owner: new row Q-456 (kimi).

## 3. Proposal 2: pharmacy changed-paths gate (Q-417)

Reuse Q-417 (cursor, CLAIMED 2026-12-28T1151Z); no new row for the gate itself. Design input for that row:

- Constraint (already in Q-417): `paths:` is ignored on `workflow_run`, so the decision is computed inside the `gate` job from the proposal 1 above.
- Changed set = `git diff --name-only <deployed>..<ref>` where `deployed` is the state source of proposal 1 (covers multi-commit pushes better than `ref^`). Unknown `deployed` means deploy.
- Skip only when **every** changed file matches a non-runtime allowlist; any unmatched file deploys. Proposed allowlist (the owner validates it against the pharmacy tree, UNVERIFIED): markdown anywhere, `_docs/`, files named `*.test.*`, `*.spec.*`, folders `__tests__/` and `tests/`, `e2e/`. Anything under `.github/`, `scripts/`, `Dockerfile`, `package*.json`, `apps/*/src/` non-test, `prisma/` deploys.

```js
export const NON_RUNTIME = [
  /(^|\/)[^/]+\.md$/, /^_docs\//,
  /\.(test|spec)\.[cm]?[jt]sx?$/, /(^|\/)__tests__\//, /^tests?\//, /(^|\/)e2e\//,
];
export function deployNeeded(files) { return files.length === 0 ? true : files.some(f => !NON_RUNTIME.some(r => r.test(f))); }
```

Extra decision row for the gate: `deployNeeded(files) === false` gives `proceed=false`, reason `non-runtime change only (n files)`.
- Also add `branches: [main]` under `on.workflow_run` (finding 2b), identical to Marketplace. Risk 2: a CI run on another branch used to start a skipped Deploy run only.
- Required checks: untouched; the skip applies to deploy jobs only (as Q-417 demands). The existing `changes` job in pharmacy `ci.yml` is read only and reused as a pattern, not edited.
- Test plan: `deployNeeded()` fixtures (docs only, test only, test plus `apps/api/src/x.ts`, empty list, `Dockerfile`, `.github/workflows/ci.yml`), no real deploy; replay of PR 124 file list (`w256-outbox-order.e2e.test.ts` only) must give false.

Owner: Q-417 (cursor) for the allowlist and gate; new row Q-457 (cursor) for the `branches: [main]` filter plus consuming the shared `deploy-gate` from proposal 1 (depends on Q-456, shared components rule: the script goes once to `mshall/kiorly-workspace` and is consumed by pinned SHA; Q-456 decides copy versus reusable action).

## 4. Proposal 3: Clinic duplicate `CI test` runs

Facts: section 1 row 3. Concurrency (`ci-test-pr-<n>`, cancel on supersede) is correct and must stay: it cancels in-flight runs of the same PR when a new head arrives, which is the same-PR-only rule. It cannot merge two runs that are not concurrent.

| Option | Change | Saves | Risk | Verdict |
|---|---|---|---|---|
| A (recommended) | No workflow edit. Retry a red run with `gh run rerun <run-id> --failed` (same run, attempt 2, only failed jobs and their dependants run) instead of close and reopen or an empty push. Write it in the agent runbook and mailbox | the green jobs of every retry (the Clinic run is 10 jobs, about 36 runner-minutes, D7 section 4) | none for CI semantics | do |
| B | In `ci-test.yml` drop `reopened` from `on.pull_request.types` | runs after a reopen | a reopened PR whose base moved loses its fresh merge-ref test; required check would be a stale result | do not do |
| C | Guard job: on `reopened` only, skip heavy jobs when a successful `CI test` run for the same head sha and the same base sha exists | green-on-green reopens | needs the base sha of the earlier run, which the run objects do not carry (UNVERIFIED), so equality cannot be proven; a wrong skip lets a stale green stand | do not do until a base-sha source is proven |

How required checks stay valid: A edits nothing. If C is ever built, the heavy jobs would be `skipped because unaffected` and `ci-required` already treats that as pass (CODE_READ of the comment block in `ci-test.yml`); the check names `CI test / CI test` and `ci-required` must still run and report.

First step before any code (owner action) **done by Q-458**: the trigger is CONFIRMED as `reopened`. The PRs of the four affected branches are 906, 907, 908 and 911; `gh api repos/mshall/kiorly-clinic/issues/<pr>/events` shows `closed` then `reopened` before every follow-up run, and `triggering_actor` reads `mshall` on every run (runs 52269590532 and 52273934828 included). Measured: 5 follow-up `CI test` runs on 4 PRs (and 5 matching `pr-scope-guard` runs), not 8 second runs. Evidence: `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`. The retry guidance is published at `_docs/runbooks/CI_RETRY_GUIDANCE_2026-12-28.md` and pointed to from `_docs/agent-onboarding/08-CI-CD-AND-RELEASES.md`. Test plan with fixtures: none needed for A; for any later workflow edit use the existing `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` pattern.

Owner: new row Q-458 (deepseek): D7 section 5 corrected with run ids, Clinic trigger measured, retry guidance written. No Clinic workflow edit, no rerun and no dispatch by the author.

## 5. Queue rows (also added to `_docs/agent-queue/WORK_QUEUE.md`)

| Row | Owner | Held | Content |
|---|---|---|---|
| Q-417 (existing) | cursor | no | pharmacy changed-paths gate; this doc section 3 is design input; no new row |
| Q-456 | kimi | no | Marketplace stale and duplicate deploy gate (section 2), then pharmacy |
| Q-457 | cursor | no | pharmacy `branches: [main]` on `workflow_run` plus consume the gate (dep Q-456, Q-417) |
| Q-458 | deepseek | no | D7 correction, Clinic retry-trigger measurement and `rerun --failed` guidance (section 4 option A) |

Q-208 to Q-211 are not about this (webhook flags, Migration Hub stream, PR verification, gate drills), so none was reused.

## 6. Limits

- Only 4 duplicate pairs and 2 skipped pairs were read; deploy state-source behaviour on API failure is a design statement, not tested.
- GitHub's replacement of an older pending run in a concurrency group is documented platform behaviour, not observed in these runs.
- The pharmacy allowlist is a proposal, not validated against the pharmacy tree.
- No branch-protection or ruleset read: whether any deploy job is a required check is UNVERIFIED.
