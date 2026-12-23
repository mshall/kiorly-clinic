# Scenario 18: Disposable synthetic product added without ecosystem-wide verification

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED
**Blocked by:** G1 proof is sequential (needs W24 design, then implementation). Do not create a GitHub repo without the founder's OK
**Runs in:** Workspace CI template (`ci-template/`), VerticalManifest design (W24/G1)

## Preconditions
- Local scratch directory only, copy of `ci-template/` from the workspace. No GitHub repo created.

## Steps
1. Instantiate a dummy product (`synthetic-demo`) from the template in a local temp dir; run its local checks.
2. List which workflows in the other repos reference the new product: `grep -rn synthetic-demo` across checkouts (expect none).
3. Estimate runner minutes added to other repos (expected zero).

## Expected result
- New product builds and tests alone; no existing repo's CI, manifest or release changes; no ecosystem-wide job triggered.
- Registration step (manifest entry) must be additive and the only shared edit.

## Evidence to capture (pass and fail)
- Local check output, grep results, list of files the registration would touch.

## Rollback
- Delete the temp dir.
