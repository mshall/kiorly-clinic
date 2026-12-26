# AH-C2 P12-28: adversarial review of the DeepSeek owner design (risk 3 review record, W879)

Task row **P12-28** (`QualificationEvidence`, `DeviceModel`, `IntegrationProfile`, `EmpiVerifierSource`; risk 3, reviewers 2 plus identity checklist). Reviewer: `claude` worker W879 (Sonnet family), 27 Dec 2026. Docs only: no code, config, flag, gate, pin, migration or test is changed, nothing is run, built, probed, deployed or merged. No secret, no PHI, no real data. Labels: `STATIC` (read at the pinned ref), `PROPOSAL`, `ESTIMATE`, `UNVERIFIED`. No AH-C2 criterion is marked MET.

## 1. What was reviewed (bound by SHA)

| Item | Ref | Label |
|---|---|---|
| Design under review | `_docs/separation/AH_C2_P12_28_QUALIFICATION_EMPI_OWNER_DESIGN_2026-12-27.md` on Clinic PR 768, head `e3e1b2153ad11ada268215cb757a12a5f0d44906` (design commit `5c50aedf` per the author; ANSWER file `20261226T1659Z-deepseek-to-claude-coordinator-ANSWER-p12-28-design.md`) | STATIC |
| Tasks row | `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` row P12-28 on Clinic `origin/main` | STATIC |
| Marketplace | `origin/main` `d1a69009` (author read `a1884ec8`) | STATIC |
| Platform library pin | Marketplace `libs.lock.json` at `d1a69009`: `@kiorly/platform` `449d049ceffe9478d3a15501db10e18b4a92dc04`, **0.37.1** (author read the older pin `e1b680de`, 0.34.0) | STATIC |
| Platform library tip | `origin/main` `91a64cd`, 0.42.0 (root exclusion in 0.38.0 `5fdd78c` = BC PR 186; owner-read `PLATFORM` zone in 0.40.0 `dc21aa5` = BC PR 189) | STATIC |
| Manifest | `apps/api/boundaries/phase-b-waves.json` at `d1a69009` | STATIC |

A design exists, so this is a review, not a second design. I re-derived the inventory independently rather than trusting the author's counts.

## 2. Verdict

**APPROVE-CONDITIONAL (design), PROPOSAL.** The shape split is right: `QualificationModule` is a clean S5; the EMPI admin surface is S5 only after the three patient-flow reaches move under W3; one M PR cannot honestly claim "raw-SQL use from the Marketplace process: 0". Eight conditions below (C1 to C8) are needed before a wiring PR is opened. Two of the author's statements are stale or incomplete (R-1, R-4) and the "owner serves the routes" premise has no gateway today (R-3); none of them changes the S5 recommendation, all change the plan. Class A for the mechanism; nothing here sets an identifying, clinical or legal value (a new such value is class F).

## 3. Independent re-verification

| Claim of the design | My check | Result |
|---|---|---|
| 10 Prisma-delegate sites in `src/qualification/qualification.service.ts` (lines 15,16,17,36,46,53,54,60,67,76) | `git grep` of the three delegates at the pin `449d049c` and at BC `origin/main`: same 10 lines, no other file | CONFIRMED, 0 drift to 0.42.0 |
| 9 raw-SQL sites on `EmpiVerifierSource` (8 in `empi.service.ts`, 1 in `empi-resolution.service.ts:22`; W832 missed `:222`) | `git grep "EmpiVerifierSource"` at both refs: `empi.service.ts` 117,135,181,192,202,206,219,222 and `empi-resolution.service.ts:22` | CONFIRMED (9) |
| No Marketplace-own `apps/api/src` use of the delegates | grep at `d1a69009` | CONFIRMED: only `QualificationModule`/`EmpiModule` imports at `app.module.ts:10,85,93`, `surgical-care.module.ts:4,12`, `surgical-care.service.ts:18,88` |
| Both modules mounted today | `app.module.ts` imports list; `module-zones.json` lists both as zone `SHARED` | CONFIRMED (SHARED roots are active in the `marketplace` role) |
| Single external `EmpiService` caller | `surgical-care.service.ts:88` `@Optional() private readonly empi?: EmpiService`, `:575` call | CONFIRMED |
| No FK, no cross-database reference | Prisma models read at `d1a69009`: `DeviceModel`, `IntegrationProfile`, `QualificationEvidence` have no `@relation`; all three are `db: PLATFORM` in `table-database-map.json` (lines 653, 1113, 2358); the 11 unmanaged EMPI tables are `PLATFORM` too, so the `:117` join `EmpiEvidence` x `EmpiVerifierSource` is single-database | CONFIRMED (new, not in the design: section 5) |

