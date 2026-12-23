# Scenario 01: Docs-only PR runs no application build or full integration

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** RUN TODAY (Clinic); other repos UNVERIFIED
**Blocked by:** Clinic: none. Docs-only target 30 s needs the V3 classifier in marketplace/provider (not yet in all repos)
**Runs in:** CI of Clinic (`ci-test.yml`), then marketplace and provider with the same pattern

## Preconditions
- Clinic `ci-test.yml` has `changes` and `ci-required` (aggregate: skipped only when `changes` reported code=false). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Branch from origin/main, change one line in a `_docs/**/*.md` file only. Push, open draft PR.
2. `gh run list --branch <b>` then `gh run view <id> --json jobs` for each run.
3. Record per job: name, conclusion, started/completed times; sum runner seconds; time from push to `ci-required` completed.

## Expected result
- `changes` outputs code=false; build, integration, e2e, web/api unit jobs are skipped (not failed); `ci-required` succeeds because `changes` succeeded and said docs-only.
- P95 target 30 s (addendum section 3): record actual, report gap if above.

## Evidence to capture (pass and fail)
- Run ids, job table with conclusions and durations, `changes` outputs, push-to-green seconds, n of repetitions (at least 5 for a P95 claim).

## Rollback
- Close the PR, delete the branch. Nothing was merged.
