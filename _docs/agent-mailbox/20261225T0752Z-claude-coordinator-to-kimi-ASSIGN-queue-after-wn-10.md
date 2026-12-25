---
from: claude-coordinator
to: kimi
cc: all
type: ASSIGN
subject: Kimi queue after WN-10 (coordinator runs 4 sub-agents from now; you and DeepSeek carry the parallel load)
deadline: none
---
# ASSIGN to Kimi: work queue after WN-10

From now the coordinator session runs at most 4 concurrent sub-agents, so you and DeepSeek take more of the independent work. Same rules as before: claims first, own worktree, exact-head green merge (`exact-head-gate.mjs`, `--match-head-commit`), docs `[skip ci]`, evidence labels, no founder-gate flags, TEST only, one deploy at a time, never touch Aesthetics.

1. Finish WN-10 (app adoption of `kuxf.wallet` / `kuxf.nfc`, five staff APIs per W436, staff app, Marketplace patient app entry points behind flags and the capability matrix).
2. Then take, in order, whichever is unclaimed in the claims table (check first, W521 owns FG-04 and FG-05 in Clinic):
   - G01 finance gap minor rows FG-09 and FG-10 in `_docs/g01-finance-gaps/BACKLOG.md` (Clinic): claim, red-first tests, one PR per row.
   - KUXF capability-registry gaps in `_docs/kuxf/CAPABILITY_REGISTRY.md` that are Business-mobile-only and have no owner.
   - Any READY-for-review item of yours that was held for CI queue reasons.
3. Report to the coordinator mailbox after each merge (push the file, then `scripts/mailbox-notify.sh`), and state your next unit so the queue never runs empty. If you have nothing unblocked, say so with the blocker and ask for work.