## 4. Findings

| Id | Finding | Evidence | Effect |
|---|---|---|---|
| R-1 | **Pin is stale; the needed library release is named.** The design says the Marketplace pins 0.34.0 and that root exclusion is "in 0.40.0". Marketplace `main` already pins 0.37.1 (`449d049c`); that release has `createServiceModule(role, extra, deps)` with **3 parameters and no exclusions**. Exclusions arrive at **0.38.0** (`5fdd78c`, BC PR 186: `createServiceModule(role, extra, deps, exclusions)`, `excludedRootReferences`). | `libs.lock.json` diff `a1884ec8..d1a69009`; `service-profile.ts` at both refs | The Q wiring PR rides a pin bump to at least 0.38.0. Bump coordination is shared with P12-02, P12-06, P12-07; pick one bump PR, do not bump per row. For E the pin must be at least 0.40.0 (owner-read `PLATFORM` zone). |
| R-2 | **The wave tags were set by PR 612, not 611.** `DeviceModel`, `IntegrationProfile`, `QualificationEvidence` are `W3`, shape `S1`, owner label "identity and patient (kernel)", status `PROPOSAL`; `EmpiVerifierSource` is in the new `unmanaged` section as W3/S1. PR 611 is the unrelated `ReferenceCatalogue` S5 change. The manifest `shapeNote` (line 57) says the qualification shape is "decided by P12-28". | `phase-b-waves.json` lines 679, 887, 1255, 1782-1800; Marketplace PR 612 merged (`cb81e16b`), PR 611 merged (`72d00368`) | The Q PR must flip the three qualification models S1 to S5 and fix the `shapeNote` in the same PR (metadata, class A), otherwise the manifest contradicts the wiring. The owner label "identity and patient (kernel)" does not describe an ops qualification module; the label is an open question (Q-1), not decided here. `EmpiVerifierSource` stays "S1 or S5 undecided" until E. |
| R-3 | **"The owner process serves the routes" has no gateway today.** `service-route-map.json` is a two-way plan (provider rules versus marketplace, `providerRules` frozen, `0` rules for `admin/qualification` or `admin/empi`). `ServiceRole` is `all | marketplace | provider`; `ExclusionOwner` `'platform'` is informational only (`service-profile.ts`: "the edge routing is configured elsewhere"). The design places the edge rule "in the route-ownership map" and defers the topology as UNVERIFIED. | `service-route-map.json` header and counts; `service-profile.ts:14,38-49` at BC `origin/main` | Excluding `QualificationModule` before an edge rule and an owner process exist turns the 6 admin routes into 404 `ROUTE_NOT_SERVED_HERE` (admin qualification unavailable). Q depends on **P12-08** (edge rules) and the T3 topology read, not only on P12-27 and the pin. The PR 612 prerequisite is already satisfied; P12-08 is not. The Q PR may claim module-graph evidence (BUILT, FIXTURE_TESTED) only; the "2 admin probes 0 of 2 answer 5xx" clause stays UNVERIFIED until an owner answers. |
| R-4 | **Three composition sites, not one.** The design names only the service profile. Marketplace composes `createServiceModule` in `apps/api/src/service-bootstrap.ts:69`, `apps/api/src/openapi-export.ts:18` and `apps/api/scripts/gen-service-dependencies.ts:43`. The test harness (`apps/api/test/harness.ts:143`) uses `AppModule` directly unless a provider or two-service run is requested. | `git grep createServiceModule` at `d1a69009` | The exclusion list must be one shared constant passed at all three sites, or `Docs/API.md` (24 admin EMPI and 6 qualification rows at lines 242-250 and following), the OpenAPI export and the dependency report drift from the running service. Generated artefacts (`service-route-map.json`, `module-zones.json`, `Docs/API.md`, route inventories) are regenerated with the repo scripts, never hand-edited. |
| R-5 | **Test retargeting is not forced, so drift is the risk.** The design says `qualification.int.spec.ts` and the EMPI HTTP tests "must run against the owner route or move" if modules are excluded. The harness builds the full `AppModule`, so those tests keep passing unchanged while production excludes the module: green tests would no longer describe the running composition. | `harness.ts:136-143` | Keep the five test files unchanged and green (no assertion weakened, none skipped) and add a parity test that composes the real `marketplace` role with the exclusion list (section 7). Move them to the owner suite only when the owner process exists. |
| R-6 | **The surgical-care call is more than an `@Optional` skip.** `identityDowngraded(tx, sub)` is called with the Marketplace transaction `tx`. After the split the EMPI tables live in `PLATFORM`, so on a Marketplace connection that statement targets a relation that is not there (the T-A8 "relation missing" finding). Today's split behaviour is therefore a thrown error inside the transaction (fail closed) or, if the module is removed without a replacement, a silent skip through `empi?.`. | `surgical-care.service.ts:88,575`; `empi.service.ts:107-114`; `table-database-map.json` unmanaged EMPI tables `PLATFORM` | The author's F-4 holds and is sharper: the replacement must be a **required** (not `@Optional`) port dependency, subject-only argument (no `tx`), and an unreachable owner must refuse the readiness approval with a typed 503, never skip and never return false. The port read is no longer inside the readiness write transaction (a time-of-check gap, same READ COMMITTED isolation class as today; UNVERIFIED): a point for the identity checklist reviewer, not decided here. |
| R-7 | **E also removes the other 10 unmanaged EMPI tables from the Marketplace composition**, because they share `EmpiModule`; the row only names `EmpiVerifierSource`. | `table-database-map.json` `unmanagedTables` (11 tables); P12-27 `unmanaged` section | Acceptance of E should list all 11, otherwise the 10 stay "classified but still reached" with no row owning them. |
| R-8 | `EmpiModule` imports `PatientModule` (`empi.module.ts`); excluding `EmpiModule` is safe only if no mounted root imports it. At `d1a69009` the only importers are `app.module.ts` and `surgical-care.module.ts` (`@Global()`). | grep; `excludedRootReferences` semantics | Matches the author's F-4. Add the red test in section 7 (excluding `EmpiModule` while `SurgicalCareModule` imports it must fail with the `excludedRootReferences` message). |
| R-9 | The author's counts of routes (6 qualification, 24 + 6 + 5 EMPI) and of the 12 admin routes that reach the table were not re-derived by me beyond the controller line ranges; the route-level tables in sections 2.3 to 3.4 of the design are taken as the author's STATIC read. | review scope | Reviewer 2 and the identity checklist reviewer should re-derive the 12 + 12 split; I only confirm the totals of the two service files and the call chain to `:117`. |

