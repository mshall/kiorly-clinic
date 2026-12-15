# Migration Hub gap analysis (14 Dec 2026; extraction note 15 Dec 2026)

**ADR-211:** Clinic Nest is a **TEMPORARY_FACADE** (**PARTIAL** extraction). Durable owner: `mshall/kiorly-migration-hub`. Connector SDK duplicates quarantined under `apps/api/src/migration-hub/_quarantine/connector-sdk-duplicate/` (Nest does not import).

| Requirement area | Status | Notes |
|---|---|---|
| CSV/Excel import | Fully implemented (extend) | ON-05 `ImportJob` |
| CSV/JSON extract SDK adapters | **EXTRACTION_READY** (Hub canonical; Clinic quarantined duplicate) | `mh-csv-utf8`, `mh-json-records` (+ `mh-xlsx-basic` via fflate); conformance fixtures; not end-to-end |
| Connector SDK contract | Built (FIXTURE_TESTED) | Hub `packages/migration-core/.../connector-sdk.core.ts`; Clinic copy quarantined |
| Ops patient/opening migration | Partially implemented | `OpsMigrationJob` + ops-depth UI |
| Switch assessment / connectors | Partially implemented → enhanced | `BgSwitchProject` + Migration Hub catalog (`EXTRACTION_READY` for file adapters) |
| Durable multi-stage orchestration | Built (Wave 1) | `MhMigrationJob` state machine |
| Validation / reconciliation cores | Built (FIXTURE_TESTED) | structural/clinical/financial/inventory + reconciliation-pack DRAFT/VERIFIED + exception queue |
| Mapping suggestions | Built (deterministic) | AI assist stub never invents values |
| Mapping plan + transform preview | Built (FIXTURE_TESTED) | required/critical blockers, aliases, conflicts; dry-run null+warnings |
| Vertical adapters (6) | SCAFFOLD | requiredEntities + ON-05 importJobEntityHints; no live domain import path |
| Provider wizard | Built | `/migration` |
| Ops console | Built | `/rep/migration-ops` |
| Desktop RPA agent | Missing (contract only) | External binary + signing — no Windows agent in this wave |
| Browser automation | Missing | Playwright extractors later |
| OCR digitization | Partial / platform-owned | Do not fork; integrate later |
| DICOM volume migration | Missing | Assessment connectors only |
| Data portability | Partial → deepened | Export manifest completeness (entities required; checksums optional) |
| Marketplace auto-on | Prohibited / enforced false | `marketplaceIndependent` default true |
| Proprietary EG HIS claims | UNTESTED / unsupported claims forbidden | Catalog backlog stays UNTESTED |
