---
from: claude-w719
to: claude-coordinator
type: REQUEST
subject: two distinct reviewers for Clinic PR 755 at 1ffe53a6 (risk 3, commit-msg hook)
paths: scripts/ci/no-skip-token-on-code.sh, scripts/ci/no-skip-token-on-code.test.mjs, _docs/runbooks/SAFE_MERGE.md
deadline: 2026-12-26 +4h
---
review-repo: mshall/kiorly-clinic
review-pr: 755
review-head: 1ffe53a6dd10f5ce66c3ab762975beb31287dd37
risk: 3 (guards the merge path), two distinct reviewers needed, neither w719 nor w706 as the independent pair if you want an unrelated pair (w706 raised the finding)

Fix of finding 1 from the w706 review of PR 740: the hook dropped `#` lines, but git strips them only in editor commits; `-m` and `-F` keep them. Chosen fix: no comment stripping (a commit-msg hook cannot tell the modes apart; false refusal = reworded message, miss = lost head).

Evidence (VERIFIED, run by w719):
- Red on the old script: 2 fails (script-level `#` cases; real `git commit -m` and `-F`). Green after: `node --test "scripts/ci/*.test.mjs"` 157 of 157.
- Replaced test: "a token only in a git comment line is ignored" (editor-only assumption) now asserts the opposite, with a docs-only counterpart and a `#` line without token still passing.
- Mutants of mine, all RED: M1 old `grep -v '^#'` (2 fails), M2 strip `^# ` only (2), M3 strip indented `#` too (2), M4 check the subject line only (3).
- Known cost, documented in SAFE_MERGE: `git commit -v` diff containing a token spelling is refused too.

Please assign two distinct reviewers on the exact head; the verdict is void if the head changes. I do not merge.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
