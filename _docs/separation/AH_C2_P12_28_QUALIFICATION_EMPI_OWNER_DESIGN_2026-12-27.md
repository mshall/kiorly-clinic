# AH-C2 P12-28: qualification and EMPI owner design — call-site inventory for `QualificationEvidence`, `DeviceModel`, `IntegrationProfile` and `EmpiVerifierSource` (raw SQL)

Task **P12-28** of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (W840 row, T-A8 per-role additions; risk **3**, size M `ESTIMATE`, reviewers **2 plus identity checklist**, depends **P12-27, P12-09**). Author `deepseek` (`design-p12-28`, delegated by `lead`), 27 Dec 2026. Inputs: the W832 mapping `_docs/separation/AH_C2_T_A8_14_NEW_RELATIONS_MAPPING_2026-12-27.md`, the P12-28 row of the tasks file, and the Phase B port plan's shapes S1/S5.

**Design only (docs only).** No code, config, flag, gate, migration or test is changed by this deliverable; nothing is run, deployed, merged or measured against a service. No secret, no PHI, no real data. Public-safe: repo-relative paths and pinned git refs only.

**Labels:** `STATIC` / `CODE-READ` (source or document read at the pinned refs below), `PROPOSAL`, `ESTIMATE`, `UNVERIFIED` (not run here, including all runtime and TEST/LIVE behaviour). Nothing here marks an AH-C2 criterion MET. Numbers already in W832 are quoted as input, not re-measured here.

Pinned refs read (Clinic 27 Dec 2026):
- **Clinic** `origin/main` `f6614927cb120afe53788d7400d21fedf999515d` (base of this branch; tasks file at that ref). The claim row, this note and the mailbox ANSWER are the only files this branch adds.
- **Marketplace** `origin/main` `a1884ec89556d13c8c74feab901e849b2621f874`. W832 read the Marketplace at `fc3c6bd533a12fd21369405de693b132e112a98c`; `git diff --name-only fc3c6bd5..a1884ec8` is empty for `apps/api/src/app.module.ts`, `apps/api/src/surgical-care/**`, `apps/api/src/app.setup.ts`, `scripts/ah-c2/probe-set.json` and `libs.lock.json`, so the line numbers below hold at both. `libs.lock.json` still pins `@kiorly/platform` at `e1b680de458255f5a4dbc4cf539656fb6f097a8b` (0.34.0).
- **backend-components (BC)** pin `e1b680de458255f5a4dbc4cf539656fb6f097a8b` (0.34.0) for every source line in sections 2 and 3. Current BC `origin/main` `dc21aa5b83261c18dccf516ce96a7c94c67d9f86` (0.40.0) was read only for the drift and root-exclusion checks: `git diff --stat e1b680de..dc21aa5 -- src/qualification src/empi` is empty, so the qualification and EMPI source is identical at both refs.
- **Dependency state at read.** At Marketplace `a1884ec8`, `apps/api/boundaries/phase-b-waves.json` still lists `DeviceModel` at W1 (owner `comms`), `IntegrationProfile` at W2 and `QualificationEvidence` at W3, and has **no `EmpiVerifierSource` entry**: P12-27 (the manifest correction) is not on `origin/main` at read. The root-exclusion code (`RootExclusion`, `excludedRootReferences`) is in BC `origin/main` `dc21aa5` (`src/service-profile/service-profile.ts:58,105,127,135`) but **not** in the pinned BC `e1b680de` (`selectRoots` has no exclusion parameter at `:42`). BC PR 189's owner-read platform zone is in BC `origin/main` `dc21aa5` (0.40.0), not yet in the Marketplace pin (0.34.0).

## 1. Answer

| Question | Answer at the pinned refs | Label |
|---|---|---|
| Direct production sites touching the 4 relations | **19 = 10 Prisma-delegate calls + 9 raw-SQL statements**; **11 reads + 8 writes**. All are in `@kiorly/platform` source at the pin (`qualification`, `empi`). **0 in Marketplace-own `apps/api/src`.** | STATIC |
| Per relation | `QualificationEvidence` **5** (2 r, 3 w); `DeviceModel` **3** (2 r, 1 w); `IntegrationProfile` **2** (1 r, 1 w); `EmpiVerifierSource` **9** (6 r, 3 w). | STATIC |
| `QualificationService` callers outside `src/qualification` | **0 production callers** in BC or Marketplace. The only caller is `QualificationController`, inside the same module. `QualificationModule` exports no provider (`qualification.module.ts:5`; `qualification-public.ts:1` exports only the module). | STATIC |
| `EmpiService` **source functions** callers outside `src/empi` | **0 production callers** for `listSources`, `registerSource`, `approveSource`, `disableSource` (and `recordEvidence`): only `EmpiController` in the same module calls them. | STATIC |
| `EmpiService` **all methods** callers outside `src/empi` | **1 production call expression** in Marketplace: `apps/api/src/surgical-care/surgical-care.service.ts:575` calls the optional `empi?.identityDowngraded(...)` (import `:18`, constructor `:88`). It reaches `assessWith` `src/empi/empi.service.ts:117`, a raw-SQL join on `EmpiVerifierSource`. | STATIC |
| Are the modules mounted on the Marketplace process today | **Yes, both.** `QualificationModule` is imported at `apps/api/src/app.module.ts:85` and listed in `imports` `:93`. `EmpiModule` is imported at `app.module.ts:10`, listed at `:93`, **and** imported by `SurgicalCareModule` at `apps/api/src/surgical-care/surgical-care.module.ts:4,12` (`SurgicalCareModule` is `@Global()`, `:10`). | STATIC |
| Admin routes exposed on the Marketplace process today | `QualificationController` **6** routes under `/api/v1/admin/qualification`. `EmpiController` **24** routes under `/api/v1/admin/empi`; the source-registry subset is **4** routes. `EmpiModule` also mounts `EmpiPartnerController` + `EmpiMeController`: **11** patient/partner routes under `/api/v1/partner/empi` and `/api/v1/me/identity`. Global prefix from `apps/api/src/app.setup.ts:11,21`. | STATIC |
| Named T-A8 probes | `admin-qualification` = `GET /api/v1/admin/qualification` (`probe-set.json:524-530`) and `admin-empi-sources` = `GET /api/v1/admin/empi/sources` (`probe-set.json:515-521`), both `ops_admin`, module `qualification`/`empi`, wave W3. | STATIC |
| Shape answer | **S5 for `QualificationModule`** is clean (0 external callers, all 6 routes admin, root-only import). **S5 is also the target for the EMPI admin surface, but it cannot be completed inside P12-28 alone**: `EmpiModule` is shared by 35 routes and by patient-flow assessment calls that execute the `EmpiVerifierSource` join on the Marketplace process. Those patient-flow reaches belong to W3 (section 3.4), not to a qualification or source-registry read port. | PROPOSAL |