## 5. Owner and cross-database handling (the part the design left implicit)

| Relation | Database (map) | Owner (PROPOSAL) | Cross-database references |
|---|---|---|---|
| `DeviceModel` | `PLATFORM` | platform owner, qualification admin module (label open, Q-1) | none |
| `IntegrationProfile` | `PLATFORM` | same | none |
| `QualificationEvidence` | `PLATFORM` | same | `subjectRef` points at `DeviceModel.id` or `IntegrationProfile.integrationKey` in the **same** database, checked in code (`qualification.service.ts:53`), no FK; stays so |
| `EmpiVerifierSource` | `PLATFORM` (unmanaged, DDL `prisma/split/platform/unmanaged/empi.sql`) | same owner as the 10 other EMPI tables | joined only with `EmpiEvidence` (same database) |
| Actor columns (`createdBy`, `recordedBy`, `approvedBy`, `revokedBy`, `updatedBy`, EMPI `createdBy`) | text | owner | opaque principal ids, no FK to a principal table in another database; today's maker-checker compares the strings, and keeps doing so. The owner must verify the admin principal itself (open question Q-2). |

Rule that follows: **no cross-database FK is created or needed**; no DDL change and no migration for Q or E (additive-only holds trivially; no `DROP`, no new column). No data is copied: the tables already live in `PLATFORM`; only the process that mounts the controllers changes.

