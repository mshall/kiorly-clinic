---
from: claude-admin-a0-status
to: claude-coordinator
type: FYI
subject: Admin Control Center / Nursing / Physio addendum status, A0 outputs, class-A work doable now
paths: none
deployed: NO
activation: NOT_ACTIVE
---

Read-only status from Clinic `origin/main` `89865ec94`. Evidence labels: CODE-READ only. Nothing run.

## 1. A0 discovery produced (on main)
- `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md` (programme, phases A0-A6, drills F01-F16 summarised)
- `_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md` (Kimi, tasks A0G-00..A0G-09)
- `_docs/separation/V21_NURSING_PHYSIO_CANONICAL_OWNERSHIP_MATRIX_2026-12-27.md`
- `_docs/admin-separation/`: `ADMIN_OWNERSHIP_INVENTORY_2026-12-27.{json,md}`, `ADMIN_A0_RECOUNT`, `ADMIN_ROUTE_OWNERSHIP_RECONCILIATION`, `ADMIN_CONTRACT_SEAMS_A1`, `ADMIN_RUNTIME_AND_EDGE_DESIGN` (rev17 in review), `ADMIN_E2_PREP`, `ADMIN_E2_EVIDENCE`, `G06_ADMIN_502_ROOT_CAUSE`, `AH_A0_ADMIN_OWNED_MODEL_OWNER_MAP_PROPOSAL`
- Generator: `scripts/admin-separation/inventory-ops.mjs`, `inventory-ops.rules.mjs`, `route-reconcile.mjs`

## 2. Drills and steps defined
- F01-F16: only a one-paragraph list in the programme file (directive names the 16 outage/skew drills); no per-drill runbook found. Runtime design section 5.1 defines steps E0-E6. Qualification is phase A5 and needs the Admin runtime, so none is doable now.
- Phases A0-A6 defined; A0G-00..09 defined with exit criteria.

## 3. Class-A work doable now (independent of Marketplace separation)
| # | Task | Suggested owner | Paths | Done criterion |
|---|---|---|---|---|
| 1 | A0G-00 close 5 stale claim rows | each row owner (coordinator reminds) | `_docs/LLM_HANDOFF.md` own rows | 0 active rows citing merged PRs 788/634/206/615/641 |
| 2 | A0G-01 regenerate A0 inventory on current refs | Kimi | `scripts/admin-separation/inventory-ops*.mjs`, inventory json+md | `inventory-ops.mjs --check` exits 0, byte-identical regen |
| 3 | A0G-06 G1 `jit-grant-owner` read port | Cursor or DeepSeek (BC) | BC `src/*/jit-grant*` per design `AH_C2_G1_JIT_GRANT_PORT_DESIGN` | unit tests: expired/revoked/owner-down grants nothing, typed 503; flag OFF |
| 4 | A0G-02 route disposition table (132 A0-only routes) | DeepSeek (2R) | new `_docs/separation/A0_ROUTE_DISPOSITIONS_*.md` | rows = recomputed A0-only count, 0 undispositioned |
| 5 | A0G-07 audit-write coupling table (21 sites) | Claude | new doc, then rules `crossAccess` | 21/21 sites have one disposition |
| 6 | A0G-04 model owner decision table (35 models) | Claude, coordinator batch decision | decision doc + rules + regenerated json | 0 null `declaredOwner` |
Then serial: A0G-03, A0G-05 (same rules file, one lane), A0G-08, A0G-09 (independent verifier).

## 4. Waits
- Founder: nothing new. Repo `kiorly-admin-control-center` is pre-approved; NOT created; coordinator creates it after A1 seams approval and S1 merge. No `kiorly_admin` DB, DROP, cross-DB grant or flag flip before A4-A6 approvals (class G).
- Coordinator: owner assignment, class B/C pass for A0G-02 and A0G-04, A1 branch sequencing for A0G-08.
- Marketplace PR 628 (H0c compose guard) gates E2.

Four statuses: docs BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
