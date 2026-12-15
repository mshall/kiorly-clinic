# Kiorly Switch

Status: **Scaffold + orchestration shipped** behind `clinic.business_growth_v1` / `clinic.migration_hub_v1` (default OFF). Builds on ON-05 `ImportJob` and ops-depth `OpsMigrationJob`.

Architecture: [BUSINESS_GROWTH_ARCHITECTURE.md](./BUSINESS_GROWTH_ARCHITECTURE.md) · Matrix: [BUSINESS_GROWTH_CAPABILITY_MATRIX.md](./BUSINESS_GROWTH_CAPABILITY_MATRIX.md) (#21–23) · Trust: [TRUST_CENTER_SWITCH.md](./TRUST_CENTER_SWITCH.md) · Agent packaging: [../scripts/migration-agent/README.md](../scripts/migration-agent/README.md).

---

## 1. Positioning

**English:** Switch your system. Keep your business running.

**Arabic:** انقل شغلك لكيورلي، من غير ما تبدأ من الصفر.

Kiorly Switch is a flagship capability of **Kiorly for Business**: an enterprise-grade digital transformation and legacy migration programme — **not** a basic CSV upload alone.

It exists to lower switching cost from competing or outdated systems while protecting business continuity, data integrity, and lawful access.

Do **not** brand this product as Kiorly. Do **not** claim universal compatibility with every vendor system. Do **not** fabricate certifications or migration SLAs that are not operationally backed.

---

## 2. What exists today (foundations)

| Building block | Path / surface | Notes |
|----------------|----------------|-------|
| ON-05 structured import | `ImportJob`, `apps/api/src/onboarding/imports/`, UI `/onboarding/import` | CSV/XLSX validate → preview → commit; undo of untouched rows; AR/EN templates; rep `actingRepUserId` |
| Ops migration center | `OpsMigrationJob`, `apps/api/src/ops-depth/`, UI `/ops-depth` | Flag `clinic.ops_depth_v4`; L3 jobs / incomplete patient materialisation UI per V6 ground truth |
| Org import receiver | marketplace import paths | `clinic.org_import_receiver` launch-locked OFF |
| Marketing promise | `Docs/ONBOARDING.md` | “We move you in…” language — must stay honest to capacity |

**Missing:** Switch landing page, project lifecycle 1–10 product, connector registry, specialist portal, provider-facing Switch app, reconciliation packs, cutover/rollback/hypercare productization.

---

## 3. Lifecycle stages (1–10)

| Stage | Name | Intent |
|-------|------|--------|
| **1** | Free System Assessment | Capture current software, vendor/version, deployment, DB tech, exports, volume, users, branches, workflows, parity needs, risks → classify Standard / Advanced / Complex / Enterprise / **Blocked** |
| **2** | Migration Planning | Scope, mapping, effort, continuity, cutover, validation, training, security, quotation; **provider authorization** + data-processing arrangements **before** real data access |
| **3** | Secure Backup and Extraction | Encrypted transfer, checksums, malware scan, type validation, access expiry, tenant isolation, manifests — **lawful** sources only |
| **4** | Test Migration | Controlled tenant-isolated migration environment; **never** copy production PHI into shared sales demos |
| **5** | Data Reconciliation | Counts, coverage, financials, identities, clinical relationships, inventory/batches, attachments, integrity, duplicates, transforms → full reports |
| **6** | User Acceptance and Training | Provider review of data, workflows, roles, opening balances, inventory, clinical integrity, exceptions |
| **7** | Parallel Operation | Controlled pilot / read-only compare; avoid uncontrolled dual-write; define system of record |
| **8** | Final Cutover | Final delta, freeze where agreed, final reconcile, provider sign-off, go-live checks, continuity |
| **9** | Rollback | Tested procedures for post-cutover data — not “just restore old DB”; **never** destroy source systems as standard practice |
| **10** | Hypercare | Intensive support window (configurable, typically 14–30 days): incidents, adoption, data quality, workflows, training, satisfaction, resolution time |

No migration may be marked **successful** while unresolved **critical** data-integrity failures remain.

---

## 4. Connector framework rules

| Rule | Detail |
|------|--------|
| Lawful access only | Customer-authorized access, official exports, documented APIs, vendor-provided extracts, or other lawful methods |
| No reverse engineering | Never bypass competitor authentication, encryption, licensing, or access restrictions; never unauthorized extraction |
| Honest coverage | Unsupported/proprietary formats → assessment + connector development process — not fake “supported” badges |
| Adapter architecture | Registry, config, versioning, capability discovery, read-only extract, schema discovery, profiling, mapping, transforms |
| Localization | Arabic and English character handling; legacy encodings; date/timezone; currency/units normalization |
| Safety | Idempotent imports, checkpoints, resume/retry, batching, rate limits, dead-letter, manual remediation, lineage |
| Critical data | Unverified auto-map **forbidden** for clinical, financial, inventory, prescription, dosage, or identity fields — validation + approval required |
| Storage | Isolated migration storage, encryption, explicit retention limits; no PHI in git, CI logs, analytics, or shared demos |

Supported **source classes** (aspirational catalogue — ship incrementally): Excel/CSV/JSON/XML, common RDBMS, approved desktop/cloud systems, FHIR/HL7 where appropriate, documents/DICOM **metadata** (do not alter diagnostic images or clinically meaningful metadata).

---

## 5. Vertical migration scopes (summary)

| Vertical | Migrate (high level) | Extra care |
|----------|----------------------|------------|
| **Clinics / practices** | Demographics, IDs, contacts, history, allergies, diagnoses, encounters/notes, Rx, lab/rad orders & results, attachments, appointments, plans, billing/balances, insurance, staff/roles (remapped), branches, catalogues | Clinical + identity validation before approval |
| **Pharmacies** | Catalogues, barcodes/SKUs, pricing, inventory/lots/expiry, suppliers, PO/sales/returns/transfers, AR/AP, branches, tax lines | Medication identity, units, batches, opening balances |
| **Dental** | Patients, charts/tooth-level, treatments/plans, images, appointments, installments, billing, lab orders, inventory | Chart integrity |
| **Laboratories** | Patients, test catalogues, orders, samples, results/ranges/units, reports, reagents, pricing, contracts, billing | Units and reference ranges |
| **Radiology** | Patients, orders, modalities, exams, reports, study/PACS refs, DICOM metadata, appointments, billing | **Do not alter** diagnostic images or clinically meaningful metadata |
| **Nursing / home care** | Patients, care plans, visit schedules/history, assignments, observations, contracts, billing, staff schedules | Consent and assignment integrity |

Multi-branch organizations supported across verticals.

---

## 6. Reconciliation, cutover, rollback, hypercare

- **Reconciliation:** provider-visible packs + internal ops dashboards; critical failures block success.
- **Cutover:** checklist, optional source freeze, final delta, sign-off, controlled activation.
- **Rollback:** address transactions created after cutover; preserve source systems.
- **Hypercare:** dedicated intensive support; feeds customer-success health signals when CS ships.

Ops dashboard needs (future): active projects, stage, %, throughput, blockers, approvals, cutovers, rollback readiness, hypercare status — tenant-safe drill-down.

---

## 7. Relation to ON-05 and ops-depth

```
Kiorly Switch (product / lifecycle / connectors)
        │
        ├─► ImportJob (ON-05) …… file-based structured import, preview, commit, undo
        │
        └─► OpsMigrationJob (ops-depth) …… migration center jobs, rollback hooks, vertical materialisation
```

- Switch **extends** these engines; it does **not** replace them with a third importer.
- Field-rep assisted imports (`actingRepUserId`) remain valid entry into Stage 3–4 for simple file migrations.
- Complex/enterprise classes use assessment → connector → ops migration jobs.

---

## 8. Flag gating

| Flag | Use |
|------|-----|
| `clinic.business_growth_v1` | Planned Commercial **OFF** — Switch façade, projects, connector registry writes |
| `clinic.ops_depth_v4` | Existing — ops migration/recovery writes |
| `clinic.org_import_receiver` | Existing launch-locked — org import receiver |
| ON-05 import routes | Existing onboarding entitlements / authz |

Production enablement also requires: legal DPA / processing terms for real PHI extracts, residency gate for EG, specialist staffing, and honest public copy (no fabricated “certified migration partner” claims).

Marketplace remains **optional** — Switch must work for standalone Kiorly for Business tenants.

---

## 9. Public and sales surfaces (planned)

- Switch landing page (EN + AR) on business marketing site
- Sales scripts: [runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md](./runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md)
- Sales kit pointer: [SALES_KIT.md](./SALES_KIT.md)

## Related: Migration Hub
See `Docs/MIGRATION_HUB.md`, wizard `/migration`, flag `clinic.migration_hub_v1`.
