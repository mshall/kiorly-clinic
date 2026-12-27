# AH-C2 T-A8 re-measure on Marketplace main with the merged H1/H2 harness (W823, 27 Dec 2026)

Labels: **MEASURED-SCRATCH** (local scratch PostgreSQL container on 127.0.0.1, synthetic tokens minted in memory, local JWKS on 127.0.0.1, owned-tables-only database; no TEST, LIVE, AWS, real credential or real data). Both reports are `valid: true`. The result is a **FLOOR**; no criterion is claimed and T-A8 stays NOT MET (threshold 0 relations). Written from the Marketplace driver header and PR 762's harness spec (`AH_C2_C10_C13_C15_HARNESS_SPEC_2026-12-27.md`, which covers C10, C13 and C15; the T-A8 method itself is in the driver header and `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.md`).

## 1. Setup

| Item | Value |
|---|---|
| Marketplace build SHA | `fc3c6bd533a12fd21369405de693b132e112a98c` (`origin/main`, includes PR 605 H1/H2, PR 609) |
| Build | `npm ci --ignore-scripts`, `scripts/bootstrap.mjs` (platform pin `e1b680de`, 0.34.0) and `--prisma-client`, `node scripts/data-split.mjs schemas`, `npm run build` in `apps/api` (0 TypeScript errors) |
| Worktree | private Marketplace worktree under `_worktrees/kiorly-marketplace/` (removed afterwards) |
| Database | the driver's own scratch container per run (random port, owned tables only, removed by the driver after each run; 0 left behind). The brief's `w823-pg` name was not used: the driver names and removes its own containers |
| Load | 11.9 before the legacy run, 29.1 before the per-role run, 39.9 after it (gate 40 never exceeded while running) |
| Probes | 66 (42 bearer, 19 unauthenticated baseline kept), 3 runs, 45 s settle |

Commands (from the repo root of the worktree):

```
node scripts/ah-c2/three-runs-authenticated.mjs --out legacy.json
node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role --out perrole.json
```

Report sha256: legacy `8bb6bcc7cbc9a0ed58916b8dc5136ffb16155f624d963ce6a70f43923fc8c51b`, per-role `48ef9f588cf0bb05c751621f7674f608917c5565d6c8f0a9008816fc2495d510`.

## 2. Results

| | Legacy | Per-role (H1) |
|---|---|---|
| Missing relations per run | 21, 21, 21 | 35, 35, 35 |
| Union / in every run | 21 / 21 | 35 / 35 |
| Union digest | `f694a0b27aa1` | `90941009a50c` |
| Probes that reached the service | 17 | 34 |
| 5xx probes (per run) | 21 | 35 |
| Status mix (66 probes) | 2xx 9, 401 5, 403 28, 404 1, other 4xx 2, 5xx 21 | 2xx 11, 401 5, 403 11, 404 1, other 4xx 3, 5xx 35 |
| Unattributed relations (H2 window) | 4: `AuditLog`, `ControlCenterJitGrant`, `MessageLog`, `PolicySetting` | 5: `AuditLog`, `ChannelDeadLetter`, `ControlCenterJitGrant`, `IntegrationProfile`, `MessageLog` |

**Legacy: reproduced exactly.** 21 relations, union digest `f694a0b27aa1`, equal to W718 and W730. Nothing differs from the previous result.

**Per-role: superset of legacy.** 0 relations dropped, 14 added: `AuditChainCheckpoint`, `ChannelDeadLetter`, `CommsTemplate`, `Communication`, `ContentTranslation`, `DeviceModel`, `EmpiVerifierSource`, `InboundEventInbox`, `IntegrationProfile`, `MarketplaceCommissionRule`, `MessagingChannelState`, `ProviderHealth`, `PspSetting`, `QualificationEvidence`. The 21 legacy relations are all in the 35. Three of the 14 (`ChannelDeadLetter`, `IntegrationProfile`, `DeviceModel`) have no probe credited in the run 1 trace (the first two are listed unattributed) (attribution is a window, not a proof).

## 3. Per role (run 1 trace; the union is equal in all 3 runs, 35 each)

| Final role of the probe | Probes | Statuses | Relations credited to its probes |
|---|---|---|---|
| none (unauthenticated) | 22 | 200 x7, 400, 401 x5, 403 x3, 404, 500 x5 | `FlagDefinition`, `StatusProbe`, `SupportPolicy` |
| patient bearer | 17 | 200, 400, 403 x4, 500 x10, 503 | `Dependant`, `FlagDefinition`, `FlagGateEvidence`, `FlagValue`, `IdentityRelationship`, `Message`, `NotificationPreference`, `PatientProfile`, `PaymentIntent` |
| `ops_admin` rung (first of the ladder) | 21 | 200 x3, 400, 500 x16, 503 | `AuditChainCheckpoint`, `CommsTemplate`, `Communication`, `ContentTranslation`, `EmpiVerifierSource`, `FlagDefinition`, `HelpArticleControl`, `InboundEventInbox`, `MarketplaceCommissionRule`, `MessagingChannelState`, `PolicySetting`, `ProviderHealth`, `PspSetting`, `QualificationEvidence`, `ReferenceCatalogue`, `StatusEvent` |
| `finance`, `support`, `marketplace_super_admin` rungs | 0 | no probe ended on these rungs | none |
| `super_admin` rung (last, retries exhausted) | 4 | 403 x4 | none (still refused after 5 attempts) |
| product HMAC bearer | 2 | 500 x2 | `ProductRegistration` |

