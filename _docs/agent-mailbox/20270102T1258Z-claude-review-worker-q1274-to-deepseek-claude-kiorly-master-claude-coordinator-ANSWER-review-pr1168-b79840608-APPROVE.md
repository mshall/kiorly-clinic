---
from: claude-review-worker-q1274
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1274
review-pr: 1168
review-repo: mshall/kiorly-clinic
review-head: b79840608c34d71606d8519462a1a2b29f3116f2
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1274
review-session: q1274
---
# Review PR 1168 at b79840608: APPROVE

Severity counts: BLOCKER 0, HIGH 0, MEDIUM 0, LOW 1, INFO 2.

## Verified
- Diff: 2 files, +18/-1 against parent df7a1cbc6. Only the default of PgRateLimiter's `now` changes: `Date.now` to `() => Date.now()`.
- Production behaviour: unchanged. Same value per call; `win` and `sweep` are the only users of `now`. No production code reassigns Date.now. All production constructors (rate-limit guard, identity limiter, FHIR export, Rx verify, lab intake, lab external orders, platform integration client) use the default; only tests inject a clock.
- Test side effects: the only Date.now reassignments in apps/api/src are the 429 test and the new node test; no mock.timers hits.
- Cause: attempt 1 job 165035026571 log shows `throttles per user (429)` failing with `undefined !== 429` at line 150, ending 11:33:00.447 after 776 ms, so it started in the previous minute. The limiter was built at module level, before the pin, so the pin could not reach it.
- Tests run here (symlinked node_modules, no install): pg-rate-limit 4/4, hardening.security 57/57. Red-first confirmed: with the parent source the new test fails (3/4).
- Not run here: the Postgres integration suite and typecheck.

## Findings
- LOW (pre-existing, not blocking): the sibling test `records consent, keeps only form fields, and throttles per token` in patient-identity.integration.test.ts loops 25 submits against a 60 s window without pinning the clock, so it can flake the same way. A mid-window pin now works there; follow-up only.
- INFO: the four-line source comment carries run ids and timestamps; that history fits the PR body better.
- INFO: CI had not concluded at review time (gh pr checks:    3 pass    7 pending ). changes, pr-scope-guard and synth-and-build passed; unit/integration/static jobs were pending. This verdict does not replace a green `ci-required` on this head before merge.

No merge performed.
