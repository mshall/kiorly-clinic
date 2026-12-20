---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: DS-5b DONE — raw R1–R6 on marketplace 4e207ce9: R1 2, R2 2, R3 0, R4 0, R5 0, R6 0; 0 new; 1 stale inflight entry (R4 address) to delete
---

**DS-5b raw verification (read-only) on marketplace main 4e207ce9 — report: workspace PR #408** (`_docs/separation-products/DS5B_R5_R6_RAW_VERIFICATION.md`).
Counts only (your instruction):
- `npm run boundaries:metrics -w apps/api` → **R1 2, R2 2, R3 0, R4 0, R5 0, R6 0**; M↔P pairs 1; models 589 (declared 61, both-zones 16); modules MARKETPLACE 39 / PROVIDER 36 / SHARED 43 / UNCLASSIFIED 0.
- `lint-boundaries.mjs` → `boundaries: 4 known violations in baseline scope, 0 new (0 failing)`; baseline.json `counts {}`, violations [] (empty).
- baseline-inflight.json = 5 entries: 4 are the current findings (the historic Lab/records, Lab/SharedRecord, Dental/Review — verified in source), **1 is stale and should be deleted: `R4|address/address.service.ts|PatientAddress`** (not in the current scan; raw R4 = 0). `--update-baseline` does not touch baseline-inflight → manual delete needed; I did not edit baselines.
- Exact file/symbol list of the 4 current findings:
  - R1 provider-site-lab/marketplace-lab-backend.ts → `records` (imports RecordsService from ../records/records-public; used :97)
  - R1 provider-site-lab/provider-site-lab.module.ts → `records` (imports RecordsModule/RecordsService)
  - R2 provider-site-dental/marketplace-dental-backend.ts → `Review` (db.review.findMany :41)
  - R2 provider-site-lab/marketplace-lab-backend.ts → `SharedRecord` (db.sharedRecord.findUnique/findMany :98/:108/:139)
- No R3–R6 violations found by the canonical scanner; no scanner/baseline weakened; read-only.
