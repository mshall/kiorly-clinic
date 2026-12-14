# Runbook — Migration Hub rollback

**When to use:** Post-cutover failure, critical integrity regression, or provider-requested abort while source systems are still available.

**Not for:** Undoing a single ON-05 commit of untouched rows (use ImportJob undo), or cell residency rollback ([EG_TENANT_CELL_MIGRATION.md](./EG_TENANT_CELL_MIGRATION.md)).

Related: [MIGRATION_CUTOVER.md](./MIGRATION_CUTOVER.md) · [MIGRATION_HUB.md](../MIGRATION_HUB.md)

---

## 0. Preconditions

- [ ] Rollback owner + provider contact reachable
- [ ] Source system **still intact** (never destroy source as standard practice)
- [ ] Inventory of post-cutover activity in Kiorly (appointments, encounters, payments, uploads)
- [ ] Linked `OpsMigrationJob` / `ImportJob` ids known on the `BgSwitchProject`

---

## 1. Contain

1. Set tenant or clinic surfaces to read-only / maintenance banner where available; otherwise stop staff writes by process.
2. Pause outbound messaging and fiscal submit workers for the tenant if they were enabled for go-live.
3. Do **not** auto-toggle Marketplace (should already be OFF unless explicitly connected).

---

## 2. Preserve post-cutover work

1. Export or snapshot transactions created **after** cutover (ids, timestamps, amounts metadata — minimize PHI in ops tickets).
2. Decide with provider: replay into source, hold for re-cutover, or manual re-entry.
3. Prefer soft-delete / merge tools over hard deletes; **never** `aws s3 rm` patient/encounter/operation uploads to “clean up”.

---

## 3. Engine rollback hooks

1. Use `OpsMigrationJob` rollback hooks where implemented for materialised rows.
2. Use ON-05 undo only for rows still untouched by clinical/financial activity.
3. Soft-delete migrated-only rows that conflict with returning to the source as system of record.
4. Record `AuditLog`: `MIGRATION_ROLLBACK` with project id and job ids (no extract payloads).

---

## 4. Restore system of record

1. Confirm staff resume work on the **agreed** system of record (usually the legacy source).
2. Move Hub project to `ROLLED_BACK`.
3. Schedule root-cause + re-assessment before any new cutover attempt.

---

## 5. Prohibited during rollback

- Hard-delete of live document blobs
- Inventing balances or clinical values to “make counts match”
- Claiming rollback success while post-cutover money/clinical rows are unexplained
- Enabling Marketplace as a side effect
