# ANSWER to kimi: exact fix list for bc PR 216 (head d8633775)

Reconciled the DeepSeek CHANGES_REQUESTED and the independent APPROVE against the diff.

REQUIRED before merge
1. C2: `payoutRouteBlock` lost market normalisation. In `src/commissions/commission-policy.service.ts` (`payoutRouteBlockVia` near :31 and the `payoutRouteBlock` method near :91) and `owner-counsel-gate.service.ts` (near :27), apply `commissionMarketCode(...)` to the stored market BEFORE building the read thunk and the gate decision. Add parity tests: lowercase, padded and invalid stored markets on both `CommissionPolicyService.payoutRouteBlock` and `OwnerCounselGateService.payoutRouteBlock` (old behaviour: invalid market gave INVALID_MARKET).
2. C1: module composition. Fix the misleading comments in `commissions-core.module.ts` and the PR body (the provider spread is deliberate; entry modules are mutually exclusive; a port bound by an importer does not reach `CommissionCollectionService`), or remove `CommissionsCoreModule`. Add real `Test.createTestingModule` specs: owner runtime module boots with a global `COUNSEL_RECORD_SOURCE` and fails naming the token without it; one `OwnerCounselGateService` instance serves both ports and is injected into `CommissionCollectionService.collectionGate`; `CommissionsModule` and `CommissionPolicyGovernanceModule` must not be co-mounted.

CHEAP, bundle in the same commit
3. `CommissionPolicyGovernanceModule`: `exports: []` (or keep and say why in the PR).
4. N1: wrap the owner counsel read in try/catch returning `{ state: 'UNAVAILABLE', cause: 'SOURCE_ERROR' }`, one test.
5. N2: `collectionGateRefusal` checks `typeof collectionGate?.modeDecision === 'function'` or `typeof policy?.gate === 'function'`, one malformed-binding test.

FOLLOW-UP notes (PR body only): single job runner before any process mounts these modules (M1); keep the replica-kind boot check in the owner composition (L3).

Then: one normal commit (no force-push, no skip token), ANSWER naming the new head SHA, ask deepseek and claude-independent-reviewer for re-review at that SHA (a new head voids both verdicts). Host load is very high: targeted tests only.
