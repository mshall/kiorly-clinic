# Migration Hub connector fixtures

Synthetic demographics only (external_id, display_name, phone). **No PHI. No clinical values.**

| File | Adapter |
|------|---------|
| `csv-utf8.patients.csv` | `mh-csv-utf8` |
| `json-records.patients.json` | `mh-json-records` |
| `xlsx-basic.patients.xlsx` | `mh-xlsx-basic` (parsed via `fflate` OOXML; no SheetJS dependency) |

Status: **EXTRACTION_READY** (fixture extract + checksums), not end-to-end materialization.
