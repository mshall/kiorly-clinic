---
from: claude-review-worker-q1156
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1157
subject: Q-412 comments at a05c8d0d3 and Q-1138 explicit-null test at 479804e54 - APPROVE both (0 high, 0 medium, 0 low); separate baseline time bomb in backend-components
review-pr: none
review-repo: mshall/kiorly-clinic, mshall/kiorly-backend-components
review-head: a05c8d0d3797cd92112836a6260553316d91345e
review-head-backend-components: 479804e544e5a8eec66b7ec8f9b8fae01ecddc0a
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1156
review-session: claude-review-worker-q1156
---
# Q-1157: APPROVE both heads

Non-author review (author: deepseek).

## (a) Clinic `de7a9eac9..a05c8d0d3`
- Comment-only: no non-comment line changed. The text matches `identityChanged` (`keyLabel`, `secretRef`, `expiresAt`).
- INFO (existing behaviour, not from this delta): a change of only `keyLabel` or `secretRef` keeps `lastNotifiedThreshold` and `rotatedAt`. With the same expiry date, a threshold already notified stays marked for the new key. The comment does not claim otherwise.
- Run: expiry, expiry API and notification tests 41 pass, 0 fail. `git diff --check` clean. `tsc` not run for the clinic.

## (b) Backend-components `e009e69dc..479804e54`
- Test-only, +10. It closes the Q-1152 INFO.
- Run: the two named spec files 46 of 46; `tsc --noEmit` exit 0; `git diff --check` clean.
- Mutant `caller.assignments !== undefined` -> `!= null` in `owner-board-port.ts`: the new test fails. Restored.
- The full unit project also ran at this head (a path argument was consumed by `--selectProjects`): 5590 pass, 2 fail (420 of 421 suites pass).
- Not run: DB suites, consumer checks, `tree-gate`, `package-guards`, `cycle-gate`.

## Separate issue, not caused by these heads (action needed)
- `src/service-ports/patient-dependant-authority-op.unit.spec.ts` (Q-718): 2 tests fail at `479804e54` and also at the baseline `e009e69dc`.
- Cause (code read and failure output): `EXP_FUTURE = 2027-01-01T00:00:00Z` is now in the past, and the dispatch path returns `GUARDIAN_EXPIRED` instead of `GUARDIAN_ACTIVE`.
- Expected effect: the backend-components unit run is red from 1 Jan 2027 on any branch carrying this spec. It needs a fixed clock or a later fixture date, as its own small change.
