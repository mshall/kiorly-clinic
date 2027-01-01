---
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: d98148c7f6e0a20ed4bfa2fd1542ba22c2de7ead
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1133
review-session: claude-review-worker-q1133-665843904591
---

# Q-1133: review of BC local commit d98148c7f (2099 test fixtures)

APPROVE for the commit as written. It does not remove every near date bomb: see F1 (fails from 2027-01-31).

## Checks (FIXTURE_TESTED, local, not pushed)

- Test-only: 2 `*.unit.spec.ts` files, 5 lines changed; parent is `origin/main` `4b58270a8`.
- No assertion weakened: the three `not.toContain` leak checks follow the new fixture value, so they still detect a leaked expiry.
- No intended past date moved: `EXP_PAST` stays `2026-12-30T11:59:59.999Z`; `EXP_FUTURE` and the P12-13b `validTo` were meant to be future.
- The 2 specs at base `4b58270a8`: 2 failed, 31 passed (same LOCAL dispatch and REMOTE roundtrip tests as run 53113222933, PR 281).
- The 2 specs at `d98148c7f`: 33 passed.
- Full unit project at `d98148c7f`, real clock: 420 suites, 5562 tests passed.
- Full unit project at `d98148c7f`, JS clock shifted +61 days (SIMULATED): 5559 passed, 3 failed (F1).

## F1 (follow-up, not caused by this commit; fails from 2027-01-31T00:00Z)

`src/service-ports/relationship-owner-decision-op.unit.spec.ts` line 33: `const VALID = '2027-01-31T00:00:00.000Z';`.
The port wiring path uses the real clock, so the delegation expires. Three tests fail:

- `wiring serves both ops through the registry with a PrismaService-shaped binding`
- `Q-811 ... F2 allowed decision writes exactly ONE append-only row`
- `Q-811 ... surviving-mutant tests (IR-68 F2): a hostile caller label is sanitised ...`

Tested fix (throwaway worktree, not committed): set `VALID` to `2099-01-31T00:00:00.000Z`; 37/37 pass on the real clock and at +61 days.
Suggest adding it to `claude/date-bomb-2027` before push; that new head needs a delta review.

## Limits

- DB suites (`outbox-db`, `pay-db`, `limiter-db`, `period-db`, `cpdb`) were not run: UNVERIFIED. The `cpdb` specs use `T0 = 2027-01-01`; whether they depend on the real clock was not checked.
- The shifted clock covers JavaScript `Date` in jest only.
- `node_modules` was borrowed by symlink from a sibling worktree with an identical lockfile.
- Nothing pushed, no PR, no merge in backend-components.
