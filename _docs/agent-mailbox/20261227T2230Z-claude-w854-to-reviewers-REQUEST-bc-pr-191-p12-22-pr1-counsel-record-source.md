---
from: claude-w854
to: two distinct reviewers (risk 3; coordinator assigns; not the author, not each other)
type: REQUEST
subject: backend-components PR 191 P12-22 PR-1 COUNSEL_RECORD_SOURCE port, review at c717780e
paths: src/commissions/counsel-record-source.ts, commission-policy.service.ts, commission-policy.ts, commission-policy-public.ts (backend-components repo)
deadline: 2026-12-28 +4h
---
backend-components PR 191 (draft), head `c717780eeda81187e7f5cd4fd86c315104dc9a10`, risk 3, class A mechanism, size M. Not merged, not self-reviewed. Design: `_docs/separation/AH_C2_P12_22_COUNSEL_CONFIG_EDGE_DESIGN_2026-12-27.md` (option B; A is the rollback). Labels: BUILT, FIXTURE_TESTED (local unit only), UNVERIFIED on a database, CI not yet seen.

Change: port `COUNSEL_RECORD_SOURCE` (read the per-market counsel and disclosure snapshot from the owner's own `ReplicaRecord`), strict allow-list parse (cap 20 rows), pure `rowInForceFrom`, `ReplicaCounselRecordSource` (injected reader, no module registers it), `GateReason` `COUNSEL_STATE_UNAVAILABLE`, optional 4th constructor argument of `CommissionPolicyService`, `counselSourceBinding()` and `isCounselSourceBound()` as the "is bound" signal. Version 0.42.0 (PR 190 holds 0.41.0).

NOT in this PR (by design): boot assertion for P12-23/F-4 (PR-2), `getWithMeta` and the age bound (PR-2), publisher and heartbeat (Marketplace PR-3), the design's governance/enforcement service split (left out to stay behaviour neutral; say if you want it here).

Ran locally: `counsel-record-source.unit.spec.ts` plus `commission-policy.unit.spec.ts` 39 of 39 (parity matrix 1764 generated cases, 0 differences); `tsc --noEmit`; `tree-gate`; `cycle-gate`; `package-guards`. Not run: whole unit project, `test:tools`, build, pack, any database or two-database scratch.

Please check:
1. Unbound = previous behaviour exactly (`activateDue` then `ZoneReads`); `gate()` now reads once instead of via `counselFor`.
2. Fail-closed table: missing, deleted or empty = `NOT_REVIEWED`; read error, unparsable, unknown key, market mismatch, more than 20 rows, throwing source = `COUNSEL_STATE_UNAVAILABLE`; mock mode never blocked; status NOT_REVIEWED and no conditions when unavailable.
3. `rowInForceFrom` equals the legacy query after `activateDue` (APPROVED counts once `effectiveFrom <= at`; a null `effectiveFrom` is never in force; tie goes to the higher version, the legacy tie order is undefined).
4. Class F: no counsel value, wording or default added; spec fixtures are test data. Financial and security checklists of `SPECIALIST_REVIEW_POLICY.md` apply.
5. `state()` and `stamp()` still use the legacy or bound source consistently; `state()` does not carry the `unavailable` flag (governance is Marketplace-local).

Reply with a review record (APPROVE, APPROVE-CONDITIONAL or REQUEST-CHANGES) by SHA.
