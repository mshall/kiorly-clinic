# AH-C2 Provider database scratch rehearsal (W538, 25 Dec 2026)

Author W538 (Claude, coordinator claude-coordinator). Executes section 6 of `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` (W534, W536 section 12). **LOCAL ONLY: one private PostgreSQL 18 container (`w538-pg`, removed afterwards), synthetic data, no AWS call, no TEST or LIVE contact, nothing deployed, no ownership registry edited, no provider-services PR needed.**

Labels: **MEASURED** (observed in the scratch container or a test run, source named), **CODE-READ**, **FIXTURE_TESTED**, **PROPOSED** (my design), **UNVERIFIED**. No host, account id, secret or real data in this file.

Heads: provider-services `07f5480` (`origin/main`, includes W532), marketplace `1b98e1ff` (migration ledger and ownership maps), pinned platform library as vendored by the provider (`vendor/kiorly-platform`).

## 0. Verdict

| # | Question | Answer |
|---|---|---|
| 1 | Does the Provider code read non-owned tables? | **Yes.** 155 of 278 models in the Provider schema are not Provider-owned (3 more have no owner entry at all). Static scan: **15 PLATFORM-owned models are read or written directly through the local database in `apps/api/src`**, 10 MARKETPLACE-owned models are reached only through owner-read handles (not the local database), and the shared platform library running inside the Provider process touches **100 distinct non-owned tables at runtime** (MEASURED, section 4). |
| 2 | Do the suites pass with the Provider on `kiorly_provider` only? | **Yes, all of them** (integration 117 suites / 894 tests, unit 127 suites / 1409 tests, G6 45 tests, smoke 14 checks). But the harness TRUNCATEs every table and the fixtures re-seed the non-owned rows they need, so green here does **not** prove the Provider works when `platform` rows are absent (section 6). |
| 3 | Is the cutover safe to run? | **NO-GO for the Phase A switch (step 6) as planned.** Three findings can change behaviour or money state silently, with no failing test: Pay writes land in the Provider database (F1), the patient market guard goes fail-open and lazily creates default-market profiles (F2), operator flag OFF values are not visible (F3). All have additive, flag-guarded fixes (section 7). Steps 2 to 5 of the plan (create database, migrate, copy, verify) are rehearsed and PASS. |

## 1. Setup (MEASURED)

| Item | Result |
|---|---|
| Container | `postgres:18`, `pg_stat_statements` preloaded (`track=all`), two databases `platform` and `kiorly_provider` (plus `kiorly_provider_it`, a template copy of the migrated Provider database that the suites used) |
| `platform` | the full Marketplace ledger applied in order with psql: **233 migrations applied, 0 failures, 602 tables** |
| `kiorly_provider` | `scripts/provider-migrate.mjs` dry-run `PLANNED local=7 pending=7`, `--apply` `APPLIED`, ledger = the **7** entries of `apps/api/prisma/migrations` (baseline, supplement, owner_access_intent, demo_marker, intake_nonce, pay_link_payer_sub, availability_policy), **292 tables + `_prisma_migrations`**. The plan text says 5 entries and 290 tables: it is stale (two migrations were added; PLAN CORRECTION) |
| Foreign keys in `kiorly_provider` | 29 in total, **0 between an owned and a non-owned table**: the empty non-owned tables cannot block a copy |
| Synthetic data | `platform` seeded by the Provider demo seed (`db:seed:demo:deployed`: 8 providers, 12 patients, 15 bookings, 25 ledger transactions, 12 commission claims) plus 6 synthetic `VerticalBooking` rows. Only 4 PROVIDER-owned tables carry rows in that seed (`Provider` 8, `BookingIntent` 15, `BookingEvent` 59, `VerticalBooking` 6): the copy proof is real but thin |
| Provider process | always `DATABASE_URL` = `kiorly_provider` or `kiorly_provider_it`; `platform` was reachable on the same server and never configured in the service |

## 2. Copy of the PROVIDER group (MEASURED)

126 PROVIDER or replicated models (123 owned in the Provider map + the 3 unregistered `ProviderAvailability*` tables that only the Provider ledger creates) copied `platform` to `kiorly_provider` by an explicit column list through `jsonb_populate_recordset` (server-side JSON, no JS timestamp rounding), parents first, idempotent.

- 4 tables with rows copied, **82 rows, count and md5 digest equal on every table**; 119 empty; 3 `ProviderAvailability*` tables have no source (they are new, Provider ledger only).
- Column drift between the two ledgers over the 126 tables: **0 added or missing columns, 4 nullability differences** (`EnterpriseUnit.verticals`, `ProviderOpsAgent.skills`, `ProviderOpsCase.reasonCodes`, `ProviderOpsCase.evidenceRefs`: NOT NULL in `platform`, nullable in the Provider ledger; copying into the looser side is safe). The R1 "15 tables differ" finding is a different thing: **15 tables exist in the Provider ledger but not in `schema.prisma`** (`CmsPublishRun`, `CmsPublishStaging`, `CorporateLeadHistory`, `GrowthAttributionDecision`, `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory`, `GrowthProviderProspectHistory`, `LeadEnrolmentReveal`, `LeadEvent`, `LeadOnboardingRequest`, `PartnershipCode`, `PartnershipCodeRedemption`, `PartnershipProgram`, `RewardLot`: all MARKETPLACE or PLATFORM owned, empty, unused by the service) and 1 schema model has no table (`GrowthActivityPolicyVersion`).
- Ownership maps disagree on `VerticalBooking`: the Provider's vendored map says PROVIDER, the Marketplace `model-databases.json` at `1b98e1ff` still says MARKETPLACE (Marketplace registry untouched by design; a coordinator-owned follow-up). The `ProviderAvailability{Policy,PolicySet,Audit}` models have **no owner entry in either map** (owner UNKNOWN to every checker).

## 3. Suites on `kiorly_provider` only (MEASURED)