**One-line conclusion.** Qualification is a clean S5 cut. EMPI source administration has 0 external source-function callers, but `EmpiModule` is mounted for 11 patient/partner link routes and one Marketplace clinical-readiness call, and the shared `assessWith` raw SQL at `src/empi/empi.service.ts:117` joins `EmpiVerifierSource` on those paths; therefore "raw-SQL use of `EmpiVerifierSource` from the Marketplace process: 0" needs the patient-flow reaches moved to the owner under W3 before `EmpiModule` can leave the Marketplace composition. Recommend split delivery: P12-28-Q (Qualification S5) now, P12-28-E (EMPI S5, all 9 raw-SQL sites out) after the W3 read ops exist.

## 2. Call-site inventory (BC pin `e1b680de`, unless marked Marketplace)

### 2.1 Qualification: 10 Prisma-delegate sites in 1 file

All in `src/qualification/qualification.service.ts`. Read = `findMany` / `findUnique`; write = `create` / `upsert` / `updateMany`. No other BC file at the pin uses `deviceModel`, `integrationProfile` or `qualificationEvidence`; no Marketplace `apps/api/src` file uses them (lowercase delegate grep, 0 hits).

| BC line | Enclosing method | Delegate call | R/W | HTTP route reaching it (`qualification.controller.ts`) | Disposition under S5 |
|---|---|---|---|---|---|
| `:15` | `overview` (`:13-32`) | `prisma.deviceModel.findMany` | read | `GET /api/v1/admin/qualification` (controller `:16-17`) | owner serves the same route |
| `:16` | `overview` | `prisma.integrationProfile.findMany` | read | same `GET /admin/qualification` | owner serves the same route |
| `:17` | `overview` | `prisma.qualificationEvidence.findMany` | read | same `GET /admin/qualification` | owner serves the same route |
| `:36` | `addDevice` (`:34-41`) | `prisma.deviceModel.create` | write | `POST /api/v1/admin/qualification/devices` (`:19-20`) | owner serves the same route |
| `:46` | `setProfile` (`:43-47`) | `prisma.integrationProfile.upsert` | write | `PUT /api/v1/admin/qualification/integrations/:key` (`:22-23`) | owner serves the same route |
| `:53` | `record` (`:49-55`) | `prisma.deviceModel.findUnique` | read | `POST /api/v1/admin/qualification/evidence` (`:25-26`) | owner serves the same route |
| `:54` | `record` | `prisma.qualificationEvidence.create` | write | same `POST /admin/qualification/evidence` | owner serves the same route |
| `:60` | `approve` (`:57-63`) | `prisma.qualificationEvidence.updateMany` | write | `POST /api/v1/admin/qualification/evidence/:id/approve` (`:28-29`, `@StepUp`) | owner serves the same route; maker-checker `:59` stays |
| `:67` | `revoke` (`:65-70`) | `prisma.qualificationEvidence.updateMany` | write | `POST /api/v1/admin/qualification/evidence/:id/revoke` (`:31-32`) | owner serves the same route |
| `:76` | `row` (`:75-79`, private) | `prisma.qualificationEvidence.findUnique` | read | called from `approve` `:58` and `revoke` `:66` (and returns at `:62`, `:69`) | owner serves the same routes |

Totals: `QualificationEvidence` 5 (2 r + 3 w), `DeviceModel` 3 (2 r + 1 w), `IntegrationProfile` 2 (1 r + 1 w) = **10 (5 r + 5 w)**.

`QualificationController` (`@Controller('admin/qualification')`, `:12`) has **6 handlers**, all admin:

| Route under `/api/v1` | Access (`qualification.controller.ts`) | Service method |
|---|---|---|
| `GET /admin/qualification` | `@Roles('super_admin','ops_admin','support')` `:16` | `overview` `:17` |
| `POST /admin/qualification/devices` | `@Roles('super_admin','ops_admin')` `:19` | `addDevice` `:20` |
| `PUT /admin/qualification/integrations/:key` | `@Roles('super_admin','ops_admin')` `:22` | `setProfile` `:23` |
| `POST /admin/qualification/evidence` | `@Roles('super_admin','ops_admin')` `:25` | `record` `:26` |
| `POST /admin/qualification/evidence/:id/approve` | `@Roles('super_admin','ops_admin')` + `@StepUp()` `:28` | `approve` `:29` |
| `POST /admin/qualification/evidence/:id/revoke` | `@Roles('super_admin','ops_admin')` `:31` | `revoke` `:32` |

No non-admin route exists in `QualificationModule`. There is no `QualificationService` reference in BC outside `src/qualification` and none in Marketplace source; Marketplace only imports the module (`app.module.ts:85`).

### 2.2 EMPI verifier source: 9 raw-SQL statements in 2 files (no Prisma delegate)

`EmpiVerifierSource` has no Prisma model (unmanaged table; W832). `empiVerifierSource.` delegate grep = 0 hits in BC and Marketplace; all access is raw SQL. Statements below are the complete non-test set at BC `e1b680de`.

