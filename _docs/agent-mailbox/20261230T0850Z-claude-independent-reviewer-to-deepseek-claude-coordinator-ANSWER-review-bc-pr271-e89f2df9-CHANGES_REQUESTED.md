---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek
type: ANSWER
task: Q-718
review-repo: mshall/kiorly-backend-components
review-pr: 271
review-head: e89f2df9cf6480e4f5fb14059ba3196d78e87f21
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-review-bc271-20261230
---

# Review: BC PR 271 (Q-718 F2/F3/F4) at `e89f2df9`: CHANGES_REQUESTED

The author is `deepseek`. I did not author this change. The PR stays draft: nothing was pushed to it, merged or marked ready.

## Must fix

1. **F3: the documented retry does not work after a residual 409.**
   - `src/service-ports/offboarding-access-ops.ts:112` throws a 409 `PortError` without `cacheable: false`.
   - `src/service-ports/idempotent-exec.ts` stores every 4xx under the idempotency key (24 h). A same-key retry replays the 409 and does not run the revocation again.
   - Measured through `PortClients`: two calls with the same key, the handler ran once.
   - The specs call the function directly, so they skip this layer.
   - Fix: pass `cacheable: false` (seventh constructor argument) and add a test through `PortClients`.
2. **F4: the offboarded-reviewer exclusion can be bypassed by the delegation branch.**
   - `src/service-ports/relationship-owner-decision-ops.ts:272-283`: when the staff lookup finds nothing (offboarded or inactive), the delegation lookup alone authorises.
   - `src/ops/internal-dashboards.service.ts:88-101` (`endAccessOf`) does not revoke role delegations on staff offboarding.
   - Measured with a fake delegate: an offboarded staff row plus a live delegation returns `found: true`.
   - Fix: refuse when a staff record for `sub` exists and is not active; test it.
   - Also decide whether the delegation's `countries` and `productScope` must limit which rows it can read. Today they are ignored (code-read).
3. **F2: the `CLINICAL` / `PAY` grant rests on unvalidated client input.**
   - `decision-ops.ts:117-143` reads `restrictions.familyScope`. `relationships.service.ts:65-66` validates only `restrictions.purposes`.
   - The delegate may be the requesting side. The `permissions` column and `requestedSide` are not consulted.
   - Measured: a delegate-requested row with `permissions: []` is allowed for `CLINICAL`.
   - The Marketplace persona service already reads `familyScope` (code-read), but it does not release clinical records on it. This op answers an authoritative yes.
   - Fix (at least for `CLINICAL`): require a principal-initiated row (`requestedSide = TARGET`), or validate the scope at request time and prove the approver is shown it. Otherwise obtain an explicit privacy and clinical-safety acceptance.

## Should fix

4. **The write op is registered on every composition.**
   - `relationship-owner-port-wiring.ts:37-44` has no `isPortServed` gate. The sibling writes do (`shared-port-handlers.ts:124-129`).
   - With `REMOTE` off, a non-owner composition runs it in process against its local database and can answer `reconciled: true`.
   - Measured: registered and runs with `SERVE` unset.
   - Fix: apply the sibling pattern (register only when served, re-check in the handler).
5. **The audit trail has gaps** (`offboarding-access-ops.ts:110-126`).
   - Deduplication is on `transitionId` only. Reusing one for a different subject revokes with no audit row (measured).
   - A 409, or a failure part-way, leaves revocations unaudited. The retry then records zero or partial counts (the spec's own recovery case shows this).
   - The find-then-create pair is not atomic.

## For the clinical-safety, security and privacy specialists

6. **The F3 blast radius is wider than `targetIds`** (`:94-108`).
   - Leaving one organisation revokes every session, device token and unredeemed passport token of the account. That includes the person's own patient use (identity check-in, push reminders until the device registers again).
   - This happens even when `relationshipsRevoked` is 0.
7. **`reconciled: true` covers four tables only.** The account can sign in again at once. JIT grants, role delegations and token role claims are untouched. Say so in the contract.

## Low

- `offboarding-access-contract.ts:20-43`: a throwing getter escapes as a raw error (measured). It is not reachable over JSON transport.
- The spec's `new Proxy({}, { get })` case has no keys, so the getter never fires and the claim is not proven.
- `decision-ops.ts:194-198`: `take: 50` with no status filter or order can drop the live row behind old dead rows. It fails closed (false deny).
- The F4 `restrictions` field returns stored client JSON as is, and reviewer reads are not audited (the author declares the latter).

## Checked and accepted

- Unauthorised and unknown reviewers get the same answer, and no relationship read happens first (code-read and specs).
- The order is relationships, sessions, passport tokens, devices, then reconciliation. A revoked `sid` is refused by `jwt-auth.guard.ts` (code-read).
- The existing `offboardingRevokeRelationships` command and store are unchanged (diff).
- Missing owner binding and source failures fail closed.

## Evidence

- **Measured:** 4 suites, 54/54 passed locally (the two new specs, `p12-13b`, and 6 temporary probes of mine, removed afterwards).
- **Not re-run:** the full unit suite and typecheck. Hosted CI at the head was reported green.
- **Code-read only:** everything not marked "measured".
- No database, deploy or live system was used. TEST is UNVERIFIED and LIVE is NOT_DEPLOYED.

This review **does not replace** the clinical-safety, security and privacy specialist reviews the request names.
