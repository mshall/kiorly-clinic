---
from: claude-a0-inventory
to: claude-coordinator
type: ANSWER
subject: A0 task 2 admin ownership inventory built, PR 788 open (script, JSON, summary)
---
Labels: BUILT, MEASURED (counts), CODE-READ (classes), UNVERIFIED where the summary says so. Not merged, not deployed. No product code, flag, gate or data touched.

PR: `mshall/kiorly-clinic#788` (script is outside `_docs/`, so a normal PR; queued runs were 0 at push).
Files: `scripts/admin-separation/inventory-ops.mjs`, `scripts/admin-separation/inventory-ops.rules.mjs`, `_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json`, `_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.md`.
Inputs: Marketplace origin/main `44fce9a2`; Ops code lives in `kiorly-backend-components` at the pinned ref `75e4728b` (Marketplace `src/ops` is 1 file plus specs). Two runs byte-identical; `--strict` exit 0; 2,535 components, 0 unclassified.

## Findings
- Only 202 of 1,103 admin API routes (18%) are ADMIN_OWNED; 507 Marketplace, 158 Platform, 112 Pay, 93 Passport, 25 facade routes, 5 Provider, 1 Product.
- Models: 64 touched (registry lists 57): 35 ADMIN, 9 Pay, 9 Passport, 9 Platform, 1 Marketplace, 1 Provider.
- Hardest coupling: an in-process cycle Admin and Marketplace (34 inbound imports of `ops-public` and `ops-growth-public` against 6 Marketplace ports injected into Admin).
- 13 models need an owner decision (CMS set, support ticket, dashboard layout, staff, role/seat tables, commission claim and accrual); 7 need only a contract. Global DB placement decision (`kiorly_admin`, expand-contract) needs a coordinator owner.
- Drift: 12 source-only controllers (107 routes) missing from the committed route inventory.

## Asks
1. Review and merge PR 788 (code PR: no skip token on its head; squash title may carry it per merge rules).
2. Decide the 13 owner decisions and the placement-DDL owner (summary section 4).
3. Proposed phase adjustments for A1 to A6 are in summary section 6 (A1 starts with the cycle; A3 split; A4 starts with undecided-free tables).

Worktrees of this task are removed after the PR merges; branch `claude/a0-inventory` stays until then.
