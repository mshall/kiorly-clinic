# Migration Hub (Kiorly Switch)

Status: **PARTIAL extraction** (15 Dec 2026) — architectural ownership corrected (ADR-211); Clinic Nest thinned toward a temporary façade; **not** cut over.  
**Ownership:** Independent shared service — see [ADR-211](./adr/ADR-211-independent-migration-hub.md) (supersedes ADR-210 service ownership). Canonical implementation: `mshall/kiorly-migration-hub` (Waves 0–9 on Hub `main`).  
Clinic `apps/api/src/migration-hub/` is a **temporary façade** (`TEMPORARY_FACADE.md`). Historical: [ADR-210](./adr/ADR-210-migration-hub.md).

Related: [KIORLY_SWITCH.md](./KIORLY_SWITCH.md) · [MIGRATION_COMPATIBILITY_MATRIX.md](./MIGRATION_COMPATIBILITY_MATRIX.md) · [MIGRATION_THREAT_MODEL.md](./MIGRATION_THREAT_MODEL.md) · [_docs/migration-hub/IMPLEMENTATION_TRACKER.json](../_docs/migration-hub/IMPLEMENTATION_TRACKER.json) · [_docs/migration-hub/GAP_ANALYSIS.md](../_docs/migration-hub/GAP_ANALYSIS.md)

---

## 1. Product overview

**Migration Hub** is the orchestration layer for **Kiorly Switch**: enterprise-grade migration from legacy systems onto Kiorly products, without starting from an empty chart.

| English | Arabic |
|---------|--------|
| Switch your system. Keep your business running. | انقل شغلك لكيورلي، من غير ما تبدأ من الصفر. |

It composes three existing building blocks:

```
Migration Hub (orchestration)
   ├─ BgSwitchProject …… assessment, commercial project lifecycle, connector registry façade
   ├─ ImportJob (ON-05) …… CSV/XLSX validate → preview → commit → undo
   └─ OpsMigrationJob …… ops migration jobs, materialisation, rollback hooks
```

**Not** a basic CSV upload alone. **Not** Kiorly-branded. **Independent platform service** (ADR-211) — not Clinic-owned long term. Marketplace remains **optional** and is **never** auto-enabled by cutover.

---

## 2. Lifecycle states

Aligned with Switch stages 1–10 ([KIORLY_SWITCH.md](./KIORLY_SWITCH.md) §3), Hub surfaces these project states:

| State | Switch stage | Intent |
|-------|--------------|--------|
| `ASSESSMENT` | 1 | Capture source system, volumes, risks → Standard / Advanced / Complex / Enterprise / Blocked |
| `PLANNING` | 2 | Scope, mapping, quotation; **provider authorization** + DPA before real PHI access |
| `EXTRACTION` | 3 | Lawful backup/export; encrypted transfer; checksums; malware scan |
| `TEST_MIGRATE` | 4 | Tenant-isolated rehearsal; never copy production PHI into shared demos |
| `RECONCILE` | 5 | Counts, identities, clinical links, financials, inventory, attachments |
| `UAT` | 6 | Provider acceptance of data, roles, balances, exceptions |
| `PARALLEL` | 7 | Controlled pilot / read-only compare; define system of record |
| `CUTOVER` | 8 | Final delta, freeze where agreed, sign-off, go-live |
| `HYPERCARE` | 10 | Intensive support window (typically 14–30 days) |
| `CLOSED` | — | Success criteria met; no open **critical** integrity failures |
| `BLOCKED` / `ROLLED_BACK` | 9 | Cannot proceed, or post-cutover rollback completed |

No project may be marked **CLOSED** while unresolved **critical** data-integrity failures remain.

---

## 3. Six verticals

| Vertical | High-level scope | Extra care |
|----------|------------------|------------|
| **Clinic / practice** | Demographics, IDs, allergies, diagnoses, encounters/notes, Rx, orders/results, appointments, billing, insurance, staff/roles, catalogues | Clinical + identity validation before approval |
| **Pharmacy** | Catalogues, SKUs/barcodes, pricing, lots/expiry, suppliers, PO/sales/returns, AR/AP, tax | Medication identity, units, batches, opening balances |
| **Dental** | Patients, tooth-level charts, treatments/plans, images, appointments, installments, lab orders | Chart integrity |
| **Laboratory** | Patients, test catalogues, orders, samples, results/ranges/units, reagents, contracts | Units and reference ranges |
| **Radiology** | Patients, orders, modalities, exams, reports, PACS refs, DICOM **metadata**, billing | **Do not alter** diagnostic images or clinically meaningful metadata |
| **Nursing / home care** | Care plans, visit schedules/history, assignments, observations, contracts, billing | Consent and assignment integrity |

Multi-branch organizations are in scope across verticals.

