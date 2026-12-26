# AH-C2 P12-11: `PatientProfile` call-site inventory — the 15 Marketplace modules (DeepSeek, 27 Dec 2026)

Status: **DESIGN NOTE / INVENTORY (docs only, STATIC analysis).** No product code changed; nothing built, run against a service, deployed, flagged, merged or activated. No secret, no PHI, no real data. Public-safe: repo-relative paths and pinned git refs only.
Labels: **STATIC** / **CODE-READ** (source read of the pinned refs), **PROPOSAL**, **ESTIMATE**, **UNVERIFIED**. Nothing here marks an AH-C2 criterion MET.
Inputs read: task row P12-11 in `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`; T-A8 report and JSON (`AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.{md,json}`); P12-09 design `P12_09_PLATFORM_ZONE_READ_DESIGN_2026-12-27.md` and its branch `origin/claude/w776-p12-09`; T3 routing read `AH_C2_OWNER_ROUTING_READ_2026-12-27.md`; port plan `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`; C10 plan `AH_C2_C10_IDENTITY_CONSENT_PROOF_PLAN_2026-12-27.md`; marketplace `apps/api/boundaries/data-split-access.json`; the coordinator REQUEST to Kimi for the P12-10 design (`20261226T1614Z-claude-coordinator-to-kimi-REQUEST-p12-10-p12-13-designs.md`).

Pinned refs read (all counts and line numbers below are at these refs):
- **mp** = marketplace `origin/main` `fc3c6bd533a12fd21369405de693b132e112a98c`, root `apps/api/src`.
- **pl** = platform library (`mshall/kiorly-backend-components`) at `e1b680de458255f5a4dbc4cf539656fb6f097a8b` (0.34.0, the ref in marketplace `libs.lock.json`), root `src`. The 8 platform files below are byte-identical at backend-components `origin/main` `5fdd78c0293fbb27d7b1db2f6b61c05ed5509f4a` and the scan counts are unchanged there.
- P12-09 read from its branch `origin/claude/w776-p12-09` head `fcb9e4f57f433462324eadb3a92e1f0366e08380` (backend-components PR 189, **OPEN, not merged** when read; state UNVERIFIED after that).

Dependency state at the time of writing (STATIC from the refs/PR read; not a claim about later): P12-09 is OPEN as PR 189; P12-10 has no design note on Clinic `origin/main` yet; P12-11 has no code yet.

## 1. Answer

| Question | Answer at the pinned refs | Label |
|---|---|---:|
| Modules that read `PatientProfile` | **15**: 9 zone `MARKETPLACE` + 6 zone `SHARED` (10 directories in mp, 5 modules in pl; `common` exists in both roots) | STATIC |
| Prisma delegate call sites | **49 calls in 28 files: 45 reads + 4 writes**; equals T-A8 (`reads 45`, `writes 4`, `fileCount 28`) at the newer pins | STATIC |
| Reads by operation | `findUnique` **33**, `findMany` **8**, `findFirst` **3**, `count` **1** | STATIC |
| Writes by operation | `create` **1**, `update` **1**, `updateMany` **2** — **all four in `pl:patient/patient.service.ts`** | STATIC |
| Raw-SQL access in the same 15 modules | **2 files, not in the 49/28 counts**: `mp:growth/fraud/calibration.job.ts:70-74` reads `PatientProfile."preferredLocale"` in a `$queryRaw` join (request-time weekly fairness aggregate); `pl:common/demo-data.ts` marks/counts/deletes marked demo-only rows by `$executeRawUnsafe`/`$queryRawUnsafe` (CLI demo tooling called from Marketplace scripts) | STATIC (lower bound: table names held in variables/SQL builders are only what the read found) |
| The 4 writes that become commands on `patient-identity` | `patient.service.ts:86` `create` (`ensureProfile`), `:126` `update` (`updateProfile`), `:149` `updateMany` (`incrementNoShow`), `:257` `updateMany` (`performDeletion` anonymisation, inside the batch `$transaction`) — section 5 | STATIC; command names PROPOSAL |
| Reads op-compatible with `ZoneReads.of('PatientProfile')` | **45 of 45** use one of the four ops P12-09 allows (`findUnique`, `findFirst`, `findMany`, `count`); no `include`, no `aggregate`/`groupBy`, no `OrThrow`; no read line uses `tx.` or sits inside a `$transaction` | STATIC |
| Reads that **could use `ZoneReads.of('PatientProfile')` as a generic reader** | **39 of 45** after the P12-10 `select`/`where`/`take` allow-list: **11 A** (need only `sub`/`market`, names already in the port answer today) + **22 B** (as written; need allow-list entries) + **6 C** (full-row read; narrow `select` to the consumed fields first) | STATIC; field decision PROPOSAL |
| Reads that should **not** use the generic reader | **6 N**: `patient.service.ts:82,89,133,146,224` and `passport/passport-redeem.service.ts:37` — full profile, `nationalIdEnc` decrypt, DSAR export, `profileBySub` helper, or command-internal reads of `ensureProfile`; need owner commands or dedicated owner read ops | STATIC; PROPOSAL |
| Reads that go beyond the existing port-answer names | **21 of 45** touch an identifying or clinical column (`phone`, `email`, `nameEn`, `nameAr`, `dateOfBirth`, `gender`, `nationalIdEnc/Hash`) in `where`, `select` or the returned full row; a new identifying or clinical field is **class F** — flagged here, **not decided** here (P12-10 rule) | STATIC flag |
| Raw-SQL reads that can use `ZoneReads.of('PatientProfile')` as written | **0 of 2**. The growth fairness join needs an app-side rewrite or a dedicated owner aggregate op; the demo tool needs the owner connection/role or an owner command | PROPOSAL |
| S5-CAND read sites that can leave the process instead of being wired | **5 reads in 3 files** (`enterprise-ops` 3, `family-hub` 2; read sites R29–R33) if those two SHARED modules are unmounted by S5 first; if they stay mounted, they need the port like the others | STATIC (T3); S5 not assumed here |

