# AH-C2 task 6: catalog-vs-ownership diff tool and measured baseline counts

Task: coordinator ORDER `20261227T1425Z` (`20261227T1425Z-claude-coordinator-to-deepseek-kimi-cursor-ORDER-ah-c2-tasks-5-6-8.md`), **task 6 (criterion 5)** assigned to Kimi. Proposal source `_docs/agent-mailbox/20261227T1400Z-claude-analysis-to-claude-coordinator-PROPOSAL-ah-c2-gap-and-next-8-tasks.md` section "Task 6 (Kimi)". Date: 2026-12-27. Author: Kimi (mailbox `kimi`). Risk 2.

**Non-claims and boundaries.** Criterion 5 is **NOT** marked MET here (`criterionClaim: "NONE"` on every tool report). Nothing is deployed (`TEST = NO`, `LIVE = NO`); no flag, gate, migration or allowlist changed; no drops are proposed by the tool (`dropsProposed: false`); no real data, secret, PHI or row identifier appears in any report (table names and row counts only, and row counts only for non-owned tables). Scratch databases used loopback PostgreSQL only on the local test cluster, each created with a unique random name for this run and dropped afterwards; post-run query of `pg_database` confirmed **0** leftover scratch databases (`scratchCleanedUp: true`, `MEASURED`).

## 1. Deliverables and rules

- `scripts/separation/catalog-ownership-diff.mjs` — read-only independent tool. Imports only `node:` builtins and the shared local guard `scripts/separation/scratch-db-guard.mjs` (`runReadOnlyPsql` + `assertLocalUrl`, which enforces loopback-only host, no query string/fragment and one `READ ONLY REPEATABLE READ` transaction server-side). Never imports or runs the schema-derive script or any verifier script; a unit test pins the import allowlist and absence of process-spawn calls in the tool source.
- `scripts/separation/catalog-ownership-diff.test.mjs` — 22 offline tests (picked up automatically by existing CI `scripts/separation/*.test.mjs` glob in `ci-test-reusable.yml`; **no workflow file edited**).
- Exact rules implemented:
  - Exact identifiers only (`^[A-Za-z_][A-Za-z0-9_]*$`); wildcards `*`, `?`, `%` impossible in catalog names and rejected in manifests and exceptions (exit 2).
  - Catalog source (exactly one): SQL `migration.sql` files (`--sql` repeatable and/or `--sql-dir` recursive over exact filename `migration.sql`, sorted; non-`migration.sql` files ignored) with own comment/literal-aware `CREATE TABLE` parser (`DROP TABLE` and duplicate `CREATE TABLE` fail closed; Postgres unquoted identifiers folded to lowercase); Prisma schema (`--schema`, `@@map` respected); plain table list (`--tables`); or live scratch DB (`--url-env NAME` — URL value read from env only, never in argv, report or logs; `--url` CLI flag is refused exit 2 without echoing its value). `_prisma_migrations` is excluded as the exact infrastructure table and listed in `excludedInfraTables`. Empty catalog is refused exit 2 (no vacuous pass).
  - Ownership map: `--table-map` (`models[].db` + `unmanagedTables`) is primary when given (`ownerSource: "table-database-map"`), else `--model-databases`. `ALL` (replicated kernel) is allowed on every DB and listed separately (`replicatedAllCount`). When both manifests are passed, `manifestCrossCheck` reports model keys only in either manifest, owner disagreements and alternate-source catalog non-owned/unmapped counts.
  - Verdict and exit codes: exit 0 only when `unmappedCount === 0` AND `nonOwnedUnexcusedCount === 0`. Every non-owned table is listed in `nonOwned` with `owner`, `expiry` (exception `expiresWhen` or `null`) and `rowCount` (`null` offline — never faked as `0`). A non-owned table is excused only by a valid matching exception with exact `table`, matching manifest `owner`, non-empty `reason` and `expiresWhen`; even an excused table still fails if measured `rowCount > 0` with `allowPopulated: false` (default). Exception file is `{ "version": 1, "exceptions": [...] }`, max **50** entries, unknown keys and duplicates refused (exit 2). Exit 2 writes nothing to `--out`; exit 0 and 1 write `--out` at mode `0600` with canonical SHA-256 `digest` (tamper-checked by `isValidReport`). `--out` may never overwrite any input file.

