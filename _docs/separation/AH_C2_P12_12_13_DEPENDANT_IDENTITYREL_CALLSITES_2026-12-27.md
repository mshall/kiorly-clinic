# AH-C2 P12-12 and P12-13: `Dependant` and `IdentityRelationship` call-site analysis against the owner-port ops (W954, 27 Dec 2026)

Status: **STATIC / CODE-READ analysis (docs only).** No product code changed. Nothing built, run, deployed, flagged or merged; no database touched. No secret, no PHI, no real data. Public-safe: repo-relative paths and pinned git refs only.
Labels: **STATIC** (`git grep` at pinned refs), **CODE-READ** (the calling code was read for the fields and limits it consumes), **PROPOSAL** (op names, class suggestions, PR order; nothing adopted), **ESTIMATE** (never measured), **UNVERIFIED** (runtime, owner behaviour, anything not read). Nothing here marks an AH-C2 criterion MET.

Same method as W949's note for `PatientProfile` (`_docs/separation/AH_C2_P12_11_PATIENTPROFILE_CALLSITES_2026-12-27.md` and the W949 ANSWER `20261226T2015Z-claude-w949-...`; class F rows by W950). Reused, not repeated: the 45/4 `PatientProfile` figures, the P12-10 allow-list, the N1 to N7 op names.

