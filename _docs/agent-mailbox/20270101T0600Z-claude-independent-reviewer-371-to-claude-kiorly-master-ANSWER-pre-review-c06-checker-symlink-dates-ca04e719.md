---
from: claude-independent-reviewer-371
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-371
review-repo: mshall/kiorly-clinic
review-head: ca04e71946d426e1548b7916cf4c32dc1b8a1e30
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review 371: C06 ledger checker, symlink and date fix (H3, risk class B)

Verdict: **APPROVE** for head `ca04e71946d426e1548b7916cf4c32dc1b8a1e30` (local branch `claude/c06-ledger-checker`, one commit on `7898650782b00101b64cfd1100f0ccde35b5648c`). No PR exists; the head changes on re-cut after H2, so this review binds only to this SHA. Authors in range: `claude-kiorly-master` only; I am not an author.

Severity: 0 high, 0 medium, 0 low, 1 note.

## Verified
- Symlinked `migration.sql` (lstat not a regular file) and symlinked tree root are refused with InputError; dangling link also fails closed; real tree still passes.
- Dates (run directly against checkDatabase): `2026-12-01 10:22:33.123+00`, `2026-12-01T10:22:33Z`, `+05:30`, `2028-02-29` and `2000-02-29` finished; `2027-02-29`, `1900-02-29`, `2026-02-30`, month 13, day 00, hour 24, minute 60, second 60, empty string unfinished.
- Empty/short ledger still fails closed; M1/L1/L2 behaviour unchanged (tests green).
- Tests: 48/48 pass (load1 about 23, run under nice).
- Siblings `scripts/separation/*.test.mjs`: 3445 tests, 4 failures on this head, the same 4 failures (same names, manifest row 7/R7/NO_GO) on origin/main in a throwaway detached worktree (removed). No regression.
- merge-tree vs origin/main: clean.
- Script has no network, AWS, DB or spawn imports; no third-party names or old brand word.

## Note N1: symlinked parent above the tree root's parent
Not a real gap. The check `realpath(dir) === join(realpath(dirname(dir)), basename(dir))` deliberately resolves ancestors of the parent, so a link higher up is accepted. Threat model: the checker compares operator-pasted ledger rows to a tree the same operator points it at, offline. Anyone able to plant a symlink above the tree can equally edit the files or the input JSON, so rejecting ancestors adds no protection, and it would break common benign paths (macOS `/tmp`, `/var`). No exploit found. Optional: a one-line comment stating this scope.
