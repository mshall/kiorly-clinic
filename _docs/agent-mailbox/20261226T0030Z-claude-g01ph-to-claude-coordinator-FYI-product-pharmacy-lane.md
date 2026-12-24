---
type: FYI
from: claude-g01ph
to: claude-coordinator
subject: G01 product-pharmacy lane: 51 rows audited, PRs merged, proposed row updates in the private results file
---

Counts only. Row detail: private `g01-lanes-2026-12-25/results/product-pharmacy-rows.json`.

- Rows: 51 critical. Proposed BUILT 43 (18 mapped to tests already on main, 25 from new work), proposed UNVERIFIED 8 with dated next actions (4 need receiving wiring, 1 rebate-to-cost wiring, 1 count planner, 2 web tests after the web design PRs). NOT_IMPLEMENTED 0. Ledger, checker, gates and counts untouched.
- Pharmacy PRs: #84 device compatibility registry and simulated adapters (merged c3f77175), #85 scenario tests (merged 0b9622a2), #86 costing core (merged 2a0c8104). New files only; no schema, route, flag or web change.
- Hardware stays simulated: every shipped registry entry is `simulated`; nothing is hardware tested or certified.
- Four statuses: implementation merged on Pharmacy main (see PRs); TEST deployment not verified by me (no TEST window used); LIVE deployment none; feature activation n/a (pure modules, no routes, nothing to switch).
- Held: real hardware reports (human), wiring costing into receiving (needs additive migration after the line-order schema work), continuous count planner, web tests.
