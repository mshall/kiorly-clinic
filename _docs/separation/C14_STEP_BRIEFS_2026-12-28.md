# C14 step briefs for the coordinator (2026-12-28)

Status: BRIEFS ONLY. No step below was started. C14 stays NOT MET (verifier read-only: `C14 NOT_RUN NO_EVIDENCE`, summary `MET 0, NOT_MET 0, BLOCKED 1, NOT_RUN 13`). Source: `C13_C14_READINESS_2026-12-28.md` section 3.5 and `AH_C2_C14_G3_NEGATIVE_CONTROL_DESIGN_2026-12-28.md` section 3. Nothing here authorises a `workflow_dispatch`, a branch-protection or required-check edit, or an exclusion added to reach zero; those are founder-only.

## Done in the Clinic PR that carries this file (C14-2)

- `_docs/separation/ah-c2-c14-declared-guards.json`: 10 review lines, one per pinned `reviewedWorkflows` blob, each read with `git show <blobSha>` in that repo's local checkout (read only). Status `AUTHORED_PENDING_CONFIRMATION`: written by a Claude sub-agent, not an independent review. `reviewConfirmations` is empty on purpose; a reviewer must add their own record.
- `scripts/separation/ah-c2-c14-declared-guards.test.mjs`: keeps pins and lines in step.
- Two findings the reviewers should weigh: marketplace `cross-browser.yml` has a `continue-on-error: true` step (pay and verticals journeys); marketplace `infra-plan.yml` soft-skips the live plan when `AWS_TOFU_PLAN_ROLE_ARN` is empty.

## Not agent-authorable (request to reviewers, C14-3)

Review records must be written by the reviewer. Authoring them as stubs would forge a review, so none were created.

| record | commits | reviewer check | reviewers |
|---|---|---|---|
| W599 direct push | `e933fe635`, revert `6713ca4e8` | `git diff e933fe635^ 6713ca4e8 -- launch-gates _docs/launch-gates` is empty; record states the breach stands | deepseek and kimi, two distinct names, one foreign to Claude |
| PR 733 main copies | `51071a648`, `30554d729`, `a727fe2e9` | patch-id equality with PR 733's commits; breach stands | same |

Tier 3, docs only. Also needed: a confirmation of the 10 guard lines above (deepseek or kimi, one record bound to the PR head).

## C14-4: control workflow in three repos (not started; other repos)

Common to all three: file `.github/workflows/c14-negative-control.yml`, `name: c14-negative-control`, job `c14-negative-control`, trigger `workflow_dispatch` only, `permissions: contents: read`, no secrets, timeout 5 min, `runs-on: ubuntu-latest`. Polarity as Clinic: exit 1 (job red) only when the clean baseline is green and the seeded violation turns the aggregate red; any other path exits 0, which counts under `negative_controls_not_red`. A fixture test in the repo's existing test glob. Do not dispatch. The declared file in Clinic does not change (names already declared in `negativeControls`). Risk tier 3. Reviewers: deepseek and kimi per PR (one non-Claude), cc cursor and claude-independent-reviewer. The scanner leg stays Clinic-only.

| repo | files | step design | tests | prerequisite |
|---|---|---|---|---|
| `kiorly-marketplace` | workflow, `.github/ci/c14-negative-control.sh` (or `.mjs`), fixture test beside `.github/ci/test-aggregate.sh` | run `.github/ci/aggregate.sh` with a clean `NEEDS` (every `ALWAYS` job `success`, must exit 0), then with one `ALWAYS` job `failure` (must exit nonzero); job list read from the `ci-required` job in `ci.yml` at head, never hard-coded | add to the aggregate self-test suite: baseline green, seeded red, exit-polarity mapping, missing GITHUB_SHA fails closed | none |
| `kiorly-provider-services` | workflow, step script, fixture test | the repo's `ci-required` calls composite `mshall/kiorly-workspace/.github/actions/aggregate@88d1e5c7...` (`needs: ${{ toJSON(needs) }}`). Calling the action twice would need `continue-on-error` on the seeded call, which the scanner counts as a bypass, so run the action's script from a read-only sparse checkout of the workspace repo at the same pinned sha with baseline and seeded `NEEDS` | script test in the repo test glob, same four cases | confirm the action's entry script and inputs at the pinned sha; no permission beyond `contents: read` |
| `kiorly-backend-components` | same as provider-services | same as provider-services | same | same |

Honest expectation after all four exist and merge: still NOT MET until a red run exists per repo at the candidate head (founder-only dispatch) and the other three metrics are 0.

## Later steps, unchanged from the readiness doc

C14-5 coordinator rules `requiredChecks` and each exclusion; C14-6 rate limit at least 500, re-read four `main` SHAs into `heads.json`, derive `starts.json`; C14-7 tests then `--collect`; C14-8 `check`, dry-run `register`, `--write` in a reviewed PR inside 72 h; C14-9 two verifier records, then `ah-c2-verify.mjs`. These need the guards file confirmed (C14-2) and the coordinator's rulings first.
