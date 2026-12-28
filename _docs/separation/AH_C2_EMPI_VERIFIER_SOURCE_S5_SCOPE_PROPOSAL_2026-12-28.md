# AH-C2 EmpiVerifierSource S5: scope proposal for the coordinator's ruling (queue row Q-013 / R3)

Author `claude` (sub-agent of the coordinator lane), 28 Dec 2026. **Design only, docs only.** No code, flag, gate, pin, schema, migration or test is changed; nothing was run against a service, database or TEST/LIVE. No secret, no PHI, no real data. Public-safe: repo-relative paths and pinned refs only.

Labels: `CODE-READ` (source read at the refs below), `PROPOSAL`, `ESTIMATE`, `UNVERIFIED` (not read or not run). Nothing here marks an AH-C2 criterion MET.

Revision 2 (Q-025, answers deepseek CHANGES_REQUESTED at `12849f93` and cursor's F1/F2): all file:line refs are at the pins below; the Marketplace `app.module.ts` import is `:11,:108` at `5f749a1c` and `:112` at main `219dc6e0` (pin 0.79.0), other refs were not re-read at the newer main and are marked as at `5f749a1c`/`4fd0d072`. Also corrected: E-A1 wording in the D-1 amendment should read "not imported by any other mounted root; not active in the marketplace composition" (the Q pattern keeps the excluded root in `AppModule` imports), and the W3 link-assurance dependency is dropped only if D-2 moves the 11 routes. Revision 2 changes only this document. Revision 3 (Q-034, answers cursor CHANGES_REQUESTED at `2db5906d`): flag placement confined to the split service env (section 3 option A, D-4), flag-OFF claim corrected, U2 states the known 502, heading and ruling range fixed; document only.

Refs read: Clinic `origin/main` `11e8d6ad5` (queue claim; docs base `327f9f376`); Marketplace `origin/main` `5f749a1c852e0ca8844895cf2b85f18c788efbf0` (`libs.lock.json` pins `@kiorly/platform` **0.76.0**); backend-components (`bc`) `origin/main` `4fd0d072c0e074717208fa806d3f61ae9c19aa25` (0.82.0); provider-services `origin/main` `c1063c65bc7c768447a2b4a626d62176a2cecfae`. Prior designs: `AH_C2_P12_28_QUALIFICATION_EMPI_OWNER_DESIGN_2026-12-27.md` (owner design), `AH_C2_P12_28_DESIGN_OR_REVIEW_2026-12-27.md`, `AH_C2_P12_28_E_ACCEPTANCE_2026-12-27.md` (E-A1 to E-A8).

## 1. The question and the short answer

Queue row R3 says P12-28-E (`EmpiVerifierSource` S5, admin `/admin/empi/sources`) is unblocked on the readiness op (bc 227, MP 682 merged) but needs a ruling on scope, because "surgical-care also imports `EmpiModule`" and EMPI resolution used by patient flows was said to stay with W3.

**Findings that change the framing (CODE-READ):**

1. **The surgical-care import is now vestigial.** After MP 682 `SurgicalCareService` takes the required `IdentityReadinessOps` (`surgical-care.service.ts:89`, call at `:578-586`) and no file under `apps/api/src/surgical-care/` references `EmpiService` any more (only a comment in `surgical-care-readiness-port.unit.spec.ts:17`). The sole remaining link is the module import `surgical-care.module.ts:4,14` (`imports: [EmpiModule, RelationshipsModule]`). Removing it changes no behaviour, but it is what makes the root exclusion refuse today (`excludedRootReferences`, bc `service-profile.ts:112,141-142`).
2. **There is exactly one other mount of `EmpiModule` in the repos I could read: the Marketplace root** (`app.module.ts:11` import, `:108` in `imports`). Clinic `apps/**`, Provider services `apps/api/src/**` (no `Empi` token at all), `kiorly-dental`, `kiorly-pharmacy`, `kiorly-migration-hub`, workspace: no import (CODE-READ, `git grep` at each `origin/main`). The ownership registry still lists `EmpiModule` runtime `["marketplace","provider"]` (`apps/api/boundaries/ownership-registry.json:1018-1021`); the Provider code does not match that, so the registry entry is stale or means "available as a package" (UNVERIFIED which).
3. **`EmpiModule` is a bc library module** (`src/empi/empi.module.ts:9`: 3 controllers, 3 providers, exports `EmpiService`; re-exported at `src/entry/identity.ts:12`). Any change to the module itself (options B and C below) ships to every embedder through the package; a Marketplace wiring change (option A) does not.
4. **The link-assurance read op the earlier notes wait for is only needed if the 11 patient/partner routes stay on the Marketplace process.** If the whole module moves, those routes run entirely on the owner and no port is involved. Today only one EMPI op exists on the `patient-identity` port: `identityDowngraded` (bc `port-definitions.ts` line 27; handler `shared-port-handlers.ts:96`). No `assess`/`assessWith` op exists (CODE-READ).

**Recommendation: option A (whole-module S5 by wiring only), delivered as two Marketplace PRs. A ruling on D-1 to D-5 (section 8) is requested.**

## 2. Every consumer of `EmpiModule`, `EmpiService` and `EmpiVerifierSource` (CODE-READ)

### 2.1 Module mounts

| # | Where | Ref | What it does | Status |
|---|---|---|---|---|
| M1 | Marketplace root | `apps/api/src/app.module.ts:11` (import), `:108` (`imports`, after `HealthModule`) | mounts 35 routes (24 `admin/empi`, 6 `partner/empi`, 5 `me/identity`) and 3 providers | live |
| M2 | Marketplace `SurgicalCareModule` | `apps/api/src/surgical-care/surgical-care.module.ts:4,14` | imports the module; **no code in `surgical-care/**` injects anything from it** | vestigial |
| M3 | Provider services root | `apps/api/src/app.module.ts` (no import; no `Empi` token under `apps/api/src`) | none | not a consumer |
| M4 | Clinic, dental, pharmacy, migration-hub, workspace | no import at `origin/main` | none | not consumers |
| M5 | Other product repos (account, lab, radiology, erx-core, health-twin, patient-identity, contracts, pay-contract, provider-sites, business-mobile) | no local checkout, so **not read** | | `UNVERIFIED` (`gh search code` returned 0 hits, which is inconclusive for private repos) |

### 2.2 `EmpiService` and `EmpiVerifierSource` SQL (bc, source at `4fd0d072`)

| Ref | What | Callers |
|---|---|---|
| `src/empi/empi.service.ts:102-104` | `identityDowngraded(db, sub)` delegates to `identityDowngradedForSubject` (`src/patient/identity-readiness-op.ts`) | none outside bc tests since MP 682; the port op `identityDowngraded` calls `identityDowngradedRead` |
| `empi.service.ts:106-109` | `assessWith` delegates to `assessWithRead` (join `JOIN "EmpiVerifierSource"` at `src/patient/identity-readiness-op.ts:49`) | `assess`, `recordEvidence`, `downgrade`, `bindDocument`, `EmpiLinkService.identity` (`empi-link.service.ts:147`), `EmpiLinkService.decide` (`:170`, **inside the write transaction that claims the request and links the mapping**), `EmpiResolutionService` |
| `empi.service.ts:121,167,178,188,192,205,208` | direct `EmpiVerifierSource` SQL (read, insert, `FOR UPDATE`, approve, disable) | `EmpiController` handlers (`sources`, `registerSource`, `approveSource`, `disableSource`, `evidence`) |
| `src/empi/empi-resolution.service.ts:22` | `SELECT ... FROM "EmpiVerifierSource" WHERE "status"='PENDING'` | `EmpiController.queue` only |
| `src/service-ports/shared-port-handlers.ts:96` | owner handler for the port op `identityDowngraded` (`identityDowngradedRead(this.prisma, i)`) | in process while the port remote flag is OFF |

### 2.3 Marketplace code paths that still reach the SQL, with the module mounted

| Path | Ref | Reaches `EmpiVerifierSource` via | Moves with |
|---|---|---|---|
| 24 admin routes (`admin/empi/*`, incl. probe `admin-empi-sources`, `scripts/ah-c2/probe-set.json:515`) | `empi.controller.ts:32-153` | `EmpiService` source methods and `EmpiResolutionService` | the module |
| `GET /me/identity` | `empi-link.controller.ts:63`, `empi-link.service.ts:144-149` | `assess` then `assessWith` | the module |
| `POST /me/identity/link-requests/:id` (approve) | `empi-link.controller.ts:69`, `empi-link.service.ts:157-180` | `assessWith(u.tx, survivor)` in the claim-and-link transaction | the module |
| 3 other `me/identity` routes, 6 `partner/empi` routes | `empi-link.controller.ts:31-55,66,72,75` | no `assess`/`assessWith` call; other EMPI tables only | the module |
| Surgical-care readiness | `surgical-care.service.ts:578-586` through `identity-readiness-ops.ts:56-61` | **not** through `EmpiModule`; through the port op. With the port remote flag OFF the call runs the shared handler in the Marketplace process, so the join SQL still executes there (`identity-readiness-ops.ts:58` fallback and `shared-port-handlers.ts:96`) | the port flag, not the module |

Tests that touch the module (Marketplace `apps/api/test`): `empi-http`, `empi-integrity`, `empi-linking`, `empi-persistence`, `empi-service` int specs; unit spec `common/ports/identity-readiness-ops.unit.spec.ts:33` (fixture only).

### 2.4 Reach outside `EmpiModule` (added after review, deepseek B1, CODE-READ by the reviewer at bc `4fd0d072` and pin 0.76.0)

`EmpiMergeProposal` (one of the 11 `unmanagedTables`, all `PLATFORM`) is read by raw SQL in `src/organization-registry/identity-queues.service.ts:80` (`patientConflicts`, called from `queues(u)` `:34-36`, route `GET identity/governance/queues` via `identity.controller.ts:55`). `OrganizationRegistryModule` is a SHARED root imported by the Marketplace `app.module.ts` and is not in any exclusion slot, so unmounting `EmpiModule` leaves this statement in the mounted marketplace composition. Retiring it needs a bc change (owner-side queue count or removal from the shared module) or a deliberate, coordinator-visible narrowing of E-A1. This contradicts "no bc change" for full E-A1; Option A's no-bc-change claim holds only for the module-graph half.

## 3. What the S5 slot needs

The established pattern is `apps/api/src/service-exclusions/qualification.ts` (P12-28-Q, merged MP 641): one slot file, flag default OFF (`slotActive`), a `RootExclusion {module, reason, servedBy:'platform'}`, one entry in `EXCLUSION_SLOTS` (`service-exclusions-public.ts:19`), edge rule in `KERNEL_OWNER_RULES` (`apps/api/scripts/gen-service-route-map.mjs:47`), regenerated route map and inventories, a spec `service-profile/qualification-s5.unit.spec.ts`. For EMPI the slot needs, in addition:

| # | Need | State today |
|---|---|---|
| N1 | no mounted root imports `EmpiModule` except the excluded `app.module.ts` entry (bc compose-time rule refuses otherwise) | blocked by M2 (`surgical-care.module.ts:4,14`) |
| N2 | a slot `empi.ts` with flag `SERVICE_EXCLUSIONS_EMPI_OWNER` (name from the R3 acceptance), default OFF, declared view forces it for the OpenAPI export | absent |
| N3 | a replacement for each of the 35 routes: the kernel owner serves them, the edge sends them there (`admin/empi`, `partner/empi`, `me/identity`) | absent from `KERNEL_OWNER_RULES`; route map has no EMPI rule |
| N4 | the readiness gate stays closed when the owner is unreachable | **done** (MP 682: typed 503 `OWNER_PORT_UNAVAILABLE`, `identity-readiness-ops.ts:17,40-50,59`) |
| N5 | static reach of the 11 EMPI tables from mounted roots = 0 (E-A1) | 9 raw-SQL statements on `EmpiVerifierSource` today = 7 in `empi.service.ts` (lines 121, 167, 178, 188, 192, 205, 208) + 1 in `empi-resolution.service.ts:22` + 1 join in `src/patient/identity-readiness-op.ts:49` (the ninth, not an extra; reached from `EmpiLinkService.identity`/`decide` via `empi.service.ts:106-109`, and also from the in-process `patient-identity` handler `shared-port-handlers.ts:94-97` and the fallback `identity-readiness-ops.ts:58`). **Also reached outside `EmpiModule` (B1, section 2.4): `EmpiMergeProposal` via `organization-registry`.** Zero reach is conditional on U3 |
| N6 | the owner actually mounts `EmpiModule` and what its routes need (step-up store, `PassportPartnerAuthService`, patient auth) | `UNVERIFIED` (owner composition is open item O-2; partner controller imports `PassportPartnerAuthService`, `empi-link.controller.ts:6`) |

## 4. Options

Common to all: the readiness gate is already a required port (N4). Each option's fail-closed rule is stated for the two failure modes that matter: owner unreachable, and flag/edge mis-ordered.

### Option A: whole-module S5 by wiring only (owner serves all 35 routes) **recommended**

- **Change (Marketplace only, `PROPOSAL`):** E-0 remove `EmpiModule` from `SurgicalCareModule` imports (no flag, behaviour-neutral); E-1 add slot `empi.ts` (flag `SERVICE_EXCLUSIONS_EMPI_OWNER`, default OFF), register it, add three `KERNEL_OWNER_RULES` (`admin/empi`, `partner/empi`, `me/identity`), regenerate route map, module zones and OpenAPI with the repo generators, add the S5 spec, set manifest shape S5 for the 11 tables (E-A7). No bc change, no pin bump (exclusion mechanism is in 0.76.0: slot Q uses it).
- **Fail closed:** owner down: surgical-care readiness approval and phase advance refuse with the typed 503 (exists); `/me/identity`, `partner/empi`, `admin/empi` are answered by the edge/owner, so a down owner yields the edge's upstream error, never a Marketplace answer from a local copy; no code path treats unreachable as "not downgraded". Flag OFF: the mounted composition is unchanged, but the route map changes (three new kernel rules) and OpenAPI is the declared-view export, so generated files are regenerated, not byte-identical (see T3). **Flag placement (blocking fix, cursor N1/item 4):** the Marketplace entry point (`apps/api/src/main.ts:8`, `runService('marketplace')`) and the owner (`platform-api:4000`, Caddy `kernel_owner`) build the same composition from the same env; `SERVICE_EXCLUSIONS_EMPI_OWNER=true` in a shared env such as `platform.env` would drop `EmpiModule` from the owner as well and all 35 routes would go unserved. The flag therefore lives ONLY in the split Marketplace service env (`marketplace-split.env`), never in `platform.env` or any env the owner reads; the owner must run with the flag unset. Mis-order (module flag ON while the edge flag `KX_KERNEL_OWNER_ROUTE` is OFF): the 35 routes 404 on both; rule: edge flag first, module flag second, same as Q (rollback = module flag OFF).
- **Blast radius:** Marketplace process (35 routes leave; E-0 is import-only); owner process (must mount `EmpiModule` and its auth deps, N6); edge config (3 prefixes). Provider, Clinic, other repos: none (M3, M4). bc: none. Data: none (the 11 tables already live in `PLATFORM`, no copy).
- **Gives:** the module-graph half of E-A1 (after E-0 no mounted module imports `EmpiModule`; the slot excludes it under flag ON), plus E-A2, E-A3 (already), E-A4, E-A5 and the S5 manifest part of E-A7 (E-A7 also needs `unmanagedNote`, counts unchanged at 175, the task row kept PARTIAL until E lands and the W3 dependency names; those are coordinator-edited or added in E-1). **Zero static reach of all 11 tables is NOT given by wiring alone:** `EmpiMergeProposal` stays reached through the shared `organization-registry` module (section 2.4) and the readiness-shared sites stay reached unless the reach boundary U3 is ruled. It also removes the need for a link-assurance read op and for any change to the in-transaction `decide` flow.
- **Costs / risk:** patient routes `me/identity` and `partner/empi` change process (latency, auth store, Q-2 of the review); risk 3, size M `ESTIMATE` for E-1, S for E-0.

### Option B: per-consumer adapter binding via an extension point (bc change)

- **Change:** bc adds a DI token (for example an `EMPI_ASSURANCE` binding) with `EmpiModule.register({ assessment })`; the owner binds the local `EmpiService`, the Marketplace binds a port adapter; bc adds a link-assurance read op on `patient-identity`; MP pin bump to the new bc version.
- **Fail closed:** the adapter must map every owner failure to a typed 503; `decide` (`empi-link.service.ts:170`) then reads assurance outside the claim-and-link transaction, so a time-of-check gap appears (review Q-5) that the in-transaction read does not have; a stale answer could link a record after a suspension.
- **Blast radius:** bc (every embedder of `EmpiModule` through the package), Marketplace, owner. Default binding must keep today's behaviour for any other embedder (`UNVERIFIED` whether any exists; none found, 2.1).
- **Does not meet E-A1:** only the verifier-source join leaves. `EmpiLinkService` still reads and writes `EmpiLinkRequest`, `EmpiMapping`, `EmpiMaster` and the other tables from the Marketplace process, so 10 of the 11 tables stay reached. It fits only if the coordinator accepts a partial result and moves the clause (the earlier E2 deferral).

### Option C: split the module in bc (admin slice vs link slice)

- **Change:** bc splits `EmpiController` plus `EmpiResolutionService` (and the source methods) into an owner-only module; `EmpiModule` keeps `EmpiLinkService` and the 11 patient/partner routes for the Marketplace.
- **Fail closed:** same port rule as B for whatever the link slice still needs from the owner.
- **Blast radius:** bc public surface (`empi-public.ts`, `entry/identity.ts:12`), every embedder, Marketplace and owner; `EmpiService` is shared by both halves (chokepoint F-8 of the owner design: `assessWith` is reached by `assess`, `recordEvidence`, `downgrade`, `bindDocument` and the link calls), so the split either duplicates the service or leaves `:117` in the Marketplace.
- **Does not meet E-A1 or the raw-SQL-zero clause** (same finding as the owner design's E2/E3). Largest change for the smallest gain.

### Comparison

| | A whole module, wiring | B adapter binding | C split module |
|---|---|---|---|
| Meets E-A1 (11 tables, reach 0) | module-graph half yes; zero reach conditional on U3 and on the `EmpiMergeProposal` ruling (D-5) | no (10 tables stay) | no |
| bc change / pin bump | none | yes (token, op, release, pin) | yes (public surface) |
| Affects other embedders | none found | yes via package | yes via package |
| New wire field or op | none | one read op (derived level) | likely one |
| Time-of-check gap | none | yes (`decide`) | yes if link slice calls a port |
| Size `ESTIMATE` | S + M | L (bc + MP + owner) | L |
| Rollback | flag OFF (edge flag stays) | revert bc release + pin | revert bc release + pin |
| Risk | 3 | 4 (write-path semantics) | 3 to 4 |

## 5. Recommended option and delivery split (`PROPOSAL`)

**Option A**, as two Marketplace PRs after the ruling:

1. **E-0** (S, no flag): drop `EmpiModule` from `surgical-care.module.ts:4,14`; DI test that `SurgicalCareModule` compiles without it and `SurgicalCareService` resolves; reuse the existing readiness-port spec for the 503 behaviour.
2. **E-1** (M, flag default OFF): slot, `EXCLUSION_SLOTS` entry, three kernel-owner rules, regenerated route map / zones / OpenAPI, S5 spec, manifest S5 for the 11 tables, retarget the five `empi-*` int specs to the owner suite only when it exists (they stay unchanged and green while the flag is OFF).
3. **Then** T-A8 re-measure (E-A8) with the flag ON on TEST, and the owner-composition check (N6) as a precondition for turning the flag ON, not for merging the PRs (flag default OFF).

Also required before the flag is turned ON anywhere: the port remote switch for `patient-identity` must be ON in the Marketplace role (`SEPARATION_PORT_PATIENT_IDENTITY_REMOTE=true`, or `KIORLY_PORT_TRANSPORT=http` with `KIORLY_SERVICE_ROLE=marketplace`; bc `src/common/ports/port-config.ts:29-35,51-54`, `src/service-ports/port-clients.ts:60-67`) (otherwise the in-process shared handler still runs the join SQL there, and on an owned-only database the missing table makes readiness approval fail closed, 2.3).

## 6. Red-first tests (all fail today, written before the code; `UNVERIFIED` until run)

Marketplace unit specs (pattern of `qualification-s5.unit.spec.ts`):

| # | Test | Red today because |
|---|---|---|
| T1 | `Reflect.getMetadata('imports', SurgicalCareModule)` does not contain `EmpiModule`; the module compiles in a Nest test and resolves `SurgicalCareService` | `surgical-care.module.ts:14` imports it |
| T2 | `excludedRootReferences(mounted, [EmpiModule])` is empty for the marketplace role | M2 still imports it |
| T3 | flag OFF: `empiExclusions(env)` is `[]`; `composeServiceModule('marketplace', env)` still mounts `EmpiModule`; it equals today's module set. With the declared view or flag ON: marketplace has 0 of the 35 routes and does not import the module; OpenAPI, Docs, route map (three new kernel rules, so the route map changes even with the flag OFF) and zones are regenerated to the declared composition and generation is idempotent (the committed OpenAPI is the declared-view export, `service-exclusions-public.ts:29-33`, so a flag-OFF regeneration is not byte-identical to it) | slot absent |
| T4 | flag ON or declared view: entry `{module:'EmpiModule', servedBy:'platform'}`; marketplace composition has 0 of the 35 EMPI routes and does not import the module; the owner role still has all 35 | slot absent |
| T5 | `KERNEL_OWNER_RULES` contains `admin/empi`, `partner/empi`, `me/identity` with the exact regexes; `build()` throws on a deliberate overlap; no overlap with provider or admin rules today | rules absent (no EMPI rule in `service-route-map.json`) |
| T6 | `EXCLUSION_SLOTS` names equal the files of `service-exclusions/` (existing spec) and include `empi` | file absent |
| T7 | static reach of the 11 EMPI tables from mounted roots under an explicit boundary rule (U3: the shared port handler and port fallback count as owner code, or are otherwise excluded from the marketplace bundle; `EmpiMergeProposal` per D-5). Per-table baseline to be recorded by the test (`EmpiVerifierSource` 9; `EmpiEvidence`, `EmpiMaster`, `EmpiSubject` also at `identity-readiness-op.ts:49,62,65`; `EmpiMergeProposal` at `identity-queues.service.ts:80`; the others not yet counted, `UNVERIFIED`). Green only once the boundary ruling exists; flag OFF unchanged | module mounted; boundary rule absent |
| T8 | (removed from the red-first list) existing green baseline, not red today: both entry points are pinned at Marketplace `5f749a1c` in `surgical-care-readiness-port.unit.spec.ts:133-190` (`approveMedicalReadiness`) and `:192-242` (`advanceProcedurePhase`), adapter widened/malformed answers at `identity-readiness-ops.unit.spec.ts:87-98` (CODE-READ by deepseek review). E-1 must keep them green | n/a |
| T9 | flag order: with the module flag ON and the edge flag OFF the route-parity check reports the gap (docs/edge test), never a silent pass | no check exists |
| T10 | (moved out of the red-first list: a later MEASURED probe under E-A8/T-A8, section 5) probe `admin-empi-sources` and `admin-qualification`: 0 of 2 answer 5xx through the owner on a probe pair | n/a (owner not run) |

For options B or C (if ruled): bc unit tests that the default binding equals today's answers on the evidence matrix of `patient-identity-readiness-op.unit.spec.ts`; adapter maps timeout, 5xx, circuit-open and malformed answers to the typed 503; `decide` approve with the owner down links nothing and claims nothing; a suspension between read and link is refused (time-of-check test).

## 7. Unknowns (all `UNVERIFIED`)

| # | Unknown | Who can answer |
|---|---|---|
| U1 | Does the owner image mount `EmpiModule` together with `PassportPartnerAuthService`, patient auth and the step-up store for the 35 routes (O-2 owner composition, review Q-2)? | owner-composition holder (coordinator) |
| U2 | Known today: the edge snippet has no `handle_errors`, so a down owner yields an untyped 502 from the proxy, not a typed 503. The R3 acceptance wants a typed 503 on the admin sources route: does the workspace edge config owner add a `handle_errors` mapping? D-4 gates the flag switch on this | workspace edge config owner |
| U3 | Does the static-reach counter treat the shared port handler (`shared-port-handlers.ts:96`) and the port fallback (`identity-readiness-ops.ts:58`) as owner code, so reach goes 1 to 0? Decisive: `src/patient/identity-readiness-op.ts` (dir `patient`, SHARED, stays mounted) touches `EmpiVerifierSource`, `EmpiEvidence`, `EmpiSubject`, `EmpiMaster`; the Q slot's reach test counts sites by owning module directory when that module is mounted, so without a boundary rule these count as reachable | author of the reach check (Phase B wave check) |
| U4 | Any other consumer in repos without a checkout (M5), and whether the registry `runtime: ["marketplace","provider"]` entry is stale | each repo owner; a read-only sweep on a machine with all checkouts |
| U5 | Time-of-check gap between the readiness read and the readiness write (review Q-5) | identity checklist reviewer (not decided here) |
| U6 | Owner label of the qualification models (review Q-1) | identity checklist reviewer |
| U7 | Whether `me/identity` and `partner/empi` prefixes overlap another route family in the generator (T5 will tell) | the E-1 author |
| U8 | Whether two reviewers plus the identity checklist can be seated (risk 3) | coordinator |

## 8. Decision request to the coordinator (class A/B, reversible; the founder is needed only for the D-4 branch where the owner cannot enforce the same auth guards)

| Id | Decision | Recommended | If not |
|---|---|---|---|
| D-1 | Scope of P12-28-E | **Option A**: the whole `EmpiModule` leaves the Marketplace by wiring only; owner serves all 35 routes; amend `AH_C2_P12_28_E_ACCEPTANCE` dependency "W3 link-assurance read op" to "not needed under A" (the readiness op is done) | B or C only with the raw-SQL-zero and 11-table clause explicitly moved out of E (earlier E2 deferral) and a bc owner named |
| D-2 | The 11 patient/partner routes (`me/identity` 5, `partner/empi` 6) | move to the owner with the module, as one unit (they share the service and the `decide` transaction) | keep them on the Marketplace: then option B or C and a link-assurance read op are unavoidable |
| D-3 | Delivery | E-0 (import removal, no flag) and E-1 (slot, flag default OFF) as two Marketplace PRs; builder and two reviewers plus the identity checklist reviewer named by the coordinator; claim the paths first | one PR (not advised: E-0 is independent and can merge at once) |
| D-5 | `EmpiMergeProposal` reach via `organization-registry` (B1) and the reach boundary for shared readiness code (U3) | rule U3 explicitly (shared port handler and fallback count as owner code); for `EmpiMergeProposal` either a small bc change moving the queue count to the owner or an explicit E-A1 narrowing recorded in the D-1 amendment | E-A1 stays unmet and the S5 slot cannot claim it |
| D-4 | Preconditions to turn the flag ON (not to merge) | flag confined to the split Marketplace service env (`marketplace-split.env`), absent from shared `platform.env` and from the owner env (otherwise the owner drops the module and the 35 routes go dark), owner composition answer U1, edge behaviour U2, port remote switch ON for `patient-identity` (name in section 5), the owner enforcing the same Passport partner auth, patient auth and step-up guards as today (if it cannot, the switch weakens a security control and becomes founder-only), then T-A8 re-measure | |

Rollback for A: module flag OFF restores the previous composition without a revert; the edge switch is the existing `KX_KERNEL_OWNER_ROUTE` flag (default off). No data moved, no migration, no DDL.

## 9. Not claimed

Nothing in this note is built, measured or run. No acceptance item E-A1 to E-A8 is met; no AH-C2 criterion is marked MET. Consumers in repos without a local checkout were not read (U4). Line numbers are at the refs listed at the top and may move.
