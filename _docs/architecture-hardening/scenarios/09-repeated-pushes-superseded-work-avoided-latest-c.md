# Scenario 09: Repeated pushes: superseded work avoided, latest candidate fully verified

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** RUN TODAY
**Blocked by:** None; deploy and release workflows must be excluded from cancellation (verify separately)
**Update 23 Dec 1030Z:** Runner pool is saturated: at most 2 heavy CI runs at once. Run this scenario alone, and never `gh run rerun` a main run (auto-deploy side effects).
**Runs in:** Clinic `ci-test.yml` (concurrency group per PR, cancel-in-progress true)

## Preconditions
- Concurrency block present (CODE-READ lines 13-15). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Push commit 1, wait 20 s, push commit 2, wait 20 s, push commit 3 (comment-only changes).
2. `gh run list --branch <b> --json databaseId,headSha,conclusion,createdAt`.
3. Wait for the last run to finish; read `ci-required` on the final head SHA.

## Expected result
- Runs for commits 1 and 2 are `cancelled`; run for commit 3 completes all required jobs. A cancelled run is never counted as passing the final candidate; `ci-required` on commit 3 is green only from its own run.
- Check that no deploy workflow shares the group (grep `concurrency` in deploy*.yml).

## Evidence to capture (pass and fail)
- Run table (sha, conclusion), minutes saved (estimate labelled), final head check list, concurrency grep.

## Rollback
- Close PR, delete branch.