Reading: the plain `ops_admin` role set with the MFA step-up claims is enough for 21 of 25 ops probes (legacy `kiorly_admin` got 403 on 21). 4 ops probes stay 403 on every rung, so the route set behind them is still unmeasured. `ops_admin` probes are credited with 11 of the 14 new relations; the other 3 have no credited probe. Legacy `ControlCenterJitGrant` (W730: 25 hits, one per `ops_admin` probe) is in both unions.

## 4. Interpretation and non-claims

- The runtime non-owned reach is **at least 35 relations** under per-role tokens (was 21): the earlier 21 was a floor limited by the 403 wall, as the harness spec expected. For wave planning, the 14 new relations need an owner and wave assignment (not done here; the Phase B wave manifest check lists the 21 only).
- 5xx probes rise with reach (21 to 35); each missing relation produces a failing route when the Marketplace boots without the kernel tables.
- No identity or consent relation beyond `Dependant`, `IdentityRelationship`, `PatientProfile`, `NotificationPreference` was reached by patient probes; that is not evidence of independence (4 ops probes still 403, 22 unauthenticated probes).
- Per-role unattributed relations: 5 of 35 have no probe credited; attribution is a time window and background work may be mis-credited.
- Not run: TEST or LIVE, authenticated `finance`/`support` specific routes (no probe needed those rungs), a larger probe set.
- 0 of 15 MET stands; T-A8 is NOT MET.

## 5. Cleanup

Scratch containers removed by the driver (checked: 0 containers matching the scratch names remain); Marketplace and Clinic worktrees removed after the push. Reports were kept in the session scratch directory, not committed.

## 6. V22.5 closure row CP-10 re-measure attempt (27 Dec 2026, Marketplace `df72d2ae`)

Labels: **CODE-READ** (static reach, rebuilt on current main) and **UNVERIFIED** (boot probe not run). T-A8 stays NOT MET.

| Item | Before (closure plan CP-10) | After (this run) |
|---|---|---|
| Non-owned relations touched at runtime, floor | 16 legacy / 31 per-role / 29 per-role-reach, MEASURED-SCRATCH at MP `38161299` | **UNVERIFIED at `df72d2ae`**: boot probe not run (load 22.6 on 18 cores at start, 66.8 one-minute average later; gate is 0.75 per core). Last measured values stand as the floor for older code only |
| Statically reached non-owned models (CODE-READ, lower bound) | 164 across 66 modules (W655) | **164 across 66 modules** (platform pin `4a16de9c`, 0.66.0): 163 PLATFORM, 1 PROVIDER; 152 read and write, 8 write-only, 4 read-only; 948 write sites, 1058 read sites. MP merges 655, 665 to 672 did not change the static count |
| Wave coverage (`phase-b-waves.json`, `phase-b-wave-check.mjs`) | 164 classified + 11 unmanaged = 175 | unchanged, check result PASS (66 probes, 44 authenticated) |
| Routes with HTTP 500 | 3 of 19 (W655); 14 / 27 / 28 of 66 probes 5xx (legacy / per-role / per-role-reach, Kimi at `38161299`) | **UNVERIFIED now**; no per-route list could be regenerated (reports in `/tmp/kimi-ta8/` no longer exist) |
| Widened probe (workers, scheduled tasks, webhooks, queue consumers, admin) | not built | NOT built: the harness (`boot-on-owned-only-db.mjs`, `three-runs-authenticated.mjs`) only issues HTTP probes. Worker, cron, webhook-inbox and start-up reach is visible only in the settle window and in static reach |

Grouping of the 164 (what could be established without a boot):

| Group | Count | Basis |
|---|---|---|
| Static (all) | 164 | CODE-READ scan of MARKETPLACE and SHARED zone modules |
| Generated, test-only, migration-only | 0 | the scan reads source files only; Prisma client and specs are not counted; the 11 unmanaged tables (EMPI) are listed apart |
| Actual runtime access, reachable, start-up, dead code, approved contract | UNVERIFIED | needs a boot with the widened probe; a file-name heuristic was tried and rejected as too coarse to publish |

Replacement mechanism and owner per wave (from `phase-b-waves.json`, PROPOSAL; shape S1 versioned owner API or remote mode, S2 flag snapshot/projection, S3 policy projection, S5 owner admin API, S6 audit chain owner):

| Wave | Models | Owning module | Replacement | Closure row | Hours (ESTIMATE) |
|---|---|---|---|---|---|
| W4 money and commissions | 31 | Pay owner, commissions | S1 Pay owner remote mode | CP-11 | 24 |
| W1 comms | 17 | comms | S1 comms-owner port | CP-12 | 12 |
| W3 identity and patient core | 40 (34 S1, 6 S5) | identity kernel | S1 owner reads, EMPI readiness op | CP-14 | 10 |
| W6 long tail | 45 (43 S5) | ai-gateway, ops, webhooks, reliability, provider | S5 owner admin API; JIT grant runtime | CP-15, CP-16 | 8 + 8 |
| W2 policy, config, content | 19 (15 S5) | policy, reference, cms, status | S3 projection, S5 admin | CP-16 | within 8 |
| W0 flags and approvals | 10 | control plane | S2 snapshot, S5 approvals | CP-13 / CP-16 | not rowed (UNVERIFIED) |
| W5 audit | 2 | audit kernel | S6 chain owner | CP-13 | 14 |

Ranked fix list (ESTIMATE, hours from the closure plan): 1 CP-11 Pay owner 24; 2 CP-13 replay and chain 14; 3 CP-12 comms 12; 4 CP-14 four relations 10; 5 CP-15 and CP-16 8 each. No tiny single-module fix without an ownership decision was identified, so no PR was opened.

Next step for CP-10 (needs a window with load below 0.75 per core): run `three-runs-authenticated.mjs` for the three profiles on `df72d2ae` plus the platform pin, then add a probe family for worker, webhook-inbox and queue entry points.
