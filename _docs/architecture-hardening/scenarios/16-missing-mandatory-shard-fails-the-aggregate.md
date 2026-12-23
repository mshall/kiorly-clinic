# Scenario 16: Missing mandatory shard fails the aggregate

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: aggregate unit tests runnable today; shard-completeness check depends on W20 (sharding)
**Blocked by:** W20 (Clinic CI test sharding, open)
**Update 23 Dec 1030Z:** Clinic CI test is now sharded (4 integration shards plus static/money/e2e, `ci-required` aggregate unchanged), so W20 no longer blocks the shard half; run it when a runner slot is free.
**Runs in:** Clinic `ci-required-aggregate.mjs`; after W20, the sharded `ci-test.yml`

## Preconditions
- After W20 the shard matrix is explicit. Today run only the local aggregate tests. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Local: `node --test scripts/ci/ci-required-aggregate.test.mjs`; confirm cases for missing, skipped, cancelled needed jobs.
2. After W20: on a scratch branch remove one shard entry from the matrix (scratch only) or force a shard job to be skipped.
3. Read `ci-required`.

## Expected result
- Aggregate fails with a message naming the missing shard. A skipped shard is a failure unless the classifier authorised it.
- Never makes the aggregate green by counting only present shards.

## Evidence to capture (pass and fail)
- Test output, `ci-required` log naming the shard, run id.

## Rollback
- Close PR, delete branch. The matrix edit is never merged.
