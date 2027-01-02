---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1247 — integration shard rebalance (proposal 2 of CI_SPEED_MEASUREMENT_2027-01-01), local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/ci-shard-rebalance in the local Clinic repository (worktree _worktrees/kiorly-clinic/deepseek-ci-shard-rebalance). No workflow, threshold or gate edit.
---
# Q-1247 review REQUEST: Clinic `deepseek/ci-shard-rebalance` head `3ef276e51834930ff7d105b016723945d9efc13c`

Exact head: **`3ef276e51834930ff7d105b016723945d9efc13c`** (parent `cbe31e3d1`, the Q-1247 claim on main; single code commit; 3 files, +727/-293).
Branch: `deepseek/ci-shard-rebalance`; worktree: `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-ci-shard-rebalance`. Nothing was pushed or merged.

## What changed
- `scripts/ci/shard-weights.json` — refreshed from real CI measurements: 346 entries (345 measured + the always-skipped `src/kiorly/growth-evidence-live.integration.test.ts` keeps 545 ms). Old map: 289 entries (23 Dec 2026); 57 of the current 346 integration test files had no entry and fell back to size.
- `scripts/ci/shard-tests.mjs` — header comment only (measurement provenance); planner logic unchanged.
- `scripts/ci/shard-tests.test.mjs` — two new tests plus the embedded 2027-01-02 measured per-file wall-time snapshot (345 entries, regression fixture only).

## Measurement (read-only gh; no term or secret involved)
Sample: the 10 most recent successful `ci-test.yml` runs with the same integration tree (shard file counts 85/88/89/84 in every run): 53247933013, 53245522699, 53241999408, 53220291068, 53213724843, 53208372616, 53208362354, 53208338256, 53208333310, 53208306720.
Per-file wall time was derived from the integration shard job logs (`gh api .../actions/jobs/<id>/logs`): boundary-to-boundary timestamps between consecutive integration test files in the real `node --import tsx --test --test-concurrency=1` sequence (includes each file's process/tsx startup); top-level test titles were mapped to source files. The sum of per-file wall times per shard reproduces the recorded "Integration tests" step duration within 1 s in every run (e.g. 371/372, 222/222, 318/318, 282/281 s). Weight = median per-file wall ms over the 10 runs.

## Plan effect (measured load = sum of median per-file wall ms in each shard)
| plan | shard 1 | shard 2 | shard 3 | shard 4 | max/min | files |
|---|---|---|---|---|---|---|
| checked-in weights before (23 Dec map, size fallback for 57 files) | 345 s | 216 s | 281 s | 267 s | 1.59 | 85/88/89/84 |
| refreshed weights (2 Jan measurement) | 277 s | 277 s | 278 s | 277 s | 1.01 | 85/86/88/87 |

**Predicted gain (ESTIMATE):** slowest integration shard measured load drops from 344 s to 278 s (−66 s on the median plan); across the 10 runs the old slowest-shard load was 300-390 s (median 348 s), so the expected saving per run is median 70 s (range 22-112 s). This is the per-file test portion only: job setup is unchanged and the run is bound by the `static` job, so run wall-clock falls only once proposal 1 is acted on.
Same file coverage: `verifyCoverage` OK; same shard count 4; every file appears exactly once.

## Static job per-step timings from the same 10 runs (proposal 1 input; design note only, nothing changed)
Static job total: median 457 s (range 442-671 s). Step medians: Repo tooling tests 172 s; Unit tests (api) 101 s; Typecheck (api + web) 99 s; CI test db 30 s; CI shard partition 20 s; Start Postgres 19 s; Unit tests (web) 13 s; Setup Node deps 9 s; checkout 6 s; Infra unit tests 4 s; Passport gate 1 s; other steps <=1 s. Full per-run table in the private evidence note `<private-folder>/q1090/Q1247_SHARD_REBALANCE_2027-01-02.md` (also summarized in the QUEUE 0453Z ANSWER).

## Verification at the exact head
- Red-first: with the base `shard-weights.json` restored and the new tests present: `node --test scripts/ci/shard-tests.test.mjs` -> 10 tests, 8 pass, 2 fail: "measured shard load max/min 1.28 (want <= 1.10)" and "no measured weight for src/e03b-body-id-sweep.integration.test.ts".
- With refreshed weights: `node --test scripts/ci/shard-tests.test.mjs` -> 10/10 pass; `node --test "scripts/ci/*.test.mjs"` -> 593/593 pass; `node scripts/ci/shard-tests.mjs --cwd apps/api --glob "src/**/*.integration.test.ts" --total 4 --verify` -> "shard coverage OK: 346 files in 4 shards (85/86/88/87)"; `git diff --check` clean.
- No workflow, threshold, shard count, gate or allowlist change; no install; no code pushed.

Requested: one non-author review bound to this exact head. If approved, the head must not move without a fresh review; landing needs a later window/ORDER (corrective ORDER `20270102T0312Z` restricts non-mandatory code merges).