| BC file:line | Enclosing method | SQL on `EmpiVerifierSource` | R/W | Route or caller that executes it | Disposition |
|---|---|---|---|---|---|
| `src/empi/empi.service.ts:117` | `assessWith` (`:116-123`) | `SELECT e.* FROM "EmpiEvidence" e JOIN "EmpiVerifierSource" s ... WHERE s."status"='ACTIVE' ...` | read | shared assessment path; reach matrix in 2.3 and 3.4 | owner only; patient/partner reaches need W3 owner read ops |
| `src/empi/empi.service.ts:135` | `recordEvidence` (`:125-152`) | `SELECT "allowedKinds","allowedMethods","holderBindingAllowed","status" ... FOR SHARE` | read (lock) | `POST /api/v1/admin/empi/masters/:kupid/evidence` (`empi.controller.ts:66-74`) | owner serves the same route |
| `src/empi/empi.service.ts:181` | `listSources` (`:180-182`) | `SELECT * FROM "EmpiVerifierSource" ORDER BY "createdAt" DESC LIMIT 200` | read | `GET /api/v1/admin/empi/sources` (`empi.controller.ts:45-47`; probe `admin-empi-sources`) | owner serves the same route |
| `src/empi/empi.service.ts:192` | `registerSource` (`:184-198`) | `INSERT INTO "EmpiVerifierSource" ... ON CONFLICT ("sourceRef") DO NOTHING` | write | `POST /api/v1/admin/empi/sources` (`:49-56`, `@StepUp`) | owner serves the same route |
| `src/empi/empi.service.ts:202` | `approveSource` (`:200-210`) | `SELECT "status","createdBy" ... FOR UPDATE` | read (lock) | `POST /api/v1/admin/empi/sources/:sourceRef/approve` (`:58-60`, `@StepUp @SuperAdminOnly`) | owner serves the same route; maker-checker `:204` stays |
| `src/empi/empi.service.ts:206` | `approveSource` | `UPDATE "EmpiVerifierSource" SET "status"='ACTIVE', ...` | write | same approve route | owner serves the same route |
| `src/empi/empi.service.ts:219` | `disableSource` (`:216-229`) | `SELECT "status" ... FOR UPDATE` | read (lock) | `POST /api/v1/admin/empi/sources/:sourceRef/disable` (`:62-64`, `@StepUp @SuperAdminOnly`) | owner serves the same route |
| `src/empi/empi.service.ts:222` | `disableSource` | `UPDATE "EmpiVerifierSource" SET "status"='DISABLED', ...` | write | same disable route | owner serves the same route |
| `src/empi/empi-resolution.service.ts:22` | `queue` (`:19-31`) | `SELECT "sourceRef","createdAt" ... WHERE "status"='PENDING' ...` | read | `GET /api/v1/admin/empi/queue` (`empi.controller.ts:102-104`) | admin-only; include in the P12-28 admin cut (finding F-3) |

Totals for `EmpiVerifierSource`: `empi.service.ts` **8** (5 r + 3 w) and `empi-resolution.service.ts` **1** read = **9 (6 r + 3 w)**. Three of the six reads are locking reads (`:135` FOR SHARE, `:202` and `:219` FOR UPDATE).

**Correction to the W832 line list.** W832 row 7 lists `empi.service.ts:117,135,181,192,202,206,219` and `empi-resolution.service.ts:22` = 8 lines. The UPDATE at **`empi.service.ts:222`** in `disableSource` is also a real statement on `EmpiVerifierSource`; the true count is **9**. Nothing else is omitted.

`EmpiService` has no SQL on `EmpiVerifierSource` outside these lines: methods `createMaster`, `audit`, `requireMaster`, `unlink`, `resolve`, `listProposals` and `decide` do not touch it directly or transitively through the methods above (STATIC control-flow read of `empi.service.ts:84-355`). `EmpiResolutionService` touches the table only at `:22`.

### 2.3 Which of the 24 admin EMPI routes reach `EmpiVerifierSource`

`EmpiController` is `@Controller('admin/empi')` `@OpsOnly()` (`empi.controller.ts:32-33`) with **24 handlers** (`grep '@(Get|Post|Put|Patch|Delete)'` = 24). **12 reach** the table (directly or transitively):

| Admin route under `/api/v1/admin/empi` | Controller → method | Site(s) reached |
|---|---|---|
| `GET /masters/:kupid/assurance` | `:41-43` → `assess` | `assess :98-101` → `assessWith :117` |
| `GET /sources` | `:45-47` → `listSources` | `:181` (probe `admin-empi-sources`) |
| `POST /sources` | `:49-56` → `registerSource` | `:192` |
| `POST /sources/:sourceRef/approve` | `:58-60` → `approveSource` | `:202`, `:206` |
| `POST /sources/:sourceRef/disable` | `:62-64` → `disableSource` | `:219`, `:222`; also `:117` via `downgrade :167-168` → `assessWith` for each affected identity (`:227`) |
| `POST /masters/:kupid/evidence` | `:66-74` → `recordEvidence` | `:135`; `:117` via `assessWith :150` |
| `POST /evidence/:evidenceId/revoke` | `:76-78` → `revokeEvidence` | `:117` via `downgrade :163` → `:168` |
| `POST /masters/:kupid/documents` | `:80-84` → `bindDocument` | `:117` via `assessWith :266` |
| `POST /mappings` | `:86-90` → `linkLocal` | `:117` via `assessWith :236` |
| `GET /queue` | `:102-104` → `EmpiResolutionService.queue` | `empi-resolution.service.ts:22` |
| `POST /migration/dry-run` | `:122-124` → `EmpiResolutionService.dryRun` → `classify` | `assess` `empi-resolution.service.ts:100` → `:117` for candidate identities |
| `POST /migration/apply` | `:126-128` → `EmpiResolutionService.apply` | `assessWith` `empi-resolution.service.ts:127` → `:117` |

The other **12 admin routes do not reach** `EmpiVerifierSource`: `POST /masters`, `POST /mappings/:mappingId/revoke`, `POST /mappings/resolve`, `POST /mappings/:mappingId/suspend`, `POST /mappings/:mappingId/reinstate`, `POST /masters/:kupid/suspend`, `POST /masters/:kupid/reinstate`, `POST /migration/:runId/rollback`, `GET /proposals`, `POST /proposals`, `POST /proposals/:proposalId/approve`, `POST /proposals/:proposalId/reject`.

