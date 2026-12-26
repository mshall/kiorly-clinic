# AH-C2 T-A8: the 14 new relations of the per-role profile, mapped to owner, call sites, wave, task row and risk (W832, 27 Dec 2026)

Status: **DESIGN ONLY (PROPOSAL); rows adopted by the coordinator on 27 Dec 2026 as P12-27 to P12-32 (drafted as P12-25 to P12-30; ids shifted by 2 because W839 took P12-25 and P12-26) and added to `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (W840).** Static work: no code changed, nothing run, deployed, flagged or merged. No secret, no PHI, no real data. Public-safe.
Labels: CODE-READ / STATIC (source read at the revisions below), MEASURED-SCRATCH (taken from W823's re-measure, not repeated), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET; T-A8 stays NOT MET (threshold 0 relations).

Inputs and revisions read:

| Input | Revision |
|---|---|
| W823 re-measure `AH_C2_T_A8_REMEASURE_2026-12-27.md` and its raw `perrole.json` (scratch file, still present; sha256 `48ef9f58...2495d510`, equal to the doc) | Marketplace `fc3c6bd533a12fd21369405de693b132e112a98c` |
| Marketplace `apps/api/boundaries/phase-b-waves.json`, `table-database-map.json`, `scripts/ah-c2/probe-set.json`, `apps/api/prisma/schema.prisma` | `origin/main` (same SHA, read in a private worktree, removed afterwards) |
| `@kiorly/platform` source (where the call sites are, see section 2) | backend-components commit `e1b680de458255f5a4dbc4cf539656fb6f097a8b`, the pin in `libs.lock.json` |
| Tasks file `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` | Clinic `origin/main`; last row used was P12-24 when drafted; W839 took P12-25 and P12-26 first, so the six rows were adopted as **P12-27 to P12-32** (drafted as P12-25 to P12-30) |

## 1. Summary

| Metric | Value | Label |
|---|---|---|
| New relations under `--tokens per-role` | 14 (35 minus the 21 legacy; 0 dropped) | MEASURED-SCRATCH |
| Owner database of all 14 | `PLATFORM` (`table-database-map.json`: 13 as `SHARED` Prisma models, `EmpiVerifierSource` as an unmanaged raw-SQL table) | CODE-READ |
| Already classified in the wave manifest | 13 of 14 (all class A, shapes S1/S3/S5/S6). **`EmpiVerifierSource` is not in the manifest**: it has no Prisma model (raw SQL in `empi.sql`), so the 164-model static reach and the wave check never listed it, nor the 10 other EMPI unmanaged tables | CODE-READ |
| Covered by an existing P12 row | 6 fully or by addendum (P12-01/02, P12-16, P12-18 to 20); 8 need a new row (P12-27 to P12-32) | PROPOSAL |
| Call sites in Marketplace-own source (`apps/api/src`) | **0 of 14** use the delegates directly (grep of `.<delegate>.<op>`). All sites are in `@kiorly/platform` modules that the Marketplace composition root imports (`app.module.ts`) | CODE-READ |
| Clinical, identifying or money flags | identifying: `Communication` (encrypted contact and recipient reference), `EmpiVerifierSource` (EMPI), `InboundEventInbox` (encrypted payload); clinical-adjacent: `QualificationEvidence`, `DeviceModel`, `IntegrationProfile`; money: `PspSetting`, `MarketplaceCommissionRule`; audit: `AuditChainCheckpoint` | CODE-READ |
| T-A8 count | 21 (legacy) to 35 (per-role), see section 5; criterion NOT MET | MEASURED-SCRATCH |

## 2. Table: the 14 relations

Owner database is `PLATFORM` for all 14. "Manifest" = `phase-b-waves.json` entry (wave, shape, class, all PROPOSAL). "Credited probe" = W823 run 1 trace (attribution is a time window, not proof). Call sites are the platform-package files at the pin above (no Marketplace-own call site exists). Shapes are the port plan's S1 (owner port), S3 (replica), S5 (module not mounted, route to the owner), S6 (audit hook).

| # | Relation | Manifest | Credited probe | Call sites (platform pin, module: files, op kind) | Fits | P12 row | Risk class and flag |
|---|---|---|---|---|---|---|---|
| 1 | `AuditChainCheckpoint` | W5, S6, A | `admin-audit-integrity-verify` | `ops/audit-integrity.service.ts:17,18,33` (read, write `create`); `comms/comms-audit.ts:18,19,34` (read, write `create`); `ops/internal-dashboards.service.ts:415` (read) | W5 / S6 for the write, S5 for the verify route | **new P12-30** (extends P12-18 to 20, which name `AuditLog` only) | A (mechanism); **audit-integrity, risk 4**, independent reviewer. The checkpoint is a hash-chain anchor: single writer at the owner, no best-effort write |
| 2 | `ChannelDeadLetter` | W1, S1, A | none (unattributed) | `channel-config/dead-letter.service.ts:27-62` (read, upsert, update, groupBy, 10 sites) | W1 / S1 | **P12-01/02 addendum** (inventory already lists it under `channel-config`) | A. Rows carry `messageId`, `lastError`, `provider` (no body); identifying content UNVERIFIED, treat as identifying until the 5-site read confirms |
| 3 | `CommsTemplate` | W1, S1, A | `admin-comms-templates` | `comms/comms-admin.service.ts:37-97` (read, create, update, 8 sites); `content-i18n/content-i18n.service.ts:74` (read, `STAY-DI` per the P12-01 inventory) | W1 / S1 plus S5 for the admin route | **P12-02** (admin comms routes served by the owner); the `content-i18n` read joins **P12-29** | A. Template text (`textEn`, `textAr`) is patient-facing wording: no text changed here (class F if it were) |
| 4 | `Communication` | W1, S1, A | `admin-comms-communications` | `comms/comms.service.ts` (~25 sites: send, retry, claim, expire, purge), `comms/comms-admin.service.ts:169,175` (list, groupBy), `ops/internal-dashboards.service.ts:324,457` (count) | W1 / S1 | **P12-02** (named: `/admin/comms/communications`); the 2 `ops` dashboard counts need **P12-31** | A (mechanism); **identifying**: `recipientRef`, `contactEnc`, `contactHashes`, `variablesEnc`. No new field crosses the port; any added identifying field is class F |
| 5 | `ContentTranslation` | W2, S3, A | `admin-content-translations` | `content-i18n/content-i18n.service.ts` (~25 sites: read, version create, review state updates, rollback) | W2 / S3 for readers, S5 for the admin workflow | **new P12-29** | A. Content wording is not changed; legal or clinical wording is class F. Reads at patient-request time argue for the replica (S3) |
| 6 | `DeviceModel` | W1, S1, comms | `admin-qualification` | `qualification/qualification.service.ts:15,36,53` (read, create, existence check) | **Manifest tag looks wrong**: the only code site is the `qualification` module (device qualification), which the probe set tags W3; W1 (comms) was inferred from `DeviceToken` naming. UNVERIFIED until P12-27 | **new P12-28** (manifest correction in P12-27) | A (mechanism); **clinical-adjacent** (device category, protocol, known limitations) |
| 7 | `EmpiVerifierSource` | **not in manifest** (unmanaged raw SQL table) | `admin-empi-sources` | `empi/empi.service.ts:117,135,181,192,202,206,219` and `empi/empi-resolution.service.ts:22` (all `$queryRaw` / `$executeRaw`) | W3 / S1 or S5 (identity kernel), shape not yet chosen | **new P12-27** (add to the manifest) and **P12-28** (the admin sources route) | A (mechanism); **identifying** (EMPI evidence source registry, maker-checker). Any new identity or consent field is class F |
| 8 | `InboundEventInbox` | W1, S1, A (probe set tags the route W6) | `webhooks-inbox` | `webhooks/webhook-inbox.store.ts:19-39` (read, upsert, update, delete), `webhooks/webhooks.service.ts:74` (read), `ops/control-center-customer-success.service.ts:408-1260` (7 groupBy/findFirst), `ops/executive-dashboard.service.ts:807` (count) | W6 / S5 (`webhooks` is `S5-CAND` in the P12-01 inventory) plus owner-side reads for `ops`; wave tag in the manifest to be reconciled | **new P12-31** (reconcile in P12-27) | A; **identifying**: `payloadEnc` (encrypted inbound events) |
| 9 | `IntegrationProfile` | W2, S3, A (unattributed) | none (unattributed) | `qualification/qualification.service.ts:16,46` (read, upsert) | The only code site is `qualification`: W3 cluster like `DeviceModel`, not a policy or reference read | **new P12-28** (wave tag fix in P12-27) | A; clinical-adjacent (known limitations of integrations) |
| 10 | `MarketplaceCommissionRule` | W4, S1, A | `admin-commissions-marketplace` | `commissions/marketplace-commission.service.ts` (~20 sites: list, propose, approve, activate, retire), `commissions/marketplace-commission-seed.ts:28,37` | W4 / S1 (`pay-owner`) | **P12-16** (the `commissions` module is one of its 8) plus **P12-21 to 24** counsel edge is adjacent but is `GrowthConfigVersion`, not this table | A (mechanism, MOCK money); **money**: `percentBps`, `capMinor`. Any rate, cap or window value is class F and stays INACTIVE; none set here |
| 11 | `MessagingChannelState` | W1, S1, A | `admin-messaging-channels-status` | `messaging/messaging.hub.ts:121,125,128,131` (delete, read, upsert, read) | W1 / S1 plus S5 for `/admin/messaging/channels` | **P12-02** (names `/admin/messaging/channels`) | A; key/value channel health only, no recipient data |
| 12 | `ProviderHealth` | W6, S5, A | `admin-provider-adapters` | `providers/providers.service.ts:76,104` (read, upsert from the adapter health check) | W6 / S5 (module `providers` not mounted on the Marketplace process) | **new P12-31** | A; infrastructure status only (family, adapterId, status, lastError) |
| 13 | `PspSetting` | W4, S1, A | `admin-payments-settings` | `pay/psp-config.service.ts:26,87,88,93` (read, upsert in a transaction) | W4 / S1 (`pay-owner`); the table is also in `payLedger.models` of the map | **P12-16** (the `pay` module is one of its 8) | A (mechanism, MOCK money); **money**: per-PSP settings JSON. No PSP setting value, key or default is changed; real mode stays out of scope |
| 14 | `QualificationEvidence` | W3, S1, A | `admin-qualification` | `qualification/qualification.service.ts:17,54,60,67,76` (read, create, approve, revoke) | W3 / S1 or S5 (`qualification` is an admin-only module) | **new P12-28** | A (mechanism); **clinical-adjacent**: evidence and approval records for device and integration qualification; evidence content and any approval wording are class F |

Reading notes:

- Three manifest tags look inconsistent with the code (rows 6, 8, 9). The manifest was classified statically from model names and owners; the call sites decide the wave. This is a proposal to correct the manifest in P12-27, not a change made here.
- The 13 manifest entries sit in W1 (6), W2 (2), W3 (1), W4 (2), W5 (1), W6 (1). Per wave the per-role union is therefore W0 6, W1 9, W2 8, W3 4 (plus `EmpiVerifierSource` unclassified = 5), W4 3, W5 2, W6 2 = 35.
- 2 of the 14 have no credited probe in the raw trace (`ChannelDeadLetter`, `IntegrationProfile`; W823's doc also names `DeviceModel`, but the raw `relationToProbes` credits it to `admin-qualification`, a small discrepancy in the doc, not in the measurement). Uncredited means reached by background work or by a probe in the same window; attribution is a window result, so do not rely on it for ownership.

## 3. The four probes that stay 403 on every rung

W823: the `ops_admin` ladder is `ops_admin`, `finance`, `support`, `marketplace_super_admin`, `super_admin` (5 rungs, MFA step-up claims). Four `ops_admin` probes end 403 on all 5 rungs in all 3 runs:

| Probe id | Route | Module | Wave tag in the probe set | Why 403 (CODE-READ, cause not run) | Reachable by an untried role? |
|---|---|---|---|---|---|
| `admin-passport-v2-hub-contracts` | `GET /api/v1/admin/passport-v2/hub/contracts` | `passport-v2-g1` | W3 | `@OpsOnly()` in the platform hub controller. A role of the ladder satisfies `OpsOnly`, so the refusal is probably an extra gate (passport flag, market or workspace scope). UNVERIFIED | Not by a different role alone; needs the missing gate (flag value, market assignment) in the probe environment |
| `admin-passport-scale-supply` | `GET /api/v1/admin/passport-scale/supply/report` | `passport-scale` | none | Controller doc: reads are "ops roles, inside the caller's authorized markets" (`passport-scale-admin.controller.ts`). The synthetic token has no market assignment for the report's markets on the first four rungs (only `super_admin` carries `assignments`) and the feature flags are off. UNVERIFIED which one | Possibly with a market assignment on a lower rung; not a new role |
| `admin-growth-activity-policies` | `GET /api/v1/admin/internal/control-center/activity-policies/defaults` | `growth-ops` | none | Marketplace `ActivityPolicyController`: `@Roles(ACTIVITY_POLICY_READ_ROLES)`, "OFF unless `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED=true`"; in the platform role table the route belongs to the Business-family allow list (`CC_ACTIVITY_READ`), and Business roles never mix with marketplace roles in one sign-in | **Yes: a Business or scoped Control Center department role** (not in the ladder), plus the flag |
| `admin-cms-dam-catalogue` | `GET /api/v1/admin/internal/control-center/cms/dam/catalogue` | `ops` | W2 | Route is in `CMS_READ` of `auth/internal-roles.ts`, a **scoped** (deny-by-default) list that replaces `@Roles` for department roles; the ladder holds only broad roles | **Yes: a scoped CMS or content department role** |

Do they matter?

- For the wave plan: little. The static manifest already classifies the models behind them (for example `CmsDamAsset`, `CmsDamAssetVersion` in W2, `PassportV2HubDelivery` and `PassportV2HubEvent` in W3, `ControlCenter*` in W6). They are in the 164, not in the measured 35. No new owner decision comes from them.
- For the T-A8 measurement: yes, as a floor limit. The measured 35 is still a floor; these 4 routes (and any other behind a scoped or Business role) are unmeasured, so the final criterion (0 relations over the full probe set) cannot be read as complete until a probe rung reaches them. Row P12-32 proposes the harness change.
- Two of the four (rows 3 and 4 above) are reachable only by a role we have not tried; two probably need a gate (flag or market), not a role. None is reachable by `ops_admin`, `finance`, `support`, `marketplace_super_admin` or `super_admin` as the harness sets them.

## 4. Proposed new task rows (P12-27 onward)

Same columns as the tasks file: relation, scope, shape, risk (1 to 4), size (S/M/L), review, depends, acceptance (evidence, thresholds). All PROPOSAL; none is created in the tasks file by this note (the coordinator adopts rows into it).

| Id | Relation | Scope | Shape | Risk | Size | Review | Depends | Acceptance and class |
|---|---|---|---|---|---|---|---|---|
| P12-27 | `EmpiVerifierSource` plus the 10 other unmanaged EMPI tables; manifest tags of `DeviceModel`, `IntegrationProfile`, `InboundEventInbox` | Marketplace: extend `phase-b-waves.json` and `phase-b-wave-check.mjs` with an `unmanaged` section read from `table-database-map.json` `unmanagedTables` (11 EMPI tables, wave W3), correct the three wave tags of rows 6, 8, 9, and make the check cover the measured per-role union (35 relations, digest `90941009a50c`) so every measured relation has a wave or the check fails as unclassified | metadata only | 1 | S | 1 | none | Class A. Check fails on a measured relation with no wave entry (test with `EmpiVerifierSource` removed); all 35 measured relations classified; `expected.total` updated with the new count in the same PR; no model's class or shape is weakened |
| P12-28 | `QualificationEvidence`, `DeviceModel`, `IntegrationProfile`, `EmpiVerifierSource` (admin sources route) | Decision then wiring: STATIC count of callers of `QualificationService` and `EmpiService` source functions outside their modules on the Marketplace process; 0 callers = S5 (modules not mounted, `/admin/qualification` and `/admin/empi/sources` answered by the owner); more = S1 read ops on the existing patient-identity or a qualification port. EMPI resolution functions used by patient flows (`empi-resolution.service.ts`) stay out of this row and go with W3 P12-09 to 14 | S5 or S1 | 3 | M | 2 plus identity checklist | P12-27, P12-09 (zone for PLATFORM reads) | Class A for the mechanism. Direct delegate and raw-SQL use of the 4 relations from the Marketplace process: 0; the 4 relations missing in 0 of 3 runs; the 2 admin probes 0 of 2 answer 5xx. No new identifying or clinical field crosses a port (that would be class F); evidence and approval content unchanged |
| P12-29 | `ContentTranslation` (and the `content-i18n` read of `CommsTemplate`) | Decision step: readers outside `content-i18n` (STATIC script). Readers present: S3, `ContentI18nService` publishes through `ReplicaService.publishChange` in the same transaction, a replica read adapter fills the reader path (as P12-05); admin workflow S5. No readers: S5 only. The `CommsTemplate` source read follows the comms owner port of P12-02 | S3 plus S5 | 2 | M | 2 | P12-05 (pattern), P12-02 (comms read) | Class A. Replica count equals owner count after backfill (difference 0); reader parity on a fixture matrix (0 differences); `ContentTranslation` missing in 0 of 3 runs; `/admin/content-translations` 0 of 3 5xx. Wording and review lifecycle unchanged (legal or clinical wording is class F) |
| P12-30 | `AuditChainCheckpoint` | Extend P12-18 to 20 to the checkpoint table: both writers (`comms/comms-audit.ts`, `ops/audit-integrity.service.ts`) and the dashboard read. Decision: the checkpoint stays a single owner write (S6 event applied by the owner) and `/admin/audit-integrity/verify` plus the dashboard read are S5; no Marketplace process writes a checkpoint after the switch | S6 plus S5 | 4 | M | 2 plus audit checklist | P12-19 (chain at the owner) | Class A with the independent-reviewer rule; any droppable audit write or changed retention is F or G. Chain check after replay: 0 breaks over N >= 1000 injected writes; `AuditChainCheckpoint` missing in 0 of 3 runs; checkpoint writes from the Marketplace connection: 0 |
| P12-31 | `ProviderHealth`, `InboundEventInbox`, and the `ops` dashboard reads of `Communication`, `InboundEventInbox`, `AuditChainCheckpoint` | W6 S5: `providers` and `webhooks` not mounted on the Marketplace process (their routes `/admin/provider-adapters`, `/webhooks/inbox` answered by the owner); the `ops` dashboards (`internal-dashboards`, `control-center-customer-success`, `executive-dashboard`, 10 read sites) either move to the owner or read through an owner dashboard op. STATIC count first | S5 | 3 | M | 2 | P12-02 (comms reads), P12-08 (edge rules) | Class A. Direct use of the 3 delegates from the Marketplace process: 0; `ProviderHealth` and `InboundEventInbox` missing in 0 of 3 runs; the 2 route probes 0 of 2 answer 5xx; the dashboards show the same counts as before on a fixture (0 differences). `payloadEnc` content never copied into a dashboard |
| P12-32 | harness: 4 always-403 probes | Marketplace `scripts/ah-c2/three-runs-authenticated.mjs`: add profiles for a scoped CMS role, a Business department role and a market assignment (and the flag env for the scratch run) so the 4 routes of section 3 are reached; keep the legacy and per-role profiles and their digests unchanged | none | 1 | S | 1 | none | Class A. 0 of 66 probes stay 403 where the route is documented reachable (or each remaining 403 is explained in the report); legacy digest `f694a0b27aa1` and per-role digest `90941009a50c` reproduce for the old profiles; new profile reported as a separate digest, no criterion claimed |

Addenda to existing rows (no new row):

| Row | Addendum |
|---|---|
| P12-01 / P12-02 | Name `ChannelDeadLetter`, `CommsTemplate`, `Communication`, `MessagingChannelState` in the acceptance: each missing in 0 of 3 runs under the **per-role** profile, and the 4 probes `admin-comms-templates`, `admin-comms-communications`, `admin-messaging-channels-status` and the dead-letter read answer 0 of 4 5xx |
| P12-16 | Name `MarketplaceCommissionRule` and `PspSetting` in the acceptance: missing in 0 of 3 runs under the per-role profile; `admin-commissions-marketplace` and `admin-payments-settings` 0 of 2 5xx; money stays MOCK; no rate, cap or PSP value changed (class F stays INACTIVE) |
| P12-18 to P12-20 | See P12-30 for the checkpoint table; the `AuditLog` rows do not cover it |

Order (ESTIMATE, in PRs): P12-27 and P12-32 are independent and can start now (risk 1). P12-28 and P12-29 follow P12-27 plus the W3 and W2 prerequisites. P12-30 waits for P12-19; P12-31 for P12-02 and P12-08.

## 5. What changes in the T-A8 count

| | Legacy profile | Per-role profile (H1) |
|---|---|---|
| Missing relations (union, 3 of 3 runs) | 21, digest `f694a0b27aa1` | 35, digest `90941009a50c` (21 legacy plus the 14 above) |
| By wave (measured, manifest tag) | W0 6, W1 3, W2 6, W3 3, W4 1, W5 1, W6 1 | W0 6, W1 9, W2 8, W3 4 (+1 unclassified `EmpiVerifierSource`), W4 3, W5 2, W6 2 |
| Threshold | 0 | 0 |
| Status | NOT MET | **NOT MET** (floor, not a total: 66 probes, 4 routes unreached) |

- The criterion text is unchanged: 0 missing relations. What changes is the **baseline to report against**: the legacy 21 was limited by the 403 wall; the per-role 35 is the better floor. Wave acceptance, the final gate and the progress table should quote the per-role profile and its digest, with the legacy digest kept as the regression reference.
- The true total is not 35: the 4 probes of section 3, the 22 unauthenticated and the patient-only probes bound what a probe set reaches. The static reach (164 models plus 11 unmanaged EMPI tables not yet listed) is the planning bound; the measured union is a floor.
- Row P12-27 makes the wave check fail on any measured relation without a wave, so a future re-measure cannot add a relation silently.
- No criterion is claimed MET by this note, and 0 of 15 MET stands.

## 6. Not claimed

- No relation was probed again, no owner database was started, nothing was run or deployed.
- Call sites are read at the platform pin `e1b680de`; the Marketplace's own pin may drift, so P12-28, P12-29 and P12-31 start with a STATIC count at the then-current pin.
- The causes in section 3 are CODE-READ for the role and flag tables; which gate actually returns the 403 for each of the four probes is UNVERIFIED until P12-32.
- The risk classes use the decision matrix as the tasks file does (mechanism A; any legal value, clinical or identifying field, rate, wording F). No value, class, flag or gate is changed.
