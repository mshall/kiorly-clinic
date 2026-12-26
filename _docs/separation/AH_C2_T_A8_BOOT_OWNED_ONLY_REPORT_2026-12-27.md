# AH-C2 T-A8: Marketplace boot on an owned-tables-only database (W655, 27 Dec 2026)

Status: **MEASURED-SCRATCH run, criterion T-A8 NOT MET.** Nothing was run against TEST, LIVE or AWS; no secret, no PHI, no real data; nothing deployed, flagged or merged. Public-safe: no hosts, account ids or row values. Evidence file: `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.json` (same folder). Nothing here marks an AH-C2 criterion MET. Design source: `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md` (finding N1, test T-A8).

## 1. What ran

| Item | Value |
|---|---|
| Harness | `scripts/ah-c2/boot-on-owned-only-db.mjs` + `.test.mjs`, marketplace PR 596 (branch `claude/w655-boot-owned-only`), FIXTURE_TESTED by 13 offline cases |
| Code under test | marketplace `main` `d51d193c`, platform library built locally from its pinned ref `c90df74d` (0.33.0) |
| Database | one scratch `postgres:18` container, 127.0.0.1 only, random password, removed after the run (0 left) |
| Schema | `prisma7 migrate diff --from-empty` of the derived marketplace schema: tables, indexes, foreign keys. Triggers and the CHECK supplement are NOT applied |
| Boot | `node dist/main-marketplace.js`, allow-list environment, dummy provider peer (loopback, unreachable by design), 45 s settle window |

## 2. Results

| # | Check | Threshold | Measured | Verdict |
|---|---|---|---|---|
| 1 | owned tables present | 304 of 304 | 304 of 304 | pass |
| 2 | non-owned tables present | 0 | 0 | pass |
| 3 | service boots, `health/live` 200 | yes | yes, about 1.5 s | pass |
| 4 | missing relations reached | **0** | **8** | **fail** |
| 5 | missing columns reached | 0 | 0 | pass |
| 6 | probed routes with 5xx | 0 of 19 | 3 of 19 (`/markets`, `/bootstrap`, `/flags/effective`) | fail |

Probe: 19 routes, 7 answered 200 (four health routes, `discovery/providers`, `public/leads/config`, `passport-v2/service-concepts`), 9 answered 401/403/400 (guard or validation ran first, so they prove nothing about the tables), 3 answered 500.

## 3. Non-owned relations the code reached (MEASURED-SCRATCH, this run)

The set varies by a table or two between runs because start-up jobs race the probes (3, 7, 8, 8 and 8 relations in five runs on the same commit, the last three with the 45 s settle). The union is what matters: every one is owned by PLATFORM and is read by a SHARED-zone module that now runs on the Marketplace database (finding N1).

| Relation | Owner | Occurrences | Module context | Nearest frames (runtime) |
|---|---|---|---|---|
| `Communication` | PLATFORM | 2 | `comms` | `comms/comms.service.js:120` |
| `ControlState` | PLATFORM | 2 | (PostgreSQL log) | `control-plane/flags.service` |
| `FlagDefinition` | PLATFORM | 9 | `flag-definition-sync`, HTTP | `control-plane/flags.service.js:75`, `market/market.service` |
| `FlagGateEvidence` | PLATFORM | 1 | (PostgreSQL log) | `control-plane/flags.service` |
| `FlagValue` | PLATFORM | 4 | `flags` | `control-plane/flags.service.js:368` |
| `MessageLog` | PLATFORM | 8 | (PostgreSQL log) | `messaging/messaging.hub`, `comms/comms.service` |
| `OrganisationAttribute` | PLATFORM | 1 | (PostgreSQL log) | `control-plane/flags.service` |
| `PolicySetting` | PLATFORM | 3 | `policy` | `policy/policy.service.js:35` |

Frames are the nearest stack lines in the logs (heuristic) under `vendor/kiorly-platform/dist/`. Effect seen: the service stays up (errors are caught and retried), but `/markets`, `/bootstrap` and `/flags/effective` answer 500, the policy and flag definition loads fail, and the outbox and messaging hub tick against missing `MessageLog`. Three families fail: control-plane flags (5 tables), policy (1), comms and messaging (2).

## 4. Static reach (CODE-READ, lower bound)

Non-owned models named by code the Marketplace service loads: **164** (163 PLATFORM, 1 PROVIDER: `SafetyAlert`) across **66 modules**, 160 of them written as well as read. 16 of the 164 are named by MARKETPLACE-zone modules (`AuditLog`, `CareFamilyGrant`, `CmsDamAsset`, `CmsPublishStaging`, `CommunicationSuppression`, `ConsentRecord`, `Dependant`, `DeviceToken`, `IdentityCredential`, `IdentityMapping`, `IdentityRelationship`, `Message`, `NotificationPreference`, `PatientProfile`, `PaymentIntent`, `WebhookReceipt`); all 164 are named by SHARED-zone modules. Largest: `ops` 56, `pay` 22, `commissions` 17, `organization-registry` 14, `enterprise-ops` 13, `control-plane` 12, `comms` 11, `ai-gateway` 10. Per model, module and file hints (relative to `apps/api/src` or `vendor/kiorly-platform/src`) are in the JSON under `staticReach.models`. This is the work list for Phase B: each model needs a port, a replica, or a move of the module to the process that keeps the platform database.

## 5. What this does and does not show

- It shows that the Marketplace image starts on an owned-only database and serves its health routes, and names the first 8 non-owned relations hit within 45 s with no authenticated traffic. Pass condition for T-A8 (0 missing relations, 0 routes with 5xx) is not met.
- It does not show the full count: authenticated routes (the 401/403 majority of the probe), background jobs on longer intervals, and the 164 statically reached models are not exercised. Count is a floor, not the answer. UNVERIFIED beyond the 19 routes and 45 s.
- Triggers and CHECK constraints were not applied (they need the frozen supplement of the design note); relation errors are unaffected, constraint behaviour is UNVERIFIED.
- The platform library was built from the pinned ref out of a local clone (no network). Provider peer calls are unreachable by construction in this run.

## 6. Reproduce (scratch only)

`node scripts/data-split.mjs schemas` and `npx prisma7 generate` and `npx nest build` in `apps/api` (with `vendor/kiorly-platform` built by `scripts/bootstrap.mjs`), then `node scripts/ah-c2/boot-on-owned-only-db.mjs --settle-ms 45000 --out <file>`. Exit 0 only when every number of section 2 is at its threshold; exit 1 now.
