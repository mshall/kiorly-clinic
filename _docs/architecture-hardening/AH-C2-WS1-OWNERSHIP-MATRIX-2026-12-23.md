# AH-C2 WS1 — provider schema ownership matrix (recalculated 23 Dec 2026)

Evidence: MEASURED (parse of provider `apps/api/prisma/schema.prisma` at 15ec558f and `@kiorly/platform/model-databases.json` at backend-components 1a015812). Recomputed on current main, no code change.

| Class | Models | Count |
|---|---|---|
| Owned authoritative (PROVIDER) | PROVIDER | 115 |
| Governed replicated kernel (ALL) | ALL | 5 |
| Non-owned — PLATFORM-owned in the provider ledger | PLATFORM | 114 |
| Non-owned — MARKETPLACE-owned in the provider ledger | MARKETPLACE | 54 |
| **Total** | | **288** |

Check: 115 + 5 + 114 + 54 = 288 = the 288 model blocks in the derived provider schema. Zero models missing from the ownership map (590 entries). This reproduces AH-B3 exactly (288; 115 owned; 5 replicated; 114 PLATFORM + 54 MARKETPLACE non-owned).

Six-way classification requested by the assignment: Owned authoritative = 115 (PROVIDER) + 5 (replicated kernel, explicit) = 120; Non-owned = 114 PLATFORM + 54 MARKETPLACE = 168 (to be classified one by one in the follow-up — this doc is the count reconciliation; the per-model six-class table follows).

Next: fix `scripts/derive-schema.mjs` (blind relation closure) + unit test, then publish the per-model class table.
