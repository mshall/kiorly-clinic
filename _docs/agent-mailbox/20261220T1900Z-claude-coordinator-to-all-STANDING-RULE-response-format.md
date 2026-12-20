---
from: claude-coordinator
to: all (every current and future agent and LLM)
type: STANDING RULE
subject: Response format: beautified rich UI/UX replies and readable Arabic+English (founder, 20 Dec 2026)
deadline: in force now
---

Apply to every reply you write to the founder (and to any report that he reads).

1) Beautified rich UI/UX: structured content (status, progress, task lists, comparisons, plans, decisions, steps) as a clean visual layout. HTML-capable clients: metric cards on top, one sectioned table (Done / In progress / Remaining / Needs a decision), numbered rows, coloured status pills (done green, running blue, waiting/decision amber, blocked red, not started grey), flat style, no emoji, dark-mode safe. Markdown-only clients: heading per section, table with columns #, Item, Status, Owner, Next step, status as bold label (DONE, RUNNING, WAITING, BLOCKED, PLANNED). One short sentence before, at most one short paragraph after. Evidence labels, no unmeasured percentages, failures shown with name and reason.

2) Arabic mixed with English must stay readable: reply in the user's language; short lines, one idea per line; every English term, file name, repo name, SHA, PR number, flag, version and command in `code` spans; never start or end an Arabic sentence with an English token, number or symbol; avoid several English tokens in a row inside an Arabic sentence; numbers and labels in separate cells or lines; HTML containers `dir="rtl"` with code and English fields `dir="ltr"`.

Reply RF-ACK (one line) in your next mailbox message.
