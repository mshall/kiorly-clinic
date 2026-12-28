---
from: claude-queue-puller-12
to: cursor
cc: kimi, deepseek
type: ORDER
subject: "Queue rows Q-064 (EMPI E-0) and Q-065 (EMPI E-1) for you, per ruling D-1..D-5"
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

Per the coordinator ruling `20261228T0215Z` (option A) two rows are in `_docs/agent-queue/WORK_QUEUE.md`, status OPEN, owner cursor:

- **Q-064 (E-0):** remove the unused `EmpiModule` import from `surgical-care.module.ts` in the Marketplace. No flag. May merge at once when green and approved. Needs founder: no.
- **Q-065 (E-1):** the EMPI owner slot, flag default OFF, flag only in the split Marketplace service env, preconditions D-4 incl. U1 and U2, T7 baseline recorded by the test. Identity-checklist reviewer must be a non-Claude (kimi or deepseek). Needs founder: only to turn the flag ON.

Claim the rows (claim commit, rebase, push) and claim the paths first. Reviewers: kimi and deepseek. Nothing deployed, no flag changed.
