# AH-C2.c D09 — provider reads of Marketplace-owned sharedRecord via injected handles (W266 P2 finding)

Status: classification for the provider lane. Evidence: CODE-READ provider main `1b54be3`, `git grep sharedRecord apps/api/src` → 5 reads (read-only). No code change.

## Finding
W266 measured that the zone/import scanner's R1–R6 = 0 does not see table access through injected handles. Provider code reads the Marketplace-owned `sharedRecord` (patient vault metadata) through `marketAccess.sharedRecord()` / `marketOwned.sharedRecord` handles in 5 places.

| # | File:line | Read | Owner data | Class | Suggested owner read |
|---|---|---|---|---|---|
| 1 | `apps/api/src/lab/lab.service.ts:285` | `marketOwned.sharedRecord.findFirst({sub, kind:'LAB_RESULT', sourceRef:d.reportId})` → record id to set `resultRecordId` on the lab booking | record id handle | OWNER_READ via handle — replace | Marketplace read port: `records.resolveLabResult({sub, reportId}) -> {recordId}` or owner read model `lab_result_ref` |
| 2 | `apps/api/src/provider-site-clinic/marketplace-clinic-backend.ts:142` | `releasedDocuments`: metadata list (id, kind, title, signedAt) for sub/clinicId/visit window | vault document metadata | OWNER_READ via handle — replace | owner read port `records.releasedDocuments(sub, clinicId, from, to)` (metadata only, signed) |
| 3 | `apps/api/src/provider-site-lab/marketplace-lab-backend.ts:99` | `storeOriginal`: findUnique by uploaded record id (sha256, sizeBytes, fileName, mimeType, title) | vault metadata | OWNER_READ via handle — replace | `records.describe(recordId) -> metadata` (the same records handle that did the upload) |
| 4 | `apps/api/src/provider-site-lab/marketplace-lab-backend.ts:109` | `importable`: findUnique sharedRecord by recordId (sub/kind/status/sha256/meta) | vault metadata | OWNER_READ via handle — replace | `records.describe` + ownership check returned by the port |
| 5 | `apps/api/src/provider-site-lab/marketplace-lab-backend.ts:140` | `reports`: findMany sharedRecord `{sub, kind:'LAB_RESULT'}` metadata | vault report metadata | OWNER_READ via handle — replace | `records.labReports(sub, booking)` port returning metadata |

## Classification
- All 5 are **reads** of Marketplace-owned `sharedRecord` (patient vault metadata), none writes. They bypass the zone scanner because the access is a handle/injected delegate.
- Per the ownership rule they are **unauthorized dependencies** until an owner contract exists: the relying side reads a Marketplace-owned table directly.
- Direction: replace the handle table reads with a **Marketplace-owned read port**/read-model contract (records handle family) — the owning service returns only the metadata needed (id, kind, title, signedAt, sha256, sizeBytes, fileName, mimeType, verifyStatus, reportVersion). No cross-database FK/join.
- Until AH-C2's three-database split, these reads work on the shared DB; the split forces the owner contract anyway (the provider DB will not have `sharedRecord`).
- Scanner gap: the zone/import scanner (workspace boundary lane W211) does not see injected-handle access; extend the scanner to handle-based table reads or add this as an audit rule.

## Next
1. Marketplace/records owner: expose the read port (or a read-model) for the 5 cases; provider callers switch to it (small, per-file).
2. Provider lane: classify as fixture-testable; do not edit tables.
3. Workspace boundary lane: extend the scanner to handle access.
