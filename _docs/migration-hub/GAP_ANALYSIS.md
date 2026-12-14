# Migration Hub gap analysis (14 Dec 2026)

| Requirement area | Status | Notes |
|---|---|---|
| CSV/Excel import | Fully implemented (extend) | ON-05 `ImportJob` |
| Ops patient/opening migration | Partially implemented | `OpsMigrationJob` + ops-depth UI |
| Switch assessment / connectors | Partially implemented → enhanced | `BgSwitchProject` + Migration Hub catalog |
| Durable multi-stage orchestration | Built (Wave 1) | `MhMigrationJob` state machine |
| Validation / reconciliation cores | Built (FIXTURE_TESTED) | structural/clinical/financial/inventory gates |
| Mapping suggestions | Built (deterministic) | AI assist stub never invents values |
| Provider wizard | Built | `/migration` |
| Ops console | Built | `/rep/migration-ops` |
| Desktop RPA agent | Missing (contract only) | External binary + signing |
| Browser automation | Missing | Playwright extractors later |
| OCR digitization | Partial / platform-owned | Do not fork; integrate later |
| DICOM volume migration | Missing | Assessment connectors only |
| Data portability | Partial | Export manifest + existing `exports/` |
| Marketplace auto-on | Prohibited / enforced false | `marketplaceIndependent` default true |