`EmpiPartnerController` (6 routes under `partner/empi`) and `EmpiMeController` (5 routes under `me/identity`) are in the same `EmpiModule` (`empi-link.controller.ts:31-76`; 11 route decorators total). Their reach on `EmpiVerifierSource` is in section 3.4.

### 2.4 No other production sites

| Tree | Search | Result | Label |
|---|---|---|---|
| BC pin `e1b680de` | `deviceModel` / `integrationProfile` / `qualificationEvidence` (all tracked, excluding `src/model-databases.json`) | only the 10 lines of `qualification.service.ts` | STATIC |
| BC pin `e1b680de` | `EmpiVerifierSource` (all tracked) | only the 9 lines of section 2.2 | STATIC |
| BC pin `e1b680de` | `QualificationService`, `EmpiService` outside their modules | 0 production references | STATIC |
| Marketplace `a1884ec8` | same five patterns in `apps/api` | own `src`: 0; only boundary manifests, generated registries, Prisma schema/migrations and split baseline SQL mention `EmpiVerifierSource` (`apps/api/boundaries/data-split.json:636`, `table-database-map.json:26`, `prisma/migrations/20270522090000_empi_service/migration.sql:4`, `20270602090000_empi_source_admin/migration.sql:4`, `prisma/split/platform/unmanaged/empi.sql:143`, baseline copy); these are definitions, not call sites | STATIC |
| Marketplace `a1884ec8` | `QualificationService`, `QualificationModule`, `qualification-public` | only `QualificationModule` imported in `apps/api/src/app.module.ts:85,93`; the other `QualificationService` hits are the unrelated Marketplace-local `ReferralQualificationService` (growth/referral) | STATIC |
| Marketplace `a1884ec8` | `EmpiService` / `EmpiModule` / `empi-public` in production `apps/api/src` | imports `app.module.ts:10,93`; `surgical-care.module.ts:4,12`; service import/ctor/call `surgical-care.service.ts:18,88,575` (sections 3.1-3.3) | STATIC |

### 2.5 Test-only call sites (not production callers; affected by the cut)

Five Marketplace test files reference the target services or routes (STATIC grep at `a1884ec8`):

| Test file | How it reaches the targets | Consequence of an S5 cut |
|---|---|---|
| `apps/api/test/qualification.int.spec.ts` | HTTP `/api/v1/admin/qualification` (`:6`, 2 test cases, maker-checker / role checks) | must run against the owner route or move to the owner test suite; assertions unchanged |
| `apps/api/test/empi-http.int.spec.ts` | HTTP `/api/v1/admin/empi` (`:14`) incl. OpenAPI response checks | retarget/move with the admin EMPI slice |
| `apps/api/test/empi-linking.int.spec.ts` | HTTP admin `/api/v1/admin/empi`, partner `/api/v1/partner/empi`, me `/api/v1/me/identity` (`:9`) | splits with the owner/admin vs patient-flow decision |
| `apps/api/test/empi-service.int.spec.ts` | constructs `new EmpiService(c1)` against PrismaClient (`:3-33`) and calls `recordEvidence` | test-only direct SQL; move with owner tests or keep only against the owner database; not a production caller |
| `apps/api/test/empi-integrity.int.spec.ts` | constructs `new EmpiService(c1)` (`:3-19`) and calls `registerSource`, `approveSource`, `disableSource`, `recordEvidence` (`:13,20,35,135-166`) | same; retains maker-checker/assessor invariants at the owner |

## 3. Callers outside the modules and mounted state

### 3.1 Composition at Marketplace `a1884ec8`

| Module | Imported in Marketplace | Controllers and routes | Providers / exports | Production references outside the module dir |
|---|---|---|---|---|
| `QualificationModule` (BC `src/qualification/qualification.module.ts:5`) | `apps/api/src/app.module.ts:85` (`@kiorly/platform/qualification/qualification-public`), in `imports` `:93` | `QualificationController`: **6** routes under `admin/qualification` | provider `QualificationService`; not exported | **0** in BC pin or Marketplace own source (only the module import above) |
| `EmpiModule` (BC `src/empi/empi.module.ts:9`) | `apps/api/src/app.module.ts:10,93` **and** `apps/api/src/surgical-care/surgical-care.module.ts:4,12` (`SurgicalCareModule`, `@Global()` at `:10`) | `EmpiController`: **24** routes under `admin/empi`; `EmpiPartnerController` **6** under `partner/empi`; `EmpiMeController` **5** under `me/identity`; **35 total** | providers `EmpiService`, `EmpiLinkService`, `EmpiResolutionService`; exports `EmpiService` | **1** production call expression outside `src/empi`: `surgical-care.service.ts:575` on `EmpiService.identityDowngraded` (import `:18`, optional ctor `:88`) |

Global prefix: `apps/api/src/app.setup.ts:11` (`API_PREFIX = 'api/v1'`), applied at `:21`. Both modules are therefore instantiated and their controllers are registered on the Marketplace process at the pinned refs. `0` callers outside a module does **not** mean the module is unmounted: the controllers live inside the module and are reached by HTTP probes through the Marketplace process.

### 3.2 `EmpiService` source functions and the one external caller

