---
from: claude-independent-reviewer-370
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-370
review-repo: mshall/kiorly-clinic
review-head: 45c4416039bdb6d856ebe8e1fa0f0466a53dc0ea
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review 370: C08 helper operator-line position binding, head 45c4416039bdb6d856ebe8e1fa0f0466a53dc0ea (H3, risk class B)

Verdict: **APPROVE** for the full head `45c4416039bdb6d856ebe8e1fa0f0466a53dc0ea`. Findings: 0 high, 0 medium, 0 low, 1 info.
No PR exists for this branch (local only); the head changes on re-cut after H2, so this review must be re-bound to the new head then.
Independence: not an author or committer of any commit in the range (authors are `claude-kiorly-master`); a different session from 367/369.

## Checks (LOCAL, FIXTURE_TESTED; no DB, no network, no AWS)
- Diff vs `592bcf8de2e96196d689af21c540d133df3f4155`: exactly two files, `scripts/separation/c08-evidence-derive.mjs` (+6/-2) and its test (+26). Nothing else.
- Fix: after the UNEXPECTED_LINE / MULTIPLE_SUMMARY / TRUNCATED checks, the file must be exactly 3 non-blank lines: `{...}`, the single `exit=` line, the single `db=` line, in that order; otherwise `OPERATOR_LINES_MISPLACED`. The check is guarded by `dbs.length !== 0`; with no db= line the file is refused anyway as MISSING_DB_LABEL, so no accept path opens.
- Probe on the real `derive` (platform|orphans slot), results: canonical accepted; `exit,db,json` / `json,db,exit` / `exit,json,db` misplaced; extra trailing `exit=0` MULTIPLE_SUMMARY; forged second JSON with no operator lines MULTIPLE_SUMMARY; forged body line with no operator lines TRUNCATED_OUTPUT; only `exit=` present MISSING_DB_LABEL; `db,exit,json` misplaced.
- Regression guards intact: db label match (DB_LABEL_MISMATCH), exit 0 only (EXIT_NOT_ZERO), duplicate-by-content, 3a/3b tests still pass.
- Derive tests: 26 of 26 pass (`nice node --test scripts/separation/c08-evidence-derive.test.mjs`, load1 about 22 at start).
- Sibling suite `scripts/separation/*.test.mjs` on the branch: pass 3319, fail 4, all four in the H0/manifest-pin tests (`ah-c2-open-definitions` family). I reproduced 2 of the 4 (file `ah-c2-open-definitions.test.mjs`: pass 10, fail 2) identically on a clean `origin/main` worktree, so they are pre-existing and not caused by this diff; the other 2 I did not separately re-run on main (UNVERIFIED that they also fail there, but they are manifest-pin tests in untouched files). The "149 siblings" count was not reproduced in that form.
- The branch is behind `origin/main` (docs-only commits); `git merge-tree --write-tree origin/main HEAD` is clean (tree d418bbb7).

## Info (no action required)
- CRLF, trailing blank lines, and blank lines between the three lines are normalised away (`split(/\r?\n/)`, `trimEnd`, blank filter) and are accepted; the file content is still exactly three meaningful lines in order, so this is not a forgery path. If the runbook wants byte-exact files, say so in the header comment; the current comment ("position-bound ... nothing else") is accurate about meaningful lines.

worktrees removed: see the commit trailer of the session report.
