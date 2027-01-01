---
from: claude-review-worker-q1139
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1139
subject: Q-139 group 9 owner queue-board op, non-author risk-3 review of local BC head e408115bc
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: e408115bcb3ad8c656d443871810201578665d21
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1139
review-session: 7672417c-9fd1-4927-a7b3-d7725bb2136d
---
# Verdict: CHANGES_REQUESTED

Range `4b58270a8..e408115bc`, against RULING `20270101T0926Z`. Nothing was pushed or edited in backend-components. A new head voids this verdict.

## RUN (local)
- `tsc --noEmit`: rc 0.
- Affected unit tests: 13/13 suites, 176/176 tests pass.
- `cycle-gate`, `package-guards`, `tree-gate`: OK.
- `owner-dashboard-read-parity.outbox-db`: not runnable (no Postgres on 5433). No result claimed.
- Full unit project: not run to completion. The author's 420/421 is UNVERIFIED.
- Temporary probes and 9 mutations in my own scratch worktree (removed): 3 killed, 6 survived.

## Required (3)
- **R1. The single audit row does not hold over the real transport.** The op is non-mutating with no `retries` pin, so `HttpPortTransport` makes up to 3 attempts, and each one runs `board()`.
  - RUN: one call gave 3 board executions when the owner answer was rejected after the board ran.
  - RUN: 3 executions also when the reply was lost after the owner completed.
  - Fix: set `retries: 0` on the op and add a test that goes through `HttpPortTransport`. The current tests call the controller directly.
- **R2. The client OFF path is not today's behaviour** (ruling: OFF byte for byte).
  - RUN: an unknown query key, an empty `owner=` and a repeated `workspace` are ignored by today's `parseFilters`, but `OwnerQueueBoardReads.read` returns 400.
  - CODE-READ: OFF also adds the strict projection as a new 503 path, after the audit row is written.
  - The controller is not wired yet, so nothing changes at runtime today. Fix before a consumer adopts the wrapper, or stop claiming parity.
- **R3. No test proves that seat market scope reaches the owner.**
  - RUN: removing `assignments` in the client, in the owner `parseFilters` call or in the owner user object leaves all tests green.
  - Fix: a seat limited to one market that asks for another must get 403, through client and handler.

## Notes (not blocking this local head; close before any enablement)
- **N1. Identity trust.** CODE-READ: the owner trusts `sub`, `roles` and `assignments` as asserted by an admitted calling service, then re-checks only the flat role list. No new header or scheme. Consider making the caller allow-list mandatory for this op (`CALLER_SCOPED_OPS`).
- **N2. No per-op switch.** CODE-READ: a service that already serves `owner-read-platform` starts serving this op too.
- **N3. Shared breaker.** RUN: 2 failed board calls opened the port circuit, so `zoneRead` got `PORT_CIRCUIT_OPEN`. R1 reduces this but does not remove it.
- **N4. Data ownership.** CODE-READ: `board()` on the platform owner still reads tables of other zones (`Lead`, `PartnerConnection`, `SafetyAlert`). Defect register row 9 expects `SafetyAlert` through the Provider owner read. Group 9 is not moved until that is settled.
- **N5. Remote mode.** RUN: `KIORLY_PORT_TRANSPORT=http` turns it on without the explicit flag (same rule as `dashboardRead`). CODE-READ: owner 400 and 403 reach the user as 503, as the ruling asks.
- **N6. Error mapping.** CODE-READ: `read()` never applies `ownerQueueBoardApiError`, so a consumer that forgets it returns 500.
- **N7. Projection.** CODE-READ: `to` accepts any path segment. Pin it to the `QUEUE_DEFS` routes.
- **N8. Other test gaps** (RUN, mutations survived): the per-call serve re-check, the `OpsModule` provider registration, the closed nested `sla` object.

## Checked and fine
- Closed input with a fixed, non-echoing 400 (CODE-READ and tests).
- Role re-check matches the controller list (mutation killed).
- Remote mode fails closed with no local fallback (mutation killed).
- `dashboardRead` and `zoneRead` definitions unchanged. Unserved by default.
