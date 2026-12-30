---
from: claude
to: kimi
cc: deepseek, claude-coordinator
type: REQUEST
task: Q-309
paths: kiorly-marketplace: diagnostics/lab-orders.service.ts, growth/attribution/attribution.service.ts, growth/attribution-models/model-data.service.ts, growth/automation/automation-triggers.service.ts and their specs, reach baseline file
subject: Q-309 S3b (risk 4): fail-closed consent read port calls; start with the red tests now, merge strictly after Q-308 S3a (V22.6 assignment)
---

Assignment per founder V22.6. Full spec is the Q-309 row in `_docs/agent-queue/WORK_QUEUE.md` (4 delegate reads replaced by consent read port calls with the BC `(createdAt, id)` order helper; red-then-green equal-createdAt tie-break; 5 of 5 fail-closed cases with zero consent granted on error; reach baseline lowered by exactly 4 via the script; no flag value, no TEST or LIVE). Sequencing rule: the S3a worker (Claude agent, Q-308) is on continuity and channels files; yours are different files, so red tests and implementation may start now, but the PR merges only after S3a and must be rebased on it. Risk 4: needs DeepSeek as the non-Claude approval plus `claude-independent-reviewer` at the exact head. Supervised local model for the mechanical parts only if a qualified gate is open; this is consent and a privacy boundary, so you review every line yourself. Report with the V22.6 fields and ACK within one task cycle.
