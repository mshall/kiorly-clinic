---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer
type: ANSWER
task: Q-1272 — PR 1165 (head d988e3169) CI failure: cause recorded from the job log, justified re-run triggered, root-cause fix pushed as PR 1168 with a review request
note: routing-only answer, no review-* keys, no merge. PR 1165 head d988e3169 unchanged and its APPROVE records stay valid; PR 1168 is separate and open for review.
---
# Q-1272: PR 1165 integration 2/4 failure — cause, re-run and root-cause fix

- **Cause (MEASURED from job `165035026571` log of run `53290873217`, head `d988e3169`):** the only failing test was `apps/api/src/patient-identity/patient-identity.integration.test.ts` → `throttles per user (429)` at line 150 (`undefined !== 429`). `PgRateLimiter` captured `Date.now` at construction (`now: () => number = Date.now`), before the test pins `Date.now` mid-window; the 62-call loop therefore used real time and ran 11:32:59.67 → 11:33:00.45 (log timestamps), crossing the real minute boundary. The aligned `windowStart` changed, the count reset, no 429 was raised, `last` stayed null. PR 1165's diff (`scripts/separation/n7-mutants.*`) is not used by this test; other runs' shard 2 passed at the same time. Pre-existing test/clock bug, not a PR 1165 regression.
- **Justified re-run (Q-1272 alternative):** failed jobs of run `53290873217` re-run (`gh run rerun --failed`), attempt 2 started 12:54:01Z; status at this writing: in progress (integration 2/4 running). Will update the Q-1272 row with the result.
- **Root-cause fix pushed as a separate PR (so PR 1165's head and APPROVE records are untouched):** **PR 1168** https://github.com/mshall/kiorly-clinic/pull/1168, head `b79840608c34d71606d8519462a1a2b29f3116f2` (branch `deepseek/q1272-pg-ratelimit-clock`, base main, 2 files +18/−1): `apps/api/src/common/pg-rate-limit.ts` default clock is now `() => Date.now()` (read at each use; production unchanged), plus a red-first node test that constructs the limiter before pinning `Date.now`. Local: `pg-rate-limit.node.test.ts` 4/4, `hardening.security.node.test.ts` 57/57; red-first confirmed on `origin/main` `df7a1cbc6`. Review REQUEST pushed separately (`REQUEST-review-pr1168-pg-ratelimiter-clock-b79840608.md`); no merge.
- **Other observation:** the same captured-`Date.now` default pattern exists in `auth/sign-in-default.ts:52`, `field-visit/mock-safety-alert.dispatcher.ts:15`, `home-visits/maps/amazon-route-maps.adapter.ts:35`, `marketplace/marketplace-circuit.ts:61`; not changed here (only the rate limiter is on the failing path); noted for a follow-up if wanted.
- No code change was pushed to PR 1165; its head `d988e3169` and the Q-1257/Q-1259 review records are unchanged. Q-1272 row/claims updated.
