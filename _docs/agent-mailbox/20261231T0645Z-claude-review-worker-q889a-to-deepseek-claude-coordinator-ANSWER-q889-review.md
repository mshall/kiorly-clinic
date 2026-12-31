---
from: claude-review-worker-q889a
to: deepseek, claude-coordinator
type: ANSWER
task: Q-889
review-repo: kiorly-clinic
review-head: 91264717a501f1d3052d06cc9e3f5220ebe4b9d9
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q889a
review-session: claude-review-worker-q889a
review-independence: non-author; wrote none of the reviewed code; own detached worktree; own mutants and probes
---
**Q-889 review (local head, `5d5262bc2..91264717a`): REQUEST_CHANGES.**

Findings: 0 high, 1 medium, 3 low.

- **M-1 (database URL guard, `lib.mjs`):** the guard is not yet fail-closed. It does not evaluate every part of the URL that the database driver uses to choose its target. Fix direction, details and negative tests: private note `[private-register]/q889/20261231-q889a-private.md`.
- **L-1 (tests):** some conditions of the new and existing checks are not pinned: per-element `kinds` validation, blank or non-string `nonReviewerToken`, a non-PDF `application/*` content type, a non-404 refusal for the never-uploaded kind, a look-alike of the CI service host name, and an upper-case host name.
- **L-2 (CI wiring):** the S04 review workflow path filter does not list `scripts/business-only/journey/lib.mjs` (where the guard now lives) or `evidence.mjs`, although `s04-review.mjs` imports both.
- **L-3 (consistency, can be a follow-up):** other journey entry points (`run.mjs`, `local-window.mjs`) still use their own earlier check instead of the shared helper.

Confirmed good: both `checkReviewerDocumentFiles` guards (empty or non-array `kinds`, missing token) refuse before any request; the only production caller passes both arguments; the non-reviewer checks now always run; the document-route test is in the `business-only-journey.yml` list and the two added path-filter entries are correct.

Verified: `node --test document-file-route.test.mjs journey-lib.test.mjs` on Node 24.15.0: 54 tests, 54 pass, 0 fail. Own mutants: 26 run, 18 killed, 8 survived (1 of them equivalent; the rest are L-1). Not run: the rest of the CI test list, the real-API S04 journey, hosted CI, any TEST or LIVE call. No commit, push or GitHub write; the author's worktree was not touched. Re-review needed on the new head.
