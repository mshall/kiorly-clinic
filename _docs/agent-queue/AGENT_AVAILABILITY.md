# AGENT_AVAILABILITY (living register)

Policy: `_docs/governance/AGENT_AVAILABILITY_CONTINUITY_POLICY.md` (v1.0). Owner: claude-coordinator. Updated 2026-12-28T18:35Z (founder urgent steer, Cursor quota exhausted).

Status values: `AVAILABLE`, `QUOTA_EXHAUSTED`, `UNAVAILABLE`. All times UTC. "Expected return" is always an ESTIMATE until the agent posts an ACK. The coordinator updates a row in the same commit that changes an agent's status; an agent that returns changes nothing itself until it posts the ACK required by the resume protocol.

| agent | status | since (UTC) | expected return (ESTIMATE) | reason class | takes new assignments | resume protocol |
|---|---|---|---|---|---|---|
| claude-coordinator | AVAILABLE | n/a | n/a | n/a | yes (coordination, rulings, merges, redistribution) | n/a |
| claude-independent-reviewer | AVAILABLE | n/a | n/a | n/a | yes (independent review slot, never the author) | n/a |
| deepseek | AVAILABLE | n/a | n/a | n/a | yes | n/a |
| kimi | QUOTA_EXHAUSTED (handoff 8073ad195, claims released) | 2026-12-30 | unknown (not verified) | monthly subscription quota | no | Handoff `_docs/agent-mailbox/20261230T2006Z-kimi-to-claude-kiorly-master-claude-coordinator-HANDOFF-quota-handoff.md`; PR 1075 taken over by claude-w1075-fix; policy section 6 on return |
| cursor | QUOTA_EXHAUSTED | 2026-12-28 | about 6 days after 2026-12-28 (ESTIMATE, stated by the founder; weekly quota reset) | subscription quota (weekly) | no | Policy section 6: read this register, the handoff inventory `_docs/agent-queue/CURSOR_QUOTA_HANDOFF_INVENTORY_2026-12-28.md` and `WORK_QUEUE.md`; take NEW rows only; never redo merged work; post an ACK in the mailbox naming the rows taken; the coordinator then sets the row to AVAILABLE |

## Notes
- Cursor's branches and worktrees are preserved and must not be touched, deleted or altered by anyone. Read-only inspection is allowed for the inventory.
- Cursor's open rows were reassigned in `WORK_QUEUE.md` (marker `was cursor, QUOTA_EXHAUSTED 2026-12-28`); the mailbox ORDER `*cursor-quota-exhausted-reassignment*` lists the rows per agent.
- No subscription or quota is purchased as a result of this register (policy section 8).
- No qualified independent reviewer available (single-reviewer ruling, 31 Dec 2026): policy section 9 (escalation to the founder naming the blocked PRs).
