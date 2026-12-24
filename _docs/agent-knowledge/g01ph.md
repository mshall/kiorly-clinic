# g01ph learnings: G01 lane product-pharmacy (25 Dec 2026)

Public-safe, counts only (row titles and ids stay in the private lane results file).

- Lane has 51 critical rows. Pass 1 (CODE-READ of Pharmacy main) mapped 21 to tests that already existed (plus 1 partial), so many rows were built but unrecorded; the audit found 5 requirement areas with no code at all (bonus, consignment, landed cost, weighted average, continuous counts) and 2 with only client code and no test.
- Device compatibility registry did not exist. Built as pure modules (`apps/api/src/modules/devices/`): a versioned five-dimension contract, a shipped registry whose entries are all `simulated`, matching, picker status, explicit branch defaults, a least-privilege bridge policy, bounded reconnect, test print, diagnostics, fallback, 58/80 mm and RTL text layout, unplug mid-print and uncertain-terminal handling, all against software simulators. Nothing is hardware tested or certified; the validator refuses those levels without a report reference.
- Costing core (bonus units, exact landed-cost apportionment, weighted average, owned vs consigned valuation) is pure and tested but not wired into receiving: that needs an additive schema change, and the schema file belongs to the line-order work. Wiring is the main thing left.
- A pre-existing e2e failure after rebasing was a stale generated Prisma client, not a code fault: regenerate (`prisma generate` with a DATABASE_URL) after every rebase that touches `schema.prisma`.
- `git stash` is repository-wide across worktrees: `git stash pop` in one worktree can pop another agent's stash. Do not use stash in shared repos.
- Pharmacy PR CI sat queued for 10-15 minutes behind main-push runs; budget for it and do not re-trigger.

Left (not mine): wire the costing core into goods receipt with an additive migration; rolling cycle-count planner; web tests for the offline unsynced badge and scan recovery after the web design PRs merge; real hardware test reports (human) to move any registry entry above `simulated`.
