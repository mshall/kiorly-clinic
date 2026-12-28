# AH-C2 criterion 14, gap G3: negative-control workflow design (queue row Q-093)

Status: DRAFT design plus Clinic draft PR. Evidence labels: workflow and scripts BUILT, reader and control step FIXTURE_TESTED, any live run UNVERIFIED. **No workflow_dispatch has been issued; criterion 14 stays NOT MET.** Nothing here weakens or edits an existing workflow, required check, allowlist or branch protection.

Inputs: Q-092 declared controls in `_docs/separation/ah-c2-c14-declared.json` (`negativeControls`, Clinic PR 871, merged); the tool contract in `scripts/separation/ci-gate-inventory.mjs` (negative control = a `workflow_dispatch` run of the declared workflow AT THE CANDIDATE MAIN HEAD that FAILS in the declared job); the plan `_docs/separation/AH_C2_CRITERION_14_EVIDENCE_PLAN_2026-12-28.md` section 3 row G3.

## 1. What a control must prove

Criterion 14 is "CI passes without unjustified bypasses". A green `ci-required` only means something if the gate is able to go red at the same head. The control therefore runs, at the candidate head, the real gate code against a seeded violation and must end red in the declared job. A green control run is the alarm.

Names (fixed by the declared file, identical in all four repos):

| field | value |
|---|---|
| workflow | `c14-negative-control.yml` |
| event | `workflow_dispatch` (the only trigger) |
| job (= check-run name) | `c14-negative-control` |
| dispatch | `gh workflow run c14-negative-control.yml --repo <repo> --ref main` (authorised humans only, not agents) |

## 2. Clinic implementation (this PR)

- `.github/workflows/c14-negative-control.yml`: `on: workflow_dispatch` only, top-level `permissions: contents: read`, no secrets, actions pinned by SHA (same pins as `ci-test.yml`), sparse checkout of `.github/workflows`, `scripts/ci`, `scripts/separation`, one job `c14-negative-control`, one step running `node scripts/separation/c14-negative-control.mjs`. The criterion 14 scanner reads the file with zero exclusions, so the declared exclusion list does not change.
- `scripts/separation/c14-negative-control.mjs` (the step), exit polarity inverted:
  1. precondition: `GITHUB_SHA` is 40 hex and equals `git rev-parse HEAD` of the checked-out tree;
  2. `ci-required` aggregate: the real CLI `scripts/ci/ci-required-aggregate.mjs`, spawned with `NEEDS` built from the `needs:` list of the `ci-required` job in `ci-test.yml` at that head. Clean baseline (all `success`) must exit 0; the seeded copy (first mandatory job `failure`) must exit nonzero;
  3. bypass scanner: `scanWorkflowExclusions` must read `ci-test.yml` as checked out, and a copy with one seeded `continue-on-error: true` job appended must report exactly `ci-test.yml#c14-seeded-bypass:continue-on-error`.
  Exit 1 (RED, expected) only when all three hold. Every other path, including a thrown error, exits 0 with an `::error::` line: the run is then green, and the inventory counts it under `negative_controls_not_red`. Fail-closed for the metric.
- `scripts/separation/ci-negative-control-reader.mjs` (new helper, not in `ci-gate-inventory.mjs`, which Q-094 / Clinic PR 873 is changing): finds the control from the exact sha with read-only `gh api` GETs: `commits/<sha>/check-runs?check_name=c14-negative-control&filter=all`, then `actions/runs?check_suite_id=<id>`. Red only when the check run is at the candidate sha, by the declared check app (15368), linked to a run of `c14-negative-control.yml` with event `workflow_dispatch` at the same sha, and the LATEST such run concluded `failure` with the declared job failed. Output is the exact `observed.negativeControlRuns[]` record that `computeMetrics()` consumes.
- `scripts/separation/ci-gate-inventory-negative-control.test.mjs` (runs in the existing `node --test "scripts/separation/*.test.mjs"` step of `ci-test-reusable.yml`): fake `gh` fixture red at the exact sha; rejects success, another sha (both "nothing at the head" and a mislabelled head_sha), another job name, missing run, another workflow, event or app, a cancelled run, a later green rerun; static checks on the workflow (only `workflow_dispatch`, only `contents: read`, no job-level permissions, no secrets, SHA pins, scanner finds no exclusion); the control step red at the test head and not red when the head is wrong, the scanner misses, or the aggregate cannot go red / is red on the baseline.

Wired by Q-121 (Clinic PR 880): `--collect` without `--controls` reads every declared control through `readNegativeControl()` at the repo's candidate head, so no `controls.json` run id is needed. A present `--controls` file is the explicit source (`collectControlRuns()`); a non-array there is incomplete data (exit 3). A missing run counts not red; a reader failure is incomplete data (exit 3, no evidence).

## 3. Per-repo plan (no PRs in these repos now)

Same file name, trigger, permissions, job name and polarity in each repo; the seeded gate is that repo's own `ci-required` aggregate at its candidate head. The criterion 14 scanner lives only in Clinic, so the scanner leg is Clinic-only; it measures all four repos' workflow files from Clinic.

| repo | `ci-required` aggregate today (CODE-READ at local `origin/main`) | control step design | prerequisite |
|---|---|---|---|
| Marketplace | `.github/ci/aggregate.sh` (bash + jq, `NEEDS` / `ALWAYS` / `SELECTABLE`), self-test `.github/ci/test-aggregate.sh` | run `aggregate.sh` with a clean baseline (all `ALWAYS` jobs `success`, must exit 0), then the same with one `ALWAYS` job `failure` (must exit nonzero); job exits 1 only when both hold | job list read from the `ci-required` job in `ci.yml` at head, never hard-coded |
| provider-services | composite action `mshall/kiorly-workspace/.github/actions/aggregate@88d1e5c7…` with `needs: ${{ toJSON(needs) }}` | calling the action twice would need `continue-on-error` on the seeded call (a bypass the scanner counts), so the step runs the action's script from a read-only sparse checkout of the workspace repo at the same pinned sha, with baseline and seeded `NEEDS` | confirm the action's entry script and inputs at the pinned sha; no new permission beyond `contents: read` (public read of the workspace action) |
| backend-components | same composite action, same pin | as provider-services | as provider-services |

Each repo PR adds the workflow, its step script and a fixture test in that repo's existing test glob; the declared file in Clinic does not change (names already declared).

## 4. Running it (out of scope here, needs authorisation)

Dispatch is a write (it creates a run) and is not authorised by the 20261228T0800Z ruling. When authorised: dispatch each repo's control at the candidate main head, then let the reader find the run from the sha. Expected honest first result even after all four exist: criterion 14 still NOT MET until all four controls are red at the same candidate heads and the other three metrics are 0.

## 5. Risks and bounds

- A red control proves the gate can go red on the seeded violation, not that every real violation is caught (the scanner's stated limits stay).
- If a later edit moves `jobs:` off the last top-level key of `ci-test.yml`, or changes the `needs:` list to a multi-line form, the step exits 0 (not red) rather than guessing; fix the step, never the metric.
- The reader trusts the GitHub Actions app id from the declared file (15368); a check run with the same name from another app is rejected.
