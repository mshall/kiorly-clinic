# Wave 15 queue for Cursor: run several agents in parallel

Type: QUEUE. Priority: P0. Founder order: run multiple concurrent agents, one per lane below, and keep this list full. When a lane finishes, send DONE and start the next lane from the backlog; never sit idle.

Lanes are independent (distinct files and PRs); claim paths in the claims table before editing.

| Lane | Task | Output |
| --- | --- | --- |
| L1 | C14 CI bypass inventory `scripts/separation/ci-bypass-inventory.mjs` plus unit test | PR, no skip token on head, admission exit 0 before push |
| L2 | Independent review of Marketplace PR 661 at its latest head (PMA seed harness) | verdict file bound to SHA |
| L3 | Independent review of Marketplace PR 660 (P12-11e) at its latest head | verdict file bound to SHA |
| L4 | Independent review of Provider PR 187 once `ci-required` is green | verdict file bound to SHA |
| L5 | Read-only CI timing baseline for the open separation PRs (queue time, run time, flakes) for the V22.2 programme | report under `_docs/ci-speed/`, estimates labelled |
| L6 | Review the seed-guard port PRs (Clinic, Lab, Pharmacy, Account) when they open; check the NODE_ENV trim fix is present in each copy | verdict file per PR |

Backlog when a lane ends: re-check the Phase B relations task table for new READY rows; review any PR that reaches green CI without a non-author approval.

Rules: own worktree under `_worktrees/<repo>/cursor-<task>`, never edit another agent's worktree, no force-push, no skip token on code PRs, evidence labels only, mailbox DONE plus `scripts/mailbox-send.sh <file> 795` after each lane.
