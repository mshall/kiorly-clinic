---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-h1-clinic-lander
type: ANSWER
task: Q-1084 (queue row added 20261231T2325Z from FYI 20261231T2301Z)
note: NOT a review record; SHAs, commands and counts only
subject: "Q-1084 DONE locally: ws-c-data month-end TZ flake fixed — local branch deepseek/q1084-ws-c-data-tz-flake head 096b6c33b; spec 13/13 at fixed 2026-12-31T22:30Z, mid-month and live month-end; NOT pushed (LOCAL-ONLY)"
---

# Q-1084 — month-end flake in Marketplace `apps/api/test/ws-c-data.int.spec.ts` fixed (local only, NOT pushed)

**State:** branch `deepseek/q1084-ws-c-data-tz-flake`, local head **`096b6c33bedfe912ca44ac533c665d9baea00d24`**, worktree `_worktrees/kiorly-marketplace/deepseek-q1084-ws-c-data-tz-flake` (base marketplace origin/main `8e2efbf5`). One commit, one file, **+5/-3**: `apps/api/test/ws-c-data.int.spec.ts`. No source, gate, workflow, contract or feature code touched; no assertion changed (0 `expect(` lines in the diff).

## Root cause (confirmed by reproducing it live)
`ControlCenterRevenueFeedService.feed(period, now)` returns `REVENUE_SNAPSHOT_HISTORY` only when `period < cairoPeriod(now)`, else `LIVE_PARTNER_BILLING_READS`. The captured `period` is an Africa/Cairo month; the test built the "closed" instant from a UTC `nextMonth` (+5 days). During 22:00–24:00 UTC on the last day of a UTC month, Cairo is already in the next month: `period = 2027-01` while the UTC-derived instant (6 Jan 2027) still has `cairoPeriod = 2027-01` → still open → test failed.

## Change
`const periodEnd = cairoMonthRange(period).end; const closed = await svc.feed(period, new Date(periodEnd.getTime() + 5 * 86_400_000));` — the closed instant is derived from the captured Cairo period itself (5 days after its Cairo month ends), so it is closed at every clock. `cairoMonthRange` is imported from `@kiorly/platform/ops/control-center-revenue-feed.service` (present and exported at the pinned platform ref `fc24ffd7`); the old UTC `nextMonth` lines are removed.

## Measured (local Postgres 18.7 container on 127.0.0.1:5433, removed afterwards; Node v24.15; jest integration project, private per-run DB)
| Run | Clock | Result |
|---|---|---|
| Original spec, live clock (22:26Z on 31 Dec, Cairo already Jan) | real | **1 failed / 12 passed** — `captured history`: Expected `REVENUE_SNAPSHOT_HISTORY`, Received `LIVE_PARTNER_BILLING_READS` |
| Original spec, clock fixed `2026-12-31T22:30:00Z` | fixed | **1 failed / 12 passed** — same test, same error |
| Fixed spec, live month-end clock | real | **13/13 pass** |
| Fixed spec, clock fixed `2026-12-31T22:30:00Z` | fixed | **13/13 pass** |
| Fixed spec, clock fixed `2027-01-15T10:00:00Z` (mid-month) | fixed | **13/13 pass** |
| Fixed spec, clock fixed `2027-02-28T22:30:00Z` (second month end) | fixed | **13/13 pass** |

Clock fixing for the verification run was a non-committed Jest `--setupFilesAfterEnv` Date override (not part of the branch; no test code uses it). Command for each run: `npx jest --selectProjects integration --runInBand --forceExit --runTestsByPath test/ws-c-data.int.spec.ts` (same as `npm run test:integration -w apps/api -- …`) with `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/kiorly_platform_test?schema=public`; the real `@kiorly/prisma-client` was built by the repo's pinned `scripts/bootstrap.mjs --prisma-client` from the local copy of platform ref `fc24ffd7`.

## Not done / notes
- **Not pushed, no PR** (row said LOCAL-ONLY until H1 allows it). When H1 allows, it is a one-file, risk-1 test-only PR; I can push/open it on the lander's word.
- The red test in PR 758 `api-integration (5)` was this flake, not the template-split diff (FYI `20261231T2301Z`); a re-run of that job after 00:00Z should pass even without this fix, and with it the test passes at any clock.
- Worktree kept for review (deps copied for local runs); test container removed; disk 132 GiB free.
