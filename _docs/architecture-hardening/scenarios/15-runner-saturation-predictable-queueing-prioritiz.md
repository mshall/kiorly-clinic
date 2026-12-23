# Scenario 15: Runner saturation: predictable queueing, prioritization, recovery

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** SIMULATION ONLY today
**Blocked by:** No controlled-load mechanism that avoids needless external traffic; free-plan concurrency is a platform limit, priorities are not natively supported
**Update 23 Dec 1030Z:** Measured fact to include: at most 2 heavy CI runs at once (coordinator 23 Dec 1030Z); no `gh run rerun` of main runs.
**Runs in:** GitHub Actions org/account limits (free plan), AH-V5 capacity model

## Preconditions
- V5 audit read (`audits/AH-V5.md`). Plan limits noted. No paid runners (constraint).

## Steps
1. Compute from `gh run list` history (read-only) the queue time distribution and the peak concurrent job count per day.
2. Model 1, 3, 5, 10, 20 agents with the V5 arrival rates; compute the saturation point. No real load test.
3. Check which workflows use concurrency groups to avoid duplicates, and that urgent fixes can use `workflow_dispatch` priority via manual ordering (documented, not native).

## Expected result
- Model shows the saturation point and headroom; queueing is FIFO per platform; prioritization is operational (documented order) not native.
- Label MODEL, never operational proof of 20 agents.

## Evidence to capture (pass and fail)
- Queue-time percentiles with n, peak concurrency table, model inputs and outputs, limits.

## Rollback
- None (read-only).
