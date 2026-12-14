# V6 ground truth (Clinic) — continuous execution

**As of:** 14 Dec 2026 (session 2)  
**Control Center / AI / IdP admin:** untouched.

## Maturity (honest)

| Capability | Level | Evidence |
|---|---|---|
| CSV opening-balance integrity | **L2** (+ API **L3** preview) | `csv-import.node.test.ts`, `POST .../migration/opening-balances/preview` |
| Migration jobs persistence | **L3** | `OpsMigrationJob` + list/rollback API; no patient row materialisation UI complete |
| Revenue recovery fold | **L2** core + **L3** ingest/dashboard API | `recovery-queue`, `OpsRecoveryOpportunity`, `/ops-depth/recovery/*` |
| Closed-loop referrals | **L2** SM + **L3** Nest/Prisma | `OpsClinicalReferral`, `/ops-depth/referrals*` |
| Ops depth UI | **L4** (page present) | `/ops-depth` + EN/AR; signed-in TEST **UNVERIFIED** |
| J01 reception browser (V6-013/014) | **L4 partial** (local demo) | `qa01-golden-flow.spec.ts` J01 describe + `kx04-marketplace-booking.integration.test.ts` API; `j01-reception-browser-scope.node.test.ts` |
| Flag `clinic.ops_depth_v4` | **OFF** launch-locked | writes refuse; preview/revoke readable |
| DEPLOYED_TEST | **NO** | Clinic pushes use `[skip ci]` |

## Migrations

- `20271214120000_ops_depth_v6` applied locally (OpsMigrationJob, OpsRecoveryOpportunity, OpsClinicalReferral). Additive; no Dr Ahmed wipe.

## Local verify

```bash
cd apps/api && node --import tsx --test --test-concurrency=1 \
  src/import/csv-import.node.test.ts \
  src/ops-depth/recovery-queue.node.test.ts \
  src/ops-depth/ops-depth-migration.node.test.ts \
  src/ops-depth/ops-depth-recovery-fold.node.test.ts \
  src/continuity/referral-loop.node.test.ts
```

## Remaining (programme)

- Durable patient/appointment materialisation + reconciliation UI
- Recovery contact workflows + campaign overlap guards
- Cross-product referral destinations (Lab/Rad/Pharmacy)
- Full J01 01–21 on TEST with Playwright (BLOCKED: joint `03-booking-golden.e2e.ts`, marketplace stack, DEPLOYED_TEST)
- Vertical depth wires (Pharmacy/Lab/Rad/Dental agents)
- Patient + business website P1 (parallel agents)
- Gate D / PSP sandboxes / residency — founder/external
