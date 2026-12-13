# V6 Wave 1 ground truth (Clinic)

**As of:** 14 Dec 2026  
**Scope:** Kiorly Clinic P0 cores only this wave. Control Center / AI / IdP admin **out of scope**.  
**Evidence labels only.** Do not invent DEPLOYED_TEST or PRODUCTION_QUALIFIED.

## Fixes this wave (FIXTURE_TESTED)

| ID | Capability | Previous | Current | Target | Evidence |
|---|---|---|---|---|---|
| V6-001 | Invalid CSV amount `abc` | L1 broken (→0) | **L2** reject | L6 | `apps/api/src/import/csv-import.node.test.ts` |
| V6-002 | Quoted CSV `"Branch, Test",50000` | L1 broken | **L2** ok | L6 | same |
| V6-003 | Missing amount | L1 broken (→0) | **L2** reject | L6 | same |
| V6-004 | Preview mutates Set | L1 broken | **L2** side-effect free | L6 | same |
| V6-008/009 | Recovery 300−100 order | L1 broken (order-dependent) | **L2** net 200 any order | L6 | `apps/api/src/ops-depth/recovery-queue.node.test.ts` |
| V6-010 | Duplicate recovery events | partial | **L2** fold by transaction | L6 | same |
| V6-011 | Referral long path | L2 short only | **L2** expanded states | L6 | `apps/api/src/continuity/referral-loop.node.test.ts` |
| V6-012 | Consent withdraw | L2 | **L2** `consent_withdrawn` | L6 | same |

Local command (14 Dec):

```bash
cd apps/api && node --import tsx --test --test-concurrency=1 \
  src/import/csv-import.node.test.ts \
  src/ops-depth/recovery-queue.node.test.ts \
  src/continuity/referral-loop.node.test.ts
# → 17/17 pass
```

## Nest Migration Center surface (Wave 1b — API L3 preview)

| Route | Flag | Behaviour |
|---|---|---|
| `POST /ops-depth/migration/opening-balances/preview` | readable OFF | Strict CSV + money (V6-001…004) |
| `POST /ops-depth/migration/patients/preview` | readable OFF | Fingerprint plan |
| `POST /ops-depth/migration/patients/dry-run` | readable OFF | Against committed set |
| `POST /ops-depth/migration/patients/commit` | **requires** `clinic.ops_depth_v4` | Fingerprint commit only (no Prisma patient rows yet) |

Service tests: `ops-depth-migration.node.test.ts` **3/3**.

## Not done this wave

- Migration Center UI + Prisma job persistence / rollback (L4–L6)
- Revenue recovery operational queue UI
- Referral Nest module + cross-product persistence
- J01 browser L4/L5/L6
- Flag enablement on TEST tenants
- Deploy to AWS (Clinic live) — requires founder auth; use `[skip ci]` until then
- Control Center / Keycloak admin / AI
- Remote `origin/kiorex` absent on `mshall/kiorly-clinic` — main only this push

## Maturity honesty

Cores **L2**; migration preview/commit API **L3** (in-memory fingerprints, no durable import jobs). Not L4+ (no UI / no TEST signed-in).
