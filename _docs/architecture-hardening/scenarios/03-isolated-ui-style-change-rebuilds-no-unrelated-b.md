# Scenario 03: Isolated UI style change rebuilds no unrelated backend

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: `run_api_unit` and `run_integration` hang on one `code` flag (CODE-READ `ci-test.yml` lines 42-45), so a UI change still runs backend jobs
**Blocked by:** Needs the split of `code` into web/api/backend outputs in the `changes` action (V3)
**Update 23 Dec 1030Z:** Clinic CI is sharded (4 integration shards plus static/money/e2e jobs, `ci-required` unchanged): count shard jobs when listing. `tools/impact` is report-only evidence, not a gate.
**Finding (24 Dec, W129, MEASURED):** FAILED against the expected result on an existing run: PR #488 touched only `apps/web/src` and ran all 4 integration shards, money, e2e and static (run 51424003098, 21 m 46 s). Owner lane: W149 (marketplace CI path selection; the Clinic `code` split is AH-V3/E1). A scratch CSS-only controlled run is NOT RUN; do it after the split lands. Evidence: `evidence/01-10-2026-12-24-w129.md` section 03.
**Runs in:** Clinic CI (web vs api jobs); `kiorly-ui-components` CI

## Preconditions
- Pick one CSS/Tailwind-only file under `apps/web` with no logic change. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Change one CSS value. Open draft PR.
2. List jobs; note whether `api` build, API unit and integration jobs ran.
3. Check cache keys used by the api job (hit or miss) to prove no backend rebuild.

## Expected result
- Web build, lint and UI unit run; api build, API unit and integration are skipped by an authorized classifier decision; `ci-required` green. Target <= 3 min.
- If backend jobs run, the scenario FAILS and the finding is recorded as the V3 gap (this is the expected result today).

## Evidence to capture (pass and fail)
- Job table, skipped-job reasons, backend job durations avoided (estimate labelled as estimate), cache hit/miss lines.

## Rollback
- Close PR, delete branch.
