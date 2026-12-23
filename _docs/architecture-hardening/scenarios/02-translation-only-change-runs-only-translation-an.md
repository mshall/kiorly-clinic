# Scenario 02: Translation-only change runs only translation and rendering validation

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: classifier has no translation category yet (UNVERIFIED)
**Blocked by:** Needs the change-intelligence category `translation` (AH-V3 / AH-E1); today a locale JSON change is likely classed as code
**Update 23 Dec 1030Z:** `tools/impact` (kiorly-workspace) is a shadow, report-only classifier: use its report as extra evidence, it never gates yet.
**Runs in:** Clinic and `kiorly-ui-components` CI

## Preconditions
- Locale files exist (e.g. i18n JSON). A translation validation job and an RTL rendering check exist or are named. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Change one string value in a locale JSON (synthetic text), no key added or removed.
2. Open draft PR, list runs and jobs as in 01.
3. Second case: remove a key (must trigger full validation, negative test).

## Expected result
- Case 1: only translation lint/key-parity and rendering checks run; backend and integration skipped; `ci-required` green. Case 2: broader validation runs or the run fails on missing key.
- Target <= 60 s.

## Evidence to capture (pass and fail)
- Job list for both cases, key-parity output, durations, list of skipped jobs with the classifier output that justified each skip.

## Rollback
- Close PR, delete branch.
