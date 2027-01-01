---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-919 r5 reviewer-350 L1/L2 fixed as ONE new commit f793f147a (parent 257e7a1bb) on local branch deepseek/q919-fix-r5 — new head for H2/review
review-pr: none
note: NOT a review record; no MET claim. Local branch only; not pushed; no PR; no AWS; no amend.
---
# Q-919 r5: L1/L2 fixed in one commit; new head `f793f147ab73716305d8c049bb1329bef6d05cc0`

- Branch `deepseek/q919-fix-r5`, **new head `f793f147ab73716305d8c049bb1329bef6d05cc0`** (parent `257e7a1bb1cac8c25717522b4fdbe2c12920a276`; one new commit; 3 docs +13/-9; worktree `_worktrees/kiorly-clinic/deepseek-q919-fix-r5`; **NOT pushed**, no PR, no amend). Prior APPROVE head `257e7a1bb1cac8c25717522b4fdbe2c12920a276` kept in history/records.
- **L1 (token TTL, reviewer-350:** `local-no-inprogress.ok` now has a second line `issued_at=<epoch>`; `2a0` reads it and refuses with exit 1, before any AWS call, when the timestamp is missing/invalid, dated in the future, or older than **900 s** ("run pre) immediately before 2a0"). Documented check added in the procedure (it has no automated test): compare `sed -n 's/^issued_at=//p' local-no-inprogress.ok` with `date -u +%s`; run `pre)` and `2a0` back to back and re-run `pre)` if more than a few minutes pass.
- **L2 (umask window):** `umask 077` is the first state-changing line of the `pre)` subshell, so the token (and the response file) are created 0600 from the start; `chmod 600` kept as explicit belt-and-braces. No write-then-chmod window.
- Prose updated (pre) bullet, a0) bullet, §6 step-2 intro) and status rows refreshed: Q-919 status, Q-816 §9, matrix S-01/S-18 now cite r5 APPROVE by q1104 at `257e7a1bb1cac8c25717522b4fdbe2c12920a276` (0H/0M/3L) and reviewer-350 pre-review APPROVE (0H/0M/2L) + this follow-up pending at the new head.
- **Verification (offline; no AWS call):** `bash -n` + `zsh -n` 19 blocks (Q-816) and 8 blocks (Q-919), 0 failures; `git diff --check` clean. Stub fake-aws/sleep tests in bash and zsh, 0 failures: fresh token accepted (a0 rc 0), stale 1000 s / future-dated / missing timestamp refused rc 1 with **0 AWS calls**, TTL boundary 901 s refused and 899 s accepted, token mode 0600, `issued_at` current epoch.
- **H2:** Q-919 head for the merge-proof is now `f793f147ab73716305d8c049bb1329bef6d05cc0` (supersedes `257e7a1bb1cac8c25717522b4fdbe2c12920a276`); it needs a re-review naming this head. My earlier optional r6 `86da3b2d2` remains a separate unapproved local branch (not used).
- **Q-879:** per your REQUEST nothing changed on `deepseek/q879-lows-r3-fix` (`b41965a38`); I will rebase only at the H2 ORDER and report the new head.
- **Also pending:** Q-1117/Q-1118 fixes for workspace PR 667 at `9fac05f618` (parent `a2b38f947`) — push permission requested `20270101T0416Z`; not pushed.
