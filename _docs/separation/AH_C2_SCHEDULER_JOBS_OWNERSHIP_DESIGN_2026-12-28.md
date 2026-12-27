# AH-C2 Phase B: scheduler jobs ownership and the cutover switching order (O-3 follow-up, 28 Dec 2026)

Status: **DRAFT DESIGN, PROPOSAL.** Documents only: no code, config, compose or flag change, no run against TEST, LIVE or AWS, no secret, no real data. Nothing here is accepted; the coordinator fills the acceptance block in section 9. Public-safe (names of variables and tables only, no values).
Row: R8 of the next-ready list; it closes the open point **O-3** of `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-2 ruling: "`platform-jobs` keeps the kernel database; Marketplace-owned jobs stay off in the new container until a separate ruling").
Labels used: **CODE-READ** (source read at the pins below), **KEYWORD-SCAN** (a regex scan of the file and of the local files it imports; it finds names, it does not prove behaviour), **ASSESSMENT** (my judgement from CODE-READ facts), **PROPOSAL**, **UNVERIFIED** (not read or not measurable without a TEST boot). Nothing is MEASURED on a running system. No AH-C2 criterion is marked MET.
Pins: Clinic `origin/main` `e191c3bf1`; Marketplace `origin/main` `5f749a1c8` (`apps/api`); backend-components `origin/main` `2b30d90f6` (the code that the Marketplace image vendors as `@kiorly/platform`); workspace compose `docker-compose.yml` at `origin/main` (read with `git grep`).
Inputs: the DR-1/DR-2 record above, `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`, `AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md` (Clinic PR 838), `AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md`, `AH_C2_O2_FLAG_CONTROL_PLANE_PROPOSAL_2026-12-27.md`.

## 1. Answer in six lines

| # | Finding | Label |
|---|---|---|
| 1 | The Marketplace image arms **64 timer files** (40 in the Marketplace repo, 24 in the vendored backend-components). By class: **36 write Marketplace-owned tables** (10 only those, 26 together with a kernel or provider table, 23 of them through an `AuditLog` write), **19 are kernel-only** (Pay, commissions, comms, messaging, flags, policy ...), **3 are relays of the replicated tables** (one per database), **6 touch no owned table** (per-process caches, one external ping). Section 4 lists every one. | CODE-READ + KEYWORD-SCAN |
| 2 | Today the single scheduler is `platform-jobs` (role `marketplace`, `JOBS_ENABLED=true`, port 4001) on the kernel database `platform`; the new dormant container `platform-marketplace` (port 4010, profile `marketplace-split`) has `JOBS_ENABLED=false`. After the B3 switch the Marketplace-owned tables live twice: the live copy in `kiorly_marketplace` and a frozen copy in `platform` that `platform-jobs` keeps working on. **Every one of the 36 Marketplace-owned jobs that is armed on `platform-jobs` then runs against a stale copy.** | CODE-READ (compose, B3 runbook) |
| 3 | **Dual-run is not a same-database race, it is a state fork.** Rows that are due at copy time exist in both databases; if both processes run the job, each sends the notification, expires the reservation or releases the parked prescription once. Only rows with an external effect are harmful; the rest converge. | ASSESSMENT |
| 4 | The B3 freeze (`switch-freeze`) refuses (exit 10) when the newest `updatedAt` over the Marketplace-owned tables moves across two reads. The Marketplace-owned jobs on `platform-jobs` write exactly those tables, so **they must be switched off on `platform-jobs` before the freeze**, not after. | CODE-READ (B3 runbook section 3) + ASSESSMENT |
| 5 | **The relays cannot stay off.** `OutboxEvent`, `InboxEvent` and `OwnerAccessIntent` are replicated kernel tables (one copy per database). The relay in `platform-jobs` polls the `platform` copy only. Business transactions in the container write to the `kiorly_marketplace` copy, which no relay reads while the container has `JOBS_ENABLED=false`. The role `kiorly_marketplace_jobs` (DML on `OutboxEvent` and `InboxEvent` only, C3-F1) shows the intended answer: a relay-only process. DR-2 does not say who relays. | CODE-READ + ASSESSMENT (decision O-J1) |
| 6 | **Clinic is not a participant.** The Clinic runs 39 timer files on its own database and shares no timer code with the Marketplace image (no `@kiorly/platform` dependency in its `apps/api/package.json`, its own `schema.prisma`, no reference to `kiorly_platform` or `kiorly_marketplace`). A "both run it" case between Clinic and the Marketplace container does not exist at the code and schema level; the Clinic runtime environment itself is UNVERIFIED. | CODE-READ; runtime env UNVERIFIED |

## 2. How a job is armed (CODE-READ, backend-components `src/common/job-scheduler.ts`, `src/common/config.ts:177`)

| Mechanism | Fact | Consequence for the split |
|---|---|---|
| Two switches named `JOBS_ENABLED` | `installJobScheduler` (called once in `bootstrapService`, Marketplace `service-bootstrap.ts:159`) installs nothing when `env.JOBS_ENABLED === 'false'`. Services separately read `cfg().jobsEnabled`, which is `bool('JOBS_ENABLED', true)`: **unset means true**, only the exact string `true` is true when set | An unset or mistyped value arms every timer. DR-2 and compose set the exact string `false` on the container; B3 `switch-verify` asserts `marketplace_jobs_enabled=false` |
| Job names | Derived from the file path of the code that creates the timer (`growth/rewards/reward-expiry.job`, `outbox/outbox.service`); a second timer in a file is `name#2`; moved files keep a pinned name | Section 4 names are derived from the source path (CODE-READ), the live names must be read from `schedulerSnapshot()` on a booted process (UNVERIFIED, step J0) |
| Per-job selection | `JOBS_ONLY` (allow-list), `JOBS_EXCLUDE` (deny-list), `JOBS_RELAY=on|off` (alias for the three relay names `outbox/outbox.service`, `prisma/data-split/cross-db-events`, `service-ports/owner-access-outbox`). `JOBS_ENABLED=false` beats all. An unknown name in a list logs WARN and makes `schedulerConfigHealth()` not ready in production | Per-job placement needs **no code change**: it is environment only, but the lists must be exact |
| Run on start | Default true in production: a timer of one minute or more also fires once, 15 s plus jitter after boot | Every recreate of `platform-jobs` or of the container re-runs each enabled slow job once. Window steps that recreate a container must expect that |
| `JOBS_SINGLETON` | Wants a `JobLeader`; the Marketplace never calls `configureJobLeader` (no match in `apps/api/src`), and the scheduler then logs "runs without a lease" | **There is no leader election.** "One instance" is enforced only by compose (`container_name` fixed, profile on host 0, `deploy.replicas` 1) |
| Relay claim | `OUTBOX_CLAIM_MODE` default `off`: findMany-then-run, "duplicate delivery stays possible across relays" (`outbox.service.ts:74-77`, `:201`); `lease` mode uses `FOR UPDATE SKIP LOCKED` | Two relays on the **same** database double-deliver in the default mode |