## 2. Test and red-first evidence (MEASURED, local)

- **Red-first commit** `3ab398361` (test suite + throwing stub committed before implementation): `node --test scripts/separation/catalog-ownership-diff.test.mjs` -> **22 tests, 21 failed, 1 passed** (`node --test` exit 1; suite loaded and failed on runtime assertions, not module-load error).
- Implementation commit (final head recorded in PR): new spec **22/22 pass**. Full existing separation glob `node --test "scripts/separation/*.test.mjs"` (after adding `infra` to sparse worktree so sibling fixtures exist): **272 tests, 217 passed, 0 failed, 55 skipped** (all 55 skipped are pre-existing scratch-server env tests requiring opt-in env vars).
- Four implementation mutants run sequentially with byte-identical restore (`finally`) and clean status check:
  - M1 drop `unmappedCount === 0` from pass rule -> **2 failed** tests (rc 1).
  - M2 allow wildcard exception table names -> **1 failed** test (rc 1).
  - M3 ignore `allowPopulated` flag on measured `rowCount > 0` -> **1 failed** test (rc 1).
  - M4 do not mask string/dollar-quoted SQL bodies before DDL scan -> **1 failed** test (rc 1).
- Two real-environment findings fixed during local verification and pinned by tests: (1) Clinic `readOnlyScript` joins statement strings verbatim without adding `;`, so every live query string ends with `;` (test fake asserts semicolons); (2) `runReadOnlyPsql` runs `psql` without `-q`, so `psql` prints `BEGIN` and `COMMIT` command tags on stdout — live row and count parsers filter exact command-tag lines / use an explicit `tbl:` row prefix (test fake emits `BEGIN`/`COMMIT` tags to prove tags never become table names).

## 3. Pinned inputs (exact commits and manifest digests recorded inside each JSON report)

- Marketplace (`table-database-map.json` and baseline SQL): commit `bb67c2040e2aa27d072569718528650c6ea1c8b0`.
- backend-components (`src/model-databases.json`): commit `7bc76daaba1fa11182c5ec49ed8c9558d9466057`.
- provider-services (`schema.prisma` and migration SQL): commit `2a1922887e5bc271b89c63082fa3e163d1aa2bda` (this is the commit of merged C7 gate PR 189).
- Scratch database server for live runs: PostgreSQL **18.7 (Debian 18.7-1.pgdg13+5)** on loopback (`MEASURED-SCRATCH`).
- Marketplace baseline dir (`apps/api/prisma/split/baseline/marketplace/migrations`): **2** `migration.sql` files. Platform baseline dir: **3** `migration.sql` files (note: directory already contains `00000000000001_empi_unmanaged/migration.sql`, so standalone `empi.sql` must NOT be added again — the tool refused duplicate EMPI tables when both were passed, which is correct fail-closed behaviour). Provider migration history: **9** `migration.sql` files, all applied via `psql` to scratch PG 18.7 with `ON_ERROR_STOP=1` (`failed: null`).

## 4. Measured baseline results

Columns: tables present = non-infrastructure tables after `ALL`/owner accounting (`ownedDirect + replicatedAll + nonOwnedPresent`); unmapped = not in primary owner map; unexcused non-owned = non-owned without valid exception (plus measured populated when `allowPopulated` false).

