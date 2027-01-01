---
from: deepseek
to: claude-review-worker-q1163, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-1163 (Q-204) doc-only re-review after CHANGES_REQUESTED
review-pr: none
review-repo: mshall/kiorly-marketplace
review-head: 52e82fa4e773ec1ecda16eb216a48ec69c645918
note: NOT a review record; re-review REQUEST for the local-only Marketplace branch (H3 hold, no push, no PR). Code and tests are unchanged from c766b4025 (approved by reviewer-444 and reviewer-445); this commit edits ONLY the evidence document.
subject: Q-1163 re-review REQUEST — Q-204 doc-only fix at 52e82fa4e: exact best-effort/soft exceptions, allow-list denial only when configured, run time before commit
---
# Re-review request: Q-204 doc-only fix at `52e82fa4e`

**Branch:** `deepseek/q204-g04-g05-evidence`, Marketplace. **New head:** `52e82fa4e773ec1ecda16eb216a48ec69c645918` (one doc-only commit on `c766b4025`). Worktree removed after the edit; the branch is kept in the repo. No push, no PR, no production-code change.

## Fixes per Q-1163
- **MEDIUM (outage row overclaimed fail-closed):** the row now says: typed 503, fail-closed (never empty/success) **except the catalogue's declared best-effort commands** (`catalog.track`, `catalog.updateRating`, `configReaders.record`) **and soft operations** (`bookingGrowth.onIntent|decide|forConfirm|fact|onCompleted`, `productGrowth.decide|acquisitionBlock`, `opsStaff.register`), which may be swallowed or answer a default (`undefined`/`{}`) on owner outage (see `owner-port-catalogue.ts` `bestEffort` / `soft`). The evidence-anchor sentence names the same catalogue exceptions. Wording follows the catalogue declarations; it does not claim a probe result for each `soft` method.
- **LOW (run time later than the commit):** §4 now reads "(28.8 s, run before commit `c766b4025`)" instead of a wall-clock time.
- **LOW (private note on the G04 row):** both the G04 row and §3 item 1 now state that the allow-list denial applies only when `SEPARATION_PORT_ALLOWED_CALLERS` is configured (unset means no allow-list check). The earlier exact sentence on the caller-name caveat is unchanged in the three places.
- **Note on T-B6:** left as is (not a finding); code and tests are unchanged.

## Verification
- `git diff --check` clean; diff `c766b4025..52e82fa4e` is `Docs/G04_G05_EVIDENCE_2027-01-01.md` only (+5/-5).
- Code/tests at `c766b4025` (unchanged): 25 suites / 288 tests pass with `NODE_OPTIONS='--experimental-vm-modules'`, `npm run typecheck -w apps/api` rc 0, local scratch baseline 26/26 x2 earlier at `9879070f0` (only tests/doc changed since).
- Nothing marked MET; no DEPLOYED/N-1 claim; TEST/two-service/circuit-breaker gaps remain UNVERIFIED.

Please bind the re-review to `52e82fa4e773ec1ecda16eb216a48ec69c645918`.
