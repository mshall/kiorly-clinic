# Scenario 05: Shared messaging package change validates affected consumers without unrelated releases

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED
**Blocked by:** Needs AH-D1 (`@kiorly/platform` modularization) and AH-D2 (compat gate still uses retired names so it skips, W17). The messaging-only release test is part of D1 design (W16)
**Update 23 Dec 1030Z:** `cycle-gate` exists in backend-components (#78, 21-module cycle baselined, may only shrink): attach its output. Compat gate fix is workspace PR #494 (open).
**Runs in:** `kiorly-backend-components` CI; consumers: clinic, marketplace, provider, pharmacy, lab

## Preconditions
- Compat gate in backend-components fixed (W17). A consumer map listing which repos import the messaging package (AH-B1 dependency graph). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first. in backend-components.

## Steps
1. Bump a patch version of the messaging package on the scratch branch (comment change).
2. Run the compat gate; capture the consumer set it selects.
3. Confirm no release workflow for non-messaging packages and no consumer repo release is triggered.

## Expected result
- Gate selects exactly the messaging consumers (from AH-B1), runs their contract/compat checks, and releases only the messaging artifact. Unrelated packages and products untouched.
- Gate must not skip silently: a skip without an authorized reason fails.

## Evidence to capture (pass and fail)
- Gate output with selected consumer list, comparison with the AH-B1 graph, list of workflows NOT triggered, publish dry-run output (no real publish).

## Rollback
- Close PR, delete branch. Never publish a real version.
