# Scenario 08: Unknown impact runs full verification

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: `ci-required` aggregate fails closed when `changes` fails (CODE-READ + `ci-required-aggregate.test.mjs`); an `unknown` class does not exist yet
**Blocked by:** Classifier categories incl. `unknown` (AH-V3/E1)
**Update 23 Dec 1030Z:** `tools/impact` shadow classifier exists (MISSED 0 on the seeded replay); it never gates, so the fallback proof stays with `ci-required`.
**Runs in:** Clinic `changes` job and `ci-required`; the classifier negative tests (V3)

## Preconditions
- Aggregate tests run with `node --test scripts/ci/ci-required-aggregate.test.mjs` locally (read-only, no network). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Local: run the aggregate unit tests; confirm cases for changes=failure, changes=cancelled, code unset.
2. PR case: touch a path matching no known category (new top-level dir `zz-unknown/` with one file).
3. List jobs run.

## Expected result
- Local tests pass. PR case: full applicable verification runs (nothing skipped); a failed or missing classification never yields a green skipped aggregate.
- Today the PR case may only prove 'code != false means run' (CODE-READ), label accordingly.

## Evidence to capture (pass and fail)
- Test output, job list for the unknown-path PR, the `changes` outputs.

## Rollback
- Close PR, delete branch.
