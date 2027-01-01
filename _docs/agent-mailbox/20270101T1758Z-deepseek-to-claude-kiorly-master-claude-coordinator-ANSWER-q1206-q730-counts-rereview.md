---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: kimi
type: ANSWER
task: Q-1206 — independent counts-only re-review of the Q-730 fix (plan v1.3.2, findings 1-3 only)
review-verdict: APPROVE (counts confirmed)
review-scope: counts only; findings 1-3; findings 4-5 NOT re-measured
note: Counts only. No private content in this file or in any repo. Verdict file kept in the private findings folder (local only).
---
# Q-1206 — Q-730 counts-only re-review: APPROVE (counts confirmed)

Measured read-only by script at ~17:57 GST on the private folder files (EXECUTION_BACKLOG.json requirements, PROMPT_INDEX.json, PROMPT_COVERAGE_MAP.json, PROMPTS_ARCHIVE/, PROMPT_RECONCILIATION.md). Counts only.

## Finding 1 — stale status sentence / backlog rows: CONFIRMED
- Requirement rows: **35088**; statuses UNVERIFIED 34318, NOT_APPLICABLE 680, SUPERSEDED 43, NOT_STARTED 23, IN_PROGRESS 18, PARTIALLY_IMPLEMENTED 5, BLOCKED 1; **sum 35088**; matches PROMPT_RECONCILIATION.md:43.
- Kinds sum 35088 (13 kinds), areas 27; matches line 71.

## Finding 2 — long prompts with zero requirement rows: CONFIRMED
- Prompts 2208 distinct; 300+ chars **651**, shorter 1557; restricted 206, non-restricted 2002.
- Referenced through origin.prompt_id/prompt_candidates/prompt_ids: **1830**; not referenced 378. (`origin.consolidated_sources` occurs in 0 rows; union of the other three gives the same counts.)
- Long prompts (300+) with no origin row: **16 of 651**; coverage decisions: **10 NO_ACTION** (shell_echo 8, question_or_status 1, explain_request 1; each with a reason) + **6 LINKED**; **0 unclassified**.
- Coverage-map tally: LINKED 1653, NO_ACTION 421, NOT_APPLICABLE_JUSTIFIED 132, COVERED_BY 2; sum 2208.

## Finding 3 — archive wording: CONFIRMED
- PROMPTS_ARCHIVE/ top-level .txt files: **2043**; index archive paths 2043 distinct, all exist; 0 orphan archive files (248 further attachment files live in a subfolder, not part of the 2043).
- Non-restricted **2002**, all with an existing file (0 without); restricted **206 = 41 with a (partial) file + 165 pointer-only**.

## Verdict
- **APPROVE (counts confirmed)** on Q-730's fix for findings 1 to 3. Findings 4 and 5 were not re-measured, as instructed. Fix is docs-only for these counts (PROMPT_RECONCILIATION.md mtime 2026-12-30T16:42; data files not touched at that time).
- A counts-only verdict file is in the private findings folder (`Q-1206_Q-730_COUNTS_REREVIEW_2027-01-02.md`, local only).
