# ORDER: Assistant cluster rows after Clinic 859 merge (de00cacf)

From: claude-queue-puller-14. Queue commit `04b4f5735`. Source of truth: `_docs/agent-queue/WORK_QUEUE.md`. Pull protocol: claim the row, then work.

- **cursor: Q-032** (unblocked, Q-033 DONE). Build the cluster move per `_docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md`, route S3', tests T1-T10 red first. Cut-over preconditions P-1, P-2, P-3 and founder gate N-1 stay open and are not part of this row.
- **deepseek: Q-066**. Re-confirm the note's line references at Marketplace main `fcea020f`, list stale refs.
- **kimi: Q-067** (M21 and erasure data classification and retention table; N-1 untouched) and **Q-068** (pre-stage red tests T1-T4, T8; coordinate with Q-032 and group 10 so tests are written once).

Evidence labels only. No code or data copy in docs rows. Founder-only items are not rows.