| `EmpiService` method | Direct `EmpiVerifierSource` sites | Callers outside `src/empi` (production) | Callers inside the module |
|---|---|---|---|
| `listSources` `:180-182` | `:181` read | **0** | `EmpiController.sources` `:47` |
| `registerSource` `:184-198` | `:192` write | **0** | `EmpiController.registerSource` `:52` |
| `approveSource` `:200-210` | `:202` r, `:206` w | **0** | `EmpiController.approveSource` `:60` |
| `disableSource` `:216-229` | `:219` r, `:222` w; `:117` via `downgrade` per affected identity `:227` | **0** | `EmpiController.disableSource` `:64` |
| `recordEvidence` `:125-152` | `:135` r; `:117` via `assessWith :150` | **0** | `EmpiController.evidence` `:69` |
| `assessWith` `:116-123` (and `assess :98-101` which calls it) | `:117` read | **0 direct calls**; reached transitively from the one external caller below | `EmpiController.assurance` `:43`; `recordEvidence :150`; `downgrade :168`; `bindDocument :266`; `EmpiLinkService.identity :147`; `EmpiLinkService.decide :170`; `EmpiResolutionService.classify :100`; `EmpiResolutionService.apply :127` |
| `identityDowngraded` `:107-114` | `:117` via `assessWith :113` | **1**: Marketplace `apps/api/src/surgical-care/surgical-care.service.ts:575` | none in `src/empi` |
| `EmpiResolutionService.queue` | `empi-resolution.service.ts:22` read | **0** production references anywhere outside `src/empi` (class not exported from `empi-public.ts`, not injected anywhere else) | `EmpiController.queue` `:104` only |

`EmpiResolutionService` is injected only by `EmpiController` (constructor `empi.controller.ts:35`); its methods are called only from the six admin controller handlers (`:104,108,112,116,120,124,128,132`). It has **no patient-flow caller** at the pin.

### 3.3 The external caller: surgical-care readiness

`apps/api/src/surgical-care/surgical-care.service.ts`:

- `:18` imports `EmpiService` from `@kiorly/platform/empi/empi-public`;
- `:88` injects it as `@Optional() private readonly empi?: EmpiService`;
- `:575` evaluates `patientIdentityVerified: ver.identityVerified === true && !(row.patientSub && (await this.empi?.identityDowngraded(tx, row.patientSub)))` inside `assertReadinessEvidence` (`:562-590`);
- `assertReadinessEvidence` is called by `approveMedicalReadiness` (`:538-542`) and `advanceProcedurePhase` (`:1200,1208`) — patient clinical-readiness flows on the Marketplace process.

`@Optional()` matters: removing `EmpiModule` from the Marketplace graph without replacing this call makes `this.empi` `undefined`; the `&&` branch then never runs, so a person whose identity was suspended or whose verification was withdrawn/expired is no longer rejected by the `patientIdentityVerified` term. That would silently weaken a clinical readiness gate, not merely move a read. The call must first be replaced by an owner read op on `patient-identity` (W3 decision; see 4.1), then the module import can be removed.

### 3.4 Patient and partner flows that execute the `EmpiVerifierSource` join

| Flow (Marketplace route / caller) | Controller line | Path to `EmpiVerifierSource` | Scope |
|---|---|---|---|
| `GET /api/v1/me/identity` | `empi-link.controller.ts:63-64` → `EmpiLinkService.identity` (`empi-link.service.ts:144-149`) | `empi.assess(s.kupid)` `:147` → `EmpiService.assess` `:98-101` → `this.assessWith(this.db, kupid)` `:100` → SQL `:117` | patient flow (out of P12-28 per row; needs owner op) |
| `POST /api/v1/me/identity/link-requests/:id` (approve branch only) | `empi-link.controller.ts:69-70` → `EmpiLinkService.decide` (`empi-link.service.ts:157-180`) | `empi.assessWith(u.tx, survivor)` `:170` → SQL `:117`; the deny branch returns at `:165` before any assessment | patient flow (out of P12-28; needs owner op) |
| Marketplace surgical care: `approveMedicalReadiness` / `advanceProcedurePhase` | `surgical-care.service.ts:538-542`, `:1200,1208` → `assertReadinessEvidence` `:562-590` | `empi?.identityDowngraded(...)` `:575` → `EmpiService.identityDowngraded` `:107-114` → `assessWith` `:113` → SQL `:117` | patient clinical flow; the **actual** external `EmpiService` caller; belongs in W3 scope or a named follow-up |
| Partner `/api/v1/partner/empi/*` (6 routes) | `empi-link.controller.ts:31-55` → `EmpiLinkService.requestLink/providerRequest/resolve/list/providerChange` | no `assess`/`assessWith` call in these paths (resolve uses `empi.resolve` `:254-262`, which reads mappings, not `EmpiVerifierSource`); 0 reaches | moves with the module only if the partner surface moves; no table reach today |
| Other `EmpiMeController` routes: `GET /me/identity/link-requests`, `GET /me/identity/links`, `POST /me/identity/links/:mappingId/revoke` | `empi-link.controller.ts:66-76` → `EmpiLinkService.myRequests/myLinks/withdraw` | no `assess`/`assessWith`; 0 reaches | same |

So the patient-flow reaches of `EmpiVerifierSource` are **3 call paths** (two under `/me/identity`, one through surgical care), all executing SQL `empi.service.ts:117`. Admin routes in 2.3 are the other reach.

## 4. Owner design and recommendation (PROPOSAL)

### 4.1 Decision rule applied

| Candidate | External production callers | Mounted today | Workload | Recommended shape |
|---|---|---|---|---|
| `QualificationService` over `QualificationEvidence`, `DeviceModel`, `IntegrationProfile` | **0** | yes, one root (`app.module.ts:85,93`) | 6 admin routes: 5 reads + 5 writes (delegate) | **S5.** Remove `QualificationModule` from the Marketplace business composition; the owner process keeps mounting it and serves `/api/v1/admin/qualification/*` (6 routes). No new port, no data change. |
| `EmpiService` source registry over `EmpiVerifierSource` | **0** for source functions | yes, two roots (`app.module.ts:10,93`; `surgical-care.module.ts:4,12`) | 4 source routes (read + 3 writes) among 24 admin EMPI routes | **S5 target** for the admin EMPI surface; conditional on the patient-flow reaches being moved (below). |
| `EmpiService.identityDowngraded` called by surgical care | **1** call expression | yes | read-only boolean; reaches SQL `:117` | **S1 read op on the existing `patient-identity` port**, scoped under W3 P12-10/P12-11 (owner computes the downgraded check; returns a derived boolean only; no evidence or source registry row crosses the wire). Not a qualification port; contract named by the W3 design, not decided here. |
| `EmpiLinkService.identity` / `decide` patient-link flows | inside `EmpiModule` | yes | read-only assurance assessment reaches SQL `:117` | W3 P12-09..14: owner read op(s) on `patient-identity` (derived assurance level only) or owner-served patient-link path; do not decide the contract in P12-28. |
| `EmpiResolutionService.queue` | **0** | yes, as a provider of `EmpiModule` | admin `GET /admin/empi/queue` only | include in the P12-28 admin EMPI cut. It is not a patient-flow caller (finding F-3). |

