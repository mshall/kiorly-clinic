# AH-C2 WS9 — Product database ownership audit and phased independence roadmap (23 Dec 2026)

Owner: DeepSeek (WS9). Basis: adopts `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md` (W78, read-only) and the AH-C2 assignment (founder approved, TEST only). No product code change in this document. Evidence labels: CODE-READ for the W78 matrix, BUILT for this roadmap only.

## 1. Audit (adopted, not repeated)
W78 section 1 holds the per-product matrix (Clinic own RDS; Pharmacy `pharmacy`, Lab `lab`, Radiology `radiology` (RLS `rm_app`), Dental `dental` (RLS `kd_app`), Passport 10 models, Migration Hub `MH_DATABASE_URL`; Nursing/Physio inside Clinic; Pay/Messaging are `@kiorly/platform` modules; Health Twin, erx-core, patient-identity are libraries; business-mobile is a client; Marketplace 590 models; Provider 288 with 168 non-owned). W78 section 1.2 records that the identity model is CODE-READ only — no catalog proof on TEST yet.

## 2. Ownership gaps WS9 records for the AH-C2 evidence
| Gap | Evidence | Owner workstream |
|---|---|---|
| Role/privilege state on TEST for pharmacy, lab, radiology, dental, passport is CODE-READ only | W78 1.2 | WS3 (roles) + WS4 (restore) |
| Pay and Messaging schemas share `kiorly_platform` with no per-module schema/grant split | W78 1 | WS3 (grants), then P2 |
| 168 non-owned provider models (114 PLATFORM, 54 MARKETPLACE) in the provider ledger | WS1 matrix `AH-C2-WS1-OWNERSHIP-MATRIX-2026-12-23.md` | WS1 → WS2 |
| Migration Hub has its own DB URL but is not in the TEST host list | W78 1 | P5 with its first deployment |
| Business-side Marketplace runtime dependencies (flag snapshot, handles, receipts) | W78 2 (AH-C3/AH-C1) | P3 |

## 3. Phased roadmap (W78 section 3, mapped to workstreams)
| Phase | When | Action | Own database | Workstream |
|---|---|---|---|---|
| P0 | Now, read-only | Verify role/privilege claims on TEST with catalog queries; record in AH-C2 evidence | No | WS3 |
| P1 | In flight | Three DBs (kiorly_marketplace, kiorly_provider, kiorly_platform) on the existing instance; role + migrator per DB; 168 non-owned resolved | Yes (three) | WS1-WS8 |
| P2 | After P1 passes gate 3 | Inside kiorly_platform: schemas + grants for Pay, Messaging, Identity/EMPI, Control/flags, Audit | No (schemas only) | WS3 |
| P3 | Parallel (code, not DB) | Remove Business-side Marketplace runtime dependencies | No | P3 (AH-C3/AH-C1) |
| P4 | After P2 | Reuse AH-C2 role design for Pharmacy, Lab, Radiology, Dental, Passport, Migration Hub: separate migrator role, per-service secret, REVOKE defaults | No | WS3 |
| P5 | With its first deployment | Provision migration_hub DB and role on the existing instance | Yes (one) | later |
| Trigger-only | Only when a trigger fires | Pay own DB, Messaging own DB | Yes | later |
| Never | — | Health Twin, erx-core, pay-contract, patient-identity, business-mobile, Physio pack, Nurse edition inside Clinic, orthanc | No | — |

Not proposed: a database per sub-domain, a separate instance per product now, a broker, a dedicated Messaging/Pay service now. No Aesthetics.

## 4. Next
- WS3 will turn P0 into a read-only catalog query list and then the idempotent role SQL.
- WS1 part 2 (derive-schema owner-aware closure) closes the 168 non-owned ledger issue at source.