| Suite | Command shape | Result |
|---|---|---|
| Integration, 4 sequential shards | repo `scripts/test-integration.mjs`, `TEST_DATABASE_URL` = the migrated Provider-ledger database, `--runInBand` | **PASS 4/4: 117 suites, 894 tests passed, 2 skipped, 34 todo** (93 to 170 s per shard) |
| W532 G6 `vertical-booking-g6.int.spec.ts` | alone, then inside the full run | **PASS 45/45** |
| Unit | `jest --selectProjects unit` | **PASS 127 suites, 1409 tests, 8 skipped** |
| Boot smoke `scripts/smoke.mjs` | built `dist/main.js` on `kiorly_provider` holding the copied rows | **PASS 14/14** (health, ready, service, onboarding write/replay/read, signed port calls, 401, 409, 404) |
| GET sweep (my script, not committed) | 224 parameterless GET routes x 3 identities (ops, patient, anonymous) = 672 requests, once on `kiorly_provider`, once on the full `platform` | statuses identical on all 672 (200 x 200, 400 x 4, 401 x 214, 403 x 252, 503 x 2). The 2 x 503 are `admin/payments/control-plane` and `control-center/summary` and are **the same on `platform`**: not caused by the split. Shallow by design (no path-param routes) |
| Two-service wiring | `docs/TWO_SERVICE_RUNBOOK.md` boot path = the smoke above; the Marketplace side was NOT run (it stays on `platform` in Phase A) | partial |
| Repo checkers | `scripts/data-ownership-check.mjs` | OK, 3 declared foreign-owned write targets (`AuditLog`, `CareFamilyGrant`, `PatientProfile`): **agrees with my scanner's write list** |
| P5 parity (W531) | `vertical-booking-p5-parity.mjs` source `platform`, target `kiorly_provider` | **exit 0, not BLOCKED, 9 gates PASS** (FIXTURE_TESTED on two different physical databases; the plan step 5 question is answered) |
| P5 replay (W532) | `plan`, `run --apply --confirm-target platform`, `verify`, second `run` after advancing 1 row and adding 1 row on the Provider side | PLANNED INSERT 1 UPDATE 1 SAME 5, APPLIED written 2, VERIFIED 7/7, second run UP_TO_DATE written 0 (one-table rollback path proven; the group-wide tool N5 is still missing) |

No test failed. Failing-test causes: none to report.

## 4. The non-owned read set (MEASURED + CODE-READ)

Method: (a) `scripts/separation/provider-nonowned-read-scan.mjs` (new, read-only, `--provider <checkout> [--include-platform-lib] [--json out]`, node test included): delegate calls with any receiver, relation names in `include`/`select` (heuristic), raw SQL identifiers, `src` vs `test` vs platform library; owner from the Provider's vendored `model-databases.json`. (b) `pg_stat_statements` for the whole integration run (2630 statements) and for the boot + sweep run (182 statements), parsed to tables and read/write counts. Raw outputs are in the scratchpad, not committed.

### 4.1 Provider code, direct local reads of PLATFORM-owned tables (`apps/api/src`, 15 models)

| Table | Provider sites (reads / writes) | What the code does with it | Effect on an EMPTY table |
|---|---|---|---|
| `PatientProfile` | booking, imaging, lab-order-relay, verticals (read); 3 provider-site backends upsert (write) | patient market for the cross-market booking guard (`booking.service.ts:246`), names, phone lookup | **guard skipped** (F2); site backends create profiles locally |
| `Dependant`, `CareFamilyGrant` | verticals (read); `CareFamilyGrant` create/updateMany (write) | guardian check, family grants | grants created in the Provider database are invisible to the owner (split brain) |
| `IdentityMapping` (16 sites), `IdentityRelationship`, `IdentityCredential` | provider-site-{clinic,dental,lab,nursing,pharmacy} entitlement counts, professional inbox/organization/review guard | entitlements and relationship authorisation | site modules and professional access read as none (fail closed, feature loss) |
| `PaymentIntent`, `Refund`, `WebhookReceipt`, `Message` | booking list/detail, pharmacy refund idempotency, waitlist, nursing site backend | payment status per booking, refund replay key, webhook receipts, booking thread | booking views lose payment and thread data; `Refund` idempotency lookup misses (F1) |
| `CommsTemplate`, `WhatsappTemplate`, `FlagDefinition`, `DemoMarker` | provider-success, partner-onboarding, measurement-source | template existence, flag definition lookup, demo marker filter | null-safe reads; `FlagDefinition` self-populates (below) |
| `AuditLog` | 7 files read, 28 files write | per-service audit rows | accepted per-service copy (`docs/DATA_OWNERSHIP.json`): not a defect |

MARKETPLACE-owned (10 models: `SurgicalActorScope`, `SurgicalCase`, `SurgicalProcedure`, `SurgicalQuotation`, `TravelAgency`, `TravelAgencyMember`, `TravelAgreement`, `RaDispute`, `RecordShareConsent`, `SharedRecord`): **all reads go through `MARKETPLACE_OWNED_READS`/`MARKETPLACE_OWNED_ACCESS` handles** (code-checked per call site), which `docs/BRIDGE_REGISTER.md` says answer 503 while the owner-read-marketplace port is not remote. They never read the local table, so the split does not change them; they depend on `SEPARATION_PORT_OWNER_READ_MARKETPLACE_REMOTE`, whose compose default is `false` (CODE-READ, `infra/tofu/deploy/compose/docker-compose.yml`; the TEST value set by the deploy workflow is UNVERIFIED).

### 4.2 Platform library running inside the Provider process (CODE-READ + MEASURED)

The provider imports `@kiorly/platform` modules (control-plane flags, auth, pay, comms, passport, reliability, commissions, ops, organization-registry). They use the process `DATABASE_URL`. Runtime tables touched (union of the two runs, **100 non-owned tables**) by class (classification is mine, PROPOSED):

