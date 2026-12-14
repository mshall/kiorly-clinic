# Runbook — Migration Hub cutover

**When to use:** A Switch / Migration Hub project reaches `CUTOVER` after successful `RECONCILE` + `UAT` (+ optional `PARALLEL`). Provider has signed off.

**Not for:** Cell residency moves ([EG_TENANT_CELL_MIGRATION.md](./EG_TENANT_CELL_MIGRATION.md)), routine deploys, or ON-05 simple CSV commits without a Hub project.

Related: [MIGRATION_HUB.md](../MIGRATION_HUB.md) · [MIGRATION_ROLLBACK.md](./MIGRATION_ROLLBACK.md)

---

## 0. Preconditions

- [ ] Project state ≥ `UAT` with no open **critical** reconciliation failures
- [ ] Provider authorization + DPA / processing terms on file
- [ ] Migration staging checksums verified; malware scan clean
- [ ] Roles remapped; opening balances agreed; exception list acknowledged
- [ ] Cutover window communicated (EN/AR as needed); rollback owner named
- [ ] Marketplace connect **not** implied — leave OFF unless provider explicitly requests a separate connect step
- [ ] EG tenants: residency / PDPC gate checked ([DATA_RESIDENCY_DECISION.md](../DATA_RESIDENCY_DECISION.md))

---

## 1. Freeze / final delta

1. Agree source freeze or read-only window with the provider.
2. Capture final delta extract (lawful method only).
3. Run delta through the same validate → preview → commit path (`ImportJob` and/or `OpsMigrationJob` linked on `BgSwitchProject`).
4. Re-run reconciliation pack; block on new critical failures.

---

## 2. Go-live checks

1. Provider sign-off recorded (who / when / scope).
2. Smoke: login, patient search, today’s appointments, post a test non-PHI or agreed sandbox payment path per market rules, document upload if in scope.
3. Confirm staff can open charts that were migrated; spot-check allergies, balances, inventory lots as applicable to vertical.
4. Confirm **Marketplace** still OFF unless an explicit connect was approved.
5. Write `AuditLog` / Hub audit: `MIGRATION_CUTOVER` with project id (no PHI payloads).

---

## 3. Hypercare handoff

1. Move project to `HYPERCARE` (window typically 14–30 days).
2. Open hypercare incident channel / queue linked to project id.
3. Schedule day-1 and day-7 data-quality reviews.
4. Do **not** destroy source systems during hypercare.

---

## 4. Success criteria

- Project may move to `CLOSED` only when critical integrity items are clear and hypercare exit criteria are met.
- Sales/marketing must not claim cutover success while critical exceptions remain.
