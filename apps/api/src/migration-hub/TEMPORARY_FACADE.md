# TEMPORARY_FACADE — Clinic Migration Hub (ADR-211)

**Status:** PARTIAL extraction. Clinic Nest module is a **temporary compatibility façade**.

| Concern | Owner after cutover |
|---------|---------------------|
| Durable job orchestration | `mshall/kiorly-migration-hub` |
| Canonical platform flag | `migration.hub.enabled` |
| Clinic flag (alias only) | `clinic.migration_hub_v1` |
| Mh* Prisma rows (until state transfer) | Clinic DB (soft-link façade) |
| Product patient materialization | Clinic receivers — Hub never writes PHI tables |

## Fail-closed rules

1. **Do not expand** Clinic MH orchestration cores — add engines in Hub.
2. **Never** two orchestrators advancing the same job.
3. **Do not** delete Mh* models / audit until Hub state transfer + shadow-read.
4. **Do not** enable production flags in this change.
5. New durable jobs after Hub cutover are created in Hub; Clinic creation stamps
   `platformOwnership` recording Hub as durable owner (see `facade-ownership.core.ts`).

Evidence: Hub Waves 0–9 tip on `mshall/kiorly-migration-hub` main; Clinic façade remains until UI/API consumers switch.
