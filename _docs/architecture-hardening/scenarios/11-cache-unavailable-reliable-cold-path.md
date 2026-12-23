# Scenario 11: Cache unavailable: reliable cold path

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** RUN TODAY
**Blocked by:** None; needs a scratch-branch edit that bypasses cache keys (never on main)
**Runs in:** Clinic CI with caching disabled on a scratch branch

## Preconditions
- Cache steps identified (setup action, prisma, browsers). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. On the scratch branch, change the cache key prefix (e.g. add `cold-<runid>`) in the workflow so every restore misses. This is a scratch-only edit.
2. Run to completion; also record the warm run (previous key) for comparison.
3. Check logs for 'Cache not found' and that all jobs still succeed.

## Expected result
- Cold run is green with all tests executed; only duration increases. No step reads a stale or partial cache. Cold and warm reported separately (addendum section 3).
- Failure of any job on cold path is a real finding.

## Evidence to capture (pass and fail)
- Cold and warm run ids, per-job durations, cache miss lines, delta table.

## Rollback
- Close PR, delete branch (the workflow edit is never merged).
