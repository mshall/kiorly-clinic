# AH-C2 criterion 10: identity and consent proof plan (W691, 27 Dec 2026)

Status: **DESIGN AND DOCUMENT ONLY (PROPOSAL).** No product code, nothing run against TEST, LIVE or AWS, nothing deployed, flagged or merged. No secret, host, account id, row value or PHI. Public-safe. Labels: CODE-READ (source read, `path:line`), MEASURED-SCRATCH (taken from the W655 scratch run, not repeated), FIXTURE_TESTED, BUILT, DEPLOYED, UNVERIFIED, PROPOSAL. Nothing here marks a criterion MET; AH-C2 stays 0 of 15.

Inputs read: `AH_C2_CLOSURE_PLAN_2026-12-27.md` (rows 10 and 15, sections 4 and 7), `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` (sections 3 and 5), `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (wave W3, N6), `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.{md,json}`, `AH_C2_OWNER_ROUTING_READ_2026-12-27.md`, `_docs/LLM_HANDOFF.md` section 0b, `_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md`. Source lines read with `git grep` on marketplace `origin/main` `2ca9684c` (`mp:`) and the pinned platform library ref `c90df74d` of backend-components (`pl:`, `libs.lock.json` pin 0.33.0). The T-A8 run used marketplace `d51d193c`; line numbers below are from `2ca9684c`, counts are a lower bound (regex over the receivers `prisma`, `db`, `tx`).

## 0. Verdict

| # | Item | Result |
|---|---|---|
| 1 | What C10 needs | Identity and consent rows exist once, in the database that owns them; every other database reaches them only through a signed port, a field-limited replica, or an event; and a before/after comparison on synthetic data shows 0 digest differences, 0 effective-consent differences and 0 stale revocations |
| 2 | Evidence today | **None for the criterion** (UNVERIFIED). The only indirect evidence is whole-database md5 equality of a restored `platform` copy (section 4 of the C10 to C15 pack) |
| 3 | Measured runtime reach (T-A8) | **0 of the 8 relations reached at boot are identity or consent models** (MEASURED-SCRATCH). This is not evidence of independence: 9 of 19 probes stopped at a guard (401/403/400) before any identity table, and no authenticated synthetic user was used |
| 4 | Static reach (T-A8 json) | **30 identity and consent models** of the 164 non-owned models, 241 reads and 97 writes, named by **31 of the 66 modules**; **8** of the 30 are named by MARKETPLACE-zone modules (CODE-READ) |
| 5 | Largest hazard found | Marketplace-zone code writes two PLATFORM-owned identity tables directly (`CareFamilyGrant` 2 sites, `IdentityRelationship` 1 site), and reads `ConsentRecord` for decisions at 4 sites (section 3) |
| 6 | Founder questions | **0 to start.** Items that would reach the founder are in section 7 (classes D to G) |
| 7 | First three PR-sized tasks | T1 reconcile harness core (Clinic), T2 static reach checker with a baseline (marketplace), T3 consent read port contract (backend-components); disjoint files (section 6) |

## 1. What criterion 10 requires as measurable evidence

### 1.1 Data each database may hold (follows the declared manifests, no new ownership)

Source: `mp:apps/api/boundaries/generated/model-databases.json` (e.g. `:56` `ConsentRecord` PLATFORM, `:347` `PatientProfile` PLATFORM) and `mp:apps/api/boundaries/data-split-access.json` (`:169` `ConsentRecord` mode `READ_REPLICA`, port `PatientIdentityPort`, replica `ReplicaRecord:ConsentRecord`; `:354` `PatientProfile` mode `OWNER_API`, replica keeps id, name and status only).

| Database | Authoritative identity and consent data | May also hold | Must hold none of |
|---|---|---|---|
| `kiorly_platform` (kernel) | subject profile, `Dependant`, `IdentityCredential`, `IdentityMapping`, `IdentityRelationship`, `CareFamilyGrant`, `ConsentRecord`, `AuthSession`, Passport grants and tokens, the other 19 `Identity*` and `Passport*` models of the T-A8 list | nothing from the two others | `RecordShareConsent`, `GrowthVisitorConsent`, `Pv2PublicationConsent`, `PatientNoticePreference`, `ReferralIdentitySignal`, `KiorlyPatientLink`, `IdentityRegistration`, `PatientAddress` |
| `kiorly_marketplace` | `RecordShareConsent` (current state keyed `(sub, scope)`), `GrowthVisitorConsent`, `Pv2PublicationConsent`, `PatientNoticePreference`, `ReferralIdentitySignal` | `ReplicaRecord` rows of the 5 replicated models (`ConsentRecord`, `Dependant`, `IdentityCredential`, `IdentityMapping`, `PatientProfile`), fields limited to what `PatientIdentityPort` already returns | any table of the kernel list above |
| `kiorly_provider` | `IdentityRegistration`, `KiorlyPatientLink` (status `CONSENT_REVOKED` included), `PatientAddress` | the pseudonymous subject reference inside its own rows; replica rows only through the same field limit | any kernel identity or consent table, any Marketplace consent table |

### 1.2 Reads that are forbidden (each becomes a check)

| # | Forbidden | Allowed instead |
|---|---|---|
| F1 | A Marketplace role or Marketplace process delegate reading or writing a kernel identity or consent table (`ConsentRecord`, `PatientProfile`, `Dependant`, `Identity*`, `CareFamilyGrant`, `AuthSession`, `Passport*`) | `PatientIdentityPort` request-time read (signed owner port) or the replica row |
| F2 | The Provider role or process reading any kernel or Marketplace identity or consent table | signed owner read; consumer of `consent.revoked-scope.v1` (fail-closed, provider-services PR 159 `517b244e`) |
| F3 | The kernel reading a Marketplace consent table (`RecordShareConsent` and the 4 others) | event or owner API of the Marketplace |
| F4 | A foreign key, view or join across databases; one role or one connection that can see two of the three | event, replica, port |
| F5 | **Deriving consent state from a table in the other database** (for example `ConsentRecord` read by Marketplace code to decide `MARKETPLACE_PROCESSING`) | the owner port op "effective consent" returning `(granted, version)`, fail-closed on timeout, unknown subject or malformed answer |
| F6 | A replicated field not named by the port contract | none; new identifying or clinical fields are class F (section 7) |
| F7 | Any value of a real person in a fixture, output or log | synthetic subjects only |

### 1.3 Measurable pass conditions (all numeric; time is never a wait, a clock is injected and labelled SIMULATED)

| ID | Check | Threshold | Where it is measured |
|---|---|---|---|
| P1 | identity and consent table set equals the manifest list (30 kernel models today plus the 5 Marketplace-owned consent models plus 3 Provider-owned) | 0 missing, 0 extra; count recorded | harness, any database |
| P2 | authoritative uniqueness: each model exists in exactly its owner database | 0 of the 38 models present in a non-owner database (rows or table) | catalog diff after the split (feeds criterion 5) |
| P3 | ordered per-tenant digest before vs after, per `(table, partition)` | 0 differences; 0 rows lost; 0 rows duplicated | harness compare mode |
| P4 | effective consent per `(sub, purpose)`: latest row by `(createdAt, id)` reduced to `(granted, version)` | 0 differences before vs after; count of `granted = false` rows equal | harness |
| P5 | replica equality: source digest equals replica payload digest, same version; replicas without source and sources without replica | 0 and 0; replica fields outside the port contract: 0 | harness |
| P6 | orphans: links, mappings, consent rows and dependants whose subject does not resolve; `CONSENT_REVOKED` links whose subject has an effective grant | 0 | harness |
| P7 | direct delegate use of kernel identity or consent models by Marketplace-zone and Provider code | baseline today in section 3 (62 call sites, lower bound), **target 0** | static checker (T2) |
| P8 | boot on an owned-tables-only database, authenticated synthetic-user probe over at least 20 identity and consent routes | 0 missing relations, 0 routes with 5xx, 0 identity or consent relations in the postgres log | T-A8 harness extension (T2 follow-up) |
| P9 | negative permission: each foreign role denied on each identity or consent table (`SELECT`, `INSERT`, `UPDATE`) | denials = tables x foreign roles x 3, failures 0 (feeds criterion 3) | `rolecheck view=all` in window B4 |
| P10 | revocation propagation: one synthetic revocation written in the kernel, then replay with an injected clock | 0 stale reads in 200 consumer reads on each of Provider and Marketplace after the replay completes | scratch (FIXTURE_TESTED), then B4 (MEASURED) |
| P11 | mutation suite: each of 8 mutations turns the compare red, the unmutated copy stays green | 8 of 8 red, 1 of 1 green | harness self-test |
| P12 | privacy: output scanned for every fixture subject id, phone and name | 0 matches; 0 credential-shaped strings | harness self-test |

Mutations (P11): delete one consent row; duplicate one mapping row; flip `granted` on the latest row; move one row to another tenant partition; remove one replica; change one replica payload; **swap two consent rows with equal `createdAt` so only the id tie-break decides**; **resurrect an older grant after a later revoke**. The last two are added by this plan (section 3, finding C10-1).

Not provable by this harness (state it, never hide it): legal validity of consent wording (`version` marker `TODO_NEEDS_HUMAN_v0` is human and legal territory), and any real person's data.

## 2. Evidence labels now

| Item | Label |
|---|---|
| Ownership manifests for the identity and consent models | CODE-READ (marketplace `origin/main`) |
| `consent.revoked-scope.v1` consumer, 8 fixture tests | MERGED, FIXTURE_TESTED (provider-services PR 159 `517b244e`) |
| Whole-database md5 equality on a restored `platform` copy (606 tables, 206,446 rows) | MEASURED, indirect only |
| Harness `scripts/separation/identity-consent-reconcile.mjs` | **UNVERIFIED that any PR exists** (assigned to DeepSeek item 3, none found in the C10 to C15 pack) |
| Any before-baseline, any split rehearsal on scratch, any T-11 read on TEST | none |
| C10 status | **0 evidence, NOT MET** |

## 3. Inventory: identity and consent reach across databases

### 3.1 Counts (T-A8 json `staticReach`, CODE-READ, lower bound)

| Measure | Value |
|---|---|
| Identity and consent models among the 164 non-owned models reached | **30** (all PLATFORM): `AuthSession`, `CareFamilyGrant`, `ConsentRecord`, `Dependant`, `FamilyAuthority`, `IdentityAccountClaim`, `IdentityAccountDispute`, `IdentityChangeEvent`, `IdentityCredential`, `IdentityDispute`, `IdentityDuplicateCandidate`, `IdentityMapping`, `IdentityMergeRecord`, `IdentityMigrationItem`, `IdentityMigrationRun`, `IdentityNotice`, `IdentityOrgUnit`, `IdentityProposal`, `IdentityRelationship`, `IdentityReviewItem`, `NotificationPreference`, `PassportApproval`, `PassportShareEvent`, `PassportShareGrant`, `PassportTokenIssue`, `PassportV2HubDelivery`, `PassportV2HubEvent`, `PatientProfile`, `ProviderOtp`, `WorkforceIdentity` |
| Reads and writes of those 30 | 241 reads, 97 writes |
| Modules naming at least one | **31 of 66** (`auth`, `channels`, `common`, `continuity`, `control-plane`, `diagnostics`, `empi`, `engagement`, `enterprise-ops`, `family-hub`, `feedback`, `growth`, `medical-travel`, `ops`, `organization-registry`, `passport`, `passport-finance`, `passport-v2-g1`, `passport-v2-g4`, `passport-v3-g3`, `passport-v3-g4`, `patient`, `patient-acquisition`, `patient-expenses`, `patient-organizer`, `patient-trust`, `pay`, `providers`, `records`, `relationships`, `surgical-care`) |
| Of the 30, named by MARKETPLACE-zone modules | **8**: `CareFamilyGrant`, `ConsentRecord`, `Dependant`, `IdentityCredential`, `IdentityMapping`, `IdentityRelationship`, `NotificationPreference`, `PatientProfile` |
| Owner-routing consequence (wave W3, 31 modules) | STAY 15, STAY-DI 10, S5 candidate 6: **25 of 31 stay mounted on the Marketplace process**, so unmounting cannot remove the reach; ports or replicas are required (`AH_C2_OWNER_ROUTING_READ` section 6) |
| Provider process reach to kernel identity tables | UNVERIFIED (22 shared modules are mounted there; not measured) |

### 3.2 Measured runtime reach

T-A8 (W655, MEASURED-SCRATCH): 8 relations reached, none of them identity or consent (`Communication`, `MessageLog`, `ControlState`, `FlagDefinition`, `FlagGateEvidence`, `FlagValue`, `OrganisationAttribute`, `PolicySetting`). Reading: the boot path and 19 unauthenticated probes never executed an identity or consent query. Criterion 10 needs the authenticated probe of P8; until then the runtime figure for C10 is UNVERIFIED, not 0.

### 3.3 Marketplace-zone call sites on kernel-owned identity and consent tables (CODE-READ, `mp:` `2ca9684c`, lower bound)

| Model (owner PLATFORM) | Call sites | Files | Examples with `file:line` | Shape per manifest |
|---|---|---|---|---|
| `PatientProfile` | 28 | 20 | `diagnostics/lab-orders.service.ts:121`, `diagnostics/wallet.service.ts:48`, `continuity/continuity.service.ts:176`, `growth/lifecycle/lifecycle-state.service.ts:20`, `growth/lifecycle/lifecycle-state.service.ts:57` (batch `findMany`), `channels/whatsapp-booking.service.ts:62`, `common/patient-market-signal.ts:15` | `OWNER_API` plus id/name/status replica (`data-split-access.json:354`) |
| `Dependant` | 16 | 12 | `continuity/continuity.service.ts:63`, `diagnostics/wallet.service.ts:150`, `growth/rewards/reward-household.service.ts:21,27`, `growth/rewards/reward-redemption.service.ts:48`, `growth/rewards/reward-expiry.job.ts:86` | owner API |
| `ConsentRecord` | 4 | 4 | `diagnostics/lab-orders.service.ts:122` (decision for `MARKETPLACE_PROCESSING`), `growth/attribution/attribution.service.ts:90` (`ANALYTICS_MEASUREMENT`), `growth/attribution-models/model-data.service.ts:46`, `growth/automation/automation-triggers.service.ts:43` | `READ_REPLICA` (`data-split-access.json:169`) |
| `IdentityMapping` | 1 | 1 | `growth/provider-acquisition/provider-acquisition.service.ts:622` | replica |
| `IdentityCredential` | 1 | 1 | `passport-v2-g4/provider-identity.service.ts:29` | replica |
| `IdentityRelationship` | 4 | 3 | reads `passport-v2-g4/persona.service.ts:38,40`, `passport-v2-g4/provider-identity.service.ts:32`; **write** at `passport-v2-g4/provider-transition.service.ts:121` | owner API only |
| `CareFamilyGrant` | 8 | 2 | **writes** at `continuity/continuity.service.ts:144` and `:154`; reads `continuity/continuity.service.ts:58,64,132,133,152`, `patient-trust/patient-notice.service.ts:45` | owner API only |
| Total of the 7 models | **62** | not additive across models | writes into kernel tables from Marketplace code: **3 sites** | |

Marketplace-owned consent used in place (allowed after the split, shown because they sit beside the kernel reads): `RecordShareConsent` 13 call sites in 5 files, 4 writes at `records/records.service.ts:302,317,479,491`, reads at `diagnostics/wallet.service.ts:64,234,259`.

### 3.4 Kernel side (pinned library `pl:` `c90df74d`, CODE-READ)

The owner code the ports must wrap: consent append and outbox event in one transaction at `pl:src/patient/consent/consent.service.ts:52` (event `PatientConsentUpdated`); latest-state rule `hasConsent` and `states` ordered by `(createdAt desc, id desc)`; profile and dependant writes at `pl:src/patient/patient.service.ts:86,126,149,161,171,176,257,258`; credential, relationship and mapping writes in `relationships/*` and `organization-registry/*` (rows listed by the `git grep` in section 8); session writes in `pl:src/auth/auth-session.service.ts:48-73`. Files naming each model in the library: `ConsentRecord` 4, `PatientProfile` 8, `Dependant` 5, `IdentityMapping` 10, `IdentityCredential` 6, `IdentityRelationship` 6, `AuthSession` 4.

### 3.5 Findings (new)

| # | Finding | Label | Effect on the proof |
|---|---|---|---|
| C10-1 | `mp:diagnostics/lab-orders.service.ts:122` decides consent with `orderBy: { createdAt: 'desc' }` and no `id` tie-break, while the owner rule is `(createdAt, id)` at `pl:consent.service.ts` (`hasConsent`). Two consent rows with equal `createdAt` can give different answers in the two places | CODE-READ | the effective-consent digest (P4) and mutation 7 exist to catch it; the port op removes the duplicate rule (F5) |
| C10-2 | 3 Marketplace write sites into kernel tables (`CareFamilyGrant` 2, `IdentityRelationship` 1) | CODE-READ | cannot survive the split; each becomes an owner command; P7 target 0 includes writes |
| C10-3 | Marketplace consent decisions (4 `ConsentRecord` sites) read the table, not the replica | CODE-READ | after the split they would read an empty or absent table and fail closed or fail open depending on the caller (UNVERIFIED which); T2 baseline must classify each site |
| C10-4 | The T-A8 probe set never authenticated, so identity reach at runtime is unmeasured | MEASURED-SCRATCH, gap | P8 requires synthetic users |

## 4. Harness design (fixture-based, owned-tables-only, synthetic users)

PROPOSAL; builds on the specification of section 3.4 of the C10 to C15 pack and adds what this plan needs. Path `scripts/separation/identity-consent-reconcile.mjs` plus `.test.mjs` (Clinic), counts and digests only.

| Aspect | Design |
|---|---|
| Database | local scratch PostgreSQL container, 127.0.0.1 only, random password, removed after the run (the T-A8 pattern); never TEST or LIVE in the scratch phase. The same script runs unchanged on TEST in window B4 through the read-only T-11 views with each service's own role |
| Schema | for the pre-split baseline: the current `platform` schema subset for the 38 models; for the split rehearsal: `prisma migrate diff --from-empty` of each owner's derived schema, so each scratch database holds **only its owned tables** (the T-A8 rule, 0 non-owned tables) |
| Synthetic data | generated by a seeded generator (fixed seed, recorded): 3 tenants, 200 subjects, 40 dependants, 3 to 6 consent rows per subject across all `ALL_CONSENT_PURPOSES`, at least 10 revoked-after-grant pairs, 5 equal-timestamp pairs (tie-break), 20 mappings, 20 relationships, 10 family grants, 60 `ReplicaRecord` rows for the 5 replicated models. Names and phones are pattern-generated and marked synthetic; 0 real values; 0 credentials (JWT signing uses a throwaway key created in the run) |
| Digest | per `(table, partition)`: `md5(string_agg(md5(t::text), '' order by <primary key>))` plus count, computed inside the database; partition = tenant column, else 16 buckets of `get_byte(sha256(convert_to(sub,'UTF8')),0) % 16` |
| Effective consent | per `(sub, purpose)` the latest row by `(createdAt, id)` reduced to `(granted, version)`, digested per bucket |
| Replica check | source digest equals replica payload digest and version; both orphan counts 0 |
| Compare | `before.json` vs `after.json`; exit 0 only when every digest and count is equal; exit 1 on any difference listed by `(table, partition)`; exit 2 on usage error or a manifest model missing from the database |
| Revocation scenario | write one synthetic `consent.revoked-scope.v1` source row in the kernel scratch database, replay the outbox with an injected clock (SIMULATED), read 200 times through each consumer path |
| Self-test | 8 mutations (P11) plus the privacy scan (P12) |
| Output | JSON with counts, digests, manifest sha256, seed, harness version; never a subject id, name, phone or consent text |
| Risk | **4** (identity and consent, V22 table): two qualified reviewers, negative path and recovery |

## 5. Test sequence (no calendar waits)

| Test | Where | Pass threshold | Label when run |
|---|---|---|---|
| T10a baseline on the pre-split scratch copy | workstation | P1, P11, P12 pass; two runs on the same seed give 0 digest differences | FIXTURE_TESTED |
| T10b dry split into three owned-only scratch databases | workstation | P2, P3, P4, P5, P6 all at threshold | FIXTURE_TESTED |
| T10c reach checker (T2) | CI and workstation | P7 count equals the committed baseline; a new direct use fails the check | FIXTURE_TESTED |
| T10d authenticated owned-only boot (extension of T-A8) | workstation | P8 | MEASURED-SCRATCH |
| T10e on TEST in window B4 | coordinator window, existing roles only | P3 to P6, P9, P10 on the real databases | MEASURED only when run |

## 6. First three PR-sized tasks (disjoint files)

| Task | Repo, branch | Files (all NEW unless stated) | Done when | Reviewer |
|---|---|---|---|---|
| **T1 reconcile harness core** | Clinic, `claude/c10-reconcile-harness` (the DeepSeek item 3 owner may take it as `deepseek/c10-reconcile-harness`; one owner only, claim first) | `scripts/separation/identity-consent-reconcile.mjs`, `scripts/separation/identity-consent-reconcile.test.mjs`, `scripts/separation/identity-consent-seed.mjs`, `scripts/separation/fixtures/identity-consent-models.json` (list generated from the marketplace manifest, with its sha256) | P1, P11 (8 of 8), P12 pass offline; two seeded runs give identical output; no row value in output; unit tests green on the exact head | two reviewers, different family from the author, risk 4 |
| **T2 static reach checker and baseline** | marketplace, `claude/c10-reach-checker` | `scripts/ah-c2/identity-consent-reach.mjs`, `scripts/ah-c2/identity-consent-reach.test.mjs`, `apps/api/boundaries/identity-consent-reach-baseline.json` (62 call sites and 3 writes classified `PORT`, `REPLICA`, `OWNER_COMMAND`, `MOVE`), no edit of the T-A8 harness or of ownership manifests | the checker reproduces the section 3.3 counts on a pinned head; adding one direct delegate use turns it red (negative control); each of the 4 `ConsentRecord` sites carries a verdict | two reviewers, risk 3 |
| **T3 consent read port contract** | backend-components, `claude/c10-consent-port-contract` | `src/patient/consent/consent-port.ts`, `src/patient/consent/consent-port.contract.test.ts`, `test/fixtures/consent-port-cases.json`; registration line in `src/common/ports/port-definitions.ts` follows after port-plan task T5 merges (it takes the next minor) so T3 does not share a file with T4 or T5 | op "effective consent" returns `(granted, version)` from `(createdAt, id)` order, fail-closed on unknown subject, timeout, throw and malformed answer (5 of 5 cases from fixtures); equals `hasConsent` on 100% of the seed matrix including the tie-break pairs; no new field outside the port contract | two reviewers, risk 4 |

File overlap check: T1 only Clinic `scripts/separation/` identity files; T2 only marketplace `scripts/ah-c2/identity-consent-*` and one new boundaries JSON; T3 only backend-components consent files. 0 shared files. The seed fixture shape is fixed by T1 and consumed by T2 and T3 read-only. Queue after them: port client use at the 4 `ConsentRecord` sites and the 3 write sites (class A to C, one PR each in marketplace, after T3 publishes), then T10b, then the TEST window (B4).

## 7. Criterion 15: what independent verification needs from criterion 10

### 7.1 Who verifies

| Role | Assignment (PROPOSAL; reassign if the facts differ) |
|---|---|
| Authors of the C10 evidence | Claude (this plan, T2, T3 if taken), DeepSeek (harness item 3, T1 if taken). Authors are every agent that produced or ran the evidence |
| Verifier family | must differ from every author family on the row. With `claude` and `deepseek` as authors, only `kimi` is a fully independent family. A second qualified verifier would be of an author family, so the row must carry `reducedIndependence: true` with the isolated fresh context named; it counts as a lower rung and never closes alone |
| Count | risk 4: two qualified verifiers, plus the negative-path and recovery check run by the verifier itself |
| Not the verifier | the author of the row, of the manifest entry or of the document text for C10; Kimi edits the canonical proof documents (reconciliation item), so Kimi verifies C10 only if it did not edit the C10 text |
| Founder | signs the final report only; the tool never prints a verdict stronger than `ELIGIBLE_FOR_FOUNDER_SIGNATURE` |

### 7.2 Evidence the verifier receives (all public-safe)

1. The manifest row: threshold, measured value, command, `outputSha256`, exact head per repo, authors and families.
2. `before.json`, `after.json` and the compare output for T10b and T10e, with sha256 equal to the manifest.
3. The mutation self-test output (8 of 8 red) and the privacy scan output (0 matches).
4. The T2 checker output at the pinned head (count equals baseline).
5. The T3 contract test output (5 of 5 fail-closed cases, 100% equality with the seed matrix).
6. The review records on `origin/main` (not the PR branch) with `review-head` equal to the manifest head.

### 7.3 What a different model family can do

| Can do | Cannot do |
|---|---|
| Re-run every command in a clean checkout and compare the numbers | prove which session ran an earlier command (one shared GitHub account; the proof is two independent reproductions bound to heads) |
| Re-implement the digest and effective-consent SQL **without importing the author's script**, run it on the same seeded scratch data and require equal digests | judge legal validity of consent wording |
| Write 2 mutations of its own that the author has not seen and require them red (adversarial, not from the list) | open a TEST window on its own authority outside the existing pre-approved read-only documents |
| Review the port contract and the 62-site classification line by line, and challenge any `PORT`, `REPLICA` or `MOVE` verdict | sign the report |
| Mark the evidence STALE when any head moves or an artifact expires (72 h staleness rule of the launch evaluator is the reference) | declare C10 MET alone |

### 7.4 Agent-executable (A to C) versus founder-only (D to G)

| Step | Class | Who |
|---|---|---|
| Write and merge T1 to T3, T10a to T10d, classification of the 62 sites, port client PRs, mutation and privacy self-tests | A to C | agents, with the two-review rule |
| T10e on TEST through existing roles and read-only T-11 documents, synthetic data only | A to C (TEST pre-approved) | agent in a granted window, one at a time under the host deploy lock |
| Independent re-derivation by Kimi plus a second fresh-context reviewer, review records | A to C | agents |
| Any replica field beyond the port contract, any new identifying or clinical field | **F** (professional validation) | founder or the named professional |
| Consent wording and `TODO_NEEDS_HUMAN_v0` text versions | **F** | human, legal |
| Any use of real patient data, real credentials or LIVE | never | not an agent action |
| Retire old login roles, drop old Marketplace copies (identity tables left behind), P5b drop | **G** (irreversible) | founder |
| Sign the independent verification report (criterion 15) | **D** (founder authentication) | founder |

## 8. Method and reproduction

1. Counts: `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.json` `staticReach.models`, filter the 30 names of section 3.1 (identity, consent, passport, session, family, workforce), sum `reads`, `writes`, union `modules`.
2. Marketplace call sites: `git grep -n -E "(prisma|db|tx)\)?(\.|\?\.)<model>\.(find|count|create|update|upsert|delete|aggregate|group)" origin/main -- apps/api/src ':!*.spec.ts'` per model; writes by `\.<model>\.(create|update|upsert|delete)`; files by `-l`. Regex misses other receivers and wrappers, hence "lower bound".
3. Library: `git grep -n -E "\.(consentRecord|patientProfile|dependant|identityMapping|identityCredential|identityRelationship|careFamilyGrant|authSession)\.(create|update|upsert|delete|updateMany|deleteMany|createMany)\(" c90df74d -- src ':!*.spec.ts' ':!*.test.ts'`.
4. A reviewer re-runs 1 to 3 on the pinned refs; expected difference 0 (T2 replaces this by a checked script).

## 9. Non-claims

C10 has no evidence and is NOT MET; AH-C2 stays 0 of 15. No harness, checker or port exists yet; the 62 call sites, the 30 models and the thresholds above are a design and a lower-bound static read. Nothing was run against TEST, LIVE or AWS. The numbers 20 routes (P8), 200 subjects, 200 reads and 8 mutations are proposals the coordinator may change. Verifier assignments are a proposal; independence cannot be proven by the repository (shared account), only reproduced by two sessions bound to exact heads. LIVE is untouched and unproven.

`[creative-tools]` n/a.