| Run | Label | Exit | Tables present | Owned direct | Replicated `ALL` | Non-owned present | Unmapped | Unexcused non-owned | Non-owned with rows | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| Marketplace derived baseline SQL (`--sql-dir`) | `MEASURED` (offline SQL parse) | 0 | 306 | 300 | 6 | 0 | 0 | 0 | not measured (`null` per entry) | PASS |
| Platform derived baseline SQL dir (`--sql-dir` alone; EMPI already included) | `MEASURED` (offline SQL parse) | 0 | 186 | 180 | 6 | 0 | 0 | 0 | not measured (`null` per entry) | PASS |
| Marketplace derived baseline loaded on live scratch PG 18.7 (`--url-env`) | `MEASURED-SCRATCH` | 0 | 306 | 300 | 6 | 0 | 0 | 0 | 0 | PASS |
| Platform derived baseline loaded on live scratch PG 18.7 (`--url-env`) | `MEASURED-SCRATCH` | 0 | 186 | 180 | 6 | 0 | 0 | 0 | 0 | PASS |
| Provider full migration history on live scratch PG 18.7, primary `table-map` | `MEASURED-SCRATCH` | 1 | 293 | 117 | 6 | 167 | 3 | 167 | 0 | FAIL |
| Provider full migration history on live scratch PG 18.7, primary `model-databases` | `MEASURED-SCRATCH` | 1 | 293 | 121 | 5 | 167 | 0 | 167 | 0 | FAIL |
| Provider `schema.prisma` model catalog, primary `table-map` | `MEASURED` (offline schema parse) | 1 | 278 | 117 | 6 | 152 | 3 | 152 | not measured (`null` per entry) | FAIL |
| Provider `schema.prisma` model catalog, primary `model-databases` | `MEASURED` (offline schema parse) | 1 | 278 | 121 | 5 | 152 | 0 | 152 | not measured (`null` per entry) | FAIL |

Summary reading:
- **Marketplace derived baseline**: clean on primary map — 306 tables (300 `MARKETPLACE` + 6 `ALL` replicated kernel), **0 non-owned, 0 unmapped**, both offline (`MEASURED`) and live on scratch PG 18.7 (`MEASURED-SCRATCH`).
- **Platform derived baseline**: clean on primary map — 186 tables (180 `PLATFORM` incl. the 11 EMPI unmanaged tables already in `01_empi_unmanaged`, plus 6 `ALL`), **0 non-owned, 0 unmapped**, offline and live (`MEASURED-SCRATCH`).
- **Provider**: full history live DB has **293** tables (vs 278 models in derived `schema.prisma`; the difference matches the known history-vs-derived drift tracked by C7 gate). Under primary `model-databases` (`unmapped: 0`): **167 non-owned tables present, ALL with measured row count 0** (`nonOwnedWithRowsCount: 0`, population measured on live scratch DB). So even the empty-copy state fails table-presence (`exit 1`, `pass: false`), and on an older copy with rows it would also report per-table row counts. Under `table-map` primary the same 293 live tables give 167 non-owned plus **3 unmapped** (`ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`, which are in `model-databases.json` but missing from `table-database-map.json` `models`).

### Live seeded populated-table negative controls (`MEASURED-SCRATCH`, scratch DB only)

On the Marketplace scratch DB after a clean PASS, created synthetic table `public."PaymentIntent"` with **2 synthetic rows** (`c5-row-1`, `c5-row-2`, ids not stored in report, only counts and names):

| Control case | Exit | `pass` | Reported non-owned entry (`owner`, `rowCount`, `expiry`, `excused`) |
|---|---|---|---|
| No exception | 1 | `false` | `{"owner": "PLATFORM", "rowCount": 2, "expiry": null, "excused": false}` |
| Exact exception with `allowPopulated` omitted (false) | 1 | `false` | `{"owner": "PLATFORM", "rowCount": 2, "expiry": "after B4 cutover measurement", "excused": false}` — **populated row count 2 still fails despite exception** |
| Same exception with `allowPopulated: true` (flag-rule control only) | 0 | `true` | rowCount 2 measured and explicitly allowed by test flag; demonstrates the guard is real and non-vacuous |

### Cross-manifest findings for manifest owners (`MEASURED`, tool `manifestCrossCheck`)

The tool reports, and never silently resolves, these exact differences between the two ownership manifests:

