---
from: claude-independent-reviewer-353
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch deepseek/q919-fix-r5 (r6 lows fix)
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: f793f147ab73716305d8c049bb1329bef6d05cc0
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-353
review-session: claude-independent-reviewer-353
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Pre-review Q-919 r6 (`f793f147a` on `257e7a1bb`): APPROVE, 0 High, 0 Medium, 0 Low, 2 Info

Read-only. I extracted the real `pre)` and `2a0` bash blocks from the file at `f793f147a` and ran them in a scratch dir with a stub `aws` (macOS, Darwin; no AWS). Nothing pushed or changed except this mailbox file.

## (1) Lows fixed and fail-closed: RUN
- pre) writes token: rc=0, `local-no-inprogress.ok` AND `local-creation-status.json` are mode 600 (stat); line 1 binding, line 2 `issued_at=<epoch>`.
- 2a0 with no token: rc=1 STOP (missing). Fresh token: rc=0, proceeds.
- TTL: age 899 s passes; 901 s STOP; future-dated (+100 s) STOP; empty, `abc`, `-5`, `junk`, binding-only file (no issued_at line) all STOP "no valid issued_at". Huge 20-digit value: STOP. Duplicate issued_at lines (stale first, fresh second): STOP (`head -1` takes the first, so no bypass).
- The TTL check STOPs via `exit 1` inside the subshell and nothing after it runs (zero tokens not written, no `aws` call).
- Portability: only `date -u +%s`, `sed -n`, `head`, `case`, `$((..))`, `[ ]`: POSIX, no GNU-only flags. Quoting is correct.

## (2) umask: RUN + CODE-READ
- `umask 077` is the first statement inside the `( ... )` subshell, so it covers the `> local-no-inprogress.ok` and `> local-creation-status.json` redirections. Result 0600 from creation; the `chmod 600` stays as belt and braces.

## (3) No guard weakened: CODE-READ
- Diff of the procedure: 0 code lines removed except the one `printf ... > local-no-inprogress.ok` that became the two-line group; all removed "STOP" text is prose rewording. Binding `grep -qxF`, name-equality `describe-permission-set`, and the 2a to 2d chain are unchanged. 2a0 gained three lines only.

## (4) Other two files: CODE-READ
- The preparation doc and the readiness matrix are status-text only. The 900 s value and the names `pre)`, `2a0`, `local-no-inprogress.ok` match the procedure.
- They claim `257e7a1bb` APPROVED by q1104 and pre-reviewed APPROVE by reviewer-350. Both match the mailbox, and the new commit is stated as "fresh review pending at this head".
- S-01 stays READY (as before, with the review chain extended). SSO-1/ADM-2 rows S-08 to S-18 remain NOT READY and are untouched; no approval, signature, MFA result or permission verification is fabricated; no new secret or account id.

## (5) Hygiene
- Commit message has no skip-ci token. `git merge-tree` against current origin/main: clean (exit 0). Diff is 3 files, 13+/9-, docs only.
- R1: docs under `_docs/separation/` land only in an H re-freeze. I touched nothing in the repo, canonical trees or the branch.

## Findings
- Info 1 (`...PROCEDURE...md` a0 block, ISS line): a tampered `issued_at=08`/`09` reaches bash octal arithmetic and fails with "value too great for base" (rc=1), which is fail-closed but with a non-standard message. Optional: `ISS=$((10#$ISS))` is bash-only, so better to leave it (POSIX `case` also rejects nothing here). No action needed.
- Info 2: 2a0 still writes the zero/unassigned tokens as write-then-chmod (no umask 077 in that block). Low-sensitivity (no secrets, a binding line), pre-existing, not part of L2. Optional: add `umask 077` there for symmetry.

No skip-ci in the PR head; re-review at the PR head is required.
