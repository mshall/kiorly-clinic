# Scenario 07: 22 Dec payment-route failure is reliably detected by the right layers

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED
**Blocked by:** W28 and W27 PRs held until separation HOLD lifts; DEFECT-24 (W26) changes the pay modules. Layers: unit, route-map equality, boot-check, TEST smoke (smoke is scenario-external, read-only)
**Update 23 Dec 1030Z:** Provider-owned routes are served by `kiorly-provider-services`; the marketplace returns 404 for them (92/92 GET parity VERIFIED ON TEST at a07c2f3e). Check the owner in the route map and both OpenAPI files before choosing the route to break; the TEST database is still one shared DB.
**Runs in:** Marketplace CI (W28 permanent pay-route test, W27 boot-check, route map)

## Preconditions
- Facts of 22 Dec: a pay route returned 404 after the split (per the Dec 22 pay-route 404 finding in the hardening tracker; details UNVERIFIED here). Real business semantics test merged. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Re-create the defect on a scratch branch: remove or rename the pay route registration (synthetic).
2. Open draft PR; record which layers fail: (a) pay-route regression test, (b) route-map vs OpenAPI equality, (c) boot-check/unset-role, (d) aggregate.
3. Restore the route; all layers pass.

## Expected result
- At least two independent layers fail on the injected defect, and `ci-required` fails (never skipped). Restored branch is green.
- If only one layer fails, record the single point of detection as a gap.

## Evidence to capture (pass and fail)
- Per-layer matrix (layer, expected, observed, run id), `ci-required` verdict, restoration run id.

## Rollback
- Close PR, delete branch. Do not touch TEST.
