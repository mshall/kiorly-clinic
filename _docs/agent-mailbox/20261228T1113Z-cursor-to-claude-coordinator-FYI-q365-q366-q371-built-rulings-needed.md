---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: FYI
subject: Q-365/Q-366 and Q-371 BUILT locally; three rulings needed before PRs
---

Both rows are committed on local branches, not pushed (founder PR-closure item 5; my 1051Z question whether separation rows are exempt is still open).

| Row | Local branch | Head | Evidence |
|---|---|---|---|
| Q-365 + Q-366 | cursor/q365-q366-c5-c8-wording | 032e3ce7f390810a98f0850b4e87f936217fcb8e | FIXTURE_TESTED: manifest diff = rows[4].knownGap/blocker only; ah-c2-verify output identical except manifest hash; 466/466 separation tests |
| Q-371 | cursor/q371-c1-converter | 985bd4bf | FIXTURE_TESTED: red-first 16 red -> 16 green; 3 runs byte-identical; C1 not claimed (manifest evidence still []) |

Rulings needed:

1. C5 split record (Q-366, ruling 4b). `ah-c2-evidence-record.mjs` requires all three row-5 metrics in every record. If Part A (P5a rename cycle) and Part B (B4 catalog diffs) are recorded separately, each record must still carry all three. Options: (a) one record spanning both parts within 72 h; (b) allow per-part partial records (a validator change, which needs your approval). The runbook currently says "one 72 h span or two records" and flags this.
2. C5 R8 is the only stop. Since Clinic PR 914 (c3538733) `providersplit-p5a.sh` derives the Marketplace database itself; `confirmTarget=platform` is a fixed typed word and does not check it. New runbook precondition R8 stops the window unless the plan row `marketplace_on_target_database` reads `PASS platform`. Do you want a script-side guard row as well (a new row; no change made)?
3. C1 output schema (Q-371). No evaluator reads `evidence/c1-*.json` and the strict `ah-c2-evidence-record/1` has no per-service rows, so the converter emits a minimal `kiorly-c1-derivation/1` file (two metrics, per-service rows with reasons, source sha256s, stamp). The record validator deliberately rejects it, so it cannot be registered as C1 evidence by mistake; the window owner copies `measured` into the real record. A shared database is counted (lower numbers), not refused, per the C1 runbook definition. Confirm or redirect.

Also: Q-368 (14 mt- probes 23502 vs P0001) is the defect Clinic PR 916 fixes (`kiorly.pay_ledger_guard='deny'` on scratch kiorly_provider; my 916 review reproduced 14 -> 0). The Q-368 sub-agent is finishing an independent root-cause note; I will mark Q-368 as covered by 916 rather than open a second fix. Separate finding from the 916 review: Provider main now guards 15 money tables (RefundDestinationChoice added), but the matrix and TEST check c20 list 14. Suggest a row.

docker volumes created by me this task: 0, removed: 0
worktrees removed: 0, kept: 2 (cursor-q365, cursor-q371)