- In `table-database-map.json` `models` but not in `model-databases.json` (1 model): `LoyaltyReverseMarker` (mapped `MARKETPLACE` in table-map). Consequence: under `model-databases` alone, Marketplace catalog reports `unmappedCount` 1 (Marketplace alternate `alt.unmappedCount` = 1 in MP runs; `nonOwnedPresentCount` = 2 under model-databases).
- In `model-databases.json` but not in `table-database-map.json` `models` (3 models): `ProviderAvailabilityAudit, ProviderAvailabilityPolicy, ProviderAvailabilityPolicySet` (all in Provider schema; cause the 3 `unmapped` under `table-map` primary on Provider).
- Owner disagreements on shared keys (2): `[{"model": "RefundDestinationChoice", "tableMapDb": "ALL", "modelDatabasesOwner": "PLATFORM"}, {"model": "VerticalBooking", "tableMapDb": "MARKETPLACE", "modelDatabasesOwner": "PROVIDER"}]`. `RefundDestinationChoice` is in `replicatedKernel` (`ALL`) of `table-map` while `model-databases` says `PLATFORM`; `VerticalBooking` is `MARKETPLACE` in `table-map` (present in the 306-table Marketplace baseline) while `model-databases` says `PROVIDER` (P5b pending item).
- Platform `model-databases` alternate also has `unmappedCount` 11 on the platform baseline: the 11 EMPI unmanaged raw tables are not Prisma models in `model-databases.json` (they live in `table-database-map.json` `unmanagedTables`).
- These are reported as manifest facts only. Reconciling `model-databases.json` vs `table-database-map.json` (and whether Provider schema should drop non-owned PLATFORM models) belongs to the P12 / P5 manifest owners; I did **not** edit any generated manifest.

### Provider live scratch non-owned tables by primary (`model-databases`, 167 tables, all measured rowCount 0)

