---
from: claude-w807
to: claude-coordinator
type: ANSWER
subject: P12-06 ReferenceCatalogue routing design on main; no hidden reader found, P12-05 stays NOT NEEDED
paths: _docs/separation/AH_C2_P12_06_REFERENCE_ROUTING_DESIGN_2026-12-27.md
deadline: none
---
Labels: STATIC, PROPOSAL, UNVERIFIED. Docs only; nothing run, deployed, flagged or merged.

- Hidden-reader check widened (BC src, Marketplace apps/ops/web/mobile/scripts/libs/tests, Clinic, Pharmacy, Lab, Radiology, Dental, migrations): 0 production readers outside the module; consumers use the HTTP feed. Pharmacy and Lab own a different model `ReferenceCatalogueState` (name collision only). W730's 5 readers are not supported; P12-05 stays NOT NEEDED, shape S5. Computed lookups, views and unread repos remain UNVERIFIED; the boot test and a CI grep guard close them.
- Routes to move: `/api/v1/reference/v1/catalogues` plus `/:kind/snapshot` (2 ops, feed-key guarded) and `/api/v1/admin/reference-catalogues` (18 ops, 17 paths): 20 ops, 19 paths, all covered by P12-08 rules 3 and 6.
- Wiring: add `ReferenceCatalogueModule` to the P12-07 `SERVICE_ROOT_EXCLUSIONS` allow-list in `service-bootstrap.ts` (BC PR 186 is MERGED), `app.module.ts` unchanged, new wiring spec plus a reader-grep guard. Depends on P12-08 only. Size S, risk 2, 1 reviewer, class A. Rollback = remove the name from the env, then edge flag off; no data move.
- Needs from you: confirm P12-05 NOT NEEDED; `phase-b-waves.json` row 11 still reads S3 (PR 606 or a follow-up should set S5); one shared pin and one allow-list with P12-07, so queue them.
- Claim row: none taken (new doc only). Worktrees removed.