---

## 4. Prohibited behaviors

| Prohibited | Why |
|------------|-----|
| Branding Migration Hub / Switch as **Kiorly** | Product naming lock |
| Third parallel importer that bypasses `ImportJob` / `OpsMigrationJob` | Boundary + audit integrity |
| Claiming **certified** / universal compatibility without matrix evidence | Honesty; sales risk |
| Reverse engineering or auth bypass of competitor systems | Lawful-access only |
| AI inventing clinical, financial, inventory, dosage, or identity values | Patient safety + money integrity |
| Unverified auto-map of critical fields | Same |
| Auto-enabling **Marketplace** on cutover | Marketplace must stay optional |
| Destroying source systems as standard practice | Rollback / continuity |
| Copying production PHI into shared sales demos | Isolation + residency |
| PHI in git, CI logs, analytics, or agent crash dumps | Threat model |
| Remote shell / arbitrary code execution via Windows agent | Agent contract |
| Hard-deleting live patient/document rows “to clear duplicates” during migrate | Prefer merge / soft-delete tools; protect Dr Ahmed Shall / S3 uploads |

---

## 5. Wave plan (0–5)

| Wave | Focus | Evidence target |
|------|-------|-----------------|
| **0** | Docs: ADR, matrix, threat model, runbooks, gap analysis, handoff | **DOCS** (this change) |
| **1** | Hub Nest façade wiring `BgSwitchProject` ↔ import/ops job IDs; flags OFF | BUILT / FIXTURE_TESTED (sibling merge) |
| **2** | Assessment + planning UX; connector registry reads; honest matrix UI | FIXTURE_TESTED |
| **3** | Extraction contracts; file/API adapters with lawful access; rehearsal env | FIXTURE_TESTED |
| **4** | Reconciliation packs; cutover/rollback runbook automation hooks; vertical scopes | FIXTURE_TESTED / LOCAL_E2E when UI ships |
| **5** | Hypercare signals; Windows agent **contract** + signed install placeholder; AI assist (optional, non-authoritative) | Contract-first; agent binary later |

Tracker: [`_docs/migration-hub/IMPLEMENTATION_TRACKER.json`](../_docs/migration-hub/IMPLEMENTATION_TRACKER.json).

---

## 6. AI assist (optional)

- May suggest column mappings, encoding fixes, or duplicate **candidates**.
- Must show confidence + human approval for critical fields.
- Must **never** fill invented diagnoses, dosages, money, stock counts, or IDs.
- Default: AI off unless an explicit Commercial/AI flag is ON and consent/processing terms allow.

---

## 7. Flag gating (compose first)

| Flag | Role |
|------|------|
| `migration.hub.enabled` | **Canonical** independent Hub flag (ADR-211). Not enabled in Clinic prod by façade thinning. |
| `clinic.migration_hub_v1` | **Temporary alias** gating Clinic Nest façade routes (Commercial; default / contracts pending) |
| `clinic.business_growth_v1` | Switch / BgSwitchProject façade (Commercial, default OFF) |
| `clinic.ops_depth_v4` | OpsMigrationJob writes |
| `clinic.org_import_receiver` | Org import receiver (launch-locked OFF) |
| ON-05 import routes | Existing onboarding authz |

Clinic job `create` stamps `assessmentJson.platformOwnership` with durable owner `mshall/kiorly-migration-hub` and canonical flag `migration.hub.enabled`.

---

## 8. Extraction progress (Clinic → Hub) — PARTIAL

| Step | State |
|------|-------|
| ADR-211 ownership + Hub repo Waves 0–9 | **DONE** (Hub) |
| Clinic Nest `TEMPORARY_FACADE` headers + ownership stamp | **DONE** (this change) |
| Quarantine Nest-unused connector SDK duplicates | **DONE** (`_quarantine/connector-sdk-duplicate/`) |
| Stop expanding Clinic MH cores | **IN FORCE** (fitness + docs) |
| Hub package consume / re-export of remaining pure cores | **OPEN** |
| Mh* state transfer + shadow-read | **OPEN** (do not drop Prisma models yet) |
| UI / API consumers → Hub; disable Clinic job creation | **OPEN** |
| Retire Nest module from `AppModule` | **OPEN** (decommissioning checklist in ADR-211) |

**Never** two orchestrators advancing the same job. **Never** use Dr Ahmed / live PHI for transfer tests.

---

## 9. Runbooks

- [MIGRATION_CUTOVER.md](./runbooks/MIGRATION_CUTOVER.md)
- [MIGRATION_ROLLBACK.md](./runbooks/MIGRATION_ROLLBACK.md)
- [MIGRATION_AGENT_INSTALL.md](./runbooks/MIGRATION_AGENT_INSTALL.md) — future signed Windows agent (placeholder)
