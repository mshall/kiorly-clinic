# Migration compatibility matrix

Status: **DOCS** (14 Dec 2026). Evidence labels only — never advertise “certified” unless a row is **BUILT** with named fixtures and a lawful assessment record.

Parent: [MIGRATION_HUB.md](./MIGRATION_HUB.md) · ADR: [ADR-210](./adr/ADR-210-migration-hub.md)

---

## Evidence labels

| Label | Meaning |
|-------|---------|
| **BUILT** | Adapter or path exists in product code with automated tests (or documented ON-05/ops path). |
| **EXTRACTION_READY** | SDK adapter extracts to normalized rows + manifest checksums on fixtures; **not** end-to-end materialization/reconciliation. |
| **ASSESSMENT** | Process exists to evaluate a customer source; no production connector claim. |
| **UNTESTED** | Named as a backlog candidate; **no** fixture, **no** certification, **no** sales “supported” badge. |
| **UNSUPPORTED** | Explicitly out of scope or refused (e.g. unauthorized reverse engineering). |

---

## Source type × status

| Source type | Examples | Status | Notes |
|-------------|----------|--------|-------|
| **File — tabular** | CSV, XLSX | **BUILT** + **EXTRACTION_READY** | ON-05 `ImportJob` (patients, appointments, price list, staff); MH SDK adapters `mh-csv-utf8` / `mh-xlsx-basic` (fflate OOXML) fixture extract — not end-to-end |
| **File — structured docs** | JSON, XML exports | **EXTRACTION_READY** (JSON) / **ASSESSMENT** (XML) | MH SDK `mh-json-records` fixture extract + checksums; XML still assessment-only |
| **API — documented vendor** | Customer-authorized REST/SOAP | **ASSESSMENT** | Lawful credentials only; rate-limited extract |
| **API — undocumented / scraped** | — | **UNSUPPORTED** | No reverse engineering or auth bypass |
| **DB — customer dump** | PostgreSQL / SQL Server / MySQL dumps provided by customer | **ASSESSMENT** | Isolated migration storage; malware scan; encoding/normalization |
| **DB — live competitor host without auth** | — | **UNSUPPORTED** | |
| **Backup — vendor official export** | Clinic/pharmacy “export all” packages | **ASSESSMENT** | Prefer vendor-supported formats |
| **Desktop app local files** | Access/MDB, proprietary `.dat` | **UNTESTED** | Future Windows agent = read-only extract under contract; many formats remain unsupported |
| **Browser / SaaS UI scrape** | — | **UNSUPPORTED** | |
| **Report packs** | PDF/XLS management reports | **ASSESSMENT** / **UNTESTED** | Useful for reconciliation cross-checks; not primary clinical SoR |
| **PDF charts / scanned notes** | — | **UNTESTED** | OCR assist may propose text; **never** auto-commit clinical values |
| **OCR** | Image → text assist | **UNTESTED** | Optional AI assist; human validation required; no invented labs/Rx |
| **HL7 v2** | ADT/ORM/ORU feeds | **UNTESTED** | Placeholder for lab/clinic interfaces |
| **FHIR R4** | Patient, Encounter, Observation | **UNTESTED** | Preferred long-term interchange where available |
| **DICOM** | Study metadata / references | **ASSESSMENT** | Migrate **metadata** and references; **do not alter** diagnostic pixels or clinically meaningful tags |
| **Org import receiver** | Marketplace org package | **BUILT** (flag OFF) | `clinic.org_import_receiver` launch-locked; not a legacy HIS connector |

---

## Egyptian / regional systems backlog (placeholders)

All rows below are **UNTESTED** until a lawful assessment + fixture pack exists. Do **not** tell customers these are certified or supported.

| System / class (illustrative) | Vertical hint | Status | Blocker |
|-------------------------------|---------------|--------|---------|
| Generic Egyptian clinic desktop (Access/FoxPro-era) | Clinic | **UNTESTED** | Format inventory + lawful extract path |
| Generic Arabic pharmacy POS / inventory | Pharmacy | **UNTESTED** | Units, batches, barcode identity |
| Hospital HIS (on-prem, Egypt) — unnamed until assessed | Multi | **UNTESTED** | DPA, residency, vendor export availability |
| Lab analyzer middleware / LIS CSV | Lab | **UNTESTED** | Units / reference ranges |
| PACS / RIS with DICOM + HL7 | Radiology | **UNTESTED** | Metadata-only policy; PACS retention with customer |
| Dental charting desktop (local) | Dental | **UNTESTED** | Tooth-level chart mapping |
| Nursing / home-care visit apps | Nursing | **UNTESTED** | Consent + assignment integrity |
| Cloud SaaS clinic (Egypt) with official export API | Clinic | **ASSESSMENT** | Only after customer-authorized API docs |
| Cloud SaaS without export / ToS forbid extract | Any | **UNSUPPORTED** | |

When a named vendor completes assessment, promote that row to **ASSESSMENT** with date + owner, then **BUILT** only after fixtures and Hub wiring.

---

## Vertical coverage vs engines today

| Vertical | File import (ON-05) | Ops materialisation | Hub lifecycle |
|----------|---------------------|---------------------|---------------|
| Clinic | **BUILT** (subset entities) | **BUILT** / flag OFF (ops-depth) | **DOCS** + BgSwitch on sibling branches |
| Pharmacy | Partial / **ASSESSMENT** | **ASSESSMENT** | **DOCS** |
| Dental | **ASSESSMENT** | **ASSESSMENT** | **DOCS** |
| Lab | **ASSESSMENT** | **ASSESSMENT** | **DOCS** |
| Radiology | **ASSESSMENT** (no image rewrite) | **ASSESSMENT** | **DOCS** |
| Nursing | **ASSESSMENT** | **ASSESSMENT** | **DOCS** |

---

## Sales / marketing rules

1. Quote only labels from this matrix.
2. “We move you in…” language ([ONBOARDING.md](./ONBOARDING.md)) must stay honest to **BUILT** capacity + assessment process.
3. Never invent SLAs, certifications, or “works with every Egyptian HIS” claims.