Pinned refs (all counts and lines are at these refs):
- **mp** = Marketplace `origin/main` `56f072b7c15bc6efecb89363fecaef17d1576b6b`, root `apps/api/src`. Its `libs.lock.json` pins the platform library at `91a64cd557e13f24470faa629d58758c4dbbb625` (0.42.0).
- **bc** = platform library `mshall/kiorly-backend-components` at `91a64cd5` (the Marketplace pin), root `src`. The same 14 `Dependant` and 26 `IdentityRelationship` delegate calls also exist at the older W949 pin `e1b680de` and are unchanged (STATIC).
- **bc main** = `13c1ac2d470beb38b144681ae95749d062ae5a20` (0.47.0, P12-10 PR 198 MERGED, `src/service-ports/platform-zone-read-policy.ts`). Read for what the owner ports offer today. The Marketplace pin does not contain it yet (a pin bump is the first prerequisite, as in W949's PR 1).
- Inputs read: task rows P12-12 and P12-13 of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`; W949 ANSWER (sections 7 and 8 caveat 7 for the counts); W950 ANSWER (class F rows); Kimi's P12-13 design `AH_C2_P12_13_IDENTITY_RELATIONSHIP_CLUSTER_DESIGN_2026-12-27.md`; the P12-10 design; the C10 plan section 3.3; marketplace `apps/api/boundaries/data-split-access.json`.

## 1. Answer in numbers (STATIC, CODE-READ)

| Question | `Dependant` | `IdentityRelationship` |
|---|---:|---:|
| Delegate call sites (non-spec) | **30**: mp 16 (all reads, 12 files) + bc 14 (10 reads, 4 writes, 5 modules) | **30**: mp 4 (3 reads, 1 write) + bc 26 (21 reads, 5 writes) |
| Reads / writes | 26 reads, 4 writes (equals T-A8 `reads 26`, `writes 4`) | **24 reads, 6 writes**. T-A8 says 23 reads: the one-site difference is probably `p.identityRelationship` in `organization-overview.service.ts:32` (alias receiver) or the `findUniqueOrThrow`; cause UNVERIFIED |
| Modules | 11 (7 Marketplace-zone + `patient`, `passport`, `empi`, `family-hub` SHARED) | 3: `passport-v2-g4` (Marketplace), `relationships`, `organization-registry` (SHARED, T3 STAY-DI) |
| Raw-SQL access to the table | 0 in mp, 0 in bc (the only literal is `model-databases.json`) | 0 in mp, 0 in bc |
| Existing owner op that touches the model | **1**: `patient-identity.guardianCheck` `{sub, dependantId} -> {allowed}` (`bc:service-ports/shared-port-handlers.ts:63`). It has **0 Marketplace consumers today** (no `guardianCheck` text in mp src) | **0**. `OrganizationRegistryPort` exists only as a name in `data-split.json:601,602` and `data-split-access.json`; no code |
| Generic reader (`ZoneReads`, P12-10) | **not covered**: the P12-10 policy holds `PatientProfile` only; a model with no policy is refused `OP_NOT_ALLOWED`, fail closed | **not covered**: same |
| Marketplace-process reads covered **as written** by an existing op | **2 of 16** (mp D7, D11) | **0 of 4** (mp) |
| partial | **6 of 16** | 0 |
| not covered | **8 of 16** | **4 of 4** |
| bc sites (run inside the Marketplace process through mounted SHARED modules) | 14: all `delegate-direct`; 0 covered; 3 map to the guardian decision op, 4 are full-row (class F), 1 is an owner presentation read, 2 are command-internal reads, 4 are writes (section 3.4) | 26: all `delegate-direct`; 0 covered; 6 reads map to a generic reader and 20 (15 reads, 5 writes) to owner-run operations (section 4.2); Kimi's design is the PROPOSAL of record |
| Indirect readers through a service (not delegate syntax, not in the 30 counts) | mp **1**: `care-hub/care-hub.service.ts:57` `patients.assertGuardian`; bc **5**: `guardianMayShare(...)` at `empi-link:120`, `passport.service:36`, `passport-redeem:88`, controller `patient.controller.ts:64` `listDependants`, owner handler `shared-port-handlers:52` | mp 0 (mp only mounts the modules and reads `IdentityCredential` through `CredentialsService`, which does not read relationships on the paths mp calls); bc: callers of `IdentitySupport.authorize/controls/subjectsOf` are inside `relationships/` (0 elsewhere) |

**One-line finding for the coordinator.** `Dependant` is mostly a guardian-decision table: 8 of the 16 Marketplace reads (D1, D2, D7, D8, D9, D11, D12, D16) and 3 of the 10 owner-side reads ask only "is this the live guardian of this person", which one narrow owner op can answer with booleans; of the rest, 4 need counts, a liveness batch or an id list (D3, D4, D5, D13) and 4 need **names of minors (class F)**. `IdentityRelationship` has no owner op at all, but only 4 Marketplace sites and 9 reads that matter to a generic reader; the other 21 sites are the owner's own lifecycle code and already have a full design (Kimi), whose only weak point is that its generic reader would return all 25 columns where **14 are ever used** (section 4.3).

## 2. What the owner ports return today (CODE-READ at bc main `13c1ac2d`)

| Port op | Input | Output | Notes |
|---|---|---|---|
| `guardianCheck` | `{sub, dependantId}` (non-blank strings, else `{allowed:false}`) | `{allowed: boolean}` | calls `PatientService.assertGuardian`: row with `guardianSub = sub`, `deletedAt = null`, and `expiresAt` absent or in the future. `NOT_GUARDIAN` and `GUARDIAN_ACCESS_EXPIRED` both become `{allowed:false}`, so the **reason is lost**; any other error is rethrown. Uses the owner clock, not the caller's `now` |
| `resolveSubject`, `resolveSubjects` | `sub` / `subs` | `exists`, `sub`, `locale`, `profileComplete`, `market` | `PatientProfile` only |
| `consentCheck` | `{sub, purpose}` | `{allowed}` | consent only |
| `zoneRead` (`owner-read-platform`) | model, op, args | allow-listed subset | `PLATFORM_ZONE_READ_POLICY` has **only `PatientProfile`** |

Consequence: for `Dependant` the only reusable owner answer is a yes/no guardian decision; for `IdentityRelationship` nothing exists. Everything else in sections 3 and 4 is a PROPOSAL that needs a new op.

## 3. `Dependant`

### 3.1 Marketplace-zone sites (16 reads, all `Dependant` delegate reads; field use is what the code consumes)

Coverage: **YES** = an existing op answers it with the same decision; **PARTIAL** = the decision fits but a reason code, an expiry rule, a date, or a transaction does not; **NO** = no existing op. `G1` to `G5` are the proposed ops of section 3.3.

| Id | Site (`mp:`) | Call and limits | Fields actually used | Existing op | Proposed |
|---|---|---|---|---|---|
| D1 | `continuity/continuity.service.ts:63` | `findMany {id}` (no guardian filter; the filter runs in `resolveActing`) | `id`, `guardianSub`, `expiresAt`, `deletedAt` (`DependantRow`); result gives code `NOT_GUARDIAN` or `DEPENDANT_AGE_OF_MAJORITY` (written to the access history) and `indicator.expiresAt` (shown on the screen) | PARTIAL (`guardianCheck`: decision only; reason and `expiresAt` lost) | `G1` with reason code; `expiresAt` needs a decision (F1, section 5) |
| D2 | `diagnostics/wallet.service.ts:150` | `findFirst {id, guardianSub, deletedAt:null}` | `id`; `expiresAt` to choose between 404 `DEPENDANT_NOT_FOUND` and 403 `GUARDIAN_ACCESS_EXPIRED` | PARTIAL (two outcomes collapse to one) | `G1` (`linked`, `expired`) |
| D3 | `growth/lifecycle/journey-runner.service.ts:122` | `count {guardianSub, createdAt > at}` | the count, as `dependantAdded = count > 0` | NO | `G2` |
| D4 | `growth/lifecycle/lifecycle-state.service.ts:26` | `count {guardianSub}` | the count (`dependants`) | NO | `G2` |
| D5 | `growth/rewards/reward-expiry.job.ts:86` | `findUnique {id}` once per member, up to **1000** members | `deletedAt`, `expiresAt` only (liveness) | NO | `G3` batch (<=100 per call): 1000 single calls would be 1000 remote calls (ESTIMATE) |
| D6 | `growth/rewards/reward-household.service.ts:21` | `findMany {id in [...]}` select `id, nameEn, nameAr, relationship` | names of minors and the relationship type | NO | `G5` (**class F**) |
| D7 | `growth/rewards/reward-household.service.ts:27` | `findFirst {id, guardianSub: owner, deletedAt:null, expiresAt null or > now}` | existence only | **YES** (same filter as `assertGuardian`) | `guardianCheck` as it is |
| D8 | `growth/rewards/reward-redemption.service.ts:48` | `db.dependant.findFirst` same filter, `select id`; `db` may be a `$transaction` client | existence only; `now` is the caller's `c.now` | PARTIAL: `plan(c, tx, pre)` is called inside a Marketplace `$transaction` (`:118`, `:122`), the owner op cannot join it and uses its own clock | `G1`; do the guardian check before opening the transaction (see risk 3) |
| D9 | `passport-finance/passport-coverage.service.ts:57` | `findFirst {id, guardianSub, deletedAt:null}` select `id` | existence only; **no expiry rule today** | PARTIAL (`guardianCheck` also refuses an expired dependant: a behaviour change, stricter) | `G1` (`linked`, ignore `expired` to keep today's rule) |
| D10 | `passport-finance/passport-finance-issue.service.ts:39` | `findUnique {id}` select `nameEn` (no guardian filter) | the minor's name, copied into the payment plan (`forName`) | NO | `G5` (**class F**) |
| D11 | `patient-acquisition/patient-acquisition.service.ts:83` | `findFirst {id, guardianSub, deletedAt:null}` select `expiresAt`; the code refuses when absent or `expiresAt <= now` | the decision | **YES** (identical rule) | `guardianCheck` as it is |
| D12 | `patient-expenses/patient-expenses.service.ts:54` | `findFirst {id, guardianSub, deletedAt:null}` select `id` | existence; **no expiry rule today** | PARTIAL (same as D9) | `G1` |
| D13 | `patient-expenses/patient-expenses.service.ts:59` | `findMany {guardianSub, deletedAt:null}` select `id` | the list of linked ids (no names, no expiry) | NO | `G4` |
| D14 | `patient-expenses/patient-expenses.service.ts:287` | `findMany {guardianSub}` (includes soft-deleted) select `id, nameEn, nameAr` | names of minors for the CSV export | NO | `G5` (**class F**) |
| D15 | `patient-organizer/patient-organizer.service.ts:39` | `findMany {guardianSub, deletedAt:null}` select `id, nameEn, nameAr` | label `nameEn or nameAr or id` | NO | `G5` (**class F**) |
| D16 | `patient-organizer/patient-organizer.service.ts:45` | `findFirst {id, guardianSub, deletedAt:null}` select `id` | existence; **no expiry rule today** | PARTIAL (as D9) | `G1` |

Tally (checked to sum): YES 2 (D7, D11) + PARTIAL 6 (D1, D2, D8, D9, D12, D16) + NO 8 (D3, D4, D5, D6, D10, D13, D14, D15) = **16**. Indirect: `care-hub/care-hub.service.ts:57` `patients.assertGuardian(sub, dependantId)` (return value unused, the thrown `NOT_GUARDIAN` / `GUARDIAN_ACCESS_EXPIRED` code is propagated): PARTIAL, `G1`.

By module (mp 16): `continuity` 1, `diagnostics` 1, `growth` 6 (D3 to D8), `passport-finance` 2 (D9, D10), `patient-acquisition` 1, `patient-expenses` 3, `patient-organizer` 2.

### 3.2 Behaviour that must not change (CODE-READ)

- Today three different implementations decide the same thing: `assertGuardian` (`expiresAt <= now`), `guardianMayShare` (`canActFor` over a `Relationship` built from `relationship` and `createdAt`, `bc:passport/passport-core.ts:73`), and the Marketplace `resolveActing` or inline filters. P12-12's acceptance line ("a dependant of a guardian whose authority expired is refused exactly as before") needs one equality fixture across all of them. The boundary of `canActFor` at `expiresAt == now` is in `@kiorly/patient-identity`, not read: UNVERIFIED.
- `expiresAt` is `dateOfBirth + AGE_OF_MAJORITY` (`bc:patient/patient.service.ts` `addDependant`), so returning it discloses a minor's date of birth to anyone who knows the constant (flag F1).

### 3.3 Proposed narrow ops on `patient-identity` (PROPOSAL; not created)

All keyed by `sub` (the guardian) and fail closed (typed refusal, never an empty success), with non-empty `allowedCallers`, as P12-10 requires.

| Op | Input | Output | Sites | Raw identifying value crosses | Suggested class |
|---|---|---|---|---|---|
| `G1 guardianFacts` | `{sub, dependantId}` | `{linked, expired, code}` (booleans plus `OK`, `NOT_GUARDIAN`, `GUARDIAN_ACCESS_EXPIRED`); `guardianCheck` stays as `linked && !expired` | D1 (decision), D2, D8, D9, D12, D16, care-hub:57, and bc B1, B3, B5 | none | A or B (decision parity fixture; the clinical-safety rule of P12-12 applies) |
| `G2 guardianSummary` | `{sub, since?}` | `{count, countSince}` | D3, D4 | none (counts) | A or B |
| `G3 dependantsLive` | `{ids (<=100)}` | `[{id, live}]` (live = not deleted and not expired) | D5 | none (opaque ids) | A or B |
| `G4 guardianDependantIds` | `{sub}` | `[{id, expired}]` of live links | D13 (and the id half of D15) | none (opaque ids) | A or B |
| `G5 dependantLabels` | `{sub, ids (<=100), locale}` | `[{id, name}]` one resolved name; D6 also needs `relationship` | D6, D10, D14, D15 (+ bc B2) | **names of minors** (D6 also the relationship type) | **F candidate** |

Not a Marketplace read: the writes and owner presentation reads in section 3.4 become owner commands.

### 3.4 Platform-library sites in modules mounted in the Marketplace process (14: 10 reads, 4 writes)

These run inside the Marketplace process through SHARED STAY-DI modules (`patient`, `passport`, `empi`) and S5-CAND `family-hub`. Today none is covered; the question is what each becomes.

| Id | Site (`bc:`) | Fields used | Becomes |
|---|---|---|---|
| B1 | `empi/empi-link.service.ts:119` `findUnique {id}` | guardian decision via `guardianMayShare` (`id, guardianSub, relationship, expiresAt, deletedAt, createdAt`), code in the 403 | `G1` (reason code kept) |
| B2 | `family-hub/family-hub.service.ts:38` `findMany OR[guardianSub, id in held]`, no select | `id, guardianSub, nameEn, nameAr, dateOfBirth, evidence, expiresAt, deletedAt` of every dependant, fed to the authority engine | **class F** (names, DOB, evidence of minors); S5-CAND: if `family-hub` is unmounted by S5 the site leaves the process |
| B3 | `passport/passport.service.ts:35` `findUnique {id}` | `guardianMayShare` decision | `G1` |
| B4 | `passport/passport-redeem.service.ts:39` `findUnique {id}` | `nameEn, nameAr, dateOfBirth, gender` of the minor into the redeem payload | **class F**: joins W949's F1 (R37, same `source()` function) |
| B5 | `passport/passport-redeem.service.ts:87` `findUnique {id}` | `guardianMayShare` decision, refusal `SUBJECT_UNAVAILABLE` | `G1` |
| B6 | `patient/patient.service.ts:136` `findFirst {id, guardianSub, deletedAt:null}` | `nameEn`, `gender` of the minor into the booking identity | **class F**: joins W949's F2 (R43, same `bookingIdentity`) |
| B7 | `patient/patient.service.ts:164` `findMany {guardianSub, deletedAt:null}` orderBy `createdAt` | the **full row** plus `guardianAccessExpired`, returned by `GET /me/dependants` to the guardian | owner presentation read; **class F candidate** if it crosses the port (names, DOB, gender, relationship, evidence); avoided if the route is served by the owner |
| B8 | `patient/patient.service.ts:173` `findUnique {id}` | row returned after `updateDependant` | inside command DW2 |
| B9 | `patient/patient.service.ts:182` `assertGuardian` `findFirst` | the guardian decision itself | owner-internal: it is the implementation behind `guardianCheck`; must not call the generic reader (recursion) |
| B10 | `patient/patient.service.ts:228` `findMany {guardianSub}` in `buildExport` | all columns of every dependant (DSAR export) | **class F**: joins W949's F3 (R45) |
| DW1 | `patient/patient.service.ts:161` `create` | `guardianSub, nameEn, nameAr, dateOfBirth, gender, relationship, evidence, expiresAt` (computed) | command `addDependant`: keep `ensureProfile` first, the under-18 rule and the `expiresAt` computation at the owner |
| DW2 | `:171` `updateMany {id, guardianSub, deletedAt:null}` then `:173` read | `nameEn, nameAr, gender, relationship` patch | command `updateDependant` (404 when 0 rows) |
| DW3 | `:176` `updateMany` soft delete | `deletedAt` | command `removeDependant` |
| DW4 | `:258` `updateMany {guardianSub}` anonymisation | `nameEn = 'deleted'`, `nameAr = null`, `deletedAt` | **must ship with P12-11d's W4**: it is the second element of the same `$transaction([...])` as the profile anonymisation at `:257` (W949 section 6); splitting it breaks the all-or-nothing deletion |

Tally: reads B1 to B10 = 10, writes DW1 to DW4 = 4, total **14**. Mapped: `G1` 3 (B1, B3, B5), class F 4 (B2, B4, B6, B10), owner presentation 1 (B7), command-internal 2 (B8, B9), writes 4.

## 4. `IdentityRelationship`

Model facts (CODE-READ, `apps/api/prisma/schema.prisma`): 25 columns incl. `permissions String[]`, `restrictions Json`, `agreementRef`, `evidenceRef`, `reason`, `requestedBy`, `decidedBy`, `suspendedBy`. A `DELEGATED_ACCESS` row has `targetId` = another person's account `sub` and `restrictions.familyScope` in `PAY`, `SCHEDULE`, `CLINICAL`.

### 4.1 Marketplace-zone sites (4)

| Id | Site (`mp:`) | Call | Fields actually used | Existing op | Kimi design path | Narrow alternative (PROPOSAL) |
|---|---|---|---|---|---|---|
| M1 | `passport-v2-g4/persona.service.ts:38` | `findMany {sourceKind:'ACCOUNT', sourceId, status:'ACTIVE', validFrom <= at, validTo null or > at}`, no select | `type`, `targetId`, `branchId`, `restrictions.familyScope`, `validTo` | NO | generic reader, scope `ENTITY_SET [sub]` | select only those 5 columns; counterpart `sub` of a delegation (`targetId` of `DELEGATED_ACCESS`) is a person-to-person link: F2 |
| M2 | `persona.service.ts:40` | same for `sourceKind:'PRACTITIONER'` | same 5 columns | NO | generic reader, scope `[practitionerId]` | same |
| M3 | `provider-identity.service.ts:32` | `findMany {PRACTITIONER, sourceId, ACTIVE, targetId in [facilityId, orgId]}` | `type` only (`ROLE_BY_REL[r.type]`) | NO | generic reader | one column (`type`) |
| M4 | `provider-transition.service.ts:121` | `updateMany` inside `runOwnerAccessTx` with writes to provider-owned and Marketplace tables | writes `status:'REVOKED'`, `validTo`, `reason:'OFFBOARDED'` on 4 statuses and 5 types for one practitioner and their account; only `count` is used | NO | named op `offboardingRevokeRelationships`, extracted before the transaction, key `relationship-revoke:<transitionId>` | same; F3 (revocation ordering) |

Tally: 4 NOT covered (3 reads, 1 write). Kimi's design covers all 4.

### 4.2 Platform-library sites (26: 21 reads, 5 writes), all inside owner modules mounted in the Marketplace process

Kimi's partition reproduces (STATIC): over all 30 sites, **9 reads** go through a generic reader (`authorize` 3, `controls` 1, `overview` 1, `detail` 1 in bc, plus the 3 mp sites M1 to M3) and **15 reads plus 6 writes** are owner-run methods behind 15 named ops (the 6 writes include M4). So the 26 bc sites split 6 reads to the generic reader, 15 reads and 5 writes to owner-run operations. Mine, with the fields each site consumes:

| Group | Sites (`bc:`) | Fields actually used | Kimi path |
|---|---|---|---|
| authorization engine `identity-support.service.ts` | `:30` operates, `:34` own grants, `:40` delegations, `:93` controls operators | `GrantFact`: `id, type, sourceKind, sourceId, targetKind, targetId, branchId, allBranches, permissions, restrictions, status, validFrom, validTo` (13 columns; `decide()` reads nothing else) | generic reader, `ENTITY_SET` |
| registry views | `organization-overview.service.ts:32`, `organization-registry.service.ts:168` | select `id, type, sourceKind, sourceId, status` (overview); plus `validFrom, validTo, evidenceRef` (detail) | generic reader |
| dispute queue `identity-queues.service.ts:59` | select `id, type, status, targetKind, targetId`, `take 300` | named op `identityDisputeQueueRelationships` |
| `lifecycle.service.ts` reads `:35` sweep, `:45` mine, `:73`, `:76`, `:85` contexts, `:134` queue (full rows to operations), `:170` `end`, `:182` transfer, `:217` carry-over, `:233` unmapped memberships | sweep: `sourceKind, sourceId, id, validTo`; mine: `targetKind, targetId`; contexts: full `isLive` facts, `type`, `targetKind`, `targetId`, `sourceId`; queue: full row; unmapped: `sourceId, targetId` | named ops `identityLifecycle*`, `runIdentityExpirySweep`, `identityOpsQueue`, `identityUnmappedMemberships`, `transferOrganizationOwnership`, `closeOrganization`, `carryOverRelationships` |
| `lifecycle.service.ts` writes `:172` update (TERMINATED), `:186` updateMany (optimistic version), `:218` create | status, `version`, `reason`, `decidedBy`, `decidedAt`, a copy of all columns (carry-over) | same named ops; one owner transaction with `identityChangeEvent`, `auditLog`, outbox |
| `relationships.service.ts` reads `:106` `assertMayDelegate`, `:114` `visible`, `:134` `list` (take 200), `:154` `findUniqueOrThrow` | `type, targetKind, targetId, status, validFrom, validTo, sourceKind, sourceId`; `view(row)` returns the **full row** to the parties | named ops `getIdentityRelationship`, `listIdentityRelationships`, `request*`, `decide*`, `change*` |
| `relationships.service.ts` writes `:84` create, `:150` updateMany | full request body; status, `version`, `reason` | `requestIdentityRelationship`, `decideIdentityRelationship`, `changeIdentityRelationshipStatus` |

Sum check: authorization 4 + views 2 + queue 1 + lifecycle reads 10 + lifecycle writes 3 + relationships reads 4 + relationships writes 2 = **26**. Existing-op coverage of all 26: **0** (no owner op exists).

### 4.3 Narrowing finding on the generic reader (PROPOSAL)

Kimi's policy entry lists all 25 columns as `selectFields` and as the default select. The 9 generic-reader sites consume a **union of 14 columns**: the 13 `GrantFact` columns plus `evidenceRef` (registry `detail` only). **11 columns are never read through the generic reader**: `market`, `agreementRef`, `version`, `requestedBy`, `requestedSide`, `decidedBy`, `decidedAt`, `suspendedBy`, `reason`, `createdAt`, `updatedAt`. Those 11 are only used by the owner-run lifecycle methods, which run locally at the owner. Allowing 14 rather than 25 keeps `requestedBy`, `decidedBy` and `suspendedBy` (account subs of reviewers and requesters), `reason` and `agreementRef` off the wire at no functional cost. `evidenceRef` stays only if the registry `detail` view is served through the port (F4).

## 5. Class F candidates (PROPOSAL; flagged, nothing decided; routing per W950 and the founder decision classification)

Rule used (same as W949 and W950): any identifying or clinical field newly crossing a port, or a full row of legal, privacy or clinical-safety weight, is flagged. An interim safe default is stated for each so no engineering is blocked: the data stays at the owner and the current in-process behaviour is unchanged.

| Id | Where | What would cross | Why | Reviewer type | Interim default |
|---|---|---|---|---|---|
| F1 | D1 and every bc site returning `expiresAt` | `expiresAt` of a minor (= date of birth plus the age of majority) | discloses the DOB; the screen already shows `indicator.expiresAt` to the guardian | privacy | return `expired` and `code` only; keep `expiresAt` out of the op until decided |
| F2 | M1, M2 (delegations) | counterpart account `sub` of `DELEGATED_ACCESS` rows and `restrictions.familyScope` (`CLINICAL` grants access to another person's clinical data) | person-to-person link plus clinical scope | privacy and clinical-safety | keep the persona grants computed at the owner and return derived `{principalSub, scope[], validTo}` only when acting, not in lists |
| F3 | M4 | revocation of staff access on departure (security property: a departed practitioner must lose access) | fail-closed ordering across provider and platform tables (Kimi's revoke-first rule) | security and clinical-safety | revoke first; if the owner is unreachable the transition stays not effective |
| F4 | views returning full rows (`R-view` at `relationships.service:114,134`, queue `:134`, registry `detail:168`) | `evidenceRef`, `agreementRef`, `reason`, `requestedBy`, `decidedBy`, `suspendedBy` | legal evidence references and reviewer subs. Kimi classes P12-13 as A because the shapes are already returned to clients; the W950 rule concerns crossing the port, so this is flagged, not decided | legal | serve these routes at the owner, or return the 14-column set of 4.3 and strip the rest |
| F5 | G5 (D6, D10, D14, D15, B2) | names of minors; D6 adds the `relationship` type | privacy and legal (minors) | privacy and legal | no new port op for names; data stays at the owner |
| F6 | B2 | full dependant facts including `dateOfBirth` and `evidence` for the authority engine | clinical-safety (who may act for a child) | clinical-safety | S5: unmount `family-hub` rather than port it |
| F7 | B4, B6, B10 and B7 | the minor's name, DOB, gender (B4, B6), the whole row (B10, B7) | join W949's F1 to F3; the dependant is the second input of those same functions | legal, privacy | decided together with F1 to F3 (one decision per function, not per model) |

Not class F by this rule: G1 to G4, the guardian decision, counts, liveness and opaque ids (no new identifying value); all lifecycle writes (parity and transaction work, class B with the security checklist for authorization changes).

## 6. Risks and caveats (read before building)

1. **One decision, three implementations** (section 3.2). Without one fixture, `guardianCheck`, `guardianMayShare` and the inline filters can diverge, and the divergence would be a minor reaching an adult's records.
2. **Stricter by accident.** D9, D12 and D16 have no expiry rule today; `guardianCheck` has. Converting them to `guardianCheck` would silently deny an aged-out dependant that works today. `G1` returns `expired` separately so each site keeps its rule.
3. **Transaction and clock (D8).** The reward plan runs inside a Marketplace `$transaction` with a caller `now`; a remote call must never sit inside an open transaction and the owner uses its own clock. Move the guardian check before the transaction, or pass `now` as input and re-check on commit (design choice, UNVERIFIED).
4. **Null versus unavailable.** Today an owner outage cannot happen; after the split every site needs a line in the P12-14 fail-closed matrix: refuse (guardian decisions, authorization), degrade (D13, D15 labels), or skip (D5 sweeps).
5. **Fan-out limits.** D5 (up to 1000 members) and the 100-item caps need `G3` batches (ESTIMATE: 10 calls instead of 1000). The authorization decisions must refuse on truncation rather than decide on a partial grant list (Kimi's `ZONE_READ_CAP_EXCEEDED`).
6. **T2 checker scope.** The ratchet counts delegate syntax. It does not see the indirect `assertGuardian`, `guardianMayShare` and `listDependants` callers, so "direct delegate use: 0" can pass while a full-row read continues through a service. Add those names for P12-12 acceptance (as W949 proposed for `profileBySub`).
7. **Replica path unproven.** `data-split-access.json` records `Dependant` as `READ_REPLICA` with `ReplicaRecord:Dependant` limited to what `PatientIdentityPort` returns. The only `Dependant` answer that port has is `allowed`, and no `ReplicaRecord` code exists in mp src (STATIC). A replica of guardian facts would need its own field decision (F1) and is not assumed here.
8. **Not read:** the runtime behaviour of any op, `canActFor` boundaries, `hasField`, the provider-side readers of dependants (outside the two pinned trees), callers outside the pinned trees, and the effect of `runOwnerAccessTx` on platform tables (Kimi risk R4).

## 7. PR order (PROPOSAL; sizes are ESTIMATE in PRs, not days)

| # | PR | Repo | Content | Needs first | Sites |
|---:|---|---|---|---|---:|
| 1 | pin bump | Marketplace | `libs.lock.json` to a bc commit with P12-10 (0.47.0); fix the `locale` fixture W914 F3 as in W949 | P12-11 PR 1 pattern | 0 |
| 2 | P12-12a | bc | `G1 guardianFacts`, `G2`, `G3`, `G4` (booleans, counts, opaque ids; class A or B), with one equality fixture over `assertGuardian`, `guardianMayShare` and the inline filters (exists, unknown, deleted, expired, wrong guardian) | PR 1 | 0 |
| 3 | P12-12b | Marketplace | convert D1 (decision part), D2, D3, D4, D5, D8 (check before the transaction), D9, D12, D13, D16, care-hub:57; D7 and D11 use `guardianCheck`; fail-closed lines for the matrix | PR 2 merged and pinned | 13 + 1 |
| 4 | P12-12c | bc + Marketplace | F1, F5, F6, F7 decisions first, then `G5` or the owner-side route for D6, D10, D14, D15; bc B2, B4, B6, B7, B10 with W949's F1 to F3 | **class F rows decided** | 4 + 5 |
| 5 | P12-12d | bc | commands `addDependant`, `updateDependant`, `removeDependant`; DW4 inside P12-11d's W4 transaction | P12-11d design | 4 |
| 6 | P12-13a | bc | Kimi's PR (generic reader registry lines and 15 named ops); apply the 14-column select of 4.3 instead of 25; F2 to F4 decided or defaulted | P12-10 merged (done), PR 1 | 0 |
| 7 | P12-13b | Marketplace | wire M1 to M4; remove the delegate from `passport-v2-g4`; pin bump | PR 6 merged | 4 |
| 8 | P12-14 slice | Marketplace | fail-closed matrix for every converted site and the T2 scope extension (risk 6) | PRs 3, 5, 7 | all |

PRs 2 and 6 can run in parallel with each other and with the class F decisions; PR 4 is the only one blocked on a non-engineering decision, and it blocks only itself (D6, D10, D14, D15, B2, B4, B6, B7, B10). If S5 unmounts `family-hub`, B2 leaves the process. Reviewers: 2 distinct reviewers each (risk 3); PR 6 and the guardian fixture also take the SPECIALIST_REVIEW_POLICY security and clinical-safety checklist by hand (advisory only).

## 8. Reproduce (read-only, no database)

```bash
# Marketplace at 56f072b7 (16 Dependant, 4 IdentityRelationship)
git -C <marketplace> grep -n -E '\.(dependant|identityRelationship)\.[A-Za-z]+\(' origin/main -- apps/api/src ':(exclude)*.spec.ts' ':(exclude)*.test.ts'
# platform library at the Marketplace pin 91a64cd5 (14 and 26; same at e1b680de)
git -C <backend-components> grep -n -E '\.(dependant|identityRelationship)\.[A-Za-z]+\(' 91a64cd5 -- src ':(exclude)*.spec.ts' ':(exclude)*.test.ts'
# indirect readers
git -C <marketplace> grep -n -E 'assertGuardian|guardianMayShare|listDependants|guardianCheck' origin/main -- apps/api/src ':(exclude)*.spec.ts'
git -C <backend-components> grep -n -E 'assertGuardian|guardianMayShare|listDependants' 91a64cd5 -- src ':(exclude)*.spec.ts'
# the owner read policy (PatientProfile only)
git -C <backend-components> show origin/main:src/service-ports/platform-zone-read-policy.ts
```

Note for scripts under `zsh`: write `"${REF}:path"` with braces; `$REF:path` is read as a history modifier.

## 9. Statuses

Implemented: NO (analysis only). Tested: NO. Merged: this note only, docs-only push `[skip ci]`. Deployed: NO. `[creative-tools]` not applicable (no UI work). Counts STATIC; field use CODE-READ for every listed site; op names, classes and PR order PROPOSAL; owner behaviour UNVERIFIED.
