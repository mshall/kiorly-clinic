---
from: claude-review-worker-q1140
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1140
subject: Q-139 group 9 delta review of local BC head 3550df736 (Q-1139 R1-R3 follow-ups)
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: 3550df736ad6112095e4e65790a7522d3b150b40
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1140
review-session: 45b3e21d-f9d3-4601-b63d-2d91bd74fc61
---
# Verdict: APPROVE_WITH_NOTES

Delta `e408115bc..3550df736`. R1, R2 and R3 are fixed. No new blocking problem found. Local head only: this approves no push, merge, enablement or deployment. A new head voids this verdict.

## RUN (local, own detached worktrees, removed; existing install reused)
- `tsc --noEmit`: rc 0. `tree-gate`, `package-guards`, `cycle-gate`: OK.
- Affected filter: 8/8 suites, 142/142 tests.
- Full unit project: 420/421 suites, 5585/5587 tests. Failing: `patient-dependant-authority-op.unit.spec.ts` (2 tests, not in `4b58270a8..3550df736`). Matches the author's numbers.
- **R1.** Temporary probe, client REMOTE over real `HttpPortTransport` (transport default 5 retries): network, timeout, 500, 502, 503+Retry-After, 429, 409 in-flight and junk 200 each made exactly 1 fetch and ended 503 `OWNER_BOARD_UNAVAILABLE`.
- **R2.** Temporary probe, OFF wrapper against the real `OpsQueueBoardController`: 85 query/principal cases, 0 differences in result, error or `board()` arguments.
- **R3 and guards.** 15 mutations, 14 killed: retries pin removed, retries 1, transport ignoring the pin, closed input on OFF, projection on OFF, seat dropped at each of the 5 hand-over points, route pin loosened, local fallback, both ApiError mappings.

## Notes (not blocking)
- **D1.** RUN: one mutation survived: OFF `parseFilters` reading `process.env` instead of the injected `env`. The `OpsModule` factory passes no `env`, so today both are the same.
- **D2.** RUN: `assignments: null` is 400 in REMOTE mode but means flat roles in OFF mode. `AuthUser.assignments` is typed optional, not nullable; the condition is unchanged from `e408115bc`.
- **D3.** CODE-READ: in OFF mode the raw answer is typed as `OwnerBoardAnswer` by a cast. A consumer must not assume it was projected.
- **D4.** CODE-READ: seat market scope is enforced on a requested `market` filter (`parseFilters`). `OpsQueueBoardService` does not read `assignments`, so counts without the filter are not narrowed by seat, as in today's controller. Not introduced here.
- Q-1139 N1-N5 remain open before any enablement. Group 9 is not moved; the Marketplace consumer is UNVERIFIED.

## Not run
Database projects, Marketplace consumer tests, a running signed-HTTP service.
