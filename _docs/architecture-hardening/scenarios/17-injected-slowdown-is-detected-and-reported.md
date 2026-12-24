# Scenario 17: Injected slowdown is detected and reported

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** controlled run possible (needs a runner slot); no PASS recorded
**Blocked by:** not blocked by V9 any more: the checker and collector are on main (`ci-budget-collect.mjs`, `ci-budget-check.mjs`, clinic #453 and #460 merged). The daily report extension (V12) is still IN PROGRESS. Needs a runner slot for about 6 runs
**Spec correction (24 Dec, W132, MEASURED with synthetic samples):** `sleep 90` is only +6.9% of Clinic's 21.8 min baseline P50, below the 10% rule, so it would not trigger. The checker needs the window median above 23.98 min, that is about 3 extra minutes on at least 6 of the last 10 runs. Evidence: `evidence/17-2026-12-24-w132.md`. Also: `ci-budget-check.mjs` alert lines carry no run ids, so the "names run ids" expectation needs the run list from the collector output.
**Runs in:** Daily review job (`kiorly-ci-speed-daily-review`), V9 budgets

## Preconditions
- Budget file with baseline and 10% sustained rule exists (V9, on main). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
0. Confirm which metric the checker reads (workflow wall time or one job) and inject into the critical-path job, so the sleep moves that metric. A sleep in a short shard that is not on the critical path can fail to move the wall time.
1. On the scratch branch add `sleep 240` (about +4 min, +18% of baseline; never less than 180 s) to one critical-path test step (scratch only). Run it at least 6 times inside the checker's window of 10 so a sustained increase exists (5 runs cannot reach 6 of 10). Check each run is above 23.98 min before running the detector.
2. Run the regression detector against the run history.
3. Remove the sleep; run again and confirm clearing.

## Expected result
- Detector flags the job after a sustained increase above 10% on a meaningful sample, names job, baseline, observed, run ids; a single slow run does not block.
- Appears in the daily report under regressions.

## Evidence to capture (pass and fail)
- Detector output, run ids, daily report excerpt, clear-state output.

## Rollback
- Close PR, delete branch; remove injected data points or mark them excluded in the history file.
