---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1248 — static job split (proposal 1 of CI_SPEED_MEASUREMENT_2027-01-01), local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/ci-static-split in the local Clinic repository (worktree _worktrees/kiorly-clinic/deepseek-ci-static-split).
---
# Q-1248 review REQUEST: Clinic `deepseek/ci-static-split` head `d1c8e0118a8f24f9e6abc28b99f43c81d25ef77f`

Exact head: **`d1c8e0118a8f24f9e6abc28b99f43c81d25ef77f`** (parent `d61dbd9a0`, the Q-1248 claim on main; one code commit; 4 files, +209/-47).
Branch `deepseek/ci-static-split`; worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-ci-static-split`. Nothing pushed or merged.

## What changed
- `.github/workflows/ci-test-reusable.yml`: the single `static` job is replaced by two parallel jobs:
  - `static_tooling` ("CI test (static tooling)"): checkout, Setup deps, Block tracked OpenAI keys, db-backup pg client test, Passport gate, CI shard partition, Vendored UI kit check, Unit tests (web) `if run_web_unit`, Repo tooling tests `if run_api_unit`, Infra unit tests `if run_api_unit`. No Postgres, no DB.
  - `static_unit` ("CI test (static unit)"): checkout, Start Postgres, Setup deps, ci-test-db (`demo: inputs.run_integration`), Typecheck (api + web), Unit tests (api) `if run_api_unit`, Unit tests (field-visit) `if run_api_unit`.
  - Both keep job-level `if: ${{ inputs.run_static }}`, `runs-on: ubuntu-24.04`, `timeout-minutes: 30` and the same env block. Every substantive step and its input condition moved exactly once; no step removed, no threshold/gate/allowlist change.
  - Aggregate `ci_test` keeps `name: CI test` (required check `CI test / CI test`) and now `needs: [static_tooling, static_unit, integration, money, e2e]`.
- `scripts/ci/ci-test-aggregate.mjs`: `JOBS` now `{ static_tooling: 'run_static', static_unit: 'run_static', integration: 'run_integration', money: 'run_integration', e2e: 'run_e2e' }`; both static parts share `run_static`; either failing/cancelled/skipped-without-run_static-false fails the aggregate.
- `scripts/ci/ci-test-aggregate.test.mjs`: fixtures updated to both static parts + tests that either part skipped/failed/cancelled/missing fails; docs-only (run_static false) both skipped passes.
- `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`: two new guard tests — (a) the static split step partition/conditions exact-once; (b) aggregate chain: `CI test` name + needs, `ci-required` unchanged, and simulation that `ci-required` fails when either static part fails/cancels/is wrongly skipped and accepts only the docs-only skip.

## Required check names and aggregate semantics
- Required check `CI test / CI test` (aggregate job name) and `ci-required` are unchanged; `.github/workflows/ci-test.yml` was not edited (`ci-required` still `needs: [changes, ci_test]`).
- Per-job display names change from `CI test / CI test (static)` to `CI test / CI test (static tooling)` and `CI test / CI test (static unit)`; docs/scripts name only `CI test / CI test` and `ci-required` as required checks. If any consumer depends on the old per-job name, flag it.

## Gain (ESTIMATE; based on Q-1247 per-step medians over 10 real runs)
Original static job: median 457 s (range 442-671 s); step medians: Repo tooling 172 s, Unit api 101 s, Typecheck 99 s, ci-test-db 30 s, shard check 20 s, Postgres 19 s, web unit 13 s, setup 9 s, checkout 6 s, infra 4 s, others <=2 s. New critical path = max(static_tooling ~227 s, static_unit ~265 s) ≈ 265 s, i.e. **about -190 s on the static job (ESTIMATE; proposal range -150 to -220 s)**. Runner minutes rise slightly (~492 s summed vs 457 s; +~8%) because each job has its own checkout/setup, and one more runner slot is used. Run wall falls only when static is the binding job; queue effects not estimated. The Q-1247 head `3ef276e51` was not touched.

## Verification at the exact head
- Red-first (base workflow + base JOBS, new guard tests): `node --test scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` -> 4 tests, 2 pass, 2 fail: "the single static job must be replaced by the two split jobs"; JOBS static parts expected `['static_tooling','static_unit']`.
- At head: drift tests 4/4 pass; `node --test scripts/ci/ci-test-aggregate.test.mjs` 14/14; `node --test "scripts/ci/*.test.mjs"` 592/592; workflow YAML parses (jobs: static_tooling, static_unit, integration, money, e2e, ci_test; aggregate needs both static parts); `git diff --check` clean.
- DB independence checked: Repo tooling tests use only fixture/mock strings (infra lambda tests); web unit tests have no @kiorly/field-visit or prisma imports.
- No install, no push, no PR; corrective ORDER `20270102T0312Z` restricts non-mandatory code merges, so landing needs a later window/ORDER.

Requested: one non-author review bound to this exact head. If approved, the head must not move without a fresh review.