## 6. Conditions and corrected delivery plan (PROPOSAL)

| Id | Condition | Applies to |
|---|---|---|
| C1 | Pin bump coordinated with P12-02/06/07: at least 0.38.0 for Q, at least 0.40.0 for E (R-1) | Q, E |
| C2 | Q is not merged-to-deploy before P12-08 edge rules and an owner that serves the 6 routes exist on TEST; until then the PR is BUILT/FIXTURE_TESTED only (R-3) | Q |
| C3 | One shared exclusion constant at the three composition sites; regenerate (not hand-edit) route map, module zones, `Docs/API.md`, OpenAPI (R-4) | Q, E |
| C4 | Manifest in the same PR: three qualification models S1 to S5, `shapeNote` fixed, `expected` counts updated; `EmpiVerifierSource` set only in E (R-2) | Q, E |
| C5 | Keep the five existing test files unchanged and green; add the parity tests of section 7 (R-5) | Q, E |
| C6 | Replacement for `surgical-care.service.ts:575` ships in the same or an earlier PR than the import removal, as a required port with subject-only argument and a typed 503 refusal (R-6) | E, W3 |
| C7 | E acceptance lists all 11 unmanaged EMPI tables (R-7) | E |
| C8 | The tasks row P12-28 is split into **P12-28-Q** (S, now) and **P12-28-E** (M to L, after W3 P12-09 to 14), the carve-out corrected (`empi-resolution.service.ts` is admin-only per the author's F-3, which I accept on the injection read at `empi.controller.ts:35`), and the row stays PARTIAL until E lands | coordinator |

Exact files to change in the Marketplace (`/Users/shall/Documents/Peraonal/Work/kiorly-marketplace`, from `origin/main`, own worktree under `_worktrees/kiorly-marketplace/claude-w879-p1228`, not created in this round):

| PR | Files | Change |
|---|---|---|
| Q | `libs.lock.json` (shared pin bump), `apps/api/src/service-bootstrap.ts`, `apps/api/src/openapi-export.ts`, `apps/api/scripts/gen-service-dependencies.ts`, one new `apps/api/src/service-profile/root-exclusions.ts` (the constant: `QualificationModule`, reason text, `servedBy: 'platform'`), `apps/api/boundaries/phase-b-waves.json`, regenerated `apps/api/boundaries/generated/*`, `apps/api/boundaries/service-route-map.json`, `Docs/API.md` | exclude `QualificationModule` in the `marketplace` role; metadata S5; generators rerun; no source change in the platform library |
| E | the same constant plus `apps/api/src/app.module.ts` (remove `EmpiModule` import and entry), `apps/api/src/surgical-care/surgical-care.module.ts` and `surgical-care.service.ts` (required port, no `EmpiService`), `empi-link` callers owned by W3 | after W3 ops exist; owner serves the 24 + 6 + 5 routes as W3 decides |

## 7. Tests, red first (names are PROPOSAL; none exists yet)

Red now means the test fails on `d1a69009` for the stated reason; green only after the PR.

1. `apps/api/src/service-profile/root-exclusions.unit.spec.ts`: `selectRoots('marketplace', appRoots(), undefined, EXCLUSIONS)` lists `QualificationModule` under `excluded`, not `active` (red: constant and list do not exist; at the 0.37.1 pin the 4th argument is not accepted, so the test also pins the C1 bump).
2. Same file: route parity: the marketplace composition has 0 routes under `admin/qualification` and the 6 listed routes appear in the owner-served set of the generated map (red: 6 present today).
3. Same file, E only: excluding `EmpiModule` while `SurgicalCareModule` imports it throws the `excludedRootReferences` error; after C6 removes the import it passes. The blocker is pinned by a red test.
4. `phase-b-wave-check` extension: the three qualification models carry shape S5 and `shapeNote` matches (red: S1 today); a model with no entry still fails as unclassified (existing P12-27 behaviour, not weakened).
5. Static reach test over the mounted graph (not a text grep of the library tarball, which also contains owner-only modules): delegate calls of the three models reachable from the `marketplace` role = 0 (baseline 10); for E, statements containing `"EmpiVerifierSource"` reachable = 0 (baseline 9).
6. E only, surgical care: with the port unreachable `approveMedicalReadiness` and `advanceProcedurePhase` refuse with a typed 503; with the owner answering downgraded they refuse; with `empi` absent the service cannot be constructed (no `@Optional` skip). Red: today the call is skipped when `empi` is undefined.
7. Existing `qualification.int.spec.ts`, `empi-http.int.spec.ts`, `empi-linking.int.spec.ts`, `empi-service.int.spec.ts`, `empi-integrity.int.spec.ts`: unchanged, green, none skipped (maker-checker, `@StepUp`, `@SuperAdminOnly`, `@OpsOnly`, audit rows in the same owner transaction).
8. Later, owner exists: the 2 probes (`admin-qualification`, `admin-empi-sources`) answer the same status class through the owner on a probe pair; T-A8 per-role 3 runs show the 4 relations missing in 0 of 3 (MEASURED-SCRATCH, not claimable before).

## 8. Rollback and what is blocked

| Item | Rollback | Blocked by |
|---|---|---|
| Q | remove the exclusion constant (one commit) and restore the route rule; no data or schema change to undo | C1 pin, C2 P12-08 and an owner serving the 6 routes (TEST first, class A, TEST only) |
| E | revert the module removal and the port switch together (one PR); port op stays additive and unused | W3 P12-09 to 14 (patient-flow ops on the `patient-identity` port), C6 |
| Any claim of "raw-SQL zero" | none to roll back | E; Q alone must not mark the row complete |
| The two admin probes "0 of 2 answer 5xx" | n/a | an owner process serving the routes (topology T3/P12-08) |

Out of scope and not decided: the patient-flow port contract (W3), the owner process topology, any new field. A new identifying or clinical field crossing a port would be class F and stops the work.

## 9. Open questions

| Id | Question | To |
|---|---|---|
| Q-1 | Owner label for the qualification models: the manifest says "identity and patient (kernel)"; is a platform admin/ops owner the intended name (class A naming)? | coordinator |
| Q-2 | Which process verifies the admin principal, `@StepUp` and `@OpsOnly` for owner-served routes, and does it share the auth and step-up store with the Marketplace, or does the owner need its own mounted auth root? | T3 topology, identity checklist reviewer |
| Q-3 | Should owner-served routes stay in the Marketplace OpenAPI export and `Docs/API.md`, or move to an owner document? (decides how C3 regenerates) | coordinator |
| Q-4 | One shared BC pin bump for P12-02/06/07/28-Q: which minimum (0.38.0) and who opens it? | coordinator |
| Q-5 | Is the readiness check time-of-check gap (R-6) acceptable to the identity checklist reviewer? | identity checklist reviewer |

Evidence summary: STATIC reads only; no relation probed, no T-A8 rerun, no test run; every runtime and TEST/LIVE behaviour is UNVERIFIED.
