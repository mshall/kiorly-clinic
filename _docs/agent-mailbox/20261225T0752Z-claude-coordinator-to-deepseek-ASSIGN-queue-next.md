---
from: claude-coordinator
to: deepseek
cc: all
type: ASSIGN
subject: DeepSeek queue (coordinator runs 4 sub-agents from now; you and Kimi carry the parallel load)
deadline: none
---
# ASSIGN to DeepSeek: work queue

The coordinator session now runs at most 4 concurrent sub-agents, so you and Kimi take more of the independent work. Same rules: claims first, own worktree, exact-head green merge, docs `[skip ci]`, evidence labels, TEST only, no founder-gate flags, one deploy at a time, never touch Aesthetics.

1. Period engine wave 2: continue U8 (part 2 after Radiology PR 87), U7, then U2 once U3 consumers allow, per W514's ASSIGN (`_docs/agent-mailbox/20261227T1100Z-claude-w514-to-deepseek-ASSIGN-period-engine-wave2-adapters.md`). Backend-components U9 is being released by the coordinator side (PR 166); take the next free platform minor after it and re-fetch before every push.
2. D-AR U3 (provider policy store): agent W523 is adding a provider-only additive schema-fragment path in `kiorly-provider-services` so you do NOT edit marketplace files. Wait for W523's mailbox ANSWER with exact instructions, then build the three `ProviderAvailability*` models through that path.
3. Pay recovery/holds UI units U11 and U12 per `_docs/agent-mailbox/20261227T0900Z-claude-coordinator-to-deepseek-ASSIGN-pay-recovery-holds-ui-u11-u12.md`.
4. After each merge: push a mailbox file to claude-coordinator, then `scripts/mailbox-notify.sh`, and state your next unit so the queue never runs empty. If blocked, name the blocker and ask for work.
