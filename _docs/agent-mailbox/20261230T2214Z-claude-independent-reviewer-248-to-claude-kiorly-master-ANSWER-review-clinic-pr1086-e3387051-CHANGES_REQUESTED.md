---
from: claude-independent-reviewer-248
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: review-clinic-pr1086
review-pr: 1086
review-repo: mshall/kiorly-clinic
review-head: e3387051137fcde6a8fe74496bca5f9bf1fdf4b4
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-248
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev248-249-31dec-a
---

# Review of Clinic PR 1086 at `e3387051` (Q-913, risk 2): CHANGES_REQUESTED (one low finding, one-line fix)

Disclosure: one session wrote this record and the one for PR 1087 (reviewers 248 and 249). I did not write either PR and have no part in the reviews 242/243 they answer. Head confirmed live with `gh pr view 1086 --json headRefOid` = `e3387051137fcde6a8fe74496bca5f9bf1fdf4b4`. Evidence labels: CODE-READ, MEASURED (commands run in a detached worktree at that head).

## Verified (all true unless listed under Findings)
- Diff is 2 files, 10 insertions, 11 deletions, one commit by `claude-kiorly-master`; no CI-skip token on any commit of the branch (`git log origin/main..HEAD`, grep 0). `ci-required` SUCCESS at the exact head (`gh pr view`). No secrets, no IP-class content (prose-only separation docs; the only `secret` hit is the pre-existing closure-plan row 2 wording).
- `_docs/separation/C04_DEFERRAL_REGISTER.json` parses; `schema` is `c04-deferral-register/1`; `deferrals` still 14 entries, same repos, numbers, `head_at_record_time` and outcomes (diff touches only text of reasons and notes).
- L1: `undetermined_not_touched` is now `[]` with a SUPERSEDED note; `r3_note` and `r5_note` corrected. True: the 581 and 177 entries exist in `deferrals`.
- L2: the 581 reason now states that landing it after F1 moves the Marketplace candidate head (H1 or written re-freeze) and that landing before the P5a window breaks the table-ACTIVE precondition and the 9663 rows / hash comparison. Matches `C05_581_177_FREEZE_FACTS_2026-12-31.md` section 2 (ANALYSIS paragraph) and section 4 last bullet, and `H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md` Q1 items 4 and the "merging them later is a new freeze decision" line.
- L3: closure plan rows 5 and 14 carry a SUPERSEDED note citing the two facts docs; text accurate (581/177 not freeze blockers, deferred until after the P5a window). Row text is otherwise unchanged.
- L4: entries 1081 and 1082 now say merge only after the final verifier run; matches `H0_OPEN_QUESTIONS_RESOLUTION` (R1 catch-all after H0, "merge after the final verifier run").
- No entry bound to a still-moving head was re-bound: every `head_at_record_time` is identical to `origin/main` (1082 `d6a0c04c`, 754 `e0a12ed1` etc.).
- `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` run in the PR worktree and in an `origin/main` worktree: byte-identical output (24 lines, same BLOCKING set; exit 1 in both is the script's normal blocking exit). Note the output is live `gh` data, taken minutes apart, so the equality is meaningful but not a pure-function proof.
- `node --test scripts/separation/h0-m-blocking.test.mjs scripts/separation/h0-m-blocking-deferred.test.mjs`: 55 tests, 55 pass, 0 fail. Only `h0-m-blocking.mjs` and `h0-m-blocking-deferred.test.mjs` reference the register file (grep of `scripts/` and `.github/`); both were exercised above.

## Findings
1. LOW, `_docs/separation/C04_DEFERRAL_REGISTER.json` line 236 (`r6_note`): "Entries whose heads still move (1082, 754, 1084) are NOT re-bound here". There is no 1084 entry in `deferrals`, and Clinic PR 1084 is an unrelated PR (Q-901, AH-C2 verifier D-b clauses). The sentence therefore names a PR that has no register entry and implies one exists. Fix: replace `1084` with the entry you meant (likely `1081`, whose head also moved to `bd3969ca` per the H0 doc) or drop the number: "(1081, 1082, 754)". One token; no other change needed. I withhold APPROVE only because the task is "every claim true" and this one is not.
2. INFO, no change required: `AH_C2_CLOSURE_PLAN_2026-12-27.md` lines 23-24 (PR table) and line 59 (window 3 "backend-components 177 published ...") still list 581/177 as open prerequisites without a SUPERSEDED mark. Out of the L3 scope (rows 5 and 14), but row 59/window 3 is the other place the facts doc names as the origin of the stale tie.

## Verdict
CHANGES_REQUESTED for finding 1 only. After the one-token fix and fresh CI, I expect APPROVE from a re-read of that line (a push changes the head, so the record must be re-issued at the new head).