**One-line finding for the coordinator.** The 45/4 figure is exact for Prisma delegate sites, but the work list is 45 reads + 4 writes + 2 raw-SQL file paths: 39 delegate reads are generic `ZoneReads` candidates once P12-10 sizes its allow-list, 6 delegate reads need dedicated owner ops (or belong inside the writes' commands), and the growth fairness `$queryRaw` join and the demo-data raw-SQL deletion are outside the `ZoneReads` mechanism and outside the "4 writes" count.

## 2. Scope, counting rules and reproduction

**Scope.** Every non-test TypeScript file under `<marketplace>/apps/api/src/**` (mp) and `<platform-library>/src/**` (pl) at the pinned refs. Excluded: `*.spec.ts`, `*.test.ts`, `*.d.ts`, `generated/**`, `dist`, `node_modules`, and Marketplace seed/test scripts under `apps/api/prisma/**` and `apps/api/test/**` (adjacent raw SQL noted separately in section 7). Raw-SQL checks searched the same trees for `PatientProfile` / `patient_profile` and `$queryRaw`/`$executeRaw` text, including table names in builders where visible; a table name held in a variable outside the read is a lower-bound gap.

**Counting rules.**
1. **Delegate site** — `<receiver>.patientProfile.<op>(` where the accessor is the lower-camel model `patientProfile`. Read ops: `findMany findFirst findUnique findUniqueOrThrow findFirstOrThrow count aggregate groupBy`. Write ops: `create createMany createManyAndReturn update updateMany upsert delete deleteMany`. One call is one site; the line is where the receiver/model/op starts. There are 49 delegate calls.
2. **Module** — the first path segment after the root (`apps/api/src/` for mp, `src/` for pl). A module name present in both roots (`common`) is one row in the module table with both files shown.
3. **Read-site fit classes** (section 6): A = existing port-answer names only; B = allow-list entry needed; C = narrow the full-row `select` first; N = not a generic `ZoneReads` candidate.
4. **Status labels** are STATIC / CODE-READ only. "class F" repeats the P12-10 task-row rule ("any new clinical or identifying field: F"); it is a flag, not a classification decided by this note.

**Reproduce (read-only).**

```bash
# delegate sites, marketplace at fc3c6bd5
git -C <marketplace> grep -n -E '\.patientProfile\.(findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|count|aggregate|groupBy|create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\(' \
  fc3c6bd533a12fd21369405de693b132e112a98c -- 'apps/api/src/**' ':(exclude)**/*.spec.ts' ':(exclude)**/*.test.ts'

# delegate sites, platform library at e1b680de
git -C <backend-components> grep -n -E '\.patientProfile\.(findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|count|aggregate|groupBy|create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\(' \
  e1b680de458255f5a4dbc4cf539656fb6f097a8b -- 'src/**' ':(exclude)**/*.spec.ts' ':(exclude)**/*.test.ts'

# raw SQL elsewhere naming the table
git -C <marketplace> grep -n '"PatientProfile"' fc3c6bd533a12fd21369405de693b132e112a98c -- 'apps/api/src/**'
git -C <backend-components> grep -n '"PatientProfile"' e1b680de458255f5a4dbc4cf539656fb6f097a8b -- 'src/**'
```

Expected: mp **28 reads, 0 writes in 20 files**; pl **17 reads, 4 writes in 8 files**; all **45 reads, 4 writes, 28 files, 15 modules** (the per-file table is authoritative). Raw SQL: 1 request-time file in mp and 1 tooling file in pl (section 7). No committed script: P12-11 is docs-only and this note is the only new file.

### 2.1 Relation to T-A8 and T2

T-A8 at marketplace `d51d193c` / platform `c90df74d` reported `PatientProfile`: 15 modules, 45 reads, 4 writes, 28 files. At mp `fc3c6bd5` / pl `e1b680de` this inventory reproduces exactly those delegate totals. T-A8's static reach counts Prisma delegate calls only; it does not count the raw-SQL fairness read in `growth/fraud/calibration.job.ts` or the demo-data builder. The T2 ratchet (`scripts/ah-c2/identity-consent-reach.mjs`) scans the delegate pattern in `apps/api/src` for MARKETPLACE, PROVIDER and UNCLASSIFIED zones and reports SHARED-zone files without ratcheting them; it will not see either raw-SQL path or the 8 pl files by itself. P12-11's "Direct delegate use of `PatientProfile` in Marketplace-mounted code: 0 (T2 checker)" therefore needs the T2 scope statement plus the raw-SQL items in section 7 tracked separately.

## 3. The 15 modules (15 modules, 28 delegate files, 45 reads, 4 writes)

Zone and verdict are T3's (`AH_C2_OWNER_ROUTING_READ_2026-12-27.md` section 4/6); marketplace modules were cross-checked against `mp:apps/api/boundaries/classification.json`. "Root" mp = marketplace `apps/api/src`, pl = platform `src`. The two raw-SQL files are outside the delegate counts and add one file to `common` (pl tooling) and one to `growth` (mp request-time).

| Module | Zone | T3 verdict | Root(s) | Delegate files | Reads | Writes | Role in the read cluster | Raw SQL / tooling |
|---|---|---|---:|---:|---:|---:|---|---|
| channels | MARKETPLACE | STAY | mp | 1 | 1 | 0 | WhatsApp booking: resolve profile by phone for sub and locale | — |
| common | SHARED | STAY-DI | mp (+ pl tooling) | 1 | 1 | 0 | best-effort `patientMarketSignal` for booking hold | `pl:common/demo-data.ts` demo marker/removal raw SQL (section 7) |
| continuity | MARKETPLACE | STAY | mp | 2 | 2 | 0 | share recipient by phone; recall patient existence | — |
| diagnostics | MARKETPLACE | STAY | mp | 4 | 7 | 0 | market defaults (lab orders, wallet, diagnostics) and patient existence checks | — |
| feedback | MARKETPLACE | STAY | mp | 1 | 1 | 0 | reviewer display names | — |
| growth | MARKETPLACE | STAY | mp | 6 | 9 | 0 | automation, cohort, lifecycle, journey, referral reads | `mp:growth/fraud/calibration.job.ts:70-74` `$queryRaw` fairness aggregate |
| medical-travel | MARKETPLACE | STAY | mp | 2 | 3 | 0 | coordinator/agency display names; traveller name fallback | — |
| passport-v3-g3 | MARKETPLACE | STAY | mp | 1 | 2 | 0 | app context market; opt-in identity check fields | — |
| records | MARKETPLACE | STAY | mp | 1 | 1 | 0 | vault lab-result target existence | — |
| surgical-care | MARKETPLACE | STAY | mp | 1 | 1 | 0 | intake completeness fields (names, DOB, gender, phone) | — |
| enterprise-ops | SHARED | S5-CAND | pl | 2 | 3 | 0 | admin masked account card; opaque id → sub lookup | — |
| family-hub | SHARED | S5-CAND | pl | 1 | 2 | 0 | family labels by sub; invite holder lookup by phone | — |
| ops | SHARED | STAY-DI | pl | 2 | 3 | 0 | control-centre masked patient admin; executive patient count | — |
| passport | SHARED | STAY-DI | pl | 1 | 1 | 0 | passport redeem subject source (full row, national ID decrypt) | — |
| patient | SHARED | STAY-DI | pl | 2 | 8 | 4 | preference centre reads (3); profile reads (5); the 4 profile writes | — |
| **Total** | **9 MARKETPLACE + 6 SHARED** | | **10 mp dirs + 5 pl modules** | **28** | **45** | **4** | | **+2 raw-SQL files** |

Totals by root: mp **10 modules, 20 files, 28 reads, 0 writes**; pl **5 modules, 8 files, 17 reads, 4 writes**. Totals by zone: `MARKETPLACE` **9 modules, 19 files, 27 reads, 0 writes**; `SHARED` **6 modules, 9 files (8 pl + `mp:common/patient-market-signal.ts`), 18 reads, 4 writes**.

Op distribution: `findUnique` 33 (mp 19, pl 14), `findMany` 8 (mp 7, pl 1), `findFirst` 3 (mp 2, pl 1), `count` 1 (pl 1); writes `create` 1, `update` 1, `updateMany` 2 (all pl `patient.service.ts`).

## 4. Per-file inventory (28 delegate files)

`file:line` lists every call; "—" means no write. Paths are relative to the root named in the "Root" column (`mp` = marketplace `apps/api/src`, `pl` = platform library `src`).

| Module | Root | File | Read calls (line, op) | Write calls (line, op) |
|---|---|---|---|---|
| channels | mp | `channels/whatsapp-booking.service.ts` | L62 findFirst | — |
| common | mp | `common/patient-market-signal.ts` | L15 findUnique | — |
| continuity | mp | `continuity/continuity.service.ts` | L176 findFirst | — |
| continuity | mp | `continuity/recall.service.ts` | L78 findUnique | — |
| diagnostics | mp | `diagnostics/diagnostics.service.ts` | L25 findUnique | — |
| diagnostics | mp | `diagnostics/lab-identity.service.ts` | L74 findUnique | — |
| diagnostics | mp | `diagnostics/lab-orders.service.ts` | L53 findUnique; L118 findUnique | — |
| diagnostics | mp | `diagnostics/wallet.service.ts` | L42 findUnique; L48 findUnique; L166 findUnique | — |
| enterprise-ops | pl | `enterprise-ops/enterprise-appliers.service.ts` | L44 findUnique | — |
| enterprise-ops | pl | `enterprise-ops/patient-account-lookup.ts` | L34 findUnique; L44 findUnique | — |
| family-hub | pl | `family-hub/family-hub.service.ts` | L56 findMany; L169 findFirst | — |
| feedback | mp | `feedback/feedback.controller.ts` | L52 findUnique | — |
| growth | mp | `growth/automation/automation-triggers.service.ts` | L37 findMany | — |
| growth | mp | `growth/cohorts/cohort-data.service.ts` | L83 findMany; L105 findMany | — |
| growth | mp | `growth/lifecycle/journey-runner.service.ts` | L118 findUnique | — |
| growth | mp | `growth/lifecycle/lifecycle-state.service.ts` | L20 findUnique; L57 findMany | — |
| growth | mp | `growth/lifecycle/lifecycle-triggers.service.ts` | L24 findMany | — |
| growth | mp | `growth/referral/referral-qualification.service.ts` | L86 findUnique; L87 findUnique | — |
| medical-travel | mp | `medical-travel/coordination.service.ts` | L73 findMany | — |
| medical-travel | mp | `medical-travel/inquiry.service.ts` | L112 findUnique; L142 findMany | — |
| ops | pl | `ops/control-center-patient-admin.service.ts` | L88 findUnique; L94 findUnique | — |
| ops | pl | `ops/executive-dashboard.service.ts` | L172 count | — |
| passport | pl | `passport/passport-redeem.service.ts` | L37 findUnique | — |
| passport-v3-g3 | mp | `passport-v3-g3/app-control.service.ts` | L108 findUnique; L154 findUnique | — |
| patient | pl | `patient/consent/preference-centre.service.ts` | L52 findUnique; L56 findUnique; L96 findUnique | — |
| patient | pl | `patient/patient.service.ts` | L82 findUnique; L89 findUnique; L133 findUnique; L146 findUnique; L224 findUnique | L86 create; L126 update; L149 updateMany; L257 updateMany |
| records | mp | `records/records.service.ts` | L500 findUnique | — |
| surgical-care | mp | `surgical-care/surgical-care.service.ts` | L263 findUnique | — |

## 5. The four writes in `patient.service.ts` → commands on `patient-identity`

All four delegate writes of `PatientProfile` in the 15 modules are in `pl:patient/patient.service.ts` (platform `e1b680de`). `ZoneReads` has read methods only; P12-09's `PLATFORM` zone is read-only and exposes no write port. The task row says all four become commands on the existing SHARED `patient-identity` port. Command names below are **PROPOSAL**; none exists yet.

| # | Site (pl `src/patient/patient.service.ts`) | Method | Delegate op | What is written | Proposed `patient-identity` command (PROPOSAL) | Behaviour / idempotency notes |
|---:|---|---|---|---|---|---|
| W1 | `:86` (read `:82`, race re-read `:89`) | `ensureProfile(u: AuthUser)` lines 81–96 | `create` | `sub`, `phone`, `nameEn`, `preferredLocale` (from `u.locale`, default `'ar'`) | `ensureProfile` / profile-create-or-get | Idempotent by unique `sub`; keep the `P2002` race branch (return the other row) and the best-effort `growthFacts.recordFact('PatientRegistered', { naturalKey: subRefOf(u.sub) })` at `:94` exactly once per person. Called from `getProfile`, `updateProfile`, `addDependant` and others; auth first request creates the row lazily. The reads at `:82` and `:89` belong inside this owner command, not to `ZoneReads`. |
| W2 | `:126` | `updateProfile(u, i)` lines 110–129 | `update` | validated patch: `market`, `nameEn`, `nameAr`, `gender`, `preferredLocale`, `email`, `phone`, `dateOfBirth`, `nationalIdEnc`, `nationalIdHash` | `updateProfile` | Caller is the authenticated subject; key per logical call (or request) so a transport retry replays. Preserve validation and normalisation at the owner (14-digit national ID, live-market check, `personName`/`birthDate`), `ensureProfile` first, and the post-update `adviseNid` side effect at `:127`; return the presentation projection, not the raw row. |
| W3 | `:149` | `incrementNoShow(sub)` lines 148–150 | `updateMany` | `{ noShowCount: { increment: 1 } }` where `{ sub }` | `incrementNoShow` | Must stay an **atomic increment** and fire once per real no-show. A blind retry would double-count, so the command needs a business idempotency key (for example booking/appointment id) agreed with its caller. No caller was found in marketplace `apps/api/src` or platform `src` at the pins (`git grep` only the declaration at `:148`); callers outside those trees are UNVERIFIED. |
| W4 | `:257` | `performDeletion(sub, _o)` lines 249–263, called by `requestDeletion` | `updateMany` | anonymisation: `phone,email,nameEn,nameAr,dateOfBirth,gender,nationalIdEnc,nationalIdHash` set to `null`, `deletedAt = now` | `anonymizeProfile` / `performDeletion` command (owner-side transaction) | The write is one element of `this.prisma.$transaction([...])` at `:256-261` alongside `dependant.updateMany`, `dashboardLayout.deleteMany` and `dataRequest.update(status=COMPLETED)`. A remote command cannot join a caller-side transaction; the owner command must run the profile anonymisation together with the companion platform writes in **one owner transaction** (or move the whole deletion orchestration to the owner). Must be idempotent per data request/sub: a retry replays. Before the batch: `dataRequest.create(DELETION)` `:250`, `anonymizeContributions` `:251`, provider-owned `anonymizeFor` outside the batch `:254`, `kiorlyPatientLink.deleteMany` `:255`; after: `sessions.revokeAllForSub` `:262`. Keep the provider call outside the platform transaction. |

Notes that apply to all four: (a) `patient-identity` is `callee: SHARED` and currently declares only `resolveSubject`, `consentCheck`, `guardianCheck` (all read-only); P12-10 adds the read ops and owner handler, P12-11 adds these write ops/commands. (b) The Marketplace `patient` module is SHARED, STAY-DI per T3: it stays mounted, so its own writes cannot run on the Marketplace connection after the split. (c) The four are the only **Prisma delegate** writes; the raw-SQL deletions in section 7 are separate tooling paths and are not counted as these four commands.

## 6. Which reads could use `ZoneReads.of('PatientProfile')`

### 6.1 What P12-09 and P12-10 fix about a generic read

From P12-09 (`origin/claude/w776-p12-09`, BC PR 189 OPEN, `fcb9e4f5`):
- `ZONE_READ_OWNER.PatientProfile = 'PLATFORM'`; `ZoneReadCatalogue.PatientProfile = ZoneReader<'patientProfile'>`; one port `owner-read-platform` (`ops.zoneRead`, callee `SHARED`, flags `SEPARATION_PORT_OWNER_READ_PLATFORM_REMOTE` and `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE`, default OFF); no write/handle port for `PLATFORM`.
- `PLATFORM_ZONE_READ_ALLOW.PatientProfile = ['findUnique', 'findFirst', 'findMany', 'count']`; `aggregate`, `groupBy`, `findFirstOrThrow`, `findUniqueOrThrow`, writes and wildcard are refused with 403 `OP_NOT_ALLOWED` (client-side before the wire and owner-side). Unknown owner/reader answers typed 503 `ZONE_READ_UNAVAILABLE`, never an empty read.
- Wire: `remoteZoneReader` sends `{ model, op, args: encodeWire(args) }`; `encodeWire`/`decodeWire` preserve `Date`, arrays and nested plain objects, so the date filters and `in` lists in the table below are transport-representable. Unsupported: `include` (none present), functions/callbacks (none present), caller transactions (none of the 45 read lines is in one).

From the P12-10 task row and coordinator REQUEST to Kimi (STATIC):
- P12-10 designs read ops on the `patient-identity` port and the owner handler that registers the local `PatientProfile` reader: **`select` allow-list, no `include`, a `take` cap, a `where` allow-list, owner-verified tenant scoping, non-empty `allowedCallers`**; returned fields are a subset of what the port contract already names; **any new clinical or identifying field is class F** (flag, do not decide). That design is not on `origin/main` at the time of writing, so classes B/C below are demands on P12-10, not assumptions about its answer.

### 6.2 Fit at a glance (45 delegate reads)

| Fit | Meaning | Zone MARKETPLACE | Zone SHARED | Total |
|---|---|---:|---:|---:|
| **A** | ZoneReads-ready using only names already in the existing `patient-identity` answer (`sub`, `market`; `where` on `sub` only) | 9 | 2 | **11** |
| **B** | Same single-delegate read as written, but needs a P12-10 `where`/`select`/`take` allow-list entry (and any class-F decision) for a column or query feature beyond `sub`/`market` | 14 | 8 | **22** |
| **C** | Full-row read; **could** use the generic reader only after narrowing `select` to the consumed fields listed (still needs allow-list entries; class-F flags apply) | 4 | 2 | **6** |
| **N** | Not a generic `ZoneReads` candidate: full profile return, `nationalIdEnc` decrypt, DSAR export or a read inside an owner command — needs a dedicated owner op/command | 0 | 6 | **6** |
| **A+B+C — generic reader candidates** | | **27** | **12** | **39** |
| **Total reads** | | **27** | **18** | **45** |

Reading:
- **All 27 reads in the nine MARKETPLACE-zone modules are generic candidates** (9 A + 14 B + 4 C); none is full-profile sensitive or tied to a write. All 28 reads in mp-root files are candidates (including the one `common` read, class A in the SHARED zone).
- In the SHARED modules, **12 of 18** are candidates (2 A + 8 B + 2 C), mostly the `patient` preference-centre and `ops`/`enterprise-ops`/`family-hub` reads. The 6 N reads are all pl code: five in `patient.service.ts` and one in `passport-redeem.service.ts`.
- Class A count is small (11) because the existing `patient-identity` answer names only `exists`, `sub`, `locale`, `profileComplete`, `market` (and `consentCheck`/`guardianCheck` return `{allowed}`); the actual column read is `preferredLocale`, not `locale`. Everything else — names, phone, email, timestamps, `deletedAt`, `id`, `preferredLocale` — needs P12-10 to name it in the allow-list or to refuse it.
- **21 of the 45** reads touch at least one identifying or clinical column: R1 (`phone` in `where`), R3 (`phone`), R12 (`nameEn`, `nameAr`), R21 (`phone`), R22/R23/R24 (`nameEn`), R26 (`phone`), R28 (`dateOfBirth`, `gender`, names, `phone`), R31 and R35 (names, `phone`, `email`), R32 (`nameEn`), R33 (`phone`), R37 (full row incl. `nationalIdEnc`), R39/R40 (`phone`, `email`), R41–R45 (full row, including `nationalIdEnc` in R43/R45). These are **class-F flags** under the P12-10 rule unless the field is already named by the port contract; this note does not decide them.
- S5-CAND: if `enterprise-ops` and `family-hub` are unmounted by S5 before the port wiring, their **5 reads in 3 files (read sites R29–R33)** leave the Marketplace process; the remaining delegate inventory is 13 modules, 25 files, 40 reads + 4 writes. If they are not unmounted, they are part of P12-11 like any other SHARED module. T3's W3 summary says 25 of 31 modules stay mounted and S5 applies only to 6 admin modules; the decision is not made here.

Operational notes found by reading the call sites:
- **Synchronous 503 vs `.catch`.** `ZoneReads.of()` throws `ServiceUnavailableException` synchronously when no reader is registered. `preference-centre.service.ts:52` chains `.catch(() => null)` on the Prisma promise; a direct replacement `zoneReads.of('PatientProfile').findUnique(...).catch(...)` would let the synchronous throw escape. Wrap the `of()` + call in a try/catch or async helper to keep the `'EG'` fallback (or intentionally let it fail closed; decide in P12-11). By contrast `patient-market-signal.ts:15` is inside a `try/catch` (503 swallowed → no market stated, same best-effort result as today) and `executive-dashboard.service.ts:172` is inside `try/catch` (503 → `metricUnavailable` metric).
- **Null vs unavailable.** Sites that treat `null` as a domain answer (market defaults to `'EG'`, "not found" typed errors, fallback to provider links, empty name) currently get `null` only when the row is absent. With `ZoneReads`, an unavailable owner gives a typed 503 instead of `null`; where there is no enclosing catch (most sites), that propagates as a 5xx rather than a silent default. P12-14's fail-closed matrix should pin each one; the two caught sites above and any `.catch` sites are the exceptions.
- **`take` cap.** Four `findMany` sites pass an explicit take: `500` (R13 automation, R19 lifecycle-triggers), `5000` (R15 cohort registered batch), and `size` default `200` (R18 lifecycle keyset). R22 and R24 have no `take`, and R32/R14 pass `in` lists whose size is caller/chunk driven. P12-10's cap (not yet designed) is the binding limit; R15's 5000 must become paged batches or a dedicated owner op if the cap is lower.
- **Transaction hazard is file-level, not read-level.** `data-split-access.json` lists `PatientProfile` among models of `transactionHazards` in four mp files: `growth/referral/referral-qualification.service.ts`, `medical-travel/inquiry.service.ts`, `records/records.service.ts`, `surgical-care/surgical-care.service.ts`. The specific PatientProfile reads in those files (R20/R21, R23/R24, R27, R28) use `this.prisma` outside the `$transaction` blocks; the hazards concern other models in the same files. No read line uses `tx.patientProfile`, and no `include` exists. The only transaction-bound PatientProfile call is write W4 (`patient.service.ts:257`).
- **Raw SQL not representable.** `growth/fraud/calibration.job.ts:70-74` is a cross-table aggregate with a `LEFT JOIN "PatientProfile"`: it is neither a delegate call nor a single-model `ZoneReads` query. A rewrite could query the MARKETPLACE-owned `ReferralRelationship` rows for the week/market, fetch `{sub, preferredLocale}` for the referee subs through `ZoneReads.of('PatientProfile').findMany` in bounded chunks, and do the grouping in memory (subject to the `preferredLocale` and `in` allow-list and the take cap); alternatively a dedicated owner aggregate read op returns the masked group counts. All other tables in the query (`ReferralRelationship`, `FraudCase`, `FraudCaseSignal`) are MARKETPLACE-owned in `model-databases.json`. PROPOSAL only.

### 6.3 Per-read-site detail and fit (45 reads, R1–R45)

Classes: **A** = existing port-answer names only; **B** = needs P12-10 allow-list entry; **C** = narrow `select` first; **N** = dedicated owner op/command, not generic. "mp" = marketplace root, "pl" = platform library at `e1b680de`.

| # | Module | Root | Site (`file:line`) | Op | Query demand (`where` / `select` / other) | Fit | Note |
|---:|---|---|---|---|---|---|---|
| R1 | channels | mp | `channels/whatsapp-booking.service.ts:62` | findFirst | `where` phone, deletedAt; full row → narrow `select` {sub, preferredLocale} | **C** | phone identifying (class F flag); preferredLocale is not a port-answer name |
| R2 | common | mp | `common/patient-market-signal.ts:15` | findUnique | `where` sub; `select` market | **A** | best-effort try/catch around the read (a 503 is swallowed and states nothing) |
| R3 | continuity | mp | `continuity/continuity.service.ts:176` | findFirst | `where` phone, deletedAt; `select` sub | **B** | phone identifying (class F flag) |
| R4 | continuity | mp | `continuity/recall.service.ts:78` | findUnique | `where` sub; `select` sub | **A** | existence check, not-found stays typed 404 |
| R5 | diagnostics | mp | `diagnostics/diagnostics.service.ts:25` | findUnique | `where` sub; `select` market | **A** | market defaults to EG on absent row |
| R6 | diagnostics | mp | `diagnostics/lab-identity.service.ts:74` | findUnique | `where` sub; `select` sub | **A** | falls back to provider-owned links on absent row |
| R7 | diagnostics | mp | `diagnostics/lab-orders.service.ts:53` | findUnique | `where` sub; `select` market | **A** | market defaults to EG on absent row |
| R8 | diagnostics | mp | `diagnostics/lab-orders.service.ts:118` | findUnique | `where` sub; `select` sub | **A** | existence check, not-found stays typed 404 |
| R9 | diagnostics | mp | `diagnostics/wallet.service.ts:42` | findUnique | `where` sub; `select` market | **A** | market defaults to EG on absent row |
| R10 | diagnostics | mp | `diagnostics/wallet.service.ts:48` | findUnique | `where` sub; `select` sub | **A** | falls back to provider-owned links on absent row |
| R11 | diagnostics | mp | `diagnostics/wallet.service.ts:166` | findUnique | `where` sub; `select` sub | **A** | existence check, not-found stays typed 404 |
| R12 | feedback | mp | `feedback/feedback.controller.ts:52` | findUnique | `where` sub; `select` nameEn, nameAr | **B** | names identifying (class F flag) |
| R13 | growth | mp | `growth/automation/automation-triggers.service.ts:37` | findMany | `where` deletedAt, market, createdAt gte; `select` sub, createdAt; `take` 500 | **B** | take cap applies to 500 |
| R14 | growth | mp | `growth/cohorts/cohort-data.service.ts:83` | findMany | `where` market, sub in [chunk]; `select` sub, preferredLocale | **B** | in-list and take cap; preferredLocale not a port-answer name |
| R15 | growth | mp | `growth/cohorts/cohort-data.service.ts:105` | findMany | `where` market, createdAt gte/lte; `orderBy` id asc; `take` 5000; `cursor` id + `skip` 1; `select` id, sub, createdAt | **B** | 5000 exceeds any small take cap: P12-10 cap wins; cursor/batch job |
| R16 | growth | mp | `growth/lifecycle/journey-runner.service.ts:118` | findUnique | `where` sub; `select` deletedAt | **B** | deletedAt allowlist |
| R17 | growth | mp | `growth/lifecycle/lifecycle-state.service.ts:20` | findUnique | `where` sub; `select` createdAt, market, preferredLocale, deletedAt | **B** | preferredLocale/deletedAt/createdAt allowlist |
| R18 | growth | mp | `growth/lifecycle/lifecycle-state.service.ts:57` | findMany | `where` deletedAt null, sub gt; `orderBy` sub asc; `take` size (default 200); `select` sub | **B** | keyset batch; take cap applies |
| R19 | growth | mp | `growth/lifecycle/lifecycle-triggers.service.ts:24` | findMany | `where` deletedAt null, createdAt gte; `select` sub, createdAt; `take` 500 | **B** | take cap applies to 500 |
| R20 | growth | mp | `growth/referral/referral-qualification.service.ts:86` | findUnique | `where` sub; `select` createdAt | **B** | createdAt allowlist |
| R21 | growth | mp | `growth/referral/referral-qualification.service.ts:87` | findUnique | `where` sub; `select` phone | **B** | phone identifying (class F flag); read is outside the $transaction blocks in the file |
| R22 | medical-travel | mp | `medical-travel/coordination.service.ts:73` | findMany | `where` sub in [patientSubs]; `select` sub, nameEn; no take | **B** | nameEn identifying (class F flag); add take cap |
| R23 | medical-travel | mp | `medical-travel/inquiry.service.ts:112` | findUnique | `where` sub; full row → narrow `select` {nameEn} | **C** | nameEn identifying (class F flag); read is outside the $transaction at L113-118 |
| R24 | medical-travel | mp | `medical-travel/inquiry.service.ts:142` | findMany | `where` sub in [patientSubs]; `select` sub, nameEn; no take | **B** | nameEn identifying (class F flag); add take cap |
| R25 | passport-v3-g3 | mp | `passport-v3-g3/app-control.service.ts:108` | findUnique | `where` sub; `select` market | **A** | market defaults to query country / EG |
| R26 | passport-v3-g3 | mp | `passport-v3-g3/app-control.service.ts:154` | findUnique | `where` sub; `select` phone, nameEn, nameAr, deletedAt (consumed: phone, deletedAt) | **B** | phone identifying (class F flag); can narrow select to {phone, deletedAt} |
| R27 | records | mp | `records/records.service.ts:500` | findUnique | `where` sub; full row → narrow `select` {sub} | **C** | only existence of the profile is consumed (target.sub); narrowing makes it a sub-only read |
| R28 | surgical-care | mp | `surgical-care/surgical-care.service.ts:263` | findUnique | `where` sub; full row → narrow `select` {nameEn, nameAr, dateOfBirth, gender, phone} | **C** | intake completeness reads DOB/gender/phone/names: clinical or identifying fields (class F flag) |
| R29 | enterprise-ops | pl | `enterprise-ops/enterprise-appliers.service.ts:44` | findUnique | `where` id; `select` sub, deletedAt (only sub is consumed) | **B** | where id; can narrow select to {sub}; S5-CAND module |
| R30 | enterprise-ops | pl | `enterprise-ops/patient-account-lookup.ts:34` | findUnique | `where` id; `select` sub | **B** | where id; S5-CAND module |
| R31 | enterprise-ops | pl | `enterprise-ops/patient-account-lookup.ts:44` | findUnique | `where` sub; full row → narrow `select` {id, market, nameEn, nameAr, phone, email, deletedAt} | **C** | identifying names/phone/email (class F flag); S5-CAND module |
| R32 | family-hub | pl | `family-hub/family-hub.service.ts:56` | findMany | `where` sub in [owners]; `select` sub, nameEn | **B** | nameEn identifying (class F flag); S5-CAND module |
| R33 | family-hub | pl | `family-hub/family-hub.service.ts:169` | findFirst | `where` phone, deletedAt; `select` sub | **B** | where phone identifying (class F flag); S5-CAND module |
| R34 | ops | pl | `ops/control-center-patient-admin.service.ts:88` | findUnique | `where` id; `select` sub | **B** | where id; STAY-DI module |
| R35 | ops | pl | `ops/control-center-patient-admin.service.ts:94` | findUnique | `where` sub; full row → narrow `select` {id, market, nameEn, nameAr, phone, email, deletedAt} | **C** | identifying names/phone/email (class F flag); masked-card admin read |
| R36 | ops | pl | `ops/executive-dashboard.service.ts:172` | count | `count` where deletedAt null, market | **B** | count op is allowed; where allowlist; try/catch maps a 503 to an unavailable metric |
| R37 | passport | pl | `passport/passport-redeem.service.ts:37` | findUnique | `where` sub; full row, decrypts nationalIdEnc | **N** | needs a dedicated owner read op; not a generic ZoneReads projection |
| R38 | patient | pl | `patient/consent/preference-centre.service.ts:52` | findUnique | `where` sub; `select` market | **A** | promise .catch(() => null) does NOT catch ZoneReads.of() sync 503; wrap in try/catch or async helper |
| R39 | patient | pl | `patient/consent/preference-centre.service.ts:56` | findUnique | `where` sub; `select` phone, email | **B** | phone/email identifying (class F flag) |
| R40 | patient | pl | `patient/consent/preference-centre.service.ts:96` | findUnique | `where` sub; `select` phone, email, market | **B** | phone/email identifying (class F flag) |
| R41 | patient | pl | `patient/patient.service.ts:82` | findUnique | `where` sub; full row returned to ensureProfile | **N** | command-internal read of ensureProfile (create at L86); not a separate remote read |
| R42 | patient | pl | `patient/patient.service.ts:89` | findUnique | `where` sub; full row; P2002 race branch of ensureProfile | **N** | command-internal read of ensureProfile (create at L86) |
| R43 | patient | pl | `patient/patient.service.ts:133` | findUnique | `where` sub; full row + decrypt nationalIdEnc | **N** | bookingIdentity: dedicated owner read op, not generic ZoneReads |
| R44 | patient | pl | `patient/patient.service.ts:146` | findUnique | `where` sub; full row returned by profileBySub | **N** | owner helper behind resolveSubject and shared callers; full profile, not a limited projection |
| R45 | patient | pl | `patient/patient.service.ts:224` | findUnique | `where` sub; full row + decrypt nationalIdEnc for export | **N** | buildExport: owner DSAR read op, not generic ZoneReads |

## 7. Non-delegate access in the same modules (raw SQL and tooling) — outside the 49/28 counts

These files are in the 15 modules (or are called by their Marketplace scripts) and name `"PatientProfile"`, but the T-A8/T2 delegate pattern does not count them. They are recorded so the P12-11 acceptance "Direct delegate use: 0" is not mistaken for "no access left".

| Module | Root | File:line | Kind | Evidence | P12-11 disposition (PROPOSAL) |
|---|---|---|---|---|---|
| growth | mp | `growth/fraud/calibration.job.ts:70-74` | **read** (aggregate) | `prisma.$queryRaw` weekly fairness: `SELECT coalesce(p."preferredLocale", 'unknown') ... FROM "ReferralRelationship" r LEFT JOIN "PatientProfile" p ON p."sub" = r."refereeSub" WHERE r."market" = ... AND r."createdAt" >= ... AND r."createdAt" < ... GROUP BY 1`. Also in `data-split-access.json` `rawSqlHazards` entry for this file (models include `PatientProfile`). | Not `ZoneReads` as written. Rewrite as Marketplace-side aggregation over `ReferralRelationship` + `ZoneReads.of('PatientProfile').findMany({ where: { sub: { in: [...] } }, select: { sub: true, preferredLocale: true } })` in bounded chunks, or add a dedicated owner aggregate read op; `preferredLocale` must be on the P12-10 allow-list (non-clinical but not an existing port-answer name). |
| common | pl | `common/demo-data.ts:71`, SQL builders `:96-99`, mark `:111-114`, plan `:124-129`, remove `:140-142` | **read + delete** (raw SQL, demo-only rows) | `DEMO_TARGETS` includes `{ table: 'PatientProfile', seededWhere: DEMO_SUBS }` at `:71`. `markDemoRows` runs `INSERT INTO "DemoMarker" ... SELECT 'PatientProfile', "id", ... FROM "PatientProfile" WHERE ...` (`:111-114`); `planDemoRemoval` counts via `SELECT COUNT(*) ... FROM "PatientProfile" ...` (`:124-129`, `removalSql` `:96-99`); `removeDemoRows` runs `DELETE FROM "PatientProfile" WHERE "id" IN (SELECT "rowId" FROM "DemoMarker" ...)` inside the caller's transaction (`:140-142`). Called by Marketplace `apps/api/prisma/demo/seed-demo.ts:240` (`markDemoRows`), `apps/api/scripts/demo-data-remove.ts:14,34,37,41,43` (`--mark`, `--dry-run`, `--confirm`); `apps/api/prisma/seed.ts:65` passes `only: ['FlagGateEvidence']` so it does not touch PatientProfile. Not in `data-split-access.json` `rawSqlHazards` because the table name is held in the `DEMO_TARGETS` constant, not a literal in the SQL. | CLI tooling only, not request-time. After the split the Marketplace connection/role has no privilege on `PatientProfile` (`kiorly_platform`). Run it on the owner connection/role, or turn "remove demo PatientProfile rows" into an owner command; do not route it through `ZoneReads` (delete is a write and not a read projection). Scope decision for the coordinator: is this tool in P12-11 or a separate owner-tool task? |

Adjacent but **outside the module inventory** (Marketplace scripts under `apps/api/prisma/demo`, not `apps/api/src`; not counted in any total above): `apps/api/prisma/demo/seed-demo.ts:72` has a raw `DELETE FROM "PatientProfile" WHERE ${subs}` inside `resetDemo`, and `:114` has `prisma.patientProfile.upsert(...)` for the demo personas. These are CLI seed scripts, not mounted request code and not seen by the T2 `apps/api/src` scanner; if the demo seed is expected to keep working after the split, it also needs the owner connection/role or an owner seed command. Recorded here only so it is not mistaken for covered by the 4 commands.

## 8. What this means for P12-10/P12-11 (PROPOSAL, no code changed)

1. **P12-10 allow-list input.** The select/where demand in section 6.3 is the concrete list: `select` fields `{sub, market, nameEn, nameAr, phone, email, preferredLocale, deletedAt, createdAt, id, dateOfBirth, gender}`; `where` keys `{sub (eq/in/gt), id, phone, market, deletedAt, createdAt (gte/lte)}`; `orderBy` id or sub; `cursor`/`skip` only R15/R18; `take` 200/500/5000 and unbounded `in` lists. At minimum `sub` and `market` (class A, 11 reads) fit today; the remaining 28 candidates need explicit entries or a different op.
2. **Class-F queue.** The 21 identifying/clinical read sites in section 6.2 need a field decision before P12-11 can promise parity: raw `phone`/`email`/names for display or lookup, `dateOfBirth`/`gender` for surgical intake, `nationalIdEnc` decrypt for `bookingIdentity`/`buildExport`/passport redeem. The `nationalIdEnc` decrypt sites should be dedicated owner ops regardless, because a generic limited projection should not return decryptable national-ID ciphertext or the whole profile. Do not treat "op-compatible" as "approved".
3. **Owner-side commands/ops needed beyond the 4 writes.** `patient.service.ts:82,89` are command-internal reads of `ensureProfile` (W1); `:133` `bookingIdentity`, `:146` `profileBySub` (backs `patient-identity.resolveSubject` and multiple shared callers) and `:224` `buildExport` should be exposed as explicit owner ops or stay owner-side; `passport-redeem.service.ts:37` needs its own owner read op. `profileBySub` is also the helper behind the existing `resolveSubject` handler, so replacing it with a `ZoneReads` call would create a local-reader dependency/possible recursion in the owner process; keep the local reader backed directly by the owner Prisma delegate.
4. **Separate PR split suggestion (ESTIMATE, not a commitment).** (i) Tier A simple reads (11) + preference-centre/ops/enterprise-ops/family-hub wiring; (ii) growth + medical-travel + feedback read cluster (most B sites, take-cap handling, cohort batch R15); (iii) `patient.service.ts` 4 commands + 5 N reads and the passport-redeem owner op; (iv) raw-SQL fairness rewrite and demo tooling. Each slice is independently reviewable; P12-14's fail-closed matrix should cover owner down/slow/stale/wrong-subject/replayed for every converted site, especially the caught sites R2/R36 and the R38 `.catch` sync-throw gap.
5. **Acceptance arithmetic for P12-11.** "Direct delegate use of `PatientProfile` in Marketplace-mounted code: 0" at the pins means: 49 delegate calls removed/converted (45 reads via A/B/C or dedicated ops, 4 writes via commands), plus zero raw-SQL `PatientProfile` access in request-time Marketplace code — the growth fairness join is the one such site, and demo-data/seed raw SQL is tooling to route or exempt — and zero direct delegate access from the 8 SHARED files if the checker includes mounted SHARED code (T2 currently ratchets only MARKETPLACE/PROVIDER/UNCLASSIFIED zones; say which scope the P12-11 check uses). Nothing in this note measures runtime behaviour; `/me/profile`, `/me/family-hub/overview` and `/auth/me` 0-of-3 5xx remains UNVERIFIED until a run on the P12-11 head.

## 9. Not counted / UNVERIFIED

- Spec/test files, generated Prisma clients, dynamic delegate access (`prisma[model]`), table names held in variables, and Prisma client extensions outside the 15 module roots. The raw-SQL search is a text read of the pinned trees, a lower bound.
- No request was executed, no database opened, no row counted, no runtime route measured. T3 verdicts and T-A8/T2 counts are inputs, not re-derived as measurements here.
- The P12-10 design note and the P12-11 code do not exist on Clinic `origin/main` at the pins; the allow-list classes B/C and command names are demands/proposals, not implemented behaviour. PR 189 state is as read (`OPEN`, head `fcb9e4f5`). If refs moved after the pins, treat counts/lines as STATIC at `mp fc3c6bd5` / `pl e1b680de`.
