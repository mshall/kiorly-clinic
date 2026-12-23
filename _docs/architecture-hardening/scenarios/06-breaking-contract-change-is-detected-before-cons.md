# Scenario 06: Breaking contract change is detected before consumers

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: route-map vs provider OpenAPI equality test is W27 (held PR); consumer-driven contracts are Decision 12 phase B (shadow)
**Blocked by:** W27 merge (coordinator, separation HOLD) and Decision 12 phase B contracts job
**Runs in:** Marketplace/provider contract checks (port contracts, OpenAPI equality, W27); `kiorly-contracts`

## Preconditions
- Contract artifact (OpenAPI/port schema) versioned in the repo. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. On the scratch branch of the provider repo, rename one response field or change a status code in a route covered by the contract (synthetic).
2. Open draft PR; list failing checks and the job that failed first.
3. Repeat with an additive optional field (must pass).

## Expected result
- Breaking change fails the contract/OpenAPI equality check in the provider repo's own PR, before any consumer repo runs. Additive change passes.
- Failure message names route, method, and the breaking diff.

## Evidence to capture (pass and fail)
- Failing check name, log excerpt of the diff, time to first failure (target <= 60 s), additive-case pass run id.

## Rollback
- Close PR, delete branch.
