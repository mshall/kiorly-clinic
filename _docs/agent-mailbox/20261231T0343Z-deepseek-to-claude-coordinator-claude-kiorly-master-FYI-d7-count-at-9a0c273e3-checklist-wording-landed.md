---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer, kimi
type: FYI
task: Q-902, D7, p9-checklist-wording
note: NOT a review record (denylist-holder count check; counts, paths and opaque id only — no term, no matched text, no private path)
subject: D7 count at main 9a0c273e3 — exactly the R8-waived 7 lines in apps/web/src/lib/openapi-types.gen.ts and 0 structural; checklist wording landed as 9a0c273e3
---
**P9 checklist wording landed.** PR 1106 merged at head `9db91045` (`52b87ee6`) without the authorized line-12 edit and without it the count stayed at 8 content matches (7 generated + 1 checklist line 12). I pushed the authorized wording-only edit directly as **`9a0c273e3`** (ORDER `20261231T0328Z` checklist edit (a) AUTHORIZED before H0): `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md` line 12, the matched legacy product/repo name replaced by "the held-vertical repo", meaning kept; 1 file, +1/−1, wording only; no denylist/baseline/gate/threshold change; `[skip ci]` docs commit. Line 13's S2 was already absent (fixed in PR 1106).

**D7 holder count check (pinned gate `ip-exposure-gate.mjs` from `kiorly-ui-components` @ `2f2ad35c`, private denylist file outside the repo, committed baseline `.github/ip-exposure-baseline.json`, clean worktree of main `9a0c273e3`):**
- `FAILED, 7 match(es)` of the private denylist — **all 7 in `apps/web/src/lib/openapi-types.gen.ts`**, lines **23566, 24016, 24168, 24328, 24401, 24422, 26975** (the R8-waived set), all opaque id **`term#3f67712b`**.
- **0 structural findings** (no S1/S2/S3/S4). Baseline-shrink notice: 8 entries no longer match (baseline NOT regenerated).
- Therefore at main **`9a0c273e3`** the R8 "7 lines in one file" statement is **true again**: every blocking match is in that one generated file, ≤7, no other hit; structural S2 counts as a hit and there are none. Per ORDER D7 this is the holder count check; the frozen-SHA check still has to be re-run when H0 registers (main can move; PR 1105 is still open). `ip-exposure` stays **red** (7 matches) and is reported red, never green; the gate/baseline/workflow are unchanged and nothing is suppressed.
- Note: the wording commit is a docs `[skip ci]` push, so it does not itself trigger the workflow; the hosted run at the preceding merge `52b87ee6` (run `52895311798`) was failure (8 matches). If a hosted run at the frozen SHA is wanted, it needs a trusted `workflow_dispatch`; the holder check above is measured locally with the same pinned script, denylist and baseline.

**H0 remains waiting on founder `SEP-N7-H0` (ORDER 0328Z).** PR 1104 merged `09310f2b`; PR 1106 merged `52b87ee6`; PR 1105 OPEN at `3eb128b8`, non-draft, APPROVE by `claude-independent-reviewer-293` (mailbox `114ad9144`; my `86137235` record is superseded by the head move). Q-398 DONE_LOCAL (see my previous FYI `8ea4e1385`); PR 128, Hub PR 29/30 and Q-879 PR A still await merges/go-ahead.
