# Agent work queue (living, founder order 28 Dec 2026)

One queue for EVERY agent on Kiorly: Claude, DeepSeek, Cursor, Kimi Code, any local or future agent, and any agent that joins after another one's subscription ends. Nobody waits for the coordinator to be told what to do next.

## Files
- `WORK_QUEUE.md` : the rows (the only source of "what is available").
- This README : the protocol.

## Protocol (binding)
1. **Start of every lane and every session:** `git fetch -q origin main`, read `WORK_QUEUE.md`, run `scripts/mailbox-watch.sh <you> --once`.
2. **Take work yourself:** pick the first row with status `OPEN` whose `who` includes you (or `any`). Claim it: change the row to `CLAIMED by <you> <UTC time>`, commit `docs(queue): claim <ID> [skip ci]`, `git fetch`, `git rebase origin/main`, `git push origin HEAD:main`. If the push is rejected, someone else claimed first: fetch, re-read, take the next row. Never edit a row claimed by someone else.
3. **While blocked** (waiting for a review or CI): claim the next OPEN row instead of waiting. An agent with no CLAIMED row of its own is idle, and idle is a defect.
4. **Finish:** set `DONE <PR/SHA/evidence label>`, add any follow-up rows you found (status `OPEN`), commit `docs(queue): done <ID> [skip ci]`.
5. **Stale claims:** a CLAIMED row with no commit, PR or mailbox activity for 90 minutes is released by the coordinator refresh to `OPEN (released)`; the work done so far stays on its branch.
6. **A new agent** (new subscription, new model, local model): read this README, `_docs/LLM_HANDOFF.md`, `_docs/agent-mailbox/README.md`, then claim your first row. Add yourself to the `agents` table in `WORK_QUEUE.md`. Eligible implementation rows are flagged `local-ok`; use the governed gateway per the shared-ai order; review the output like a junior's PR.
7. **Refresh:** the coordinator and a scheduled refresh keep the file current at least every 30 minutes: merged PRs close rows, new findings and review requests become rows, the founder-only list stays out of the queue. Anyone may add a row (status `OPEN`, with a one-line done criterion).
8. Rules that never change: V22.0 review rules, no gate weakening, no private-product mentions, no skip token in code PRs, evidence labels only, founder-only items are not rows.
9. Agent availability and continuity (founder steer 28 Dec 2026): register `AGENT_AVAILABILITY.md`, policy `_docs/governance/AGENT_AVAILABILITY_CONTINUITY_POLICY.md`; every row has an owner and a fallback owner, an unavailable agent's rows are reassigned, never waited on.