| Class | Tables | Count | Replicated kernel or real cross-read |
|---|---|---|---|
| K1 flags, control, audit, limits | `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `FlagChangeRequest`, `FlagAudit`, `ControlState`, `OrganisationAttribute`, `ApprovalRecord`, `ControlCenterJitGrant`, `ProductRegistration`, `PolicySetting`, `ProviderModeOverride`, `ProviderHealth`, `ProviderIdempotency`, `ProviderAudit`, `RateLimitBucket`, `AuditLog`, `AuditChainCheckpoint`, `DemoMarker` | 19 | **kernel**. Self-populating after boot (MEASURED on `kiorly_provider`): `FlagDefinition` 378 rows from the code catalogue, `ControlState` 1, `KvState`, `RateLimitBucket`, `AuditLog`. **Not self-populating**: `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `ProductRegistration`, `PolicySetting`, `ProviderModeOverride` (operator state held in `platform`) |
| K2 comms and content config | `CommsTemplate`, `WhatsappTemplate`, `CommsProductConfig`, `CommsSenderProfile`, `MessagingChannelState`, `ChannelDeadLetter`, `ContentTranslation`, `Communication`, `CommunicationAttempt`, `CommunicationSuppression`, `MessageLog`, `Message`, `DeviceToken`, `NotificationPreference`, `InboundEventInbox` | 15 | config = kernel replica; `Message`/`Communication*` rows = single communication layer, should not be authored in the Provider database |
| X1 identity, consent, passport | `PatientProfile`, `Dependant`, `CareFamilyGrant`, `Identity*` (8), `ConsentRecord`, `DataRequest`, `AuthSession`, `Passport*` (4), `AccountSanction`, `ConductReport` | 21 | **real cross-reads / writes** that need owner ports. `PatientProfile` is also lazily created by the auth layer on the first authenticated request (MEASURED: 2 rows, market default `EG`, appeared in `kiorly_provider` after the sweep) |
| X2 pay, ledger, commissions | `PaymentIntent`, `PaymentAttempt`, `PaymentDispute`, `PaymentMethodToken`, `Refund`, `Payout`, `LedgerTx`, `LedgerEntry`, `PayLink`, `PayLinkIssue`, `PayKillSwitch`, `PayRoutingDecision`, `PayWebhookInbox`, `PspSetting`, `PspSettlementFile`, `PspSettlementLine`, `WebhookReceipt`, `Commission*` (6) | 24 | **real**. In the full integration run the Provider process **wrote** `PaymentIntent` (464 statements), `LedgerTx` (270), `LedgerEntry` (269), `Refund` (103), `Payout` (9): the pay library persists into the service database |
| X3 reliability | `PatientReliabilityPrefs`, `ReliabilityBadgeGrant`, `ReliabilityConfig`, `ReliabilityDispute`, `ReliabilityFact` | 5 | real (platform-owned), read for booking trust signals |
| H marketplace handle tables | the 10 above | 10 | already port-bound |
| T fixture-only | `AnalyticsEvent`, `Complaint`, `GrowthConfigVersion`, `GrowthSlug`, `PartnerIntakeNonce`, `Review` | 6 | tests seed or read them, no service path found |

The 5 replicated kernel tables of the plan (`OutboxEvent`, `InboxEvent`, `KvState`, `ReplicaRecord`, `OwnerAccessIntent`) are **far fewer than what the Provider process really needs**: classes K1 and K2 are a larger kernel set.

## 5. Findings that no test catches (priority order)

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| F1 | **Money state splits.** After the switch the in-process Pay library writes `PaymentIntent`, `LedgerTx`, `LedgerEntry`, `Refund`, `Payout` into `kiorly_provider`, while Marketplace, Control Center and reconciliation read `platform`. The plan says the Pay ledger stays in `platform` in Phase A | MEASURED write counts above (integration run); the booking and site backends inject the pay service (CODE-READ); whether TEST traffic exercises it today is UNVERIFIED | **blocker** for a Provider that takes deposits or payments; harmless while Pay flows stay off or mock |
| F2 | **Patient market guard fails open and defaults wrong.** `booking.service.ts:246`: `if (patientMarket && patientMarket !== p.market) throw CROSS_MARKET_BOOKING`; an absent profile skips the founder-decision-A rule. The auth layer then creates a fresh local profile with market `EG` (MEASURED), so a non-EG patient is wrong in both directions | CODE-READ + MEASURED row | **blocker** for multi-market TEST; no failing test (fixtures create the profile) |
| F3 | **Operator flag OFF values are invisible.** The local flag path reads `FlagValue` (OFF rows), `FlagGateEvidence`, `OrganisationAttribute`; all empty on `kiorly_provider` (MEASURED: 3 reads, 0 rows). An ordinary flag the operator switched OFF in `platform` evaluates ON; launch-locked flags stay OFF (gate evidence absent: fail closed, safe). The signed snapshot consumer would cover it only if `KIORLY_CONTROL_PLANE_URL`/`KIORLY_FLAGS_URL` is set; **no such variable appears anywhere under `infra/` in the workspace** (CODE-READ, `git grep` at `origin/main`; values injected from the host secret bags are not visible to me, so UNVERIFIED on the host) | CODE-READ + MEASURED | **blocker** for kill-switch semantics |
| F4 | Identity and family data diverge: `CareFamilyGrant` create/update and `PatientProfile` upserts by 3 site backends write the Provider copy; reads of `IdentityMapping`/`IdentityRelationship`/`IdentityCredential` return nothing (site entitlements, professional access): fail closed, feature loss, plus split-brain on the writes | CODE-READ + data-ownership register (these two writes are already declared exceptions, one OPEN) | high |
| F5 | Booking list/detail loses payment, refund, thread and webhook context (`paymentIntent`, `refund`, `message`, `webhookReceipt` reads) | CODE-READ | medium (read model) |
| F6 | The Marketplace-owned handle reads (professional workspace, lab sharing) need `SEPARATION_PORT_OWNER_READ_MARKETPLACE_REMOTE=true`; compose default `false` | CODE-READ; TEST value UNVERIFIED | medium, independent of the split |
| F7 | Registry hygiene: `ProviderAvailability{Policy,PolicySet,Audit}` have no owner in the vendored map or the Marketplace map; `VerticalBooking` is MARKETPLACE in the Marketplace map; plan says 5 ledger entries / 290 tables, reality 7 / 292 | MEASURED | low, coordinator-owned files (not edited) |

## 6. Why green suites are not enough

The harness `TRUNCATE`s every table before each test, so every suite starts with the non-owned tables empty and seeds only what it needs. That proves "no suite needs rows pre-existing in non-owned tables", not "the behaviour is right when the owner's rows live elsewhere". Test fixtures write non-owned models that service code then reads back (static scan; for example `PatientProfile`, `FlagDefinition`, `Message`, `PaymentIntent`, `IdentityRelationship`, `CareFamilyGrant`), which is exactly the dependency that disappears. The route sweep covers parameterless GETs only. A negative-permission run (REVOKE on non-owned tables with the suites as the service role) was not done: the harness needs superuser-like truncate rights, so it needs its own design (PROPOSED for the next lane).

## 7. Proposed fix list (all additive, reversible, each behind an existing or new default-off switch; none implemented)