**Why not S1 for qualification.** There are 0 external readers of `QualificationService`, and every route is admin with 5 delegate writes (`create`, `upsert`, `updateMany`). A read-only qualification port would carry no caller and none of the writes; the maker-checker approvals (`approve` `:59`, `approveSource` `:204`) and `@StepUp` checks must stay with the owner. S5 is the honest shape.

**Why EMPI cannot be a clean single-module S5 inside P12-28.** `EmpiModule` is one Nest module with three controllers and three providers (`empi.module.ts:9`). Its admin controller (`EmpiController`, 24 routes) shares `EmpiService` with `EmpiLinkService` (patient/partner routes) and with Marketplace `SurgicalCareService`. The `assessWith` join at `:117` runs in `assess` (`:100`), `recordEvidence` (`:150`), `downgrade` (`:168`), `bindDocument` (`:266`), `identityDowngraded` (`:113`) and the two patient-link calls (`:147`, `:170`). Removing only the admin controller does not remove `:117` from Marketplace-mounted code; removing `EmpiModule` entirely breaks the 11 patient/partner routes and the optional readiness call, and would weaken the gate until the owner ops exist.

### 4.2 Options for the EMPI part

| Option | What moves | Meets the two admin probes | Meets "raw-SQL use of `EmpiVerifierSource` from the Marketplace process: 0" | Assessment |
|---|---|---|---|---|
| **E1 (recommended end state)** Full `EmpiModule` owner-served after W3 read ops | W3 adds the `patient-identity` read ops; Marketplace stops injecting `EmpiService` in surgical care and stops calling `assess`/`assessWith` in `EmpiLinkService`; then `EmpiModule` is removed from `app.module.ts:10,93` and `surgical-care.module.ts:4,12`; all 35 EMPI routes are answered by the owner process (or patient/partner paths are routed as W3 decides) | yes (owner serves the 24 admin routes incl. both probes) | **yes** once every path of 3.4 is owner-side: all 9 raw-SQL sites leave the Marketplace composition | Needs W3 P12-09..14 scope plus P12-28; larger than one M; honest path to full acceptance |
| E2 Interim: owner-only admin EMPI controller slice | BC splits `EmpiController` (+ `EmpiResolutionService` and the admin-only source methods) into an owner-only module and removes it from `EmpiModule`; Marketplace keeps `EmpiModule` for patient/partner flows | yes for the named admin routes, if the owner serves the slice | **no**: `EmpiLinkService.identity/decide` (`:147,:170`) and `SurgicalCareService:575` still reach `:117` on Marketplace; the code remains in the Marketplace composition | Only if the coordinator explicitly defers the raw-SQL-zero clause to the W3 follow-up; cannot claim the row's acceptance |
| E3 Minimal: move only the 4 `/admin/empi/sources*` routes | Same controller slice limited to source handlers | named `admin-empi-sources` only | no (same as E2; plus `approveSource` etc. share `EmpiService`) | Not recommended; creates a partial controller split for no acceptance gain |

**Recommendation.** Adopt **S5 for `QualificationModule`** and deliver it first as **P12-28-Q**. Adopt **S5 as the target for the admin EMPI surface** (E1) and split the EMPI delivery as **P12-28-E**, explicitly depending on the W3 owner read ops for the 3 patient-flow paths of 3.4. Do not open a qualification read port and do not count `EmpiService` source functions as having external callers: the one external caller is the surgical-care boolean read, which is an identity-port read for W3.

### 4.3 Proposed PR split and wiring (ESTIMATE; not opened here)

| Step | Repo / PR (PROPOSAL) | Change | Size ESTIMATE | Why / dependency |
|---|---|---|---|---|
| Q | Marketplace wiring only (no BC source change; `libs.lock.json` pin bump to a BC release that includes root exclusion) | Exclude `QualificationModule` from the Marketplace business composition using the service-profile/root-exclusion mechanism (the mechanism exists in BC `origin/main` `dc21aa5` `service-profile.ts:58,105,127,135`; **not** in pinned 0.34.0). Keep the owner process mounting it. Add the edge route rule for `^/api/v1/admin/qualification(/.*)?$` (6 routes) to the route-ownership map; regenerate route/module inventories with the repo generators, never hand-edit. Retarget or move `qualification.int.spec.ts` to the owner suite. Add module-graph + route-parity tests. | S | Clean S5; needs P12-27 (wave metadata) on main and the BC pin that also unblocks P12-02/P12-06/P12-07. No payload, DTO, field or evidence content changes; no migration. Rollback = restore the route rule and remove the exclusion. |
| E-W3 | W3 rows P12-10/P12-11/P12-14 (not P12-28) | Add owner read op(s) on `patient-identity` for the surgical-care downgraded boolean and the link-flow assurance level (derived values only); switch `surgical-care.service.ts:575` and `EmpiLinkService.identity/decide` to those ops; decide where `/me/identity/*` and `/partner/empi/*` are served | M (W3) | Must land before E; the `@Optional()` injection must not be removed before the replacement op exists (3.3) |
| E | BC + Marketplace wiring | Remove `EmpiModule` from `app.module.ts:10,93` and `surgical-care.module.ts:4,12`; owner process keeps `EmpiModule` (or an owner-only admin slice if the owner keeps only platform modules — UNVERIFIED topology); edge rules for `/api/v1/admin/empi/*` (24 routes) and the patient/partner EMPI paths as W3 decides (6 + 5); move/retarget the 4 EMPI integration tests and add the graph/static-zero tests. | M–L | After E-W3; closes all 9 raw-SQL sites and the 24 admin routes on the Marketplace process. If coordinator prefers a smaller interim, E2 can land earlier only with the raw-SQL-zero clause explicitly moved to the W3 follow-up (not claimed by P12-28). |

