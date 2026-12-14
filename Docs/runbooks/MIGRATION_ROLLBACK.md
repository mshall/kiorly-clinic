# Runbook — Migration Hub rollback

**Status (14 Dec 2026):** Pure rollback-plan core **FIXTURE_TESTED** (`apps/api/src/migration-hub/cutover/rollback-plan.core.ts`). Live Nest / worker execution of the ordered steps remains **SCAFFOLD**. Flag `clinic.migration_hub_v1` stays **OFF**.

**When to use:** Post-cutover failure, critical integrity regression, or provider-requested abort while source systems are still available.

**Not for:** Undoing a single ON-05 commit of untouched rows (use ImportJob undo), or cell residency rollback ([EG_TENANT_CELL_MIGRATION.md](./EG_TENANT_CELL_MIGRATION.md)).

Related: [MIGRATION_CUTOVER.md](./MIGRATION_CUTOVER.md) · [MIGRATION_HUB.md](../MIGRATION_HUB.md)

Evidence core: `apps/api/src/migration-hub/cutover/rollback-plan.core.ts` — eligibility by stage, soft-delete/undo inventory, ordered **data** steps (never shell commands).

---

## 0. Preconditions

- [ ] Rollback owner + provider contact reachable
- [ ] Source system **still intact** (`sourceSystemIntact` — never destroy source as standard practice)
- [ ] Inventory of post-cutover activity in Kiorly (appointments, encounters, payments, uploads — ids/timestamps in ops tickets; minimize PHI)
- [ ] Linked `OpsMigrationJob` / `ImportJob` ids known on the Hub project
- [ ] Explicit rollback request for post-cutover stages (`rollbackRequested`)

`buildRollbackPlan` modes:

| Stage band | Mode |
|------------|------|
| Pre-import planning / validation | `CANCEL_ONLY` |
| `INITIAL_IMPORT` … `CUTOVER_APPROVAL` | `SOFT_ROLLBACK` |
| `GO_LIVE` / `POST_VERIFICATION` | `POST_CUTOVER_ROLLBACK` |
| Terminal (`COMPLETED`, `ARCHIVED`, …) | `NOT_ELIGIBLE` |

---

## 1. Contain

Ordered plan steps (examples from the core — declarative strings, **not** shell):

1. `contain_tenant_writes`
2. `pause_outbound_messaging_workers`
3. `confirm_marketplace_remains_off`

---

## 2. Preserve post-cutover work

1. `inventory_post_cutover_activity` / `export_post_cutover_activity_metadata` when counts > 0.
2. Decide with provider: replay into source, hold for re-cutover, or manual re-entry (`agree_disposition_of_post_cutover_work`).
3. Prefer soft-delete / merge tools over hard deletes; **never** `aws s3 rm` patient/encounter/operation uploads to “clean up”.

Inventory kinds (all `hardDeleteAllowed: false`):

- `PRESERVE_POST_CUTOVER_ACTIVITY`
- `IMPORT_JOB_UNDO_UNTOUCHED`
- `OPS_MIGRATION_JOB_ROLLBACK`
- `SOFT_DELETE_MIGRATED_ONLY_ROWS`
- `DOCUMENT_BLOBS_RETAIN`

---

## 3. Engine rollback hooks

1. `run_ops_migration_job_rollback_hooks` where implemented for materialised rows.
2. `undo_untouched_import_job_rows` only for rows still untouched by clinical/financial activity.
3. `soft_delete_migrated_only_conflicts` — soft-delete migrated-only rows that conflict with returning to the source as system of record.
4. `retain_document_blobs` — do not hard-delete live document objects.
5. Record audit: `record_audit_migration_rollback` with project id and job ids (no extract payloads).
6. `move_stage_to_rolled_back`.

---

## 4. Restore system of record

1. `restore_source_as_system_of_record` — staff resume work on the **agreed** system of record (usually the legacy source).
2. Move Hub project to `ROLLED_BACK`.
3. `schedule_root_cause_before_recutover`.

---

## 5. Prohibited during rollback

From `ROLLBACK_PROHIBITED` (and process):

- Hard-delete of patient rows or live document blobs
- `aws_s3_rm_uploads` / destroying the source system
- Inventing balances or clinical values to “make counts match”
- Claiming rollback success while post-cutover money/clinical rows are unexplained
- Enabling Marketplace as a side effect
- Shell / destructive CLI as plan steps — plans are **data strings only**
