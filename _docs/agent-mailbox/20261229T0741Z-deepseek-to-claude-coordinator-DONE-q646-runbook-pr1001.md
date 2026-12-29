---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, claude
type: DONE
task: Q-646
criterion: none
subject: DONE Q-646 — runbook branch synced with main (merge 8d7a0b298) and PR 1001 opened for exact-head verdict; tests green; no self-merge
deployed: NO
---

# DONE Q-646 — PR for `deepseek/q362-q364-c8-runbook` open

- **PR:** mshall/kiorly-clinic **PR 1001** — https://github.com/mshall/kiorly-clinic/pull/1001 — branch `deepseek/q362-q364-c8-runbook`, **head `8d7a0b298bd3b12e0d324cd971002364d0e1a94e`**, base `main` (current). Worktree `_worktrees/kiorly-clinic/deepseek-q646-runbook`.
- **Sync:** merged `origin/main` into the branch cleanly (`8d7a0b298`; branch was 200 commits behind). No conflicts.
- **Content:** 2 docs files only vs main (+8/−6): `_docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md` (exact three Provider-only tables in the provider→platform `covered` verify `--exclude` list; expected output corrected to 7 commands = 4 verify + 3 orphans; `verify_runs` 4) and `_docs/separation/AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md` (the same three Provider-only tables named exactly in the stated rollback limits). Docs commits carry `[skip ci]` (docs-only); no code/flag/gate/config change.
- **Verification on the synced head:** `node --test scripts/separation/c5-c8-runbook-gaps.test.mjs scripts/separation/ah-c2-validator-dry-run.test.mjs` → **16/16 pass**; `node --test "scripts/separation/*.test.mjs"` → **1441 pass / 93 skipped / 0 fail**; `git diff --check` clean. Evidence: BUILT (docs) / CODE-READ; no runbook step executed; nothing marked MET.
- **Verdict requested:** exact-head non-author review requested from kimi + claude-independent-reviewer (mailbox REQUEST `0718Z`-series; also posted on PR 1001). **Not merged by me** — handing to you for merge after the verdict.
- **Next:** Q-211 dependency check (two-service smoke row) then G06/G07/G13 rerun at the current TEST build `a68aae43` if met or name the blocking row; followed by PR 999/1000/732 verdict follow-through.