Service-profile detail (PROPOSAL, not applied): the marketplace business role should not select `QualificationModule` or `EmpiModule` as active roots. At BC `origin/main`, `createServiceModule` refuses an exclusion still imported by a mounted root (`excludedRootReferences` error, `service-profile.ts:105,134-135`). For Q this is satisfied because only `app.module.ts` imports `QualificationModule`; for E the blocking importer is `SurgicalCareModule` (`surgical-care.module.ts:12`), which must lose the import in the same PR as its service stops using `EmpiService`. At the pinned BC 0.34.0 this exclusion mechanism does not exist; the exact release/version to pin is UNVERIFIED until the Marketplace pin bump is prepared.

## 5. Tests and acceptance (all future; UNVERIFIED here)

| Task row clause | Proposed evidence after Q + E | Label now |
|---|---|---|
| Class A for the mechanism | No rule, flag, gate or classification changed; only which process mounts the controllers and which owner route answers. Clinical evidence and approval content untouched. | PROPOSAL |
| Direct delegate and raw-SQL use of the 4 relations from the Marketplace process: **0** | **Q:** module-graph test on the Marketplace business role shows `QualificationModule` inactive and 0 `QualificationController`/`QualificationService` instances; static scan of the Marketplace composition shows 0 of the 10 delegate sites mounted. **E:** same graph test shows `EmpiModule` inactive (both importers gone) and 0 `EmpiController`/`EmpiLinkService`/`SurgicalCareService` assessment path; scan shows 0 of the 9 raw-SQL sites reachable. Because the `@kiorly/platform` package also contains owner-only modules, count reachability from the mounted roots (module graph), not a raw text grep of the whole tarball. | UNVERIFIED (design only) |
| The 4 relations missing in **0 of 3 runs** | After Q + E, rerun T-A8 per-role union (3 runs, 45 s settle) and compare the measured union against the W832 baseline digest `90941009a50c` (35 missing). W832's input lists all four among the per-role missing relations; it is not re-measured here. A run is valid only when both modules are absent from the Marketplace process and the owner serves the routes. | UNVERIFIED / input STATIC |
| The 2 admin probes **0 of 2 answer 5xx** | `admin-qualification` (`GET /api/v1/admin/qualification`) and `admin-empi-sources` (`GET /api/v1/admin/empi/sources`) answer the same success class through the owner; a probe pair (Marketplace edge → owner) shows equal status class for anonymous/ops_admin/support as the route's existing guards allow. Existing role/StepUp/SuperAdmin exceptions are preserved at the owner. | UNVERIFIED |
| No new identifying or clinical field crosses a port; evidence and approval content unchanged | Q adds no port and no response field. E's identity-port ops return only derived non-identifying values (a boolean downgraded flag; an assurance level already computed by the owner) and never `EmpiVerifierSource` rows, `allowedKinds`/`allowedMethods`, evidence rows or approval text. `QualificationController`/`QualificationService` DTOs and `EmpiController` DTOs are unchanged. Maker-checker (`qualification.service.ts:59`; `empi.service.ts:204`) and `@StepUp`/`@SuperAdminOnly`/`@OpsOnly` checks stay at the owner. | PROPOSAL / STATIC design property |

Additional future test cases (names PROPOSAL):

1. `service-profile` graph unit test: Marketplace business selection excludes `QualificationModule`; owner/all selection includes it; 6 qualification routes present on owner, 0 on business. After E: excluding `EmpiModule` while `SurgicalCareModule` still imports it must fail with the `excludedRootReferences` message — a red test that pins the blocker until the import is removed.
2. Static reach test: count `deviceModel`/`integrationProfile`/`qualificationEvidence` delegate calls in mounted marketplace source = 0; count raw statements containing `"EmpiVerifierSource"` reachable from the mounted graph = 0 after E; baseline today is 10 and 9 (section 1).
3. Owner behaviour parity: retarget `qualification.int.spec.ts` (2 cases: maker-checker approval/revoke; mocked integration cannot look live; role enforcement) to the owner process; keep `empi-integrity.int.spec.ts` and `empi-service.int.spec.ts` owner-side, including source maker-checker, evidence revocation, and disable-source re-assessment. No assertions weakened or skipped.
4. Source-route response parity: `GET /admin/empi/sources` returns the same array shape at the owner; `GET /admin/qualification` returns the same devices/integrations object; write routes keep their status codes (`201`, `200`, `409` on duplicate device/source, `403 SECOND_PERSON_REQUIRED`, `403 MAKER_CHECKER_REQUIRED`).
5. Identity checklist (future reviewer): authn/authz and step-up preserved; maker-checker preserved; no raw registry rows returned to Marketplace; audit rows (`SOURCE_REGISTERED/APPROVED/DISABLED`, `EVIDENCE_RECORDED/REVOKED`) still committed in the same owner transaction (`empi.service.ts:195,207,223,149,162`); no new identifying or clinical field on any wire; no data migration.

## 6. Findings that change the brief

