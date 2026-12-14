# Runbook — Migration Hub cutover

**Status (14 Dec 2026):** Pure checklist / hypercare cores **FIXTURE_TESTED** (`apps/api/src/migration-hub/cutover/*`). Live Nest worker path that stamps freeze windows and drives GO_LIVE from these cores remains **SCAFFOLD**. Flag `clinic.migration_hub_v1` stays **OFF**.

**When to use:** A Switch / Migration Hub project reaches `CUTOVER_APPROVAL` after successful reconciliation + provider review (+ optional parallel). Provider has signed off.

**Not for:** Cell residency moves ([EG_TENANT_CELL_MIGRATION.md](./EG_TENANT_CELL_MIGRATION.md)), routine deploys, or ON-05 simple CSV commits without a Hub project.

Related: [MIGRATION_HUB.md](../MIGRATION_HUB.md) · [MIGRATION_ROLLBACK.md](./MIGRATION_ROLLBACK.md)

Evidence cores:

- `apps/api/src/migration-hub/cutover/cutover-checklist.core.ts` — GO_LIVE gates (fail closed)
- `apps/api/src/migration-hub/cutover/hypercare-window.core.ts` — open/close + severity triage + exit criteria

---

## 0. Preconditions (machine-checkable gates)

`evaluateCutoverChecklist` requires **all** of the following before `CUTOVER_APPROVAL` → `GO_LIVE` (missing evidence fails closed):

- [ ] Authorization status **VERIFIED** (durable `MhAuthorization` / attested record — not DRAFT)
- [ ] Reconciliation status **VERIFIED** (promoted report — caller DRAFT JSON is not enough)
- [ ] Provider accepted (`providerAccepted`)
- [ ] Validation evidence present (server worker stamp — zero counters alone are not PASS)
- [ ] Freeze / read-only window active with the provider
- [ ] Current stage is `CUTOVER_APPROVAL`

Also (process):

- [ ] Roles remapped; opening balances agreed; exception list acknowledged
- [ ] Cutover window communicated (EN/AR as needed); rollback owner named
- [ ] Marketplace connect **not** implied — leave OFF unless provider explicitly requests a separate connect step
- [ ] EG tenants: residency / PDPC gate checked ([DATA_RESIDENCY_DECISION.md](../DATA_RESIDENCY_DECISION.md))

---

## 1. Freeze / final delta

1. Agree source freeze or read-only window with the provider (`freezeWindowActive`).
2. Capture final delta extract (lawful method only).
3. Run delta through the same validate → preview → commit path (`ImportJob` and/or `OpsMigrationJob` linked on `BgSwitchProject` / `MhMigrationJob`).
4. Re-run reconciliation pack; block on new critical failures; promote to **VERIFIED** only after trusted review.

---

## 2. Go-live checks

1. Provider sign-off recorded (who / when / scope) → `providerAccepted`.
2. Smoke: login, patient search, today’s appointments, post a test non-PHI or agreed sandbox payment path per market rules, document upload if in scope.
3. Confirm staff can open charts that were migrated; spot-check allergies, balances, inventory lots as applicable to vertical.
4. Confirm **Marketplace** still OFF unless an explicit connect was approved.
5. Write `AuditLog` / Hub audit: `MIGRATION_CUTOVER` with project id (no PHI payloads).
6. Advance stage only when `evaluateCutoverChecklist(...).canGoLive === true`.

---

## 3. Hypercare handoff

1. Open hypercare via `openHypercareWindow` (window typically 14–30 days; core caps at 30).
2. Open hypercare incident channel / queue linked to project id (**SCAFFOLD** for automated channel wiring).
3. Triage issues with `triageHypercareIssue` → `SEV1`…`SEV4` codes; escalate SEV1/SEV2.
4. Schedule day-1 and day-7 data-quality reviews.
5. Do **not** destroy source systems during hypercare (`sourceSystemRetained`).

---

## 4. Success / exit criteria

- Close hypercare only when `evaluateHypercareExit` / `closeHypercareWindow` pass: no open SEV1/SEV2, critical integrity clear, day-1 + day-7 reviews done, provider exit sign-off, source retained.
- Project may move toward `COMPLETED` only when critical integrity items are clear and hypercare exit criteria are met.
- Sales/marketing must not claim cutover success while critical exceptions remain.