## 3. Placement rules (PROPOSAL)

Classes (a job can be in exactly one):

| Class | Meaning | Rule after the split |
|---|---|---|
| **K** kernel | writes only kernel tables (`platform`: Pay, commissions, comms, messaging, flags, policy, CMS, assistant, `RateLimitBucket`, `AuditChainCheckpoint` ...) | stays on `platform-jobs`; never armed in the container (its `DATABASE_URL` is `kiorly_marketplace`, the tables are absent there, DR-2) |
| **M** Marketplace-only | writes only Marketplace-owned tables | moves to the Marketplace side; off on `platform-jobs` from step J1 |
| **M+X** Marketplace plus kernel or provider | writes Marketplace tables and also writes a kernel table (23 of 26 write `AuditLog`; two also `CareFamilyGrant`; one each `Message`, `DeviceToken`, Assistant tables) or reads tables of another database (the other 3) | moves with M, **but** cannot run on `kiorly_marketplace` until the kernel write has a path (audit outbox or port, P12-18/P12-19, and the others in U5). Until then it stays off |
| **R** relay | `OutboxEvent`, `InboxEvent`, `OwnerAccessIntent` (replicated, one copy per database) | **one relay per database**: `platform-jobs` for `platform`, a relay-only process for `kiorly_marketplace` (decision O-J1) |
| **N** none | per-process cache refresh or an external ping with no owned table | runs in every process that mounts the module; not a placement question |