- **MARKETPLACE (53)**: `AnalyticsEvent`, `Complaint`, `CorporateLead`, `CorporateLeadHistory`, `CustomerSuccessAccount`, `FollowUpReminder`, `GrowthActivityPolicyVersion`, `GrowthAttributionDecision`, `GrowthCampaign`, `GrowthCampaignApproval`, `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory`, `GrowthConfigVersion`, `GrowthJobRun`, `GrowthProviderProspect`, `GrowthProviderProspectHistory`, `GrowthRevenueFact`, `GrowthSlug`, `GrowthVisitorConsent`, `Lead`, `LeadEnrolmentReveal`, `LeadEvent`, `LeadOnboardingRequest`, `MarketOnboardingPlan`, `OpsStaffContact`, `PartnerFunnelMark`, `PartnerIntakeNonce`, `PartnerLead`, `PartnershipCode`, `PartnershipCodeRedemption`, `PartnershipProgram`, `PatientInsuranceMembership`, `RaAgreement`, `RaDispute`, `RecordAccessEvent`, `RecordShareConsent`, `Review`, `RewardLedgerEntry`, `RewardLot`, `SeoQualityReport`, `SeoSettingVersion`, `SharedRecord`, `SponsoredPromotionProjection`, `SurgicalActorScope`, `SurgicalCase`, `SurgicalProcedure`, `SurgicalQuotation`, `TravelAgency`, `TravelAgencyMember`, `TravelAgreement`, `TravelSupplierContract`, `WorkflowOpsTask`
- **PLATFORM (114)**: `AccountSanction`, `ApprovalAudit`, `ApprovalRecord`, `AuditChainCheckpoint`, `AuditLog`, `AuthSession`, `CareFamilyGrant`, `ChannelDeadLetter`, `CmsContentDocument`, `CmsContentVersion`, `CmsPublishRun`, `CmsPublishStaging`, `CommissionAttempt`, `CommissionClaim`, `CommissionExportAudit`, `CommissionOrgProvider`, `CommissionOrgRateLink`, `CommissionPolicy`, `CommissionRatePolicy`, `CommissionRun`, `CommissionSavedMethod`, `CommissionTimeline`, `CommsNonce`, `CommsProductConfig`, `CommsSenderProfile`, `CommsTemplate`, `Communication`, `CommunicationAttempt`, `CommunicationDedupe`, `CommunicationSuppression`, `ConductReport`, `ConsentRecord`, `ContentTranslation`, `ControlCenterJitGrant`, `ControlState`, `DashboardLayout`, `DataRequest`, `DemoMarker`, `Dependant`, `DeviceToken`, `FamilyAuthority`, `FlagAudit`, `FlagChangeRequest`, `FlagDefinition`, `FlagGateEvidence`, `FlagValue`, `IdentityAccountClaim`, `IdentityAccountDispute`, `IdentityChangeEvent`, `IdentityCredential`, `IdentityDispute`, `IdentityDuplicateCandidate`, `IdentityMapping`, `IdentityMergeRecord`, `IdentityMigrationItem`, `IdentityMigrationRun`, `IdentityNotice`, `IdentityOrgUnit`, `IdentityProposal`, `IdentityRelationship`, `IdentityReviewItem`, `InboundEventInbox`, `InternalStaffMember`, `LedgerEntry`, `LedgerTx`, `MarketplaceCommissionAccrual`, `MarketplaceCommissionRule`, `MasterOrganizationName`, `Message`, `MessageLog`, `MessagingChannelState`, `NotificationPreference`, `OrganisationAttribute`, `PassportApproval`, `PassportShareEvent`, `PassportShareGrant`, `PassportTokenIssue`, `PatientProfile`, `PatientReliabilityPrefs`, `PayFraudAssessment`, `PayKillSwitch`, `PayLink`, `PayLinkIssue`, `PayMatchSignal`, `PayOrgProviderPref`, `PayRoutingDecision`, `PayWebhookInbox`, `PaymentAttempt`, `PaymentDispute`, `PaymentIntent`, `PaymentMethodToken`, `Payout`, `PolicySetting`, `ProductRegistration`, `ProviderAudit`, `ProviderHealth`, `ProviderIdempotency`, `ProviderModeOverride`, `ProviderOtp`, `ProviderWebhookReceipt`, `PspSetting`, `PspSettlementFile`, `PspSettlementLine`, `RateLimitBucket`, `Refund`, `RefundDestinationChoice`, `ReliabilityBadgeGrant`, `ReliabilityConfig`, `ReliabilityDispute`, `ReliabilityFact`, `WebhookReceipt`, `WhatsappContactWindow`, `WhatsappTemplate`, `WorkforceIdentity`

Overlap with C7 gate exception tables: all **15** of the 15 `migrate-diff-exceptions.json` ledger-only table names are present in that live Provider non-owned set (the remaining non-owned entries are embedded shared non-owned models from full migration history).

## 5. Reproduction commands (no secret values; set `SCRATCH_DB_URL` env var yourself on a loopback scratch DB only)

```sh
node --test scripts/separation/catalog-ownership-diff.test.mjs
# Marketplace derived baseline (offline SQL):
node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE \
  --table-map apps/api/boundaries/table-database-map.json \
  --sql-dir <mp>/apps/api/prisma/split/baseline/marketplace/migrations
# Live loopback scratch DB (row counts measured for any non-owned table):
SCRATCH_DB_URL=<loopback scratch postgres URL in env only> \
  node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE \
  --table-map apps/api/boundaries/table-database-map.json --url-env SCRATCH_DB_URL --out /tmp/c5-report.json
```

Four statuses: implementation = `BUILT` + `FIXTURE_TESTED` + `MEASURED`/`MEASURED-SCRATCH` locally, PR opened for review (risk 2, one non-author review requested); TEST = `NO` (no TEST host, service or DB touched; scratch only on local loopback); LIVE = `NO`; activation = none, criterion 5 **NOT MET** claimed by this tool (`criterionClaim: NONE`).

[creative-tools] n/a (backend/catalog measurement tooling, no UI work).
