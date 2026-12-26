# V21 U5 design note: Nursing in-process Marketplace imports (W640, 27 Dec 2026)

Status: DESIGN ONLY, nothing implemented for U5. Reason: it is ambiguous (see section 3). Labels: CODE-READ, MEASURED (grep and the ratchet test), no runtime evidence.

## 1. What was fixed instead (same branch, `claude/w640-v21`)

| Surface | Fix | Behaviour change |
|---|---|---|
| U1 `home-visit.service.ts` (2 sites), U2 `waitlist-autofill.service.ts` | `hasShiftOverlap(db, tenantId, clinicianId, start, end)` in `nurse/nursing-owner-reads.contract.ts`; `assertNoShiftOverlap` now calls it too | none (same query) |
| U3 `commission-charge.service.ts` (BR55) | `carePlanSequenceOf(tx, appointmentId)`; the follow-up rule `sequence > 1` is unchanged | none |
| U4 `asset-release.ts` | `carePlanSubjectOf(db, tenantId, id)` | none |
| Detector | `nursing-owner-reads.node.test.ts`: no non-owner file may use any of the 31 owned delegates (0 hits after the fix, 5 before); a shrink-only ratchet `apps/api/test/nurse-marketplace-imports.json` for U5 | test only |

U3 is a money path: it needs the cross-agent review (risk 4) the audit asked for before merge. The function reads the same row inside the same transaction, so BR55 is bit-for-bit unchanged.

## 2. U5 measured

11 statements in 5 files import `../marketplace/` (care-plan-request 1, lab-sample 1, nurse.module 2, vertical-v1.controller 3, vertical-v1.service 4). The audit says 13: the 2 extra are `../kiorly/attribution-evidence.service` and `../kiorly/commission-statement-signing.contract` (signing helpers, not the Marketplace tree). They are not in the ratchet; they need their own owner (a signing helper that moves to contracts or backend-components, Shared components rule).

## 3. Why U5 is not implemented here

1. The four services (`RecordShareService`, `MarketplacePatientIntakeService`, `SlotHoldService`, `MarketplaceBookingService`) are concrete Nest providers with the Marketplace module importing `NurseModule` back (a cycle). A port needs an interface owner: contracts (`kiorly-contracts`) for types, `kiorly-backend-components` for the mock and the HTTP adapter. That is a cross-repo change with versioning and a mailbox migration note, not a one-file change.
2. Transaction semantics: `SlotHoldService` and booking share a Prisma client with the Nursing writer; a port turns a one-transaction hold into two calls (hold, then confirm). The failure ordering (release on rollback) is a design decision for the owners of the booking flow.
3. `RecordShareService.consentTokenFor` guards a lab hand-off: the port must fail closed (typed 503), never skip consent.

## 4. Proposed smallest safe path (needs owner decision)

1. Contracts: four port interfaces `RecordSharePort`, `PatientIntakePort`, `SlotHoldPort`, `GrantVerifyPort` with typed result and a typed unavailable error. Additive.
2. backend-components: in-memory mock plus HTTP adapter factory, extension point for the base URL.
3. Clinic: provide the existing services behind the ports in `MarketplaceModule` (adapter = today's class), swap the 11 imports for the port tokens, then lower the ratchet row by row. The ratchet already makes each step shrink-only and fails on stale rows.
4. Order: `lab-sample` (1, consent, fail closed), `care-plan-request` (1), controller guards (3, shared with the existing Marketplace auth contract), service (4, holds), module (2, last).

Decisions needed from the Marketplace and Nursing owners: the hold-then-confirm ordering (point 2 above) and where the signing helpers live.