**Invariant I-1 (the one rule this note adds):** for every job and every database, **exactly one** process has the job enabled. Across `platform-jobs` and the container, the set of enabled M and M+X jobs is disjoint at all times; the enabled K jobs are only on `platform-jobs`.
**Invariant I-2:** a process that runs the relay for a database is the only relay on that database (rollback must stop the container's relay before anything points back at the shared copy).
**Invariant I-3:** a job with an external effect (tier T3 below) is enabled last and disabled first.

Tiers for the Marketplace-side enable order (ASSESSMENT from CODE-READ, not from running them): **T1** recompute, purge or rollup (repeat is harmless); **T2** state-changing sweep with no outbound effect (expiry, SLA, release); **T3** outbound effect (message, notification, partner or PSP call, external pull).

## 4. Inventory of every scheduled job

Columns: `ID`; `job` = path-derived scheduler name; `period`; `gate` (`jobsEnabled` = the exact-string switch above; flag gates are in the idempotency column); `class`; tables written in the Marketplace-owned set (M, first three names); kernel or replicated tables written (K or R, first names, `AuditLog` mostly through an imported audit helper, so the count can over-attribute); `tier`; idempotency evidence; note. Table lists come from a KEYWORD-SCAN of the file plus the local files it imports and the generated model-to-database map (`apps/api/boundaries/generated/model-databases.json`: 301 Marketplace, 168 platform, 117 provider, 6 replicated models). **A job that claims by conditional `updateMany` is marked `CL`; `KW` means the keyword was seen in the file, which is not proof of a guard; `NS` means none seen (UNVERIFIED).**

### 4.1 Marketplace repo (`apps/api/src`, 40 files)

| ID | job | period | gate | class | writes M | writes K/R | tier | idempotency evidence | note |
|---|---|---|---|---|---|---|---|---|---|
| M01 | `continuity/handoff.service` | 1 h | `jobsEnabled` | M+X | ContinuityException, HandoffEventLog, RecallItem (+3) | AuditLog, CareFamilyGrant | T3 | KW claim/lease/idem | scans care handoffs; reads PROVIDER tables directly (see U6) |
| M02 | `continuity/recall.service` | 1 h | `jobsEnabled` | M+X | RecallItem, RecallOptOut, RecordAccessEvent (+1) | AuditLog, CareFamilyGrant | T3 | KW claim/upsert/idem | recall run; reads PROVIDER tables directly (see U6) |
| M03 | `passport-v2-g4/provider-transition.service` | 5 * 60 s | `jobsEnabled` | M | PassportReservation, Pv2ActingSession, Pv2CustodyPlan (+4) | - | T3 | KW claim/lease/upsert/idem; also gated by `passportV2G4On()` | provider transition sweep (flag-gated) |
| M04 | `ai-gateway/assistant/assistant.retention.job` | 1 h | `jobsEnabled` | K | - | AssistantConfirmation, AssistantLink | - | KW claim/lease | writes only PLATFORM Assistant* tables; stays with the kernel scheduler |
| M05 | `rx-relay/rx-relay.service` | env-tunable | `jobsEnabled` | M+X | RxPharmacyBinding, RxRelayDelivery | AuditLog | T3 | CL: `skipDuplicates` on (eventId,target) key, `updateMany` on PARKED (rx-relay.service.ts:54, :92) | delivers prescriptions to pharmacies: external effect |
| M06 | `rx-relay/rx-retention.service` | env-tunable | `jobsEnabled` | M+X | RxRelayDelivery | AuditLog | T1 | KW claim | retention purge |
| M07 | `partner-leads/partner-leads.service` | 10 * 60 s | `jobsEnabled` | M+X | LeadAlertConfig, LeadAlertDelivery, OpsStaffContact (+3) | AuditLog | T1 | KW upsert/idem; `pg.sweep()` deletes expired `RateLimitBucket` (PLATFORM) | rate-limit sweep + lead housekeeping (U7) |
| M08 | `partner-leads/lead-alerts.service` | 60 s | `jobsEnabled` | M+X | LeadAlertConfig, LeadAlertDelivery, OpsStaffContact | AuditLog, DeviceToken | T3 | KW upsert/idem (`leadAlertDelivery` rows) | sends lead alerts: external effect |
| M09 | `leads/leads.service` | 10 * 60 s | `jobsEnabled` | M+X | Lead, LeadEvent, LeadOnboardingRequest (+3) | AuditLog | T1 | KW upsert/lease/idem; `pg.sweep()` on `RateLimitBucket` (PLATFORM) | onboarding draft sweep (flag `LEAD_ONBOARDING_DRAFT_ON`) + rate-limit sweep (U7) |
| M10 | `leads/lead-reveal.service` | 10 * 60 s | `jobsEnabled` | M+X | LeadEnrolmentReveal, LeadEvent, LeadOnboardingRequest | AuditLog | T1 | KW claim/lease/idem | purges expired lead reveals |
| M11 | `leads/lead-routing.service` | sec * 1000 | `jobsEnabled` | M+X | Lead, LeadEvent, LeadRoutingState (+1) | AuditLog | T2 | KW claim/lease/idem | SLA sweep, period from config |
| M12 | `workflow-automation/workflow-automation.service` | 60 s | `jobsEnabled` | M | WorkflowAuditEvent, WorkflowExecution, WorkflowOpsTask (+1) | - | T3 | KW claim/upsert/idem; also needs `assertOn()` flag | runs workflow steps (can send messages) |
| M13 | `care-hub/care-loop.service` | H | `jobsEnabled` | M+X | PatientCareLoop, ResolutionCase, ResolutionEvidence | AuditLog | T3 | KW upsert only (NS for claim) | scan of care loops; reads PROVIDER bookings directly (U6) |
| M14 | `growth/growth-limiter` | 10 * 60 s | `jobsEnabled` | K | - | - | - | `DELETE FROM "RateLimitBucket" WHERE expiresAt < now` (rate-limit.ts:42): idempotent by construction | sweeps PLATFORM table `RateLimitBucket` only (U7) |
| M15 | `growth/corporate/corporate.job` | 1 h | `jobsEnabled` | M+X | CorporateBenefitEntry, CorporateCode, CorporateHrBatch (+2) | AuditLog | T1 | KW lease/idem | corporate housekeeping |
| M16 | `growth/seo-automation/seo-automation.job` | 30 * 60 s | `jobsEnabled` | M+X | SeoIndexationSnapshot, SeoInternalLink, SeoQualityReport (+1) | AuditLog | T3 | KW idem | SEO automation tick (external submits possible) |
| M17 | `growth/referral/referral-expiry.job` | 30 * 60 s | `jobsEnabled` | M+X | ReferralQualificationCheck, ReferralRelationship | AuditLog | T2 | KW idem | referral expiry |
| M18 | `growth/products/product-decision.job` | 15 * 60 s | `jobsEnabled` | M | GrowthContinuityHint, GrowthProductDecision | - | T1 | KW idem | repairs product decisions |
| M19 | `growth/attribution-models/model-rollup.job` | 1 h | `jobsEnabled` | M | GrowthAttributionModelResult, GrowthJobRun, GrowthPathSnapshot | - | T1 | PR: rollup recompute | hourly rollup |
| M20 | `growth/config/counsel-heartbeat.job` | COUNSEL_HEARTBEAT_MS | `jobsEnabled` | M+X | GrowthConfigVersion | AuditLog | T3 | KW external/idem | counsel heartbeat (external call); period `COUNSEL_HEARTBEAT_MS` |
| M21 | `growth/retention/retention.job` | 6 * 1 h | `jobsEnabled` | M | GrowthEvent | - | T1 | KW idem | retention purge, 6 h |
| M22 | `growth/fraud/calibration.job` | 60 * 60 s | `jobsEnabled` | M+X | FraudCalibration, FraudCase, FraudCaseSignal (+3) | AuditLog | T1 | KW upsert/idem | fraud calibration; reads PROVIDER tables directly (U6) |
| M23 | `growth/experiments/experiment-evaluator.job` | 1 h | `jobsEnabled` | M+X | GrowthExperiment, GrowthExperimentDaily, GrowthExperimentEvent (+2) | AuditLog | T1 | KW idem | experiment evaluator |
| M24 | `growth/rewards/reward-reconcile.job` | 1 h | `jobsEnabled` | M+X | RewardReconcileRun | AuditLog | T3 | KW external/idem; runs only when UTC hour is 3 | money-adjacent reward reconcile; reads `KvState`/`RefundDestinationChoice` (replicated) |
| M25 | `growth/rewards/reward-expiry.job` | 1 h | `jobsEnabled` | M+X | GrowthFraudSignal, RewardCheckoutLine, RewardHouseholdMember (+2) | AuditLog | T3 | KW lease/external/idem | reward expiry; reads PROVIDER tables directly (U6) |
| M26 | `growth/lifecycle/lifecycle.job` | 60 s | `jobsEnabled` | M+X | GrowthJobRun, LifecycleEnrollment, LifecycleMessageDecision (+1) | - | T3 | KW idem | lifecycle messages tick |
| M27 | `growth/loyalty/loyalty.job` | 6 * 1 h | `jobsEnabled` | M+X | LoyaltyAccount, LoyaltyAccrualEntry, LoyaltyReverseMarker | AuditLog | T2 | KW idem; flag `isOn()` | loyalty housekeeping |
| M28 | `growth/recommendations/recommendation.job` | 1 h | `jobsEnabled` | M+X | GrowthJobRun, GrowthRecommendation | AuditLog | T1 | NS (no claim/upsert keyword) | recommendation tick |
| M29 | `growth/cohorts/cohort-rollup.job` | 24 * 1 h | `jobsEnabled` | M | GrowthCohortMonthly, GrowthJobRun, GrowthLtvEstimate | - | T1 | PR: daily rollup | daily rollup |
| M30 | `growth/integrations/jobs/pull.job` | 1 h | `jobsEnabled` | M+X | GrowthExternalMetricDaily, GrowthIntegrationHealth, GrowthIntegrationRun | AuditLog | T3 | NS | pulls from external integrations |
| M31 | `growth/cross-product/continuity.consumer` | 24 * 1 h | `jobsEnabled` | M | CrossProductContinuity, CrossProductEntryPoint | - | T2 | KW external; flag `isOn()` | daily purge of expired cross-product rows |
| M32 | `growth/links/link-registry.job` | 1 h | `jobsEnabled` | M | GrowthAcquisitionSource | - | T1 | KW idem | link registry reconcile |
| M33 | `growth/automation/automation.job` | 60 s | `jobsEnabled` | M+X | GrowthJobRun | - | T3 | NS | automation tick |
| M34 | `growth/campaigns/campaign-scheduler.service` | 60 s | `jobsEnabled` | M+X | GrowthCampaign, GrowthCampaignBudgetDaily, GrowthCampaignCreative (+2) | AuditLog | T3 | KW idem; status read-then-write (no conditional claim seen in the part read: UNVERIFIED) | campaign status transitions and sends |
| M35 | `growth/seo/slug-bootstrap.service` | 15 * 60 s | `jobsEnabled` | M | GrowthSlug, GrowthSlugHistory | - | T1 | KW idem | slug bootstrap |
| M36 | `growth/policy/policy.service` | POLICY_REFRESH_MS | - | N | GrowthConfigVersion | AuditLog | - | cache refresh (read) per process; skipped when `NODE_ENV=test` | per-process cache: every process that mounts it needs it, not a job placement question (N) |
| M37 | `growth/analytics/rollup.job` | 1 h | `jobsEnabled` | M+X | GrowthMetricDaily, GrowthRevenueFact | - | T1 | PR: hourly rollup; reads PROVIDER tables directly (U6) | analytics rollup |
| M38 | `passport-care/booking.service` | 60 s | `jobsEnabled` | M | PassportCapacitySlot, PassportExternalCalendar, PassportListingEvent (+10) | KvState | T2 | CL: `updateMany` where status HELD, "only one sweeper wins" (booking.service.ts:281) | reservation expiry sweep |
| M39 | `growth-ops/control-center-provider-followup.job` |  | `jobsEnabled` | M+X | GrowthProviderFollowUpSchedulerLease | AuditLog | T3 | NS; needs `providerFollowupAutomationEnabled()` and JOBS_ENABLED (default off) | provider follow-up (flag off by default) |
| M40 | `public-site/search-engines` | 24 * 1 h | `jobsEnabled` | N | - | - | T3 | external sitemap submit, daily; no table | no table; needs `siteCfg().indexable` |

### 4.2 backend-components (`src`, vendored into the Marketplace image, 24 files)

| ID | job | period | gate | class | writes M | writes K/R | tier | idempotency evidence | note |
|---|---|---|---|---|---|---|---|---|---|
| B01 | `outbox/outbox.service` | intervalMs | `jobsEnabled` | R | - | InboxEvent, OutboxEvent | - | CL when `OUTBOX_CLAIM_MODE=lease` (FOR UPDATE SKIP LOCKED); default mode `off` is findMany-then-run: duplicate delivery possible across relays (outbox.service.ts:74-77, :201) | one relay per database holding an `OutboxEvent` |
| B02 | `outbox/data-split/cross-db-events` | env-tunable | `jobsEnabled` | R | - | InboxEvent, OutboxEvent | - | CL in lease mode; SPLIT mode only (`clients.mode !== SPLIT` returns) | cross-database event relay |
| B03 | `outbox/audit-chain/audit-chain-timer` | this.intervalMs | - | K | - | - | - | unverified | timer class exists in bc; no mount in the Marketplace repo found by grep (NOT_ARMED here); P12-30 design owns its placement |
| B04 | `commissions/commission-collection.service` | commissionJobIntervalMs() | `jobsEnabled` | K | - | AuditLog, CommissionAttempt | - | CL: `idempotencyKey com:<org>:<period>`, claims taken by `updateMany` on UNCOLLECTED, `CLAIM_RACE` conflict (commission-collection.service.ts:70-97) | money: commission runs |
| B05 | `commissions/commission-rate.service` | commissionJobIntervalMs() | `jobsEnabled` | K | - | AuditLog, CommissionOrgRateLink | - | KW claim/upsert/idem | commission rate view sync |
| B06 | `flag-snapshot/flag-snapshot.consumer` | this.config.pollMs | - | N | - | - | - | per-process poll of the owner snapshot; no table | every consuming process needs its own |
| B07 | `channel-config/dead-letter.service` | 60 s | - | K | - | ChannelDeadLetter, Message | - | KW claim/upsert | requeues due dead letters |
| B08 | `comms/comms.service` | 30 s | `jobsEnabled` | K | - | AuditLog, CommsNonce, OutboxEvent | - | KW claim/upsert/idem | communications tick, 30 s (sends messages) |
| B09 | `pay/pay-webhook-inbox.service` | 30 s | `jobsEnabled` | K | - | AuditLog, PayLink | - | CL: `updateMany` where state RECEIVED/FAILED to PROCESSING (pay-webhook-inbox.service.ts:59); stale PROCESSING older than 10 min set FAILED (:82); also needs `KX_PAY_WEBHOOK_INBOX` | money: PSP webhook drain |
| B10 | `pay/pay.service` | 5 * 60 s | `jobsEnabled` | K | - | AuditLog, LedgerTx | - | comment: weekly payouts "idempotent by period"; runs only at UTC Sunday 06 and daily reconcile at UTC 01; real-PSP poll only when `pspMode=real` | money: payouts, reconcile, secrets reload (5 min) |
| B11 | `pay/orchestration/pay-orchestrator.service` | 60 s | `jobsEnabled` | K | - | AuditLog, PayFraudAssessment | - | CL: `updateMany` where status UNKNOWN (pay-orchestrator.service.ts:285,:291); needs `payOrchestrationOn()` | money: resolves UNKNOWN attempts, started-attempt sweeper |
| B12 | `service-ports/owner-access-outbox` | env-tunable | `jobsEnabled` | R | - | OwnerAccessIntent | - | PARTIAL: reads PENDING/FAILED then updates by id, no claim or lease; each compensating op carries `comp:<intentKey>:<index>` idempotency key (owner-access-outbox.ts:11,:165,:209) | one per database holding `OwnerAccessIntent` |
| B13 | `passport-v2-g1/hub/hub.service` | 30 s | `jobsEnabled` | K | - | PassportV2HubDelivery, PassportV2HubEvent | - | KW idem; needs `HubOn()` | hub runDue, 30 s |
| B14 | `engagement/engagement.service` | 60 s | `jobsEnabled` | K | - | DeviceToken, Message | - | KW claim/upsert/idem | engagement processDue, 60 s (sends) |
| B15 | `common/job-leader` | env-tunable | - | N | - | KvState | - | lease heartbeat of the JobLeader; not a job | not used by the Marketplace (no `configureJobLeader` call found) |
| B16 | `reliability/reliability.service` | 6 * 1 h | `jobsEnabled` | K | - | AccountSanction, AuditLog | - | KW claim/lease/skipDuplicates/upsert | purge expired reliability rows, 6 h |
| B17 | `address/address.service` | 15 * 60 s | `jobsEnabled` | K | - | AuditLog | - | KW claim/upsert; needs `addressMaskSweepEnabled()` | address mask sweep |
| B18 | `ops/control-center-cms-publish.job` |  | `jobsEnabled` | K | - | AuditLog, CmsContentDocument | - | NS; needs `cmsPublishEnabled()` | CMS publish tick |
| B19 | `ops/control-center-reporting.job` |  | `jobsEnabled` | K | - | AuditLog, ControlCenterExportRequest | - | NS; needs `reportingEnabled()` | scheduled reports tick |
| B20 | `market/market-profile.service` | ms | - | N | - | - | - | per-process cache refresh | every process needs its own |
| B21 | `messaging/messaging.hub` | 5 s | `jobsEnabled` | K | - | CommunicationSuppression, DeviceToken | - | KW claim/lease/upsert | push/message delivery simulation 5 s + receipt sweep 15 min |
| B22 | `relationships/lifecycle.service` | 6 * 1 h | `jobsEnabled` | K | - | AuditLog, IdentityAccountDispute | - | KW claim; needs flag `kiorly.identity_relationships` | relationship lifecycle sweep, 6 h |
| B23 | `control-plane/flags.service` | 30 s | `jobsEnabled` | K | - | ControlState, FlagAudit, KvState | - | owner-only `sweep()` (flag schedule), see O2 note section 2.3 | owner process only; jobs process uses the snapshot consumer |
| B24 | `policy/policy.service` | env-tunable | - | N | - | AuditLog, PolicySetting | - | per-process cache refresh | every process needs its own |

Reading notes: (1) K rows that mention a flag (`cmsPublishEnabled()`, `payOrchestrationOn()`, ...) are armed only when that flag is on; the flag state on TEST is not read here. (2) Which of the 24 backend-components timers are actually **mounted** in the `marketplace` role composition (and therefore armed in `platform-jobs`) is UNVERIFIED: it needs the `schedulerSnapshot()` of a booted process (step J0). (3) `audit-chain/audit-chain-timer` has no mount in the Marketplace repo (grep finds none); its placement belongs to P12-30. (4) Three Marketplace files sweep the kernel table `RateLimitBucket` through the shared limiter (`growth/growth-limiter`, `leads/leads.service`, `partner-leads/partner-leads.service`): on `kiorly_marketplace` that table does not exist, so the limiter itself, not only its sweep, needs a placement answer (U7).

## 5. What happens if both run it

| Situation | Same database | Two databases (the real cutover case) |
|---|---|---|
| **Two copies of a K job** (Pay webhook drain, orchestrator, payouts, commissions) | Claim-guarded rows (`CL`) no-op for the second runner: the webhook inbox claims by `updateMany` on state (`pay-webhook-inbox.service.ts:59`), the orchestrator on status UNKNOWN (`:285,:291`), commissions by `idempotencyKey` and `CLAIM_RACE` (`commission-collection.service.ts:70-97`). Time-gated payouts rely on a period key per the code comment (UNVERIFIED beyond the comment) | **Cannot happen by construction** while the container has only `kiorly_marketplace` (K tables absent: errors, not writes) and no kernel credential (a kernel credential in the container is class G by DR-2). The control is the **absence of the credential**, not the flag |
| **Two copies of an M job with a conditional claim** (`booking.service.ts:281` HELD to EXPIRED "only one sweeper wins", `rx-relay` PARKED claim, `skipDuplicates` on `(eventId,target)`) | second runner no-ops | each database has its own row copy, so **each process claims its own copy once**. A reservation that expired during the window is expired twice (harmless: state converges), a parked prescription released twice is **delivered twice** (T3) |
| **Two copies of an M job without a claim** (`NS`, or `KW` only) | double processing possible (read-then-write) | as above plus the same-database risk; treat as unsafe until a code read proves otherwise |
| **Two relays** | default `OUTBOX_CLAIM_MODE=off`: duplicate delivery possible across relays (`outbox.service.ts:201`) | each database has its own `OutboxEvent`; one relay per database is correct. A **second relay on the same database** appears only in a rollback that points the container back at the shared copy while its relay still runs (I-2) |
| **Clinic and the Marketplace container** | n/a | NOT_APPLICABLE at code and schema level (finding 6); the Clinic never connects to `platform` or `kiorly_marketplace` in its source (grep of `apps/api/src`, `schema.prisma`, workflows: only the legal catalogue string `kiorly_marketplace_fees`). Runtime env UNVERIFIED |
| **`platform-jobs` M jobs left on after the switch** | n/a | the jobs read and write the frozen `platform` copy: new rows never seen (silent no-op for sweeps), due-at-copy rows processed a second time (T3 effects doubled), and **the freeze check fails** while they write (exit 10) |
| **`JOBS_ENABLED` unset on the container** | n/a | every mounted timer arms (`bool` default true); K jobs fail against absent tables, M jobs run live while `platform-jobs` may also run them on the copy. Guarded by the exact-string compose value and `switch-verify`, **not** by code (the owner assertion `assertOwnerBootstrapEnv` is only a proposal in the O-2 note and covers the owner process only) |

## 6. Switching order for the cutover window (PROPOSAL; extends B3 run sheet steps 1 to 6, it does not replace them)

Naming: the B3 runbook calls the switch window "B3" and the B1 runbook "B4"; this note uses the B3 run-sheet step numbers and prefixes its own steps with `J`.

| Step | Where | Action (every one `mode=dry` first, coordinator window, TEST only) | Verify | Why here |
|---|---|---|---|---|
| J0 | read-only, before the window | read `schedulerSnapshot()` names and the `scheduler heartbeat` log of `platform-jobs`; record which of section 4 are really mounted; decide the exact `JOBS_EXCLUDE` list; boot a scratch process with that list and confirm no unknown-name WARN | list equals the M and M+X rows that are armed; `schedulerConfigHealth` ready | unknown names make readiness fail in production; the section 4 names are path-derived, not measured |
| J1 | `platform-jobs` | recreate with `JOBS_EXCLUDE=<all armed M and M+X names>`; **keep** the K jobs and the relay for `platform`; `JOBS_ENABLED` stays `true` | snapshot shows each excluded name `enabled:false`; no tick log line for them for 5 minutes; K jobs still tick; restart count and OOM unchanged | must precede the B3 snapshot and freeze (finding 4); recreate fires the K slow jobs once (run on start) |
| J1a | window timing | pick a window that avoids UTC 01:00 (daily Pay reconcile), UTC Sunday 06:00 (weekly payouts) and UTC 03:00 (`reward-reconcile`, an M job: it would be skipped, not run late) | recorded in the window record | hour-gated jobs do not catch up |
| B3.1 to B3.3 | as in the B3 runbook | snapshot, verify, **freeze** | `shared_copy_quiet PASS` | the freeze can now pass because the writers of the Marketplace tables are off |
| B3.4 to B3.6 | as in the B3 runbook | write-env, start the container (`JOBS_ENABLED=false`), `switch-verify` | `marketplace_jobs_enabled=false`, ready 200 | unchanged |
| J2 | container, **needs ruling O-J1** | recreate the container with `JOBS_ENABLED=true`, `JOBS_RELAY=on` (relays only; no other job armed) | snapshot lists only the relay names enabled; `OutboxEvent` in `kiorly_marketplace` drains to 0 PENDING for events written after the switch; no `permission denied` in the log | the only job that cannot wait (finding 5) |
| J3 | container, **needs ruling O-J2** | enable the **T1** jobs with `JOBS_ONLY=<relays + T1 names>`, one recreate | each tick logs, row counts of the rollup tables move, no errors | recompute jobs are harmless to repeat |
| J4 | container | **T2** names added | expiry and SLA sweeps change rows only in `kiorly_marketplace`; the frozen copy in `platform` shows no `updatedAt` change on the Marketplace tables | |
| J5 | container | **T3** names added, one at a time, only after B5 post-checks (row counts, ledger hashes, idempotency keys) are green and the audit write path for M+X jobs exists (U5) | per job: one outbound effect observed in the mock provider, no duplicate | external effects are the point of no easy return (section 7) |
| J6 | `platform-jobs` | `JOBS_EXCLUDE` stays until the shared copy is dropped (P5); it is never emptied while the container serves | the intersection check below | I-1 |

**Intersection check (acceptance, PROPOSAL):** after every J step read both `schedulerSnapshot()` outputs and assert: (a) no M or M+X name is enabled in both; (b) no K name is enabled in the container; (c) exactly one relay per database. A docs test for section 4 (every job present in a process snapshot is classed, and every M or M+X job has a placement) is proposed as R8-T1 and is **not** part of this PR.

## 7. Rollback

| Stage | Action | Order matters because |
|---|---|---|
| Before J2 (container jobs still off) | the B3 rollback as written: `switch-remove-env`, release without the profile; then empty `JOBS_EXCLUDE` on `platform-jobs` and recreate | the copy is still byte-identical to the live data (frozen), so re-enabling the M jobs reprocesses nothing new |
| After J2, before J5 | (1) container back to `JOBS_ENABLED=false` and recreate (relay stops), (2) stop the container, (3) `switch-remove-env`, (4) only then `JOBS_EXCLUDE` off on `platform-jobs` | I-2: two relays on one database; `remove-env` already refuses while the container runs (exit 8) |
| After J5 (a T3 job ran on `kiorly_marketplace`) | **not a pure rollback**: `remove-env` refuses (exit 11) without a verified replay of the rows the container wrote, and the replay document is not built (B3 open point). Re-enabling T3 jobs on the stale copy would repeat their effects | this is why T3 comes last and why J5 needs a coordinator go, not an automatic follow-on |
| Any stage | `platform-jobs` K jobs are never touched by the rollback | Pay and commissions keep running throughout |

Rollback time budget is not set here (the O-2 note uses 4 h for its own window; UNVERIFIED whether the same applies).

## 8. Unknowns and open decisions (honest list)

| ID | Item | Status | Needs |
|---|---|---|---|
| O-J1 | Who relays `OutboxEvent` and `OwnerAccessIntent` in `kiorly_marketplace`. Proposal: the container with `JOBS_ENABLED=true JOBS_RELAY=on`. This changes the DR-2 sentence "`JOBS_ENABLED=false`" for the later step J2 | PROPOSAL | coordinator ruling (a separate ruling is what DR-2 already asks for) |
| O-J2 | Which database credential the container's jobs use. C3-F1 found no code that selects a `kiorly_marketplace_jobs` login (UNVERIFIED for the future wiring); with one `DATABASE_URL` the jobs run as the **runtime** role. The jobs role holds DML on only `OutboxEvent` and `InboxEvent`, which fits a relay-only process but **not** T1 to T3 jobs. Widening the jobs grant is a privilege change; running jobs as runtime changes nothing in the grants | UNVERIFIED, not decided here | coordinator classification (this note does not widen any grant) |
| U1 | Real armed set of `platform-jobs` (which of the 24 backend-components timers are mounted in role `marketplace`) | UNVERIFIED | step J0 read on TEST |
| U2 | Exact scheduler names (path-derived here), and whether the timers created by the vendored backend-components code are wrapped at all: `appCaller()` skips frames inside `node_modules`, and an unwrapped timer ignores `JOBS_ONLY`, `JOBS_EXCLUDE` and `JOBS_RELAY` | UNVERIFIED | step J0 must show the bc names (for example `outbox/outbox.service`) in the snapshot; if they are absent the per-job switches do not reach them and only `JOBS_ENABLED=false` does |
| U3 | Idempotency of `KW` and `NS` rows: only about nine files were read for guards (the `CL` rows and the partial reads of `lead-alerts` and `campaign-scheduler`) | UNVERIFIED | per-job read before that job reaches J3 to J5 |
| U4 | Whether the Pay modules are mounted in the container at all under `PAY_OWNER_PORT_REMOTE=true` (if not, the K Pay timers cannot arm there even with `JOBS_ENABLED=true`) | UNVERIFIED | boot report on the container image |
| U5 | The kernel write of M+X jobs (23 write `AuditLog`, plus `CareFamilyGrant`, `Message`, `DeviceToken`, Assistant rows) has no path from `kiorly_marketplace`: either audit outbox (P12-18, P12-19) or a port. Until it exists, M+X jobs fail or write only half | design dependency | P12-18, P12-19 and the owner of each port |
| U6 | Seven Marketplace jobs read PROVIDER-database tables directly (`BookingIntent`, `CarePlanBooking`, `LabBooking`, `ImagingBooking`, `PharmacyOrder`, ...). In the split those reads need the remote reads of the provider zone | UNVERIFIED how the data-split access register treats them | check against `data-split-access.json` |
| U7 | `RateLimitBucket` is a kernel table swept by three Marketplace files; the limiter's placement in the container is undecided | open | owner of the limiter |
| U8 | Hour- and weekday-gated jobs (`reward-reconcile` UTC 3, Pay daily UTC 1, weekly payouts UTC Sunday 6) do not catch up after a missed hour | CODE-READ; policy for a missed run UNVERIFIED | window timing J1a |
| U9 | Staging of `JOBS_RUN_ON_START` after each recreate (T3 jobs would fire once 15 s after boot) | CODE-READ | J5 recreates with the new name only |
| U10 | Clinic and Provider schedulers are out of scope except the statement in finding 6; the Provider role has its own scheduler question (`_docs/ops/DEFECT_26_PROVIDER_JOBS_2026-12-23.md`, referenced by the TEST override, not read here) | out of scope | |

## 9. Acceptance block (coordinator fills)

| Item | Decision | By | Date |
|---|---|---|---|
| Invariants I-1 to I-3 | | | |
| O-J1 relay in the container (J2) | | | |
| O-J2 credential for container jobs | | | |
| Tier list T1 to T3 (section 4) | | | |

## 10. Non-claims

No job was run, no process booted, no database read. All table names come from source and the generated map at the pins; the keyword scan can over-attribute through imported helpers. Nothing marks an AH-C2 criterion MET; criteria 2, 3, 5 and 9 remain open until the Marketplace database exists. Four statuses: implementation `NOT_APPLICABLE` (design note only); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: analysis note, no design work.
