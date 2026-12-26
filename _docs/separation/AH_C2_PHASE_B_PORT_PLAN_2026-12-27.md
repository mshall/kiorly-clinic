# AH-C2 Phase B: port plan for the non-owned relations the Marketplace reaches (W661, 27 Dec 2026)

Status: **DESIGN ONLY (PROPOSAL).** No code in any product repository, nothing run against TEST, LIVE or AWS, nothing deployed, flagged or merged. No secret, no PHI, no real data, no host or account id. Public-safe.
Labels: CODE-READ (source read), MEASURED-SCRATCH (taken from W655's scratch run, not repeated here), FIXTURE_TESTED (existing CI), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET. All numbers that were not re-measured by W661 carry their source.
Revision W781 (27 Dec 2026): adopted W770 edits E1 to E5 (counts, W0 sixth relation, W1 request-time ops, W2 shapes, W6 `ControlCenterJitGrant` S1 and N7); E6 and E7 NOT applied because W782 showed them wrong (see the adoption note in `AH_C2_ORPHAN_AND_WAVE_MANIFEST_CHECK_2026-12-27.md`). Manifest edits M1 to M6 are in marketplace PR 606.
Inputs read: `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.{md,json}` (W655; harness in marketplace PR 596, still OPEN), `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md` (W643), `_docs/LLM_HANDOFF.md` section 0b, `_docs/agent-knowledge/w544.md` and `w552.md` (signed owner port, `PAY_OWNER_PORT_REMOTE`), `FOUNDER_DECISION_DELEGATION_MATRIX.md` and `FOUNDER_DECISION_GOVERNANCE.md` section 10, and, read-only on GitHub, backend-components `main` (`control-plane`, `flag-snapshot`, `service-ports`, `outbox/data-split/replica.ts`, `policy`, `market`, `common/ports`), provider-services `docs/PROVIDER_FLAG_SNAPSHOT_LKG.md`, marketplace `apps/api/boundaries/*.json` at `origin/main` (`d51d193c`).

## 0. Verdict

| # | Item | Result |
|---|---|---|
| 1 | The 8 reached relations | 5 are one subsystem (the flag control plane), 2 are one subsystem (comms and messaging), 1 is policy. Three small designs fix all 8; none needs a new database credential for the Marketplace |
| 2 | Shape that fits | Flags: **signed snapshot consumer** (exists; provider-services already consumes it). Comms: **signed owner port** (exists: `notify`, `patient-identity`; one new port). Policy: **read replica through `ReplicaRecord`** (exists, no new table) plus the owner keeps the writes |
| 3 | The 164-model static reach | 7 waves (W0 to W6). After W0 + W1 + W2 the 8 relations measured by W655 are gone (W730's later authenticated run with 66 probes measured 21 relations: W0 6, W1 3, W2 6, W3 3, W4 1, W5 1, W6 1, so 6 remain after W2; MEASURED-SCRATCH); the other 115 models are the long tail and need the T-A8 probe set strengthened first (9 of 19 probes answered 401/403/400 and prove nothing) |
| 4 | Founder questions | **0 today.** Every item is class A to C. Triggers that would turn an item into F or G are listed in section 5 |
| 5 | Flag defaults | Unchanged by design. Section 6 gives 9 invariants with a test each; the plan forbids "catch the missing table and answer ON" |
| 6 | First three PR-sized tasks | T1 flag read path (backend-components), T2 wave manifest and acceptance checker (marketplace), T3 owner-process routing read (Clinic docs and one measured table). Disjoint files, section 7 |

New findings of W661 (not in W643 or W655):

| # | Finding | Label | Effect |
|---|---|---|---|
| N3 | `PolicyService.onModuleInit` swallows a failed first load with a warning and serves `PROPOSED_DEFAULT` for every key. On the owned-only database the missing `PolicySetting` therefore does NOT fail loudly (it is in the app log only), and an ops override (a stricter value) would be silently ignored | CODE-READ (`policy/policy.service.ts`), MEASURED-SCRATCH (W655 lists it from the app log) | the replica path must make "never loaded" visible (section 3.3, invariant F7) |
| N4 | `MarketService.localKnown` reads `FlagDefinition` directly (`market.<cc>.live` keys) and `MarketStateRead` is what the Provider calls on the Marketplace over a signed port | CODE-READ (`market/market.service.ts`) | the Provider's market gate depends on the Marketplace's flag read path; T1 must keep that handler answering with the same fail-closed rule |
| N5 | The static reach counts `AuditLog` 282 writes in 150 files and 49 modules, and 27 reads. One central hook is possible only if the code writes through the Prisma client delegate, which is UNVERIFIED | CODE-READ (T-A8 `staticReach`) | wave W5 is a spike first, not a 150-file edit |
| N6 | `OwnerZone` in `common/ports/owner-port-catalogue.ts` is `'PROVIDER' \| 'MARKETPLACE'`. There is no owner zone for PLATFORM-owned models, so the existing `ZoneReads` remote readers cannot yet reach PLATFORM tables | CODE-READ | the long-tail read shape needs one additive owner zone (wave W3), or the module is not mounted on the Marketplace process (shape S5) |
| N7 | `ControlCenterJitGrant` is read by the authentication guard (`auth` module, SHARED, embedded in both services), not by an unmountable admin module. "Do not mount" cannot apply. Risk 4 (privileged access control): class A if it only keeps or restricts semantics, any widening of who is elevated is D | CODE-READ (W730 section 3 finding 5; guard source read in backend-components) | task G1 (W730 section 4), start early, two distinct reviewers |

## 1. Shapes available (reuse first, Write Once)

All shapes below already exist in `mshall/kiorly-backend-components` (the pinned platform library). Marketplace PRs only wire and pin them. `kiorly-ui-components` was searched for flag, comms and policy items: 0 hits, and this plan has no UI change (ops screens keep calling the same routes; S5 moves where the route is served), so nothing is added there.

| Shape | What exists today (CODE-READ) | Use for |
|---|---|---|
| S1 signed owner port | `service-ports` (`HttpPortTransport`, `PortRegistry`, `PORT_DEFS`: `booking`, `provider-directory`, `patient-identity`, `pay`, `pay-owner`, `notify`), `SharedPortHandlers` (patient-identity `resolveSubject` `consentCheck` `guardianCheck`; notify `send`), mode switch `KIORLY_PORT_TRANSPORT`, `SEPARATION_PEER_SHARED_URL`, `SEPARATION_PORT_SECRET`, business idempotency keys, typed 503 on owner failure | commands and request-time reads whose owner is the kernel (PLATFORM) service |
| S2 signed flag snapshot consumer | `@kiorly/platform/flag-snapshot` (`FlagSnapshotConsumer`, 64 contract tests B01 to B50): signed snapshot only, anti-rollback, sticky OFF, last-known-good store port (file or DB adapter), cold start closed except the ordinary class, staleness bound, `blocks()` (restrict only) and `evaluate()` (full read through the shared contracts evaluator). Derived from the copies Clinic, Radiology, Dental, Pharmacy, Lab and provider-services each kept; provider-services already consumes the shared module (W218), the others had not migrated at the 25 Dec read (UNVERIFIED since) | flags (W0) |
| S3 read replica | `outbox/data-split/replica.ts`: owner calls `ReplicaService.publishChange(...)` in the same transaction as its write, each target applies it to its own `ReplicaRecord` (a replicated kernel model: exists in every database, 0 new tables), versioned per record, stale and re-delivered changes ignored | small, read-mostly, low-PHI tables: policy, config, reference data |
| S4 local TTL cache over S1 or S3 | existing patterns (`PolicyService` cache, `MarketService.enabledSpecialties` 15 s) | hot paths only; never for a decision that must be fresh (consent) |
| S5 owner route | the module is not mounted on the Marketplace business process, the edge routes its paths to the process that keeps `kiorly_platform` (W643 route R2, condition 3.2: UNVERIFIED how today; T3 measures it) | admin and ops modules with no Marketplace-internal caller |
| S6 owned sink plus event | `OutboxEvent` and `InboxEvent` (replicated kernel, in every database): write in the same transaction as the business change, the owner applies it idempotently | high-volume append-only writes (audit) |

Rule for every shape: the owner stays the single writer of its tables (rule D6 of the data-split design); the Marketplace role gets **0 privileges** on `kiorly_platform` (closure criteria 2 and 3). A shape that needs a platform credential in the Marketplace is route R1 of W643 and is class G, not proposed.

## 2. The 8 reached relations (W655, MEASURED-SCRATCH union of 5 runs; static file hints CODE-READ)

Every owner below is the **kernel owner process**: the process that keeps `kiorly_platform` (W643 section 3.2, container with `KIORLY_SERVICE_ROLE=marketplace` today). Which process serves it after the switch is T3.

| # | Relation | Reads and writes (T-A8 static, in Marketplace-mounted code) | Files (hints from the report) | Modules | Owner service | Minimal port shape | Class |
|---|---|---|---|---|---|---|---|
| 1 | `ControlState` | 3 r, 2 w | `control-plane/flags.service.ts`; runtime also `market/bootstrap.service`, `market/market.service` | `http`, `control-plane` | control plane (kernel) | **S2**: the monotonic version is part of the signed snapshot; the Marketplace never writes it | A |
| 2 | `FlagDefinition` | 10 r, 4 w | `control-plane/flags.service.ts`, `flag-definition-sync.service.ts`, `approvals.service.ts`, `market/market.service.ts`; runtime `market.controller`, `policy.service` | `flag-definition-sync`, `http`, `control-plane`, `market` | control plane | **S2** for reads (definitions arrive inside the snapshot). Definition sync and approvals are owner-only (S5). `MarketService.known()` must derive `market.<cc>.live` from the snapshot keys (N4; if the snapshot lacks them, add one `known` read to the owner as S1, decided in T1) | A |
| 3 | `FlagValue` | 5 r, 2 w | `control-plane/flags.service.ts` (OFF override rows only) | `flags` | control plane | **S2**; writes (flag changes, expiry sweep) stay on the owner, human-only | A |
| 4 | `FlagGateEvidence` | 3 r, 2 w | `control-plane/flags.service.ts` | none seen at runtime (postgres log only) | control plane | **S2** (the `gateSatisfied` bit is in the snapshot). Recording evidence is a human, MFA-gated owner action: the Marketplace has 0 writes | A (D if anyone proposes to move it) |
| 5 | `OrganisationAttribute` | 2 r, 0 w | `control-plane/flags.service.ts` (`releaseCohort` of an org) | none seen at runtime | control plane | **S2** if the snapshot carries org cohorts (UNVERIFIED; the shared `evaluate()` takes `orgId`). Otherwise **S3** of the single column `releaseCohort`. Decided by the T1 cohort parity test | A |
| 6 | `Communication` | 14 r, 15 w | `comms/comms.service.ts`, `comms/comms-admin.service.ts`, `ops/internal-dashboards.service.ts` | `comms` (+ `ops`) | comms (kernel) | **S1**: sends and delivery status through the existing `notify` port (idempotency key = the existing `CommunicationDedupe` key); admin list and dashboards **S5** | A |
| 7 | `MessageLog` | 10 r, 13 w | `messaging/messaging.hub.ts`, `comms/comms.service.ts`, `comms/web-push.sender.ts`, `messaging/dev-messaging.controller.ts` (dev only, not mounted in production) | `comms`, `messaging` | comms (kernel) | **S1** (the platform `MessagingHub` stays the only sender, rule "single communication layer"); the log row is written at the owner; log reads for ops **S5** | A |
| 8 | `PolicySetting` | 1 r, 2 w | `policy/policy.service.ts` | `policy` | policy (kernel, library class) | **S3** plus **S4**: owner publishes each change in the same transaction, the Marketplace resolver reads `ReplicaRecord` into its existing cache; writes (ops policy edit) **S5**. Not-loaded is a readiness failure (N3, F7) | A |

Probe routes that returned 500 and the relation that causes each (CODE-READ plus the W655 hints): `/markets` and `/bootstrap` (`MarketService` and `BootstrapService` read definitions, values, gate evidence and the version) and `/flags/effective` (`FlagsService.load()` reads 5 tables in one call). All three are fixed by relations 1 to 5 alone, that is by wave W0.

## 3. Waves for the 164 models (CODE-READ, T-A8 static reach: 164 models in 66 modules, 163 PLATFORM, 1 PROVIDER `SafetyAlert`)

Assignment is by name and module from the report (rules in `phase-b-wave-check`, T2); the counts below sum to 165: the 164 statically reached models plus `RefundDestinationChoice`, added to W4 as the 20th money table (10 + 19 + 20 + 38 + 32 + 2 + 44; manifest `expected.total` 165 in marketplace PR 606). It is reached by Marketplace code the static reach cannot see (W782 V3), so the checker prints a stale-row warning for it until the reach is fixed. "Remaining" is the number of non-owned models still reachable in process on the Marketplace business process after that wave; it is the number the T2 checker prints.

| Wave | Content | Models | Reads | Writes | Modules | Owner | Shape | Remaining after |
|---|---|---|---|---|---|---|---|---|
| W0 flags and approvals | `ControlState`, `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `FlagAudit`, `FlagChangeRequest`, `ProductRegistration`, `ApprovalRecord`, `ApprovalAudit` | 10 | 45 | 25 | 3 | control plane | S2 for reads, S5 for every write and for approvals | 155 |
| W1 comms | `Communication*`, `Comms*`, `MessageLog`, `Message`, `MessagingChannelState`, `Whatsapp*`, `NotificationPreference`, `DeviceToken`, `DeviceModel`, `ChannelDeadLetter`, `InboundEventInbox`, `ProviderOtp` | 19 | 100 | 91 | 17 | comms | S1: `notify` for sends; `comms-owner` port for send, suppression check and the patient request-time ops `listInApp`, `countRecent`, `getPreferences`, `setPreference` (`Message` and `NotificationPreference` are in-app inbox and preference-centre state read by 6 modules each, not sends; preference reads fail closed; idempotency reuses `Message.dedupeKey`); S5 for admin | 136 |
| W2 policy, config, content | `PolicySetting`, `SupportPolicy`, `ReliabilityConfig`, `ReferenceCatalogue`, `ReferenceImport*`, `Cms*`, `ContentTranslation`, `HelpArticleControl`, `Status*`, `DashboardLayout`, `MasterOrganizationName`, `IntegrationProfile` | 20 | 79 | 84 | 11 | policy, reference, cms, status | S3 for policy and reference reads, S5 for cms, import, status, dashboard | 116 |
| W3 identity and patient core | `PatientProfile`, `Dependant`, `FamilyAuthority`, `CareFamilyGrant`, `ConsentRecord`, `AuthSession`, `Identity*` (15), `Passport*` (6), `InternalStaffMember`, `InternalAccessReview`, `WorkforceIdentity`, `AccountSanction`, `ConductReport`, `DataRequest`, `QualificationEvidence`, `GuestSupportTicket`, `CustomerSuccess*`, `PatientReliabilityPrefs` | 38 | 297 | 119 | 31 | identity and patient (kernel) | S1: reuse `patient-identity` (3 ops exist), add read ops by need; add owner zone `PLATFORM` (N6) for `ZoneReads`; S5 for identity admin and workforce | 78 |
| W4 money and commissions | the 19 Pay, ledger and PSP models (W643 decision B, route R2, already decided) and 12 `Commission*` / `MarketplaceCommission*` models, plus `RefundDestinationChoice` as the 20th money table (W643 T-B1 counts 20; owner PLATFORM (map) vs MARKETPLACE (backend-components `ZONE_READ_OWNER`) conflict open, W783 will report evidence, owner not decided here) | 32 | 357 | 179 | 8 | Pay owner, commissions | S1 `pay-owner` (exists) and a `commission-owner` port on the same pattern | 46 |
| W5 audit | `AuditLog` (27 r, 282 w, 49 modules, 150 files), `AuditChainCheckpoint` | 2 | 32 | 284 | 49 | audit (kernel) | S6 through one central hook (spike first, N5), reads and the chain check S5 | 44 |
| W6 long tail | `Assistant*` (8), `AiUsage`, `ControlCenter*` (24), `Provider*` (5), `PublicSandboxTenant`, `Reliability*` (3), `WebhookReceipt`, `SafetyAlert` (PROVIDER-owned, read by `ops` only) | 44 | 168 | 152 | 11 | ai-gateway, ops, webhooks, reliability, provider | S5 by default (the module is not mounted on the Marketplace process); S1 only where T3 shows a Marketplace-internal caller; `SafetyAlert` through the existing Provider owner read; **`ControlCenterJitGrant` is S1** (read-only `jit-grant-owner` port, fail closed, TTL at most 30 s) because the `auth` guard (`jwt-auth.guard.ts`, backend-components) reads it for every internal principal and `auth` and `ops` stay mounted (N7) | 0 |

Why this order: W0 is the only wave that turns a 500 into a 200 on a public route and it carries the founder flag policy, so it goes first and alone. W1 is next because comms side effects (a double send, a lost suppression) are the first thing a user feels. W2 completes the 8 measured relations. W3 and W4 carry the largest reads (PatientProfile 45 reads in 15 modules; PaymentIntent 88 reads and 57 writes in 8 modules) and the most coupling, so they come after the harness is strong. W4 is the only wave with money; it follows W643 and adds 0 new rules. W5 is a spike because it touches the audit control, and W6 is mostly "do not mount".

### 3.1 Acceptance per wave (measurable by the T-A8 harness; all counts, scratch first, then the TEST window)

Common to every wave: owned tables present 304 of 304, non-owned tables present 0, boot `health/live` 200, missing columns 0, **missing relations 0 as the union over 3 consecutive runs with a 45 s settle** (W655 measured 3, 7, 8, 8, 8 relations in five runs on one commit, so one run proves nothing), plus the wave checks below. The harness is extended by T2 to run authenticated synthetic probes, scratch only, generated per run and never stored; today 9 of 19 probes stop at the guard.

| Wave | Threshold (all must hold) | Measured today |
|---|---|---|
| W0 | relations `ControlState`, `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `ProductRegistration` missing: **0 of 6**; probes `/markets`, `/bootstrap`, `/flags/effective`: **0 of 3** answer 5xx; flag parity: **0 differences** over every catalogue key x 4 states (fresh, cold, stale, expired) between the old `FlagsService` on a full database and the new read path; writes to the 10 W0 tables from the Marketplace connection: **0**; `MarketStateRead` answers (known, isLive, liveMarkets, list, assertLive) equal to before on 100% of a fixture matrix | 6 of 6 missing in W730's 3 runs (MEASURED-SCRATCH, before any wiring); 3 of 3 return 500 (W655) |
| W1 | `MessageLog`, `Message`, `NotificationPreference` (measured by W730) and the other 16 W1 relations missing: 0 of 19; at least 9 added comms probes (send with the mock channel, template list, suppression check, preference read, push token, status, plus `/me/notifications`, `/me/notification-preferences`, `/me/devices`) 0 of 9 answer 5xx; same idempotency key twice: **1** `Communication` row at the owner; rows added to the 19 tables on the Marketplace database: **0**; consent and suppression parity on a fixture matrix: 0 differences (a suppressed recipient is never sent to) | 3 of 19 measured missing (W730); `Communication` was not seen in W730's runs (cause UNVERIFIED) |
| W2 | `PolicySetting` and the other 19 W2 relations missing: 0 of 20; policy parity: every policy key x scope (ORG, MARKET, GLOBAL) x {override valid, override invalid, none}: **0 differences** against the full-database resolver; replica row count equals the owner's `PolicySetting` count after backfill (difference 0) and `/health/ready` is **false** while it is not (F7); at least 6 added probes for reference, cms read and status | 1 of 20 reached and missing |
| W3 | direct delegate use of the 38 W3 models in Marketplace-mounted code: **0** (static, T2 checker); missing relations 0 of 38; `patient-identity` ops answer equal to before on a 100% fixture matrix (exists, unknown subject, no consent, expired guardian: each fails closed); replicated fields are a subset of the fields the port contract already names (no new clinical field): 0 outside | 38 reachable in process |
| W4 | the W643 tests T-B1 to T-B7 (0 of 20 money tables on `kiorly_marketplace`, rows added through the Marketplace connection 0, owner e2e `pass=10 fail=0`, double entry difference 0) plus the same three checks for the 12 commission models; money stays MOCK | W643: UNVERIFIED |
| W5 | for N injected audit-bearing business writes (N >= 1000, scratch): audit events lost **0**; business write committed without its audit event **0** (same transaction); owner kill and restart in the middle: after replay the audit count equals N and the chain check reports **0 breaks**; per-aggregate order preserved on 100% | not measured (spike) |
| W6 | Marketplace-mounted modules that reach a non-owned model **through a Prisma delegate**: **0** (the guard reaches `ControlCenterJitGrant` only through the port; a revoked grant is not honoured after the TTL; a failed or stale lookup grants nothing); every unmounted module's paths answer through the owner with the same status class on a probe pair (anonymous: 401/403 equal; one authenticated: 2xx equal) | 44 reachable in process |

Final gate of Phase B on this subject: T-A8 `missingRelationCount` **0**, `probed 5xx` **0 of N** with N >= 40 authenticated probes (at least one per mounted module of the Marketplace process), static remaining **0**. These are proposals until the coordinator adopts them.

### 3.2 Designs per wave in one line each (for the owner of the task)

- **W0 (S2).** A `SnapshotFlagsService` with the read surface the guard, `MarketService` and `BootstrapService` use (`isEnabled`, `evaluate`, the effective list), built on `FlagSnapshotConsumer.evaluate()`. It is selected by the Marketplace composition root (module choice at wiring time), **not** by a new environment flag, so no new switch exists whose default would have to be argued. The last-known-good store: file adapter first (as provider-services); a DB adapter needs one new owned table and changes T-A1 and T-A3 counts, so it is a separate decision in T1's report (class A, ledger change listed).
- **W1 (S1).** First a call-site inventory from the T-A8 module list (17 modules reach W1 models; `comms` and `messaging` are the owner itself). Reuse `notify.send`; add the smallest `comms-owner` port (send, suppressionCheck, preference read, and the request-time ops `listInApp`, `countRecent`, `getPreferences`, `setPreference` for `Message` and `NotificationPreference`) only for call sites the inventory shows. The owner keeps the `MessagingHub` single-sender rule, quiet hours, consent and dedupe.
- **W2 (S3 for policy and reference reads, S5 for the rest).** `PolicyService.set` publishes through `ReplicaService.publishChange` in the same transaction (targets MARKETPLACE and PROVIDER). A `ReplicaPolicyService` fills the existing synchronous cache from `ReplicaRecord`. Reference catalogue reads use the same replica; `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy`, cms, import and dashboard are S5 (root exclusion by backend-components PR 186, plus an edge path rule for any public route they serve; the route list is UNVERIFIED).
- **W3 (S1 plus owner zone).** Add `PLATFORM` to `OwnerZone` and `ZONE_READ_OWNER` additively (N6) so `ZoneReads.of('PatientProfile')` can be remote; per model allow-list of read ops, never a wildcard. Writes stay commands on `patient-identity` (4 writes of `PatientProfile` in `patient.service.ts`).
- **W4.** As W643. Commissions follow the `pay-owner` pattern, tenant scoped, idempotent, no card data.
- **W5 (S6).** Spike: a Prisma client extension on the `auditLog` delegate that turns `create` and `createMany` into an `OutboxEvent` in the caller's transaction, applied by the owner into `AuditLog` and the hash chain. If the 282 writes do not all go through the delegate (raw SQL, a wrapper), the spike lists the exceptions and the plan falls back to per-module wrappers. No audit write may become best effort.
- **W6.** For each of the 11 modules, T3's table decides: not mounted on the Marketplace process (S5) or a named S1 op. `ControlCenterJitGrant` is S1 by decision (N7): a read-only `jit-grant-owner` port, signed, TTL at most 30 s, typed 503 on failure that grants nothing; the guard keeps its default Prisma reader for other consumers.

## 4. Reuse and cross-repo split (Write Once)

| Piece | Repo | Why there |
|---|---|---|
| `SnapshotFlagsService`, `ReplicaPolicyService`, `comms-owner` port definition and handler, `PLATFORM` owner zone, audit extension | `mshall/kiorly-backend-components` (additive, semver minor, tests in the same PR) | shared library; both services consume it by pinned version, never a copy |
| Event and port contract additions (names only, if a new event is needed) | `mshall/kiorly-contracts` (additive minor) | contracts stay in one place |
| Wiring (module selection, pin, `libs.lock.json`, `ownership-registry`, boundaries manifest), harness, wave manifest, acceptance checker | `mshall/kiorly-marketplace` | composition root and gates live here |
| Owner-side registration and the new owner-process routing (if T3 shows it is needed) | `mshall/kiorly-marketplace` service profile, proxy configuration in the deploy repo | R2 condition |
| Plan, evidence, decisions | Clinic `_docs/separation/` | public-safe record |

Version collisions: backend-components minor versions have collided before (W579, 0.33.0 vs 0.34.0). Only the first backend-components task bumps the version; later ones merge `origin/main` and take the next minor, and the union rule for `package.json`, `CHANGELOG` and `libs.lock.json` applies.

## 5. Classification (delegation matrix and governance section 10)

| Item | Class | Reason | What would change it |
|---|---|---|---|
| S2 flag read path, `SnapshotFlagsService`, `ReplicaPolicyService`, `comms-owner` port, owner zone `PLATFORM`, wave manifest, harness changes, additive tests | **A** | approved architecture, additive, reversible (unpin and redeploy), no spend, no control weakened | any change of a flag default, class or gate: **D/G**, founder-only (section 6) |
| Choosing S2/S3/S1/S5 per relation and per wave, wave order, task split, PR structure | **A** | matrix section 1 | none |
| Adopting W643 A3/K3 and route R2 as the base of this plan | **C** | conditional on the coordinator adopting W643 section 6 step 1 (its own condition) | R2 rejected: re-plan, and R1 would be **G** |
| File vs DB store for the flag last-known-good copy | **A** (file) / **A** with a ledger change listed (DB table, +1 owned table) | engineering | a paid store: **E** |
| A second always-on owner container on the TEST host | **A** if the measured memory and disk gates pass (W643) | no new account or fee | larger host, paid capacity: **E**; LIVE: founder-only |
| Replicas of patient fields in the Marketplace database (W3) | **A** if the fields are a subset of what the `patient-identity` port already returns; **F** for any other field | privacy and consent wording are professional validation | a new clinical or identifying field |
| Audit through events (W5) | **A** for the mechanism, with V22 risk 4 and an independent reviewer | audit is a control: it must stay at least as strong | any best-effort or droppable audit write, a changed retention period (**F**), or turning an audit off (**G**) |
| Commission and money routing (W4) | **A** (mechanism, MOCK money) | W643 | any legal value (refund window, reserve, hold period): **F**, stays INACTIVE while PENDING_LEGAL; real funds: out of scope |
| Marketplace holds a platform credential, a data-copy contract step that drops non-owned copies, deleting tables | **G** | weakens criteria 2 and 3, or irreversible deletion | not proposed |
| Lifting any LAUNCH_LOCKED or MFA-gated flag, recording gate evidence, LIVE rollout of any wave | **D/G**, founder-only | unchanged | none; this plan touches none |

Founder questions needed today: **0**. Coordinator decisions (engineering, not founder): adopt the waves and thresholds of section 3, adopt T1 to T3, and confirm that T2 may build on the open PR 596 until it merges.

## 6. Fail-closed check: flag defaults must not change (founder policy: all ON except MFA-gated, LAUNCH_LOCKED, safety and real-money)

What the code does today (CODE-READ): `FlagsService` stores **only OFF overrides** in `FlagValue`; an ordinary flag is ON unless a definition says launch-locked or an OFF row exists; a launch-locked flag needs human gate evidence; the shared consumer's cold start is "closed except the ordinary class (ON)", which is the same rule; the sweep (expiry, scheduled start) and every flag write are owner-side. The W338 sweep counts 293 catalogue flags, 176 default ON and 117 launch-locked and exempt (founder-set; copied from the 26 Dec mailbox note, not re-counted by W661, UNVERIFIED here).

The separation changes only **where the Marketplace reads** these rows, never a value, a class or a gate. Invariants, each with a test that must be red first and then green in the PR that introduces the path:

| # | Invariant | Test (threshold) |
|---|---|---|
| F1 | The decision of the new read path equals the old `FlagsService` on a full database | every catalogue key x {fresh, cold, stale, expired}: **0 differences** (cohort and market scopes included) |
| F2 | Counts do not move: launch-locked default closed and ordinary default ON | 117 closed and 176 ON before and after (or the then-current catalogue counts, equal on both sides) |
| F3 | Never "catch the missing relation and answer ON". New code may not map an error to a permissive value | with an empty store and an unreachable owner, `/flags/effective` answers **200**, every launch-locked, MFA-gated, safety and real-money key is **closed**, ordinary keys ON (cold rule); a static test fails on a `catch` that returns `true` or an enabled decision in the new files |
| F4 | The Marketplace never writes a flag table and never records gate evidence | writes to `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `FlagChangeRequest`, `FlagAudit`, `ControlState`, `OrganisationAttribute`, `ProductRegistration`: **0** from the Marketplace connection; its role has 0 DML on `kiorly_platform` (T-B5 pattern) |
| F5 | Definition sync and approvals run only on the owner | the Marketplace business process starts with `flag-definition-sync` not mounted; FlagDefinition upserts from it: 0 |
| F6 | A stale or expired snapshot only restricts | expired: launch-locked closes, ordinary keeps value (B17 of the shared contract); a lower version is refused (anti-rollback, B28 to B31) |
| F7 | Policy: "never loaded" is visible | with no replica rows and owner version > 0, `/health/ready` is **false**; a decision never silently falls back to `PROPOSED_DEFAULT` when the owner has an override (N3) |
| F8 | New code adds no new opt-in environment switch for behaviour | selection by composition root only; any new switch registers default ON with a `=false` kill switch (founder rule of 26 Dec), and none is planned |
| F9 | The Provider's market gate is unchanged | `MarketStateRead` fixture matrix equal (W0 threshold above); a market stays hidden unless its `market.<cc>.live` is effective and gate evidence exists |

Not touched by this plan: any flag value, any gate record, the MFA path, `KIORLY_FLAGS_SNAPSHOT_MODE` (stays at its default), the shadow overlay, the Provider's own consumer.

## 7. The first three PR-sized tasks (parallel, no file overlap)

Independent of one another. Each task names its repo, branch, files, tests and done criterion. Branch names follow `<agent>/<task>`; the executing agent's name replaces `claude` if different. Each task writes to `_docs/agent-knowledge/<agent>.md` of its own and a mailbox FYI (both NEW files).

### T1: flag read path for the Marketplace (W0), repo `kiorly-backend-components`

| Item | Value |
|---|---|
| Branch | `claude/ahc2-pb-w0-flag-read-path` |
| New files | `src/control-plane/snapshot-flags.service.ts`, `src/control-plane/snapshot-flags.module.ts`, `src/control-plane/snapshot-flags.parity.unit.spec.ts`, `src/control-plane/snapshot-flags.failclosed.unit.spec.ts`, `src/control-plane/snapshot-flags.market-state.unit.spec.ts`, `docs/SNAPSHOT_FLAGS_SERVICE.md` |
| Edited (additive only) | `src/control-plane/control-plane-public.ts` (one export line), `package.json` version (next minor), `CHANGELOG.md` (one entry). The only task of this set that edits these three files |
| Content | `SnapshotFlagsService` with the `FlagsService` read surface used by `FlagGuard`, `MarketService`, `BootstrapService` over `FlagSnapshotConsumer.evaluate()`; `MarketService.known()` source decided by the cohort and key tests; no environment switch; write methods throw a typed error naming "owner only" (never a silent no-op) |
| Tests (red first) | F1 parity over every catalogue key x 4 states, cohort and market scope; F2 counts; F3 empty store plus unreachable owner (200, closed set, ordinary ON) and the static `catch`-returns-permissive check; F6 expired and anti-rollback through the shared contract suite; F9 `MarketStateRead` matrix; PHI-free meta and logs (B40) |
| Done | `npm run typecheck`, `npm run test:unit` green; ci-required green; version and tarball per the repo's rule; evidence label FIXTURE_TESTED; not published to TEST by this PR |
| Unblocks | the Marketplace wiring PR (separate, after T2), measured by W0 thresholds |

### T2: wave manifest and acceptance checker (W0 to W6), repo `kiorly-marketplace`

| Item | Value |
|---|---|
| Branch | `claude/ahc2-pb-wave-manifest`; base: marketplace `main`, plus the harness commit of PR 596 until it merges (rebase when it does) |
| New files | `apps/api/boundaries/phase-b-waves.json` (all 164 models: wave, owner, shape S1 to S6, class, status), `scripts/ah-c2/phase-b-wave-check.mjs`, `scripts/ah-c2/phase-b-wave-check.test.mjs`, `scripts/ah-c2/probe-set.json` (the 19 probes plus at least 21 authenticated synthetic probes, one per mounted module of the Marketplace process, names and paths only) |
| Edited | `scripts/ah-c2/boot-on-owned-only-db.mjs` only if PR 596 has merged: add `--waves`, `--runs 3`, `--settle 45`, union of missing relations, authenticated probes with scratch-only tokens minted per run and never written to disk; otherwise the change is a follow-up commit on the PR 596 base |
| Tests (red first) | manifest completeness: **164 of 164** classified and every non-owned model named by the static reach is in the manifest (a seeded extra model turns it red); every manifest row has an owner and a shape; wave sums equal 10, 19, 20, 38, 31, 2, 44; printed "remaining" equals 154, 135, 115, 77, 46, 44, 0 for the order W0 to W6; 13 existing harness cases still pass |
| Done | scratch run on a throwaway local container prints the union over 3 runs and the wave table; report as JSON (counts only); no TEST, LIVE or AWS; evidence MEASURED-SCRATCH plus FIXTURE_TESTED |
| Unblocks | a numeric gate for every later PR |

### T3: owner-process routing read (R2 condition 3.2, W6 mount table), repo Clinic docs plus read-only reads of marketplace and the deploy configuration

| Item | Value |
|---|---|
| Branch | `claude/ahc2-pb-owner-routing` |
| New files | Clinic `_docs/separation/AH_C2_PHASE_B_OWNER_ROUTING_READ_<date>.md`, mailbox FYI `_docs/agent-mailbox/<utc>-claude-<agent>-to-claude-coordinator-FYI-owner-routing-read.md`, `_docs/agent-knowledge/<agent>.md`. No code and no config change |
| Content | (a) from `service-profile` and the proxy configuration: which route prefixes the owner container serves today for the Marketplace business role and what the edge routes where (answers W643 3.2: new service role in the library, or path routing only); (b) for each of the 66 reached modules: mounted on the Marketplace process yes or no, with the count of public and authenticated routes, and the verdict S5 (unmount, edge to owner) or S1 (named op); (c) the list of Marketplace-internal callers of `MessagingHub`, `CommsService`, `PolicyService.set` (W1 and W2 inventories) |
| Tests | the doc carries a counts table that T2's checker can read (module, routes, verdict); a reviewer re-runs the route listing from the same commit and gets the same counts (0 differences) |
| Done | merged docs-only with `[skip ci]`; the three counts (routes, modules, callers) printed; every UNVERIFIED in this plan that T3 closes is named |
| Unblocks | W1, W2 and W6 designs; the Marketplace switch step of W643 |

File overlap check: T1 touches only backend-components; T2 only marketplace `apps/api/boundaries/phase-b-waves.json` and `scripts/ah-c2/**`; T3 only Clinic new files. 0 shared files. Queued after T1 merges, in this order (each takes the next backend-components minor): **T4** replica policy (W2, `src/policy/**`, `src/outbox/data-split/**` additive), **T5** comms-owner port (W1, `src/common/ports/port-definitions.ts` additive, `src/service-ports/shared-port-handlers.ts` additive), **T6** owner zone `PLATFORM` (W3) and the W5 audit spike. T4 and T5 can run in parallel with each other if they take distinct minors and keep `port-definitions.ts` and `src/policy/**` apart.

Coordination for every task: claim the paths in `_docs/LLM_HANDOFF.md` section 0b first, own worktree under `_worktrees/<repo>/<agent>-<task>`, own migration prefix if a migration is needed (none is planned for T1 to T3), fetch and rebase before pushing, no force-push, one deploy at a time, no TEST window opened by these tasks.

## 8. Risks

| Risk | Label | Mitigation |
|---|---|---|
| The harness measures a lower bound: 164 models reached statically, 8 dynamically, 9 of 19 probes stopped at the guard | MEASURED-SCRATCH | T2: authenticated probes, 3-run union; the final gate is static remaining 0, not only probes |
| The snapshot does not carry org cohorts or `market.<cc>.live` definitions | UNVERIFIED | the T1 tests decide between S2 only and S2 plus one S1 read or an S3 column; no behaviour change either way |
| A new opt-in switch would have to default ON and could flip other consumers | CODE-READ | selection by composition root (F8) |
| Audit hook cannot cover all 282 writes | UNVERIFIED | W5 is a spike; no best-effort audit |
| Owner is still reachable by the Marketplace business traffic, so one table is written on two databases | UNVERIFIED (W643 3.2) | T3 first; T-B3 counts rows on both sides |
| A replicated table grows beyond what `ReplicaRecord` handles (patient fields) | UNVERIFIED | W3 limits replicas to port-contract fields and uses S1 request-time reads for the rest |
| The harness numbers come from a scratch PostgreSQL 18 and a locally built library at the pinned ref; TEST runs 16.x | MEASURED-SCRATCH | repeat on 16 in the same script |

## 9. Non-claims

No wave is built, tested or deployed. T-A8 stays NOT MET (8 relations, 3 of 19 routes 500). No flag value, class, gate or default was touched, read from a live system or changed. The 293, 176 and 117 flag counts come from the W338 mailbox note and were not re-counted. Wave assignment of the 164 models is by name and module from the static report and is a proposal that T2 turns into a checked manifest. Class A to C items need no founder; no item here asks one. LIVE is untouched and unproven.

`[creative-tools]` n/a (no UI work).