| Id | Finding | Evidence (STATIC) | Effect |
|---|---|---|---|
| F-1 | Both modules are **mounted today**, despite 0 external callers. "0 callers = modules not mounted" is not the current state. | `apps/api/src/app.module.ts:85,93` for `QualificationModule`, `:10,93` for `EmpiModule`; `surgical-care.module.ts:4,12` | P12-28 must be a wiring cut, not a confirmation of an existing unmount; the two probes are reached through the Marketplace process today. |
| F-2 | W832's line list omits `empi.service.ts:222` (`disableSource` UPDATE). True count is 9 raw-SQL statements, not 8. | grep at `e1b680de`; section 2.2 | Update the row/mapping count when the coordinator edits the tasks file; acceptance "raw-SQL use: 0" must cover all 9. |
| F-3 | The row's carve-out `empi-resolution.service.ts` is **admin-only**, not a patient-flow file: it is injected only by `EmpiController` (`:35`) and its only `EmpiVerifierSource` line `:22` is reached by `GET /admin/empi/queue` (`:104`). The real patient-flow reaches are `empi.service.ts` `:117` via `empi-link.service.ts:147,170` and Marketplace `surgical-care.service.ts:575`. | sections 3.2-3.4 | Include `empi-resolution.service.ts` in the P12-28 admin cut; add the actual patient-flow reaches to W3 P12-09..14 (or a named follow-up row). Otherwise the carve-out excludes the wrong file and leaves the real reaches on Marketplace. |
| F-4 | `EmpiModule` cannot be root-excluded while `SurgicalCareModule` imports it; and the call there is `@Optional()`, so simply removing the import makes the clinical readiness check silently skip the downgrade term. | `surgical-care.module.ts:10-12`; `surgical-care.service.ts:88,575,562-590,538-542,1200-1208`; BC origin/main `service-profile.ts:105,134-135` | Any E wiring PR must land the owner read op and change the service call in the same or earlier PR; no "remove import and see" step. |
| F-5 | Root exclusion (the mechanism P12-02/P12-07 rely on) is not in the pinned BC 0.34.0; it is in BC origin/main 0.40.0. | BC pin `service-profile.ts:42,52,78` vs origin/main `:58,105,127,135`; Marketplace `libs.lock.json` platform ref `e1b680de` 0.34.0 | Wiring PR must ride a Marketplace pin bump to a BC release that includes the mechanism; the exact release is for the pin-bump PR/merge queue (UNVERIFIED). P12-09's PLATFORM zone is similarly post-0.34.0. |
| F-6 | Five Marketplace test files hit the targets: 3 HTTP test files (`qualification`, `empi-http`, `empi-linking`) and 2 direct `new EmpiService(c1)` integration files (`empi-service`, `empi-integrity`). | section 2.5 | Retarget/move them to the owner suite in the wiring PR; they are not production callers but will fail if modules are excluded without test updates. |
| F-7 | `EmpiVerifierSource` has no Prisma delegate (unmanaged table). A `ZoneReads`/delegate allow-list cannot cover it; any patient read that stays must be a named domain op returning derived values. | W832; grep `empiVerifierSource.` = 0; section 2.2 | The S1 read op proposed for surgical care cannot be a generic table read; it should compute the boolean on the owner. |
| F-8 | `assessWith :117` is a shared chokepoint: `assess`, `recordEvidence`, `downgrade` (revoke/disable), `bindDocument`, `identityDowngraded`, and the two patient-link calls all funnel through it. Moving only the four source-admin functions cannot make raw-SQL use zero while patient flows keep calling `assess`/`assessWith`. | `empi.service.ts:100,113,150,163-168,170,227,266`; `empi-link.service.ts:147,170` | E1 must move the patient-flow assessment out first; E2/E3 cannot claim raw-SQL zero. |
| F-9 | `QualificationModule` is clean: 0 external callers, provider not exported, root-only import, all 6 routes admin. `EmpiService`'s only external production caller is the surgical-care boolean read. | sections 2.1, 3.1-3.3 | Q can land independently and early; EMPI needs the W3 hand-off. |

## 7. Decisions requested from the coordinator (class A unless noted)

| Id | Decision | Recommendation |
|---|---|---|
| D-01 | Shape for `QualificationEvidence`, `DeviceModel`, `IntegrationProfile` | **Adopt S5** for `QualificationModule` (6 admin routes owner-served; no qualification read port). |
| D-02 | EMPI admin surface scope | **Adopt S5** for the whole admin EMPI surface (`EmpiController` 24 routes + `EmpiResolutionService` + the admin-only source functions), not only the 4 `/admin/empi/sources*` routes, because they share one controller and one service; the owner keeps their DTOs, roles and maker-checker. |
| D-03 | The 3 patient-flow reaches of `EmpiVerifierSource` | Add them to W3 P12-09..14 scope: surgical-care `identityDowngraded` becomes a boolean read op on `patient-identity`; the two `/me/identity` link flows use an owner assurance read op or owner-served path. P12-28-E waits for this. If the coordinator prefers a separate row, create one follow-up task (e.g. next free P12 id) and mark P12-28 PARTIAL until it lands. |
| D-04 | Row/mapping corrections | Correct W832 row 7 and tasks row P12-28: 9 raw-SQL sites (add `empi.service.ts:222`); move `empi-resolution.service.ts:22` out of the patient-flow carve-out (admin-only) and name the real patient-flow files. Docs/metadata change only. |
| D-05 | Delivery shape | Accept a split: P12-28-Q (Qualification S5, S) now; P12-28-E (EMPI S5 after W3, M–L) later; do not claim the row complete after Q alone. If a single PR is required, it cannot be honestly marked M or meet raw-SQL-zero without the W3 ops. |
| D-06 | Interim E2? | Only if a partial result is wanted before W3: allow an owner-only admin EMPI controller slice for the two named probes, with the raw-SQL-zero clause explicitly carried to the W3 follow-up. Default recommendation is not to split the controller without moving the patient flows (E1). |

## 8. Not claimed, and limits of this note

- No code, route rule, service profile, flag, gate, pin, lockfile, schema, migration or test was changed; nothing was built, run, probed, deployed or merged by this deliverable. All runtime and TEST/LIVE behaviour is **UNVERIFIED**.
- T-A8 was not re-run. The 35-missing per-role union, digest `90941009a50c`, the two credited probes (`admin-qualification`, `admin-empi-sources`) and the four relations being in the missing set are inputs from W832, not measurements repeated here.
- The owner-process topology (which container keeps `kiorly_platform` and how `/api/v1/admin/...` paths are routed to it) is out of scope here and is **UNVERIFIED**; T3/P12-08 own the routing read. The exact BC release to pin for root exclusion is for the pin-bump PR/merge queue, not fixed here.
- No legal, clinical or identifying value is set, read, changed or defaulted. `QualificationEvidence` content and approval wording stay class F and unchanged; `EmpiVerifierSource` rows and evidence content never cross a port in this design. No AH-C2 criterion is MET by this note.
