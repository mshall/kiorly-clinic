# R04 — Financial input ownership scan (V3)

**Date:** 15 Dec 2026 (Asia/Dubai)  
**Verdict:** Clinic/ops-depth own recoverable financial folds; Migration Hub CSV/connector readers are **EXTERNAL_SCOPE** for V3 credit.

## Product-owned (in Clinic)

| Surface | Path | Notes |
|---------|------|-------|
| Recovery queue fold | `apps/api/src/ops-depth/recovery-queue.core.ts` | Integer minors; currency identity; obligationMinor Wave 1b |
| Financial integrity | `apps/api/src/enterprise/financial-integrity.core.ts` | R01–R03 |
| Daily close | `apps/api/src/ops-depth/daily-close.core.ts` | Tender preview |
| CSV import preview (ops) | `apps/api/src/ops-depth/csv-import-preview.core.ts` | Preview only; not MH Hub |
| Org import receiver | `apps/api/src/import/` | Flag-gated; Clinic DB materialization |

## EXTERNAL_SCOPE (not V3 ownership)

| Surface | Owner | Notes |
|---------|-------|-------|
| Hub connector CSV/XLSX/JSON | `mshall/kiorly-migration-hub` | Independent platform; Clinic Nest MH is temporary façade (ADR-211) |
| Switch quotation | Hub `packages/switch-program` | Not a Clinic financial SoT |

## Evidence label

R04 ownership scan: **FIXTURE_DOCUMENTED** (this file). Live MH cutover still PARTIAL.