| Item | Fix | Switch and rollback | Red-first test |
|---|---|---|---|
| F1 | Provider pay calls go through the Pay owner port (backend-components work) or, as the interim, the Provider on TEST keeps payment flows OFF until the port exists; add a startup assertion that refuses payment writes when `DATABASE_URL` differs from the Pay owner database unless the port is remote | existing flag family for deposits / new `PROVIDER_PAY_PORT_REMOTE`, default off = today; rollback = unset | integration: with the Provider on a database that lacks the Pay owner, a deposit is refused or delegated, never persisted locally |
| F2 | Resolve the patient market through an identity owner-read (or the token `market` claim) and **fail closed** when the market is unknown for a cross-market-sensitive booking; stop lazy local profile creation from defaulting the market | `PROVIDER_IDENTITY_PORT_REMOTE` default off = today | `booking.int.spec.ts`: patient without a local profile and a provider of another market must be refused (expected red because the guard is skipped; UNVERIFIED, the test is not written) |
| F3 | Precondition, not code: set the control-plane URL, flags secret and product name on the Provider env, verify `/health/service` reports `FRESH` before the switch. Fallback if the control plane cannot serve it on TEST: one-time copy of `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `ProductRegistration`, `PolicySetting`, `ProviderModeOverride`, labelled read replica with owner and expiry (never silent) | env only; rollback = remove the override env file (plan step 6) | unit: cacheState `COLD/UNMANAGED` with an OFF flag in `platform` must not enable the feature (extend the snapshot spec) |
| F4 | Owner ports for family-grant commands and identity mapping/relationship reads; until then list the writes as accepted exceptions with an expiry | new port flags default off | per module contract tests |
| F5 | Pay/messaging read ports for the booking read model; degrade to "payment status unavailable" instead of empty | same as F1 | booking detail with absent pay rows |
| F6 | Deploy input: set the owner-read-marketplace port remote on TEST | env, `SEPARATION_PORT_OWNER_READ_MARKETPLACE_REMOTE` | smoke on professional routes |
| F7 | Coordinator: register `ProviderAvailability*` as PROVIDER, align `VerticalBooking` after P5 gates; update plan text to 7 / 292 | registry files | `data-split` and ownership checks |

No fix was opened as a provider-services PR: no test failed, and F1 to F5 each need a contract or an interface decision from the owners (not a one-line code fix). F2 has a concrete red-first test candidate; I propose it as the first small PR for the coordinator to assign.

## 8. Recommendation

| Option | Recommendation |
|---|---|
| Switch the Provider to `kiorly_provider` now (plan steps 2 to 7) | **No.** Close F3 (precondition, env only) and decide F1 and F2 first. |
| Proceed with the non-switching steps | **Yes**: create-database and `provider-migrate --apply` (7 entries, 292 tables) behave as rehearsed; copy + verify + P5 parity + one-table replay all PASS on two physical databases. These do not move any traffic. |
| Narrowed first cutover (PROPOSED) | A Provider on `kiorly_provider` with Pay flows and cross-market booking off on TEST, `FRESH` flag snapshot proven, owner-read port remote, copy repeated just before the switch, rollback by removing the override env file. Reasonable only after the coordinator accepts F1 and F2 as scoped out for TEST traffic. |
| Count for criterion 4 (non-owned models accounted for) | Moves from "153 transitional by default" to a measured set: 15 direct + 10 handle + 100 runtime-touched kernel/cross classes above; a verifier can recompute it with the committed scanner |

## 9. Reproduce

```
docker run -d --name w538-pg -e POSTGRES_PASSWORD=<local> -p 127.0.0.1:55438:5432 postgres:18 -c shared_preload_libraries=pg_stat_statements
# platform: psql -1 each marketplace apps/api/prisma/migrations/*/migration.sql in name order
# kiorly_provider: KX_ENV=test DATABASE_URL=<kiorly_provider> node scripts/provider-migrate.mjs --apply     (provider-services)
# suites: TEST_DATABASE_URL=<migrated copy> node apps/api/scripts/test-integration.mjs
node scripts/separation/provider-nonowned-read-scan.mjs --provider <provider-services checkout> --include-platform-lib --json out.json
docker rm -fv w538-pg
```

Disk and cleanup: the container, its volume, the provider worktree (`node_modules`, `vendor`, `dist`) and the marketplace worktree are removed at the end of the task.

Checkpoint (global operating policy): objective AH-C2 section 6 rehearsal; state DONE, report written, nothing applied to TEST or LIVE; next: coordinator decision on F1, F2, F3 and the narrowed first cutover.

## 10. Follow-up (W540, 25 Dec 2026): F1, F2 and F3 closed in code, F4 to F7 owners, re-run result

Labels: FIXTURE_TESTED / MEASURED on a private PostgreSQL 18 container (`w540-pg`, removed afterwards), synthetic data, nothing deployed, no TEST or LIVE contact. Detail and rollbacks: provider-services `docs/AH_C2_F1_F3_CLOSURE.md`.

| ID | Fix (all additive, each with its own rollback) | PR | Red-first | Re-run evidence |
|---|---|---|---|---|
| F1 | Hard-disable until Pay is routed (the single ledger owner contract does not exist yet): migration `20271225900001_pay_ledger_write_guard` row triggers on 14 money tables refuse writes while the database setting `kiorly.pay_ledger_guard` is `deny`; `provider-migrate --apply` sets it on an EMPTY own database; typed HTTP 503 `PAY_LEDGER_NOT_OWNED_HERE`. Covers raw SQL and every library. `WebhookReceipt` is deliberately NOT guarded (Clinic booking webhook dedupe, not money) | provider-services #169 (`2c83ba54`) | 17 of 20 failed in the first draft, before the migration existed | full integration on a guarded copy of the migrated `kiorly_provider`: money tables `n_tup_ins/upd/del = 0 / 0 / 0` (pg_stat reset before); same pay suites with the guard off: 213 / 93 / 3. Boot smoke 14 checks PASS with the guard on |
| F2 | Patient market from the owner value (signed port input `patientMarket`, never the HTTP body) then the local profile; unknown is refused `403 CROSS_MARKET_BOOKING` (`PATIENT_MARKET_UNKNOWN`); rollback `PROVIDER_PATIENT_MARKET_STRICT=false` | provider-services #169 | 4 of 6 new tests failed first (`booking.int.spec.ts`) | green; 3 widget fixtures and 1 unit fixture now state the patient market (they booked without any profile) |
| F3 | Platform 0.30.0 mode `KIORLY_FLAGS_SNAPSHOT_MODE=and` (`local AND signed snapshot`, last known values, launch-locked OFF, cold policy default closed); the Provider's own consumer was already the overlay | backend-components #171 (`79e71e8e`) and pin in #169 | red case in the same spec (mode unset: operator OFF still ON) | real consumer + real booking route: snapshot OFF gives 403 FEATURE_DISABLED with no `FlagValue` row, control plane down keeps the last known OFF, forged snapshot ignored |
| F7 | `ProviderAvailability{Audit,Policy,PolicySet}` declared PROVIDER in the shipped model database map (additive entries, owner gate satisfied: provider-owned tables the Provider ledger creates) | backend-components #172 (`951b2147`) | n/a (declaration) | scanner on the Provider: owned models 126 (was 123) |

Re-run of the W538 method: the Provider ledger now has **8 entries and 293 relations (292 tables + `_prisma_migrations`)**, 14 guard triggers, database default `deny` after `provider-migrate --apply` on an empty database. Provider integration (the same 4 shards) is green with the guard unset (the shared-database state); with the guard ON 129 tests fail in 24 suites, all in pay, deposit, refund, payout and pay-link suites or fixtures that write money rows (every other suite passes), which is the intended hard-disable, not a regression. **The Provider switch (plan step 6) stays a founder-gated, TEST-only step; F1 to F3 no longer block it, the items below do.**

### Owners and open items

| Item | Owner | What it needs |
|---|---|---|
| F1 lift | Pay owner (Pay contract / backend-components) | A routed Pay owner port so the Provider's Pay flows reach the single ledger instead of being refused; until then Pay flows (deposits, links, refunds, payouts) answer 503 on the own database. Narrowed first cutover keeps them off, as proposed in section 8 |
| F2 residual | Marketplace (identity owner) | State the patient market in the `booking.hold` port input (`patientMarket`), otherwise a non-EG patient whose local profile was created lazily is still judged EG; stop lazy default-EG profile creation in the auth layer (shared `PatientService.ensureProfile`) |
| F3 wiring | Workspace infra (W536 owner) / coordinator | The cutover env file `provider-database.env` needs `KIORLY_CONTROL_PLANE_URL`, `KIORLY_FLAGS_SECRET` (secret reference), `KIORLY_FLAGS_PRODUCT`, `KIORLY_FLAGS_PRODUCT_KEY`, `KIORLY_FLAGS_SNAPSHOT_MODE=and`, `KIORLY_FLAGS_CACHE_FILE` on a persistent path: none of them appears under `infra/` (CODE-READ), values live in the host secret bag (UNVERIFIED). Precondition: `/health/service` shows `flagSnapshot` FRESH, and the `kiorly` `ProductRegistration` row exists in the Marketplace database (UNVERIFIED) |
| F4 | Identity owner (Marketplace) | Owner ports for family-grant commands and identity mapping / relationship reads; until then keep the declared exceptions with an expiry. Not changed here |
| F5 | Pay / messaging owners | Read ports for the booking read model (payment, refund, thread, webhook context), degrade to "payment status unavailable". Not changed here |
| F6 | Deploy input | `SEPARATION_PORT_OWNER_READ_MARKETPLACE_REMOTE=true` on TEST (compose default false). Not changed here |
| Plan corrections | Coordinator (plan text) | Ledger is 7 entries before and **8 after W540** (293 relations), not 5 / 290; `ProviderAvailability*` owner closed by F7 |
| `VerticalBooking` in the Marketplace map | Marketplace owner | `model-databases.json` in kiorly-marketplace still says MARKETPLACE; align after the P5 gates (mailbox REQUEST sent, registry untouched here) |

## 11. Follow-up (W543, 25 Dec 2026): F3 wiring for the cutover env file, and what TEST really has (MEASURED)

Labels: MEASURED = observed on TEST through the read-only fixed document `kiorly-test-db-split-read` (new views `flagenv`, `registration`, `provsnap`: key NAMES, counts, booleans and the PHI-free flagSnapshot meta; no value, no key id, no secret printed); FIXTURE_TESTED = offline shell test on synthetic values; UNVERIFIED = not observed. LIVE untouched, nothing deployed, no `provider-database.env` created, no cutover, no copy, no drop, `split_*` untouched.

### 11.1 Wiring (FIXTURE_TESTED, merged, dormant)

| Item | Result |
|---|---|
| Change | workspace PR 625 (`2af4ec0a`): new host helper `infra/tofu/deploy/host/kx-provider-split-env.sh`. It writes `/opt/kx/env/provider-database.env` (0600) with `DATABASE_URL` for `kiorly_provider` plus `KIORLY_CONTROL_PLANE_URL` (default: the in-network Marketplace peer, the control plane host), `KIORLY_FLAGS_SECRET`, `KIORLY_FLAGS_PRODUCT=kiorly`, `KIORLY_FLAGS_PRODUCT_KEY`, `KIORLY_FLAGS_SNAPSHOT_MODE=and`, `KIORLY_FLAGS_CACHE_FILE` on the persistent vault mount. Secrets come from the bags named in `KX_PROVIDER_FLAGS_BAGS` (default `kiorly_provider` then `platform`), first bag that holds a key wins. `--check` prints names only |
| Fail closed | no credentials, no database password, a non-http control plane URL or a line break in a value: exit 65 and NO file (mode `and` without credentials would close flags on a database that no longer holds the operator's rows), so the Provider stays on the shared database |
| Dormant | nothing calls the helper (not `kx-deploy.sh`, `kx-render-env.sh`, `deploy.sh`, the release workflow); `docker-compose.yml` is unchanged and carries no snapshot variable, so the render is byte-identical with the file absent. It is run only by the explicit cutover step, and it reaches the host only through a reviewed, hash-checked fixed document (host `user_data` is in `ignore_changes`, W539 precedent) |
| Tests | `test-provider-split-env.sh`: full suite (7 lines, fixed values, 0600, no value printed, 6 refusal cases, bag order) plus 5 negative controls (mode removed, secret check removed, non-persistent cache path, secret printed, world-readable file), each fails as expected; dormancy checks; `test-provider-database-env-dormant.sh` updated (only this helper may name the override file; a mutated render script still fails it); `test-pg-reconcile-order.sh` and `test-deploy-guards.sh` still pass. Exact-head `fitness` and `brand` green on `02b73efb` |

### 11.2 TEST measurements (MEASURED, 25 Dec 2026 evening)

| Question | Answer | Label |
|---|---|---|
| Does any env file or secret bag on the TEST host hold a flag-snapshot variable name (`KIORLY_FLAGS_*`, `KIORLY_CONTROL_PLANE*`, `KIORLY_PRODUCT_*`, `FLAGS_*`)? | **No, for every product.** Rendered env files: `platform` 92 variables, `pharmacy` 35, `lab` 36, `passport` 15, `radiology` 11, `dental` 5, `kiorly_provider` 1: zero flag-prefixed names in each. Secret bags: `platform` 59 keys, `passport` 12, `pharmacy` 25, `lab` 27, `radiology` 7, `dental` 1: zero flag-prefixed names in each. The bag `kiorly_provider` (plan N2) does not exist | MEASURED (names) |
| Do the control-plane URL, the flags secret and the product key exist anywhere? | No (same measurement). So the host secret-bag values the W540 report listed as UNVERIFIED are now known to be ABSENT | MEASURED |
| Does the `kiorly` `ProductRegistration` row exist? | **No.** The table holds exactly one row: `kiorly-lab` (active, last fetched version 0, never fetched, last pushed version 0, no push error). No row for `kiorly`, `kiorly-clinic`, `kiorly-pharmacy`, `kiorly-radiology`, `kiorly-dental`, `kiorly-account` | MEASURED |
| Is any other service's snapshot FRESH? | **None.** No service has credentials or a row that was ever fetched (the one existing row has `lastFetchedAt` null). Server-side freshness is the right measure here and it is empty | MEASURED |
| Provider today | database name `platform` (shared); effective env names `DATABASE_URL` only; `flagSnapshot` meta from its own health route: `managed=false`, `cacheState=UNMANAGED`, `version null`, `refreshOk 0`, `refreshFailed 0`, `launchLockedHeldOff=false` (product default `kiorly`, poll 30 s, max stale 86400 s) | MEASURED |
| Edge or other services' own health state (pharmacy, lab, Clinic) | not read; the registration table already shows none of them can be fresh | UNVERIFIED |

### 11.3 Consequence and what the cutover still needs

The Provider switch (plan step 6) is not only a database move: it is also the first time any TEST service becomes a managed flag-snapshot consumer. Two preconditions are open and NOT closed by this change:

| # | Need | Owner | Notes |
|---|---|---|---|
| 1 | The `kiorly` `ProductRegistration` row on TEST | Marketplace / control-plane owner with a scoped TEST write path | normal path: the Marketplace seed script `db:register-product:dist` (`KX_PRODUCT=kiorly`, key id and secret generated OUTSIDE the code straight into the secret store, validated: key id 12 to 64 characters not ending `_dev`, secret at least 32). No scoped role can write a secret or run it on TEST today; creating one is an access change for the coordinator (not done here, not guessed). Registration creation is additive and never overwrites a row |
| 2 | The credentials in the secret store | same step | put them in the plan N2 bag `/kx/test/kiorly_provider` (helper reads it first), NOT in the `platform` bag: `platform.env` is also read by `platform-api` (the control plane itself) and `platform-jobs`, and a platform-wide `KIORLY_FLAGS_SECRET` would turn them into snapshot consumers of themselves |
| 3 | N2 bag creation (workspace tfvars `databases +=`) | workspace infra owner | the helper tolerates its absence only by failing closed |
| 4 | Delivery of the helper to the host and its first run | cutover step | reviewed fixed SSM document (hash-checked file, `--check` first, then write), founder-gated TEST step as in plan section 8 |
| 5 | After the switch: `/health/service` of the Provider must show `flagSnapshot` `cacheState` FRESH (version above 0, `refreshOk` above 0) and the `kiorly` registration `lastFetchedAt` recent | verification | add to plan section 7; with credentials missing the Provider must stay UNMANAGED and the helper must not have written the file |

Also noted: the read document now has three more value-free views (Clinic PR 681; already applied to TEST from that branch, plan 0 add / 1 change / 0 destroy, only the read document, no IAM change). Delete T-08 together with the other roles on the founder's word.

## 12. Follow-up (W545, 25 Dec 2026): the Provider flag credentials, the N2 bag and the `kiorly` registration now exist on TEST (MEASURED)

Labels: MEASURED = observed on TEST through fixed SSM documents (key NAMES, counts, booleans, status and snapshot meta; no key id, secret or account id printed); FIXTURE_TESTED = offline; UNVERIFIED = not observed. TEST only, LIVE untouched. No `provider-database.env`, no cutover, no data copy, no drop, `split_*` untouched, no flag value changed. Private evidence: kept in the private evidence store (restricted).

### 12.1 Access added (stage `agent-roles`, standing principal for this stage only, as W467/W536/W539)

| Item | Result | Label |
|---|---|---|
| Role | NEW T-10 `kiorly-test-provider-flags` (session pattern `kx-flags-*`, 3600 s, permission boundary). Runs ONLY `kiorly-test-provider-flags-*` SSM documents on the one TEST host, and may CREATE, tag and describe the ONE secret bag `/kx/test/kiorly_provider`. No `GetSecretValue`, no `PutSecretValue`, no update, delete, rotate or KMS use except the AWS-managed Secrets Manager key through Secrets Manager. T-08 was not widened (a narrower new role was chosen because the bag needs secret-store permissions that the SSM-only T-08 must not get) | MEASURED (applied) |
| Plan and apply | `providerflags.tf` + `main.tf` entry: 7 add / 0 change / 0 destroy (role, boundary, policy, attachment, three documents), saved plan read before apply; then 0 / 3 / 0 for a SIGPIPE fix in the documents (see traps). Nothing destroyed, no change to T-01..T-09 | MEASURED |
| Offline IAM evaluation | 16 allow and 51 deny cases, 0 failures; a mutation (secret resource `*`, secrets-elsewhere deny removed) fails 6 cases | FIXTURE_TESTED |
| Documents | `read` (views `probe`, `bag`, `registration`), `register`, `verify-snapshot`; product fixed to `kiorly` by `allowedPattern`; no DROP, no DELETE, no free text, no value printed | MEASURED |

### 12.2 Why the host could not generate into the bag (CODE-READ + MEASURED)

The host role may only `PutSecretValue` on `/kx/test/postgres-*` (it generates database passwords once) and has no `CreateSecret`; the N2 container did not exist (`databases +=` in the TEST stack would need the whole stack apply with T-01, with a much larger blast radius). So the values are generated in the role session process (random bytes, handed to the CLI on stdin, never printed, stored, logged or put in an argument) and written with a CREATE-only permission, so the role cannot read, overwrite or rotate them afterwards. The host then reads the bag with its existing read permission (`kx_secret_get`). This is a deviation from "generated on the host": no agent ever saw a value, but the values did exist in the memory of an agent-run process for the moment of creation.

### 12.3 Results (MEASURED)

| Question | Answer |
|---|---|
| Bag `kiorly_provider` | exists, 2 keys, names `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET` only (exactly what the dormant helper reads); key id length 12-64, charset ok, not `_dev`, secret at least 32, key id differs from secret (booleans) |
| Right bag only | `platform` bag (59 keys) and `postgres` bag (8 keys): zero flag-prefixed names, unchanged counts |
| Registration | `kiorly` row now exists: active, created by the same `registerProduct` function the operator seed `db:register-product:dist` runs (create-only, run inside the running platform-api container, because the runtime image has no `dist-seed`, no seed image exists in the registry, and building and pushing one would need a push role; the function, validation and encryption are identical). Second run: `exists` (idempotent, no overwrite). Rows now: `kiorly`, `kiorly-lab` |
| Control plane serves a signed snapshot for `kiorly` | `status=200`, etag `"v30:kiorly"`, `version=30`, `flags=142`, body keys `flags, generatedAt, product, signature, version`, `signature_ok=true` (verified with the bag secret), conditional request `304`, unsigned request `401` |
| Freshness measure | after the verification fetch the server-side row shows `lastFetchedVersion=30`, `lastFetchedAt` 7 s old, no push error. NOTE: that fetch was MY verification call, not the Provider's: the Provider is still UNMANAGED (it has no snapshot variables), so this is not the cutover criterion 5 |

### 12.4 Traps

1. `kx-lib.sh` enables `pipefail`; `docker ps | awk '... exit'` can die with exit 141 (SIGPIPE) depending on timing. The first `register` run failed before doing anything (registration unchanged, checked); fixed with a here-string.
2. The bag is created outside OpenTofu (tags `ManagedBy=agent-role-w545`). A later `databases += kiorly_provider` in the TEST stack must `import` it first, or fail with "already exists".
3. `lastFetchedAt` is set by ANY signed fetch: judge Provider freshness by the Provider's own `/health/service` `flagSnapshot` (`cacheState` FRESH, `refreshOk` above 0) AND a `lastFetchedAt` that keeps advancing every 30 s, not by a single recent value.
4. The registration stores the secret encrypted with the platform field key; the bag secret is the source of truth for the Provider. Rotation is a separate explicit act (new bag version by a human or a new reviewed role, then the Marketplace admin update).

### 12.5 What the cutover (plan step 6) still needs

| # | Need | State |
|---|---|---|
| 1 | `kiorly` registration row | DONE (12.3) |
| 2 | Credentials in `/kx/test/kiorly_provider` | DONE (12.3) |
| 3 | N2 bag | DONE (created by role, not OpenTofu, see trap 2) |
| 4 | Deliver `kx-provider-split-env.sh` to the host (hash-checked fixed document, `--check` first, then write `provider-database.env`) | NOT DONE, cutover step, founder-gated as plan section 8 |
| 5 | Plan steps 1 to 5 (snapshot with proven restore, `provider-migrate --apply`, copy and verify the PROVIDER group, replay tool N5, WS3 role split N6) | NOT DONE |
| 6 | After the switch: Provider `/health/service` `flagSnapshot` FRESH (version above 0, `refreshOk` above 0) and `lastFetchedAt` advancing | UNVERIFIED (Provider not switched) |

Delete T-10 together with the other roles on the founder's word (stage destroy). The bag `/kx/test/kiorly_provider` is NOT removed by that destroy (not managed by OpenTofu).

## 13. Follow-up (W550, 26 Dec 2026): the Marketplace TEST service serves the `pay-owner` port, but no operation answers yet (MEASURED vs UNVERIFIED)

Labels: MEASURED = observed on TEST through the fixed document `kiorly-test-pay-owner-port-e2e` (T-12; statuses, error codes, booleans and row counts only, no secret, URL or id); FIXTURE_TESTED = offline; UNVERIFIED = not observed. TEST only, LIVE untouched, all money MOCK, `PAY_OWNER_PORT_REMOTE` NOT set anywhere, the Provider config is unchanged.

### 13.1 What was set (names only)

| Item | Result | Label |
|---|---|---|
| Marketplace TEST `platform-api` environment | `SEPARATION_PORT_PAY_OWNER_SERVE=true`, `SEPARATION_PORT_ALLOWED_CALLERS=provider` (workspace PR 626, squash `3bb2f1b9`, TEST override only; the allow-list applies to every port that process serves, and the Provider is its only caller) | MEASURED (probe on the host after the deploy) |
| Pair secret | NOT generated: the existing `SEPARATION_PORT_SECRET` of `platform.env` is 32+ characters and equal in the Provider and Marketplace containers (boolean). A new one would break the ports already using it | MEASURED |
| Deploy | `Deploy to kx-test` run 51827244470, SHA `71a8a845`, success; `health/ready` 200 on the api, apex and book hosts. The Marketplace image carries library 0.32.0 with the pay-owner files | MEASURED |
| Access | NEW role T-12 `kiorly-test-pay-owner-port` (Clinic PR 685): runs only `kiorly-test-pay-owner-port-*` SSM documents, no secret access. Targeted saved plan 5 add 0 change 0 destroy, then 0 add 1 change 0 destroy (a full plan showed 4 destroys on T-11 documents applied from W549's then-unmerged branch, so it was NOT applied). Offline IAM evaluation 19 cases, 0 failures | MEASURED + FIXTURE_TESTED |

### 13.2 End-to-end results (MEASURED, client run in the Marketplace container, signed as caller `provider`)

| Step | Result |
|---|---|
| Wrong caller name (not on the allow-list) | 403 `CALLER_NOT_ALLOWED` (PASS: serve switch and allow-list work) |
| Wrong pair secret | 401 `BAD_SIGNATURE` (PASS) |
| Card key refused by the caller before any network call | 400 `PAY_OWNER_CARD_DATA_REFUSED` (PASS) |
| Pay link create, replay with the same key, same key with another body, other tenant same token, unknown payment read, card key and card number refused by the OWNER | **FAIL: 501 `PORT_OP_NOT_WIRED` for every operation.** The route, signature, nonce and allow-list answer, but no `pay-owner` handler is registered |
| Payment intents, cross-tenant refund 404, refund replay | NOT RUN: `PSP_MODE` is unset on TEST (the script creates intents only under `sandbox-fake`) |
| `requestPayout` | NOT RUN on purpose (the owner-side run is an owner-wide sweep) |
| Money tables before and after (`PaymentIntent` 10, `PayLink` 0, `LedgerTx` 30, `LedgerEntry` 60, `Refund` 1, `Payout` 6) | unchanged, no `w550` row (MEASURED). That the Provider connection wrote nothing is UNVERIFIED (both services still share one database; the guard separates them only after the switch) |

### 13.3 Root cause (CODE-READ) and what the owner lane must fix

`PayOwnerPortHandlers` registers its operations in `PortRegistry` with `@Optional()` injection. `PortRegistry` is provided and exported by `ServicePortsModule`, but `PayOwnerPortModule` (a separate global module) does not import it, so the registry is `undefined`, `onModuleInit` returns silently and nothing is registered. Fix (owner lane, backend-components patch, then the Marketplace pin): import `ServicePortsModule` in `PayOwnerPortModule` (or register the handlers from `ServicePortsModule`), plus a unit test that boots both modules and asserts `PortRegistry` holds the eight `pay-owner` operations. The fixture-owner tests passed because they build the registry by hand.

### 13.4 Other findings

1. The Provider TEST image still carries library 0.17.4 (no `pay-owner` client): provider-services must be redeployed at or after `2dca6854` before its own code path can be proven. The proof document therefore has a `from` parameter and ran the 0.32.0 client from the Marketplace container with the Provider's caller name.
2. `PSP_MODE` and `PAYMENT_PROVIDER` are unset on TEST: decide the TEST PSP mode (fake) before intent-level proofs.
3. The Provider needs `SEPARATION_PEER_SHARED_URL` (the Marketplace service address) as well as `PAY_OWNER_PORT_REMOTE=true`; the shared URL also re-routes every other SHARED port of the Provider (the open split decision of the Pay lane).

### 13.5 What remains before `PAY_OWNER_PORT_REMOTE` can be turned on at the switch

| # | Need | Owner |
|---|---|---|
| 1 | Register the handlers (13.3), release, pin, redeploy the Marketplace, re-run `view=e2e` until steps 1 to 4, 13b, 13c, 16 pass | DeepSeek / backend-components |
| 2 | Redeploy the Provider with library 0.32.0 and re-run with `from=provider` | provider-services deploy |
| 3 | TEST PSP fake mode, then the intent steps (5 to 12) incl. cross-tenant 404 | Pay lane |
| 4 | Provider env at the switch (names only): `PAY_OWNER_PORT_REMOTE=true`, `SEPARATION_PEER_SHARED_URL`, decision on the other SHARED ports; secret and caller name already exist | W549 switch runbook |
| 5 | Tenant-scoped `runPayouts({ clinicId })`, owner-only flows, per-caller tenant allow-list | DeepSeek |

## 14. Follow-up (W552, 26 Dec 2026): the `pay-owner` handlers are registered; the TEST Marketplace answers the port (MEASURED vs UNVERIFIED)

Labels as in section 13. TEST only, LIVE untouched, all money MOCK, `PAY_OWNER_PORT_REMOTE` NOT set anywhere, the Provider is unchanged, `requestPayout` never called.

### 14.1 Fix and delivery

| Item | Result | Label |
|---|---|---|
| Red test | `pay-owner-port.module-graph.unit.spec.ts` (backend-components) boots the real `ServicePortsModule` + `PayOwnerPortModule.register({})` (database-backed neighbours stubbed, state store in memory, no hand-built registry). On 0.32.0 it failed: `pay-owner.createIntent has a contract but no handler is wired yet` | FIXTURE_TESTED (red then green) |
| Root cause confirmed | `PayOwnerPortModule` did not import `ServicePortsModule`; `PayOwnerPortHandlers` took `PortRegistry` through `@Optional()` and registered nothing | CODE-READ + red test |
| Fix | backend-components PR 176, squash `fd781ba1`, exact-head `ci-required` green, platform 0.32.1: LOCAL branch imports `ServicePortsModule` only when `SEPARATION_PORT_PAY_OWNER_SERVE=true` (a non-serving service gets no port server); the handlers throw at start when the flag is on and no registry was injected (loud). LOCAL default and every REMOTE rule unchanged. PR 175 (DeepSeek, same import, unconditional, no test) merged first; 176 kept both sides | BUILT |
| Marketplace pin | PR 580, squash `aa3a4ac7`, exact-head green (one rerun of a growth p95 timing test, unrelated). Replaces the 0.32.0 pin `99fc77b3` of PR 579 | BUILT |
| Deploy | `Deploy to kx-test` run 51839347939 (`9a19db26`, pin `99fc77b3`, success) and run 51841795550 (`aa3a4ac7`, 0.32.1, success). `health/ready` 200 on the api, apex and book hosts after the second | DEPLOYED (TEST) + MEASURED |

### 14.2 End-to-end results (MEASURED, document `kiorly-test-pay-owner-port-e2e`, `view=e2e from=marketplace`, run on the 0.32.0 deploy and again on the 0.32.1 deploy: identical, SUMMARY pass=10 fail=0, library 0.32.1 on the second)

| Step | Result |
|---|---|
| 1 pay link create | PASS, status OPEN |
| 2 replay, same key and body | PASS, same answer |
| 3 same key, other body | PASS, 409 `IDEMPOTENCY_KEY_REUSED` |
| 4 other tenant, same token | PASS, 409 `PAY_LINK_CONFLICT` (the token is globally unique, so the owner answers a conflict, not a 404) |
| 13a/13b/13c card key (caller and owner) and card number (owner) | PASS, 400 `PAY_OWNER_CARD_DATA_REFUSED` |
| 14 caller not on the allow-list | PASS, 403 `CALLER_NOT_ALLOWED` |
| 15 wrong pair secret | PASS, 401 `BAD_SIGNATURE` |
| 16 unknown payment read | PASS, `null` (reads as missing) |
| 5 to 12 intents, cross-tenant refund 404, refund replay | SKIPPED by the script: `PSP_MODE` is unset on TEST. UNVERIFIED |
| `requestPayout` | NOT RUN on purpose |
| Money tables | `PaymentIntent` 10, `LedgerTx` 30, `LedgerEntry` 60, `Refund` 1, `Payout` 6 unchanged; `PayLink` +1 synthetic MOCK row per run (two rows now, tagged `w550`) |

The old 501 is gone on every operation the script reaches (create pay link, read). The other six operations are registered (red/green unit test, FIXTURE_TESTED) but not exercised on TEST until PSP fake mode exists.

### 14.3 What remains before `PAY_OWNER_PORT_REMOTE` can be turned on (switch step, not done here)

| # | Need | Owner |
|---|---|---|
| 1 | Redeploy the Provider at or after `2dca6854` so its image carries library 0.32.0 (it still reports 0.17.4 and no `pay-owner` client), then re-run with `from=provider` | provider-services deploy |
| 2 | TEST PSP fake mode (`sandbox-fake`), then steps 5 to 12 incl. cross-tenant refund 404 and refund replay | Pay lane |
| 3 | Provider env at the switch (names only): `PAY_OWNER_PORT_REMOTE=true`, `SEPARATION_PEER_SHARED_URL`, decision on the other SHARED ports | W549 switch runbook |
| 4 | Owner-only flows and a per-caller tenant allow-list | DeepSeek |

