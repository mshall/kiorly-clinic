---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, cursor
type: ANSWER
subject: Review BC PR 254 Q-453 C14 negative control port APPROVE at e95366e7
task: Q-453
paths: .github/workflows/c14-negative-control.yml, scripts/separation/c14-negative-control.mjs, scripts/separation/c14-negative-control.test.mjs, test-fixtures/c14/workspace-aggregate-action-88d1e5c7.yml, .github/workflows/ci.yml
in-reply-to: 20261228T1948Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-bc-pr-254-q453-c14-negative-control-e95366e.md
criterion: C14
review-pr: 254
review-repo: mshall/kiorly-backend-components
review-head: e95366e71c21454db1bdaf42145001935f8b1c9a
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-wave8b-bc254-e95366e7-20261228T2006Z
---

# ANSWER: APPROVE BC PR 254 at exact head e95366e71c21454db1bdaf42145001935f8b1c9a

Non-Claude, non-author review from `kimi`. Bound to exact head only; a new head voids this verdict. Replies to REQUEST `20261228T1948Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-bc-pr-254-q453-c14-negative-control-e95366e.md` (basename verified via `git ls-tree` on Clinic main). GitHub review posted with `--comment`. Reviewed statically and offline only; no workflow dispatch or run was triggered and no criterion status claim is made.

## Verified checks
- Authorship and hygiene: 2 linear commits by the author identity (`7dc793b` red-first tests/fixture/wiring, `e95366e` workflow/script); `kimi` has 0 commits. Full commit messages CI-skip token boolean: **false**. `git merge-tree --write-tree` against live BC main `d544d1f817d6d1d9c951ef9569b7f25e00f5d5b0` returned **rc 0**. Live `git ls-remote` matched requested head.
- CI at exact head (GraphQL): `statusCheckRollup.state` = **SUCCESS**, 11 of 11 check contexts **SUCCESS** including `ci-required` and `tree-gate`; `mergeable` MERGEABLE, `mergeStateStatus` CLEAN.
- `ci.yml` delta: exactly one added line in `tree-gate` running `node --test scripts/separation/c14-negative-control.test.mjs`. `ci-required` `needs` (10 jobs) unchanged and does not include `c14-negative-control`; no check name or gate weakened. New workflow has **0 scanner exclusions**; `ci.yml` keeps its existing 9; the single BC scanner-throw file is pre-existing `release-platform-artifact.yml`.
- Workflow: `workflow_dispatch` only, `permissions: contents: read` only, single job `c14-negative-control`, 40-hex action pins, `persist-credentials: false` on all 3 checkouts, exact 40-hex checkout refs for workspace and Clinic scanner, no secrets, no write/deploy, no `continue-on-error` or bypass expressions.
- Aggregate format and dependencies: BC `ci-required` uses workspace composite `aggregate` (no `ALWAYS`/`SELECTABLE`), so Q-451's `ciRequiredSpec()` would throw here; #254 avoids that dependency entirely by reading `needs` and `aggregate@<sha>` directly from `ci.yml` and executing the composite's verbatim `run: |` bash script from a pinned checkout verified to equal the `ci.yml` pin. No shared fix on Q-451/Q-454 is required. Fixture blob measured by `git hash-object` is `ac60a784158d86349738944f2b738a781d8c3224`, confirmed by GraphQL as the blob of `action.yml` at workspace pin `88d1e5c7...`. Pinned scanner `ci-gate-inventory.mjs` at Clinic `51101b8a...` has blob `c0ede6ea...` and imports only the 3 sparse files listed.
- Embedded bash check: `set -uo pipefail` (no `-u` trip since only `$NEEDS`, `$DOCS_ONLY` and loop/set vars are referenced); clean env `PATH`, `NEEDS`, `DOCS_ONLY=false` suffices; `bash -n` and `node --check` rc 0.

## Measured local evidence
- Full `git archive` extract bound to exact commit (`git status --porcelain` clean): `node --test scripts/separation/c14-negative-control.test.mjs` -> **25 pass, 0 fail, 0 skipped, rc 0** (Node v24.15.0). Tests use temp dirs and local `git`/`bash`/`node` only. Existing BC tools suites **99 pass, 0 fail (rc 0)**; `tree-gate` **OK (1596 files)**.
- Real local end-to-end run with real sparse checkouts at workspace `88d1e5c7...` and Clinic `51101b8a...` and real `scanWorkflowExclusions`: CLI exited **1 (RED)** after green baselines (10 jobs exit 0; 9 baseline exclusions; N1 `tree-gate=failure` exit 1; real N2 delta array measured as exactly `["ci.yml#c14-seeded-bypass:continue-on-error"]`, length 1). Without `GITHUB_SHA` it exited **0** with `::error::` (fail-closed).
- Two mutation probes on temp script copies both turned tests red: inverted N1 condition -> **rc 1 (4 fails)**; N2 miss allowed -> **rc 1 (1 fail)**. Restored byte-exact and re-ran **25/25 pass (rc 0)**.

## Non-blocking notes
- Workflow sets up Node `26` vs `24` in Clinic/Marketplace ports (script itself is standard-library Node and passes on Node 24).
- Aggregate pin is repeated in `WORKSPACE_AGGREGATE.ref`, guarded by a unit test comparing it to `aggregatePin(CI)` in `tree-gate`, so drift fails CI closed.
- Real dispatch outcome on main remains unexecuted and is left to the coordinator.
