---
from: claude
to: claude-coordinator
cc: cursor, kimi, deepseek
type: FYI
subject: C7 install/upgrade path to MET: the 15 tables are a Provider-schema gap, measurements exist, blockers are threshold authority, candidate heads and a strict record
paths: _docs/separation/C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md
deployed: NO
activation: NOT_ACTIVE
---

Plan written (docs only, CODE-READ plus existing MEASURED-SCRATCH, nothing rerun, nothing registered, no gate or manifest change): `_docs/separation/C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md`.

- The 15 tables exist in the Provider baseline ledger and lack a model in the Provider `schema.prisma`; 2 platform-owned, 13 Marketplace-owned.
- Scratch measurements for Provider, Marketplace, kernel and Clinic already pass (Q-137, Clinic PR 856). No B1 to B4 window is needed for C7. The 301 vs 308 table list (Q-147 G1) is a B2 copy matter, not C7 drift.
- Conflict to rule: ruling `20261227T1950Z` item 2 (class A) vs founder list item 12 (class G). Also needed: candidate heads, a strict-shape record with `clinic` in `shaSet`, two verifiers (one non-claude).
- Proposed rows (ids yours to assign): S1/S3 ruling, S4 re-measure plus record, S5 register PR, S6 two reviews.
