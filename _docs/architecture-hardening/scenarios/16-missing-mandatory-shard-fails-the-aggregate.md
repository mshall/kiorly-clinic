# Scenario 16: Missing mandatory shard fails the aggregate

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: aggregate unit tests runnable today; shard-completeness check depends on W20 (sharding)
**Blocked by:** none for the shard half (sharding is on main: `scripts/ci/shard-tests.mjs`, 4 integration shards). Needs a free runner slot
**Inference (24 Dec, W132, CODE-READ, NOT confirmed):** `ci-test-aggregate.mjs` reads the `integration` matrix job as one result, so removing a leg from the shard list while `--total` stays 4 would leave a green aggregate and unrun tests; `--verify` proves the partition, not the leg count. Treat as an INFERENCE until the controlled run in step 2b. Evidence: `evidence/16-2026-12-24-w132.md`.
**Update 23 Dec 1030Z:** Clinic CI test is now sharded (4 integration shards plus static/money/e2e, `ci-required` aggregate unchanged), so W20 no longer blocks the shard half; run it when a runner slot is free.
**Runs in:** Clinic `ci-required-aggregate.mjs`; after W20, the sharded `ci-test.yml`

## Preconditions
- After W20 the shard matrix is explicit. Today run only the local aggregate tests. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Local: `node --test scripts/ci/ci-required-aggregate.test.mjs`; confirm cases for missing, skipped, cancelled needed jobs.
2. After W20: on a scratch branch remove one shard entry from the matrix (scratch only) or force a shard job to be skipped.
2b. Controlled run that confirms or refutes the inference (scratch DRAFT PR only): remove exactly one leg from the `integration` shard list in `ci-test.yml` and leave `--total 4`. Expected: `ci-required` FAILS naming the missing shard. If it is green, the gap is confirmed (FAIL); record the run id and file the fix for the aggregate owner (leg count check).
3. Read `ci-required`.

## Expected result
- Aggregate fails with a message naming the missing shard. A skipped shard is a failure unless the classifier authorised it.
- Never makes the aggregate green by counting only present shards.

## Evidence to capture (pass and fail)
- Test output, `ci-required` log naming the shard, run id.

## Rollback
- Close PR, delete branch. The matrix edit is never merged.
