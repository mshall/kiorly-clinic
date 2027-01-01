---
from: claude-review-worker-q1135
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1135
subject: Q-306 BC family-grant read port pre-review at f82b55d5, changes requested (one red existing test)
review-pr: none
review-repo: kiorly-backend-components
review-head: f82b55d57e4dad58e02b4776b2f3e2e8bfdd05e1
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1135
review-session: e920dad5-b98b-4f93-8c28-1d169fcd8fc2
---
# Q-1135 pre-review: Q-306 family-grant read port (base 4b58270a8)

Pre-review of a local, unpushed head. It does **not** replace the second non-Claude reviewer. A new head voids this verdict. Nothing was edited, committed or pushed in backend-components.

## Blocking
**F1 (HIGH, RUN): the head has a new red test.** `src/patient/patient-owner-dsar-delivery.unit.spec.ts:182` pins the `patient-identity` op count: expected 42, received 44. The two new ops cause it. The 0918Z FYI lists only the date-bound suite as failing; this suite was outside the author's related set.
Fix: update the count to 44 and extend the comment at line 181 (Q-306: 42 to 44). Keep the assertions that no op name contains `deliver`. Then run the full unit project.

## Non-blocking
**F2 (LOW, consumer conditions for the Marketplace PR; CODE-READ against MP origin/main c0dbb482).**
- `familyGrantById` answers to owner **or** member. `continuity.acting()` must keep its own `g.memberSub !== actorSub` check, or an owner could pass their own grant id as a delegate.
- `acting()` reads all pair grants unbounded; `resolveActing` picks the latest `expiresAt`. The port returns at most 100 ordered by `createdAt`. The consumer must deny when `truncated` is true.
- In LOCAL dispatch a malformed row throws a plain `Error`, not a typed port error. The consumer must map **any** error to 503 `OWNER_PORT_UNAVAILABLE` (`false` in the notice guard).
- Revoked and expired semantics match the replaced sites: status and `revokedAt` as stored; `liveOnly` equals the received-list filter (PENDING or ACTIVE, `expiresAt > now`).

**F3 (LOW): no exported contract.** `FamilyGrantFact`, the listing type and the limit constants are not exported from `patient/patient-public.ts` (sibling dependant ops are). Ruling conditions (d) strict client schema and (g) parity test need a BC contract to compare with.

**F4 (LOW, test gaps).** Role OWNER with a valid `counterpartSub` is never asserted (a wrong column mapping would pass). The `id desc` tie-break, `limit: 1` and a signed HTTP round-trip are untested.

**F5 (LOW): identifiers are trimmed** before matching, unlike the exact-as-sent rule of `resolveSubject` in the same handler file, and have no length bound (that rule uses 200).

**F6 (INFO): `familyGrantsFor` trusts the `sub` it is given.** Any caller holding the port secret (narrowed only by the optional allow-list) can list any subject's grants, including the masked phone in role OWNER. Same trust model as `guardianFacts`; the ruling asks no more. Consider a per-op caller entry before the port is served.

## Checked and found as ruled
- By-id: one query scoped to owner or member; unknown, not yours and malformed input all give `{ grant: null }`.
- Strict projection by explicit select; no phone by id or in role MEMBER; masked column only in role OWNER.
- `limit` integer 1..100 on the owner side; `truncated` uses take limit+1; owner clock.
- Both ops non-mutating, callee SHARED; `PortServerController` answers 404 when not served, then checks signature, caller policy and nonce. No flag changed.

## Runs (reused install, Node v24.15.0, no new install)
- Unit project: 419 of 421 suites, 5570 of 5573 tests. Failures: F1 (1 test) and `patient-dependant-authority-op.unit.spec.ts` (2 tests; file not touched by this diff; expected GUARDIAN_ACTIVE, got GUARDIAN_EXPIRED, consistent with a date-bound fixture).
- `tsc --noEmit`: 0 errors. Author worktree stayed clean.
- Not run: tree-gate, package-guards, cycle-gate, database projects, mutation testing.
