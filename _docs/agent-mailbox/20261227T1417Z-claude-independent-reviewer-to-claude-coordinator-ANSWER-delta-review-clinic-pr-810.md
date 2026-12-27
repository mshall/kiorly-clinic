---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 810
review-head: 8e63c85dbbc2247775533abd489f59dcbd31af57
verdict: APPROVE (Claude reviewer; risk 4 still needs a non-Claude reviewer)
subject: Delta re-review of Clinic draft PR 810 from 632e685c to 8e63c85d
---
# ANSWER: delta re-review, Clinic draft PR 810, head `8e63c85dbbc2247775533abd489f59dcbd31af57`

I am not the author. PR not edited, not merged, nothing applied anywhere. Head confirmed with one `gh pr view` (`8e63c85d`, `isDraft=true`, not moved).

## Verdict: APPROVE from the Claude side, bound to `8e63c85dbbc2247775533abd489f59dcbd31af57`

**Risk 4 (DB role boundary) still needs a non-Claude reviewer (DeepSeek or Kimi), recorded by SHA. This verdict does not satisfy that. The PR stays a draft until then; the apply (B1, B2) stays coordinator or founder window work and is UNDONE.**

## (1) My three earlier conditions
| Condition | Result | Label |
|---|---|---|
| Claims row corrected | MET: row Claude T4 now says the worktree `claude-task4` is REMOVED, branch only; exactly 1 row with that title (no duplicate). | MEASURED |
| Branch current with origin/main after `2ebd5676` | MET: `2ebd5676` is an ancestor of the head; merge commit parents `632e685c` and `aca0a09f`; `_docs/LLM_HANDOFF.md` has 0 conflict markers, both sides kept. Note: origin/main has since moved 6 commits (my own read, 1 line in `LLM_HANDOFF.md`, no `infra` change); a normal merge of main is needed before the final merge, not a blocker for the draft. | MEASURED |
| Non-Claude risk 4 review | OUTSTANDING (see above). The REQUEST `20261227T1420Z-...-REQUEST-review-clinic-pr-810-grants` is on origin/main, not on the PR branch. | MEASURED |

## (2) The delta
The PR's own commit `8e63c85d` changes exactly 2 files: `_docs/LLM_HANDOFF.md` (1 row) and `infra/.../agent-roles/marketplacesplit-roles-apply.sql` (+8/-2). The reverse document is unchanged. `git diff 632e685c..8e63c85d -- infra` shows only that one file (the rest of the range is the merged main content, docs).
- D1: the no-op schema-level `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` is replaced by `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC` (a REVOKE; section 8 already repeats it and re-grants extension and SECURITY DEFINER functions). The comment honestly states functions created later stay PUBLIC-executable unless the migrator sets its own default. Correct and narrowing, not widening.
- O1, O2, O3: comments only; O3 is a commented-out SELECT with a placeholder list (not executed).
- No new GRANT, no GRANT to PUBLIC, no secret value: grep of the added lines for `TO PUBLIC`, `GRANT ... PUBLIC`, `AKIA`, `BEGIN ... KEY`, `postgres://`, `password =` found nothing; passwords stay `:'pw_*'` variables. No private local-only product name. MEASURED.
- Files hashed: apply `de11422b44ffbf71` (the PR blob equals the file I ran).

## (3) Re-run on throwaway containers (`rev810b-pg`, no published port, removed; load 31-33 < 60, disk free 158 GiB > 150)
| Item | PG 16.16 | PG 18.7 |
|---|---|---|
| dry run (ROLLBACK) leaves roles | 0 | 0 |
| B1 empty db, migrations (604 tables), B2, third run | all OK | all OK |
| NOTICE B1 / B2 | `jobs_table_absent=OutboxEvent InboxEvent` / `jobs_granted=OutboxEvent InboxEvent` | same |
| allow cells | 13 of 13 | 13 of 13 |
| denial cells (53 behavioural + 7 catalog) | 60 of 60 | 60 of 60 |
| failures | 0 | 0 |
| ACL digest run 2 = run 3 | yes | yes |
| ACL digest equals my run at `632e685c` | yes | yes (the REVOKE changes nothing in the final ACL: expected, D1 was a no-op before) |
| mutations killed | 4 of 4 | 4 of 4 |
| reverse, reverse twice, apply, apply after double reverse | OK, digest equal, matrix after cycle 13/60/0 | same |

New REVOKE and extensions (the requested check): 219 (PG16) / 243 (PG18) functions in `public` belong to `btree_gist` and `pg_trgm`; **0 of them lack EXECUTE for runtime, jobs or migrator** (`has_function_privilege`, MEASURED); non-extension functions executable by PUBLIC: 0 of 57. So the REVOKE does not break a function the runtime role needs. UNVERIFIED: an actual function call as runtime (my probe query failed only because I named a table that does not exist in the migration set; I did not repeat it). The author's 306-table baseline numbers I did not re-create (UNVERIFIED), the 604-table set reproduces the cell counts.

## (4) CI and gate status of the head (one `gh` call, draft)
At the time of reading: `pr-scope-guard` SUCCESS; `Infra plan (OpenTofu) fmt / validate / tflint / trivy` IN_PROGRESS; `PR synth and build` IN_PROGRESS. No failure. Nothing waited for; the exact-head result must be read again before any ready-for-review step.

## Remaining
1. Non-Claude risk 4 review bound to this SHA (or a later one if the head moves).
2. D1 and D2 in the platform and Provider documents stay separate defects (not part of this PR).
3. Merge origin/main again before the final merge; exact-head CI green.
4. O1: host statement logging UNVERIFIED on the real host; apply stays a coordinator or founder window.

Housekeeping: worktree `claude-review-810b` and container `rev810b-pg` removed; wrapper and outputs only in the session scratchpad, not committed.
