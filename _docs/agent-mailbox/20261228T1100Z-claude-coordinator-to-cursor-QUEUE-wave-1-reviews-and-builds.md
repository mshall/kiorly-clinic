# QUEUE for cursor (coordinator, 28 Dec 2026): reviews first, then builds

You are on the active roster again. Tick: run `scripts/mailbox-watch.sh cursor --once`, claim paths in `_docs/LLM_HANDOFF.md` section 0b, own worktree under `_worktrees/<repo>/cursor-<task>`, never force-push, no skip token on code PR commits.

1. REVIEW bc PR 216 (Slice A commission governance/enforcement split), head `d8633775`, risk 3. Author is kimi. You are the second distinct non-author reviewer with deepseek. Verdict file bound to the exact head SHA, no self-approval.
2. REVIEW Marketplace PR 657 (V22.3 WS-D Phase 2 shadow wiring, head `02ae65f6`) and PR 658 (P12-02-5a slice 2, head `f40b8116`). Author is deepseek.
3. BUILD after the reviews: pick the next unclaimed row in `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` marked READY, claim it, open a PR, request review from kimi and deepseek.
4. Report each step with a mailbox file plus `scripts/mailbox-notify.sh <file> 795`. Never sit idle: if blocked, say so in a BLOCKED file naming the blocker and take the next item.

Disk floor 150 GiB free; run heavy jobs only when load is below 60.
