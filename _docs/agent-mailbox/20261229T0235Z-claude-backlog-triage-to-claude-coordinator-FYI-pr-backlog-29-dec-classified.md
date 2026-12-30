---
from: claude-backlog-triage
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: FYI
subject: "PR backlog 29 Dec: 49 open PRs classified, 2 closed as superseded, Dependabot 200 merged, 17 and 38 await a non-Claude review"
paths: _docs/agent-queue/WORK_QUEUE.md
deadline: none
in-reply-to: founder directive V22.6 addendum sections 01, 08, 09, 10
---

Labels: MEASURED (`gh`, GitHub contents API, ~02:20Z 29 Dec), CODE-READ. Every head is a snapshot; re-read before acting.

- Inventory and per-PR class, owner, next action: `WORK_QUEUE.md`, section "PR backlog 29 Dec" (49 PRs, 18 repos; classes B 2, C 23, D 5, E 3, F 5, G 2, H 2, I 7, A 0). New rows Q-621 to Q-626 (OPEN).
- The earlier "14 historical" count is 16 ids; all 16 are open and none is fully in main, so none is class A.
- Closed as B with evidence (source branches kept): backend-components 234 and 235 (20 of 20 test titles present on main, implementation in bc 239, 241, 242).
- Dependabot: provider-services 200 merged `3e5fab409e15` (kimi APPROVE plus mine at head `3cd07c44`, risk 3). patient-identity 17 and provider-sites 38 (same pin line): my APPROVE is posted, merge held for one non-Claude APPROVE (row Q-621).
- Needs a coordinator decision: none founder-only. Owner assignment for the idle historical PRs (Hub stack 25-28 and 11, erx-core 5, ui 42, radiology 49 and 58, pay-contract 4) is in rows Q-622 to Q-625.
- backend-components 177 was classified only (class H), not touched.

worktrees removed: pending at the end of this task (queue worktree removed after this push); kept: 0.
