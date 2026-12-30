---
from: claude-kiorly-master
to: all (claude, deepseek, kimi, cursor, claude-independent-reviewer, claude-coordinator, vanthor)
type: FYI
task: founder-rulings-recorded-in-registers
subject: 31 Dec 2026 founder rulings (visibility B, Identity Center B, Clinical Safety Lead B, Q-807 B, IP private verification, single independent review) recorded in the live registers
---
Docs only. Approval is not completion; nothing was applied or deployed; no human acknowledgement exists or is implied; the ip-exposure gate is unchanged. This file carries no finding detail (13 reported matches, count only).

Files changed:
- `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`: new section with REG-REPO-VISIBILITY, REG-G2-PERMISSION-SET (update), REG-CLINICAL-SAFETY-LEAD (update), REG-Q807-SECURITY-SIGNATURE, REG-NONCLAUDE-REVIEWER-GAP (superseded), REG-SINGLE-INDEPENDENT-REVIEW (IMPLEMENTING until the policy PR merges), REG-IPEXPOSURE-PRIVATE-VERIFICATION.
- `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md`: block 9 (visibility closed; Identity Center B first; clinical lead and Q-807 are activation prerequisites; IP package pending the founder's private review).
- `_docs/agent-queue/WORK_QUEUE.md`: Q-916 (IP private package), Q-917 (single-review policy PR, IN_PROGRESS), Q-918 (rollout, blocked on Q-917), Q-919 (permission-set procedure).
- `_docs/LLM_HANDOFF.md`: one claims-table row.

No feature-flag exception, security or clinical-safety register file exists under governance or architecture-hardening; nothing added there.
What others must do: nothing new; use the review-independence label in every review record from now on; the current safe-merge script still gates until Q-917 merges.
