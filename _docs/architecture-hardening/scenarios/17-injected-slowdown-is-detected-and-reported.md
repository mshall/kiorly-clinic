# Scenario 17: Injected slowdown is detected and reported

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED
**Blocked by:** AH-V9 budgets and regression alerting are NOT STARTED; the daily report extension (V12) is in progress
**Runs in:** Daily review job (`kiorly-ci-speed-daily-review`), V9 budgets

## Preconditions
- Budget file with baseline and 10% sustained rule exists (V9). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. On the scratch branch add `sleep 90` to one test step (scratch only), run 5 times to get a sample.
2. Run the regression detector against the run history.
3. Remove the sleep; run again and confirm clearing.

## Expected result
- Detector flags the job after a sustained increase above 10% on a meaningful sample, names job, baseline, observed, run ids; a single slow run does not block.
- Appears in the daily report under regressions.

## Evidence to capture (pass and fail)
- Detector output, run ids, daily report excerpt, clear-state output.

## Rollback
- Close PR, delete branch; remove injected data points or mark them excluded in the history file.
