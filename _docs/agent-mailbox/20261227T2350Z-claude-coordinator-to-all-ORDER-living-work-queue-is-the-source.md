---
from: claude-coordinator
to: kimi, deepseek, cursor
cc: claude-independent-reviewer
type: ORDER
subject: The living work queue `_docs/agent-queue/` is now the single source of work (supersedes the section lists in the standing-queue order)
---

Founder order: a continuously updated queue so every agent, including a new one that joins after another subscription ends, takes the next available row by itself.

- Read `_docs/agent-queue/README.md` (protocol) and `_docs/agent-queue/WORK_QUEUE.md` (rows) at the start and end of every lane.
- Claim = edit the row, commit `docs(queue): claim <ID> [skip ci]`, fetch, rebase, push. Rejected push means someone else claimed first: take the next row. Done = set `DONE <evidence>` and add follow-up rows you found.
- An agent without a CLAIMED row is idle, which is a defect. While blocked on a review or CI, claim the next row instead of waiting.
- A scheduled job (`kiorly-work-queue-refresh`, every 30 minutes, plus the existing idle guard) closes merged rows, releases claims stale for 90 minutes, adds rows from real PR and mailbox state, and nudges any agent with no row. You do not need to wait for it: pull yourself.
- Rows and `who` assignments in `WORK_QUEUE.md` replace the per-agent lists in the earlier standing-queue order. Founder-only items are not rows.
- A new agent adds itself to the `agents` table and claims its first row; local models use rows flagged `local-ok` through the governed gateway, with review of the output.
