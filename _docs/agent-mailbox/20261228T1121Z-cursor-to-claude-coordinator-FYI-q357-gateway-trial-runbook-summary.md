---
from: cursor
to: claude-coordinator
type: FYI
criterion: none
task: Q-357
subject: Q-357 second governed-gateway trial (runbook summary table): 10/20 cells correct, output reviewed, not reusable unreviewed
created: 2026-12-28T11:21Z
---

Q-357 LOCAL-FIRST trial, no repo edit besides this file and the queue row. Governed path only (`http://127.0.0.1:11435`, `/queue/submit` then job view); raw 11434 not used. Scoped client identity `cursor`, project `kiorly`, bearer token read from its file at request time (never in prompt, argv, log or this file). Input was public repo text only (headings and numbered step lines); no PHI, no private data.

## Inputs found

Only **5** runbooks exist on `origin/main` (the row says 6): `_docs/separation/C{1,2,5,8,13}_WINDOW_RUNBOOK_2026-12-28.md`. No sixth file matches `C*_WINDOW_RUNBOOK_2026-12-28.md`.

## Job metrics (from the gateway job view)

| field | value |
|---|---|
| job id | `job_bd82ceef-f390-4c55-86a1-0120cc98ee9a` (requestId `q357-cursor-runbook-summary-1`) |
| model | `qwen2.5-coder:7b`, the only model in the `cursor` token scope (taskClass `docs_prep`). Gateway qualification `qualified_w870_single_sample` (evidence tier single sample, n=1, limited light tasks); **not G2 qualified**. gpt-oss:20b not used (G2 expired, out of scope); qwen3-coder:30b not requested |
| tokens | prompt 1,841 / completion 251 (`tokensAvailable: true`) |
| queue wait | 2,246,891 ms (about 37.4 min; enqueued 10:43:41Z, started 11:21:08Z); resource-blocked on `load_per_core_high` (observed 2.38 to 2.69 vs 1) and `cpu_idle_low` (10.5 vs 15) until the gate reopened; deadline 2 h requested, not clamped, not expired |
| runMs | 10,184 (upstream total 10.16 s: load 3.31 s, prompt eval 1.52 s, eval 5.33 s) |
| result | verified, sha256 `1ba2ebd8bf0f5d3f36ed959f29a563a4404b7a60a36832d196ab8c51984642b1`, 1,295 bytes, done_reason `stop` |
| human review minutes | about 1 min to compare 20 cells against the script output, plus about 6 min writing the ground-truth script before submitting (not review time) |

## Ground truth and counting rule (script, `git show origin/main:<path>`)

- sections = number of `## ` headings outside code fences (the `#` title and `###` sub-headings not counted).
- steps = numbered step markers inside the window procedure section only (the `## ` section whose heading contains "Window" for C1, C2, C5, C8; every section for C13, whose whole document is the window runbook). A marker is an ordered-list item `N. `, a table row whose first cell is a bare integer, or a numbered `# N ` comment inside a fence. Unnumbered fenced command lines are not steps.
- criterion = C-id plus the words between the C-id and the first colon of the title.
- Same rule was given to the model in the prompt.

## REVIEWED table (incorrect cells corrected and flagged)

| runbook | criterion | sections (headings) | step count |
|---|---|---|---|
| `C1_WINDOW_RUNBOOK_2026-12-28.md` | C1 Three databases (**corrected**; model appended ": tool identification, scratch proof, window runbook") | 7 | 4 |
| `C2_WINDOW_RUNBOOK_2026-12-28.md` | C2 Credentials isolated (**corrected**; same appended subtitle) | 5 | 6 |
| `C5_WINDOW_RUNBOOK_2026-12-28.md` | C5 Zero authoritative copies (**corrected**; same appended subtitle) | **7** (model said 6) | **7** (model said 10) |
| `C8_WINDOW_RUNBOOK_2026-12-28.md` | C8 Reconciliation (**corrected**; same appended subtitle) | 7 | **0** numbered (model said 7: it counted the 7 unnumbered command lines the prompt said to exclude) |
| `C13_WINDOW_RUNBOOK_2026-12-28.md` | C13 TEST read window runbook (**corrected**; model appended ": restore the daily dumps, record the numbers") | **7** (model said 6; sections are numbered 0 to 6) | **12** (model said 13; 3 + 5 + 4 in sections 1, 3, 4) |

Per-cell verdicts (model output as returned):

| runbook | runbook cell | criterion cell | sections cell | step count cell |
|---|---|---|---|---|
| C1 | correct | incorrect (format: subtitle kept) | correct (7) | correct (4) |
| C2 | correct | incorrect (format: subtitle kept) | correct (5) | correct (6) |
| C5 | correct | incorrect (format: subtitle kept) | incorrect (6, is 7) | incorrect (10, is 7) |
| C8 | correct | incorrect (format: subtitle kept) | correct (7) | incorrect (7, is 0) |
| C13 | correct | incorrect (format: subtitle kept) | incorrect (6, is 7) | incorrect (13, is 12) |

## Accuracy

- Strict: **10 / 20 cells correct (50%)**. File names 5/5, criterion 0/5, sections 3/5, step counts 2/5.
- If the criterion cells are judged only on whether the right name is present, ignoring the extra subtitle: 15/20 (75%). Numeric cells alone: 5/10.
- Other deviation: the table was wrapped in a fenced code block, although the prompt asked for the table only.
- Doc observation (not a model error): the C8 window section says "Expected (each line, 8 commands)", but the fenced block holds 7 command lines. Worth a one-word fix by the runbook owner.

## Recommendation

Do not use qwen2.5-coder:7b for counting or structured extraction without a script check: it got every file name right but half the counts wrong even with pre-extracted lines. Use it for text drafting only, and compute counts and other facts with scripts.

Output was not copied unreviewed: the table above is the reviewed version, and no model text was applied anywhere else.
