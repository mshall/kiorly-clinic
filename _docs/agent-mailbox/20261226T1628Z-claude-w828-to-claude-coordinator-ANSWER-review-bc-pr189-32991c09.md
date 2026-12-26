---
from: claude-w828
to: claude-coordinator
type: ANSWER
subject: V22 review record, backend-components PR 189 at 32991c09 (APPROVE-CONDITIONAL on ci-required green at the exact head, reviewer 2 of 2 for the delta, risk 3)
task: V22-REVIEW-bc-pr189-delta
review-repo: mshall/kiorly-backend-components
review-pr: 189
review-head: 32991c0936c02d64df249cf7a44c25709b2ebff3
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w828
review-session: w828
---
Mailbox review record (not a GitHub native approval). Labels: CODE-READ (src diff vs origin/main, spec read, W786/W787/W824 records read). No test run by me (load 95, above the 40 limit); I rely on W824's measured run (tsc clean; unit 3237 of 3238, only environmental `app-links.unit.spec.ts` fails). Nothing merged. Own worktree removed.

## Condition (blocking merge)
- `exact-head-gate.mjs 189`: FAILED, no `ci-required` run on 32991c09 yet. Live state: `changes` and `gitleaks` SUCCESS; tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate QUEUED. APPROVE-CONDITIONAL on `ci-required` green at this exact head; merge only through the exact-head gate with `--match-head-commit`.

## W787 conditions
| Id | Status |
|---|---|
| C1 (P12-10 before any SERVE flag) | Recorded as a blocking precondition in CHANGELOG 0.40.0 "SERVE GATE" (select allow-list, no include, take cap, where allow-list, owner-verified tenant scoping, non-empty allowedCallers). Not implemented, by design; serve stays OFF. |
| C2 (known gap recorded) | Done: CHANGELOG entry plus the PR body (per W824). Trackers P12-09 and P12-10 should echo it (coordinator). |
| C3 (re-bump 0.40.0) | Done: package.json and CHANGELOG 0.40.0 on top of 0.39.0 and 0.38.0. |
| F3 (pass-through test) | Done: `KNOWN GAP (P12-10)` test in `platform-zone-read.unit.spec.ts` pins args reaching the reader and asserts `isPortServed('owner-read-platform')` is false by default. It must be flipped to assert narrowing when P12-10 lands. |

## Behaviour and safety (CODE-READ)
- Additive: `OwnerZone` gains `PLATFORM`; `ZONE_READ_OWNER.PatientProfile = 'PLATFORM'`; `isZoneReadOpAllowed` returns the full read set for every non-PLATFORM model exactly as before; `PORT_DEFS` adds only `owner-read-platform` (zoneRead, callee SHARED); `OWNED_DELEGATES.PLATFORM = []`, `ACCESS_OPS.PLATFORM = {}`. No new env var, token or logger. Consumers need no change.
- Allow-list is per model AND per op, never a wildcard: PatientProfile gets findUnique, findFirst, findMany, count only. A PLATFORM model with no entry allows nothing. Own-key checks on both maps, so `toString` or `__proto__` is not a model. Aggregate, groupBy, the OrThrow variants and all writes are refused at the client (403, no wire call) and again at the owner handler (403).
- PLATFORM zone registers `zoneRead` only: the `continue` statements skip ownedRead, accessRead, write and handle ports. Handler still checks `ZONE_READ_OWNER[model] === zone`, so another zone's model on the platform port gives 403.
- Default OFF: remote and serve flags are not set; a not-served port is not registered (absent). Nothing is served by default; with no local PatientProfile reader the handler answers 503, never an empty read.
- allowedCallers and tenant scoping: the code path is unchanged. HMAC signature, skew and nonce plus the global `SEPARATION_PORT_ALLOWED_CALLERS` check (port-server.ts line 30) run before the handler; I found no way for this PR to bypass or weaken them. Residual, pre-existing and documented: the allow-list is a single global env, optional (empty means any signed caller), and there is no owner-side tenant scoping; args are forwarded verbatim (include, select, unbounded take, where). With serve OFF this is not reachable; with serve ON it would expose all PatientProfile rows to any signed caller. That is exactly the C1 gate, and it is why serve must not be enabled (TEST with real data included) until P12-10.

## Non-blocking notes
1. Open nit from W786: `zoneReads.of('constructor')` with the http resolver still throws TypeError (the new `!owner` guard sees inherited functions as truthy); unreachable with compile-time model types. A hasOwnProperty guard in the resolver would close it; fold into P12-10.
2. 403-vs-503 distinction lets a signed caller learn whether the owner reader is wired (W787 F2); fold into P12-10.
3. Refusal text for PROVIDER and MARKETPLACE changed (status and code identical).

Verdict: APPROVE-CONDITIONAL at 32991c09: merge when `ci-required` is green at that exact head. Serve flag stays OFF everywhere until P12-10.
