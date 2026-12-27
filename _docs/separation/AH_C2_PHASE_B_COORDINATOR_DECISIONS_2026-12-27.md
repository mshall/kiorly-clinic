# AH-C2 Phase B: coordinator decision record, ledger pair (A3/K3) and Pay owner process (27 Dec 2026)

Status: **PROPOSAL for coordinator acceptance. Nothing in this file is accepted.** The acceptance blocks (section 4) are empty on purpose; only the coordinator fills them. Docs only: no code, no config, no run against TEST, LIVE or AWS; no secret, no PHI, no real data, no account id. Public-safe.
Labels: CODE-READ (source read at the stated head), MEASURED-SCRATCH (taken from the W643 scratch run, not repeated here), FIXTURE_TESTED (existing CI), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.
Inputs: `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md` (W643, sections 2.5, 3.2, 3.4, 6 step 1), `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`, `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md`, `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `FOUNDER_DECISION_DELEGATION_MATRIX.md`. Heads read: Marketplace `main` `785dd36a`, backend-components `1d965135` (the pin in `libs.lock.json`, 0.64.0), workspace `main` `fc91d362` (deploy compose and Caddyfile), Clinic `origin/main` `ef98562f`. Companion note: `AH_C2_PHASE_B_OWNER_ROUTING_READ_2026-12-27.md` (the T3 read).

## 0. Verdict

| # | Decision | Proposed choice | Class (matrix) | Founder? | Status |
|---|---|---|---|---|---|
| DR-1 | Ledger of the new Marketplace database, and of any new kernel database | **A3 for `kiorly_marketplace`** (committed generated baseline pair, then incremental). **K3** (same pair plus EMPI as its own entry) only for a NEW kernel database; the existing kernel database keeps its ledger | A | no | PROPOSAL, not accepted |
| DR-2 | Which process serves the Pay owner during Phase B | **P-A**: the existing `platform-api` container stays the Pay owner on the kernel database; a NEW business container on `kiorly_marketplace` runs `PAY_OWNER_PORT_REMOTE=true`. Kernel service split (new role) after the switch is proven | A if the measured memory and disk gates pass; E if it needs paid capacity; G if it gives the Marketplace a kernel credential | no | PROPOSAL, not accepted |

New facts found while writing this record (none was in W643; each is CODE-READ, section 3):

| # | Fact | Effect |
|---|---|---|
| F1 | The A3/K3 pair is already built and merged on Marketplace `main` (PR 597, W657, 26 Dec; `apps/api/prisma/split/baseline/`). Merging a builder is not the coordinator's acceptance of A3/K3 | DR-1 is a decision to confirm, not to start; no code is waiting on it |
| F2 | The manifest counts moved after W643: marketplace 307 base tables, 53 triggers, 214 CHECK (W643 measured 305, 52, 212); kernel 187, 16, 85 unchanged | the thresholds T-A3 and T-A4 of W643 are superseded by the committed manifest; a gate must read the manifest, not a number in a note |
| F3 | No reference to `data-split-baseline` in `ci.yml`, the root `package.json` or `apps/api/package.json` at `785dd36a` (git grep) | W643 T-A5 and T-A7 ("CI regenerates and compares") are not wired; other wiring UNVERIFIED |
| F4 | `payOwnerPort.PayOwnerPortModule.register({})` is called without route options in `serviceExtras` (`service-bootstrap.ts`); the library throws `PAY_OWNER_PORT_REMOTE=true needs the route options` in REMOTE mode | W643 "zero Pay code change" is not exact: the Marketplace needs a small wiring change (route options for `tenantOfBooking` and `tenantOfPayment`) before REMOTE can boot |
| F5 | The Provider reaches the Pay owner and the Marketplace-owned ports through the same name `platform-api:4000` (Provider override `SEPARATION_PEER_MARKETPLACE_URL`; `kx-provider-split-env.sh` pay default). After the switch these are two different processes | a Provider env change is needed in both options; it is one variable in each (section 2.3) |
| F6 | No composition in the Marketplace repo mounts `ControlPlaneModule` (W688 swaps it for the snapshot module in every process; `marketplace-flags-root.ts` says the owner process keeps it, but no entry point builds an owner process) | the owner process for flags is not "the existing container"; see the routing read, sections 1 and 3 |

## 1. DR-1: ledger pair (A3 and K3)

### 1.1 Question

W643 section 2.5 and section 6 step 1: build `kiorly_marketplace` (and, if a new kernel database is ever created, the kernel database) from a committed generated pair instead of the 234-entry history (A1) or `bootstrap` (A2). The note left the choice to the coordinator because it changes what closure criteria 6 and 7 measure.

### 1.2 Options and evidence

| Option | What it is | Measured (W643, MEASURED-SCRATCH, PostgreSQL 18) | Verdict |
|---|---|---|---|
| A1 full history | `migrate deploy` of the 234 directories on the new database | 603 tables (298 non-owned, empty), **20 money tables present**, an `INSERT INTO "LedgerTx"` succeeded; 12.5 s | rejected: puts the money tables on the wrong database with no error and leaves 298 non-owned tables for criterion 5 *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| A2 `bootstrap` | `data-split.mjs bootstrap`: derived schema, raw SQL copied from a live database named in `DATABASE_URL_SOURCE` | 305 tables, 0 money tables; **source-dependent** (a source with one CHECK removed exited 0 with 211 CHECK instead of 212); a failure leaves 0 triggers and 0 CHECK and a re-run exits 1; no CI step runs it | not the install path of record; rehearsal tool only |
| **A3 generated pair** | the same derived schema as two committed generated files (baseline, frozen supplement), applied by plain `migrate deploy`; later changes incremental; Provider pattern | 305 tables, 0 money tables (`42P01` on a money INSERT), deterministic (2 of 2 pairs SHA-256 equal), 3.1 s, ledger 2 rows, 0 unfinished | **proposed** |
| K1 / K2 / K3 (kernel) | K1 bootstrap plus `empi.sql` outside the ledger; K2 EMPI as an entry that bootstrap marks applied; K3 EMPI as an entry of the generated pair | K2 fails P3018 on a database that already has EMPI (`empi.sql` is a plain dump); K3 187 tables, ledger 3 rows, 1.9 s | K3 proposed for a NEW kernel database only |

State on `main` today (CODE-READ, Marketplace `785dd36a`): the pair exists. `prisma/split/baseline/marketplace/migrations/` holds `00000000000000_baseline` and `00000000000001_baseline_supplement`; `platform/migrations/` holds `00000000000000_baseline`, `00000000000001_empi_unmanaged`, `00000000000002_baseline_supplement`; each database has a manifest (SHA-256 per file, expected counts, schema fingerprint, generated with PostgreSQL 16.16, the TEST engine) and a drift allowlist. Tool: `scripts/data-split-baseline.mjs` (`verify` offline, `generate` and `scratch` in a throwaway local container). Its README says a new raw-SQL object enters through an incremental migration, not the supplement. Committed expected counts: marketplace 307 tables, 53 triggers, 214 CHECK, 1 NOT VALID, 44 foreign keys, 889 indexes; kernel 187, 16, 85, 0, 26, 535.

### 1.3 Scope of K3 (what the coordinator is really choosing)

The Phase B design (own-DB note, steps 1 to 5) creates ONE new database, `kiorly_marketplace`. It copies the Marketplace-owned tables out of `platform` and keeps the `platform` copy as the rollback. It does not create a new kernel database. So:

| Item | Needed for the Phase B windows? |
|---|---|
| A3 pair for `kiorly_marketplace` | **yes** (step 2 of the design: "run the marketplace migrations" resolves to the pair, not the 234 history) |
| K3 pair for the kernel | **no**, unless the coordinator decides the kernel moves to a NEW database named `kiorly_platform` (the design table names it; whether that is a rename of `platform` or a new database is not stated: UNVERIFIED). The pair is also what a fresh scratch or drill environment installs |

### 1.4 Recommendation (PROPOSAL)

1. Accept A3 for `kiorly_marketplace`: the pair on `main` is the install path of record; `bootstrap` stays a rehearsal tool.
2. Accept K3 as the install path of any NEW kernel database and of scratch drills; do not apply it to the existing `platform` database (its ledger stays the 234 history; `migrate deploy` of an EMPI entry on a database that already has EMPI fails, measured K2).
3. Replace the number thresholds T-A3 and T-A4 of W643 with "equals the committed manifest" (F2). Keep T-A1, T-A2, T-A6, T-A9, T-A10 as written.
4. Wire `data-split-baseline.mjs verify marketplace` and `verify platform` (offline, no database) into CI as a follow-up PR; until then T-A5 and T-A7 have no CI proof (F3). The scratch run (`scratch`) needs Docker and stays a manual or nightly check.
5. The 15 history-to-derived differences of W643 section 2.3 live in the committed drift allowlist; they are reviewed items, not a reason to prefer A1.

### 1.5 What each answer changes

| If the coordinator | Then |
|---|---|
| accepts A3 (and K3 scope as 1.4) | closure criteria 6 and 7 are measured on a database installed by `migrate deploy` of the pair; the T-A gate reads the manifest; the verify step is added to CI |
| chooses A2 | the install depends on a live source database at install time; every run needs the source named and a CHECK-count gate; criterion 5 is unaffected |
| chooses A1 | criterion 5 needs 298 documented non-owned tables; a guard on all 19 money tables is mandatory on the Marketplace database too; not recommended *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| wants a contract step that drops non-owned copies | irreversible deletion: class G, founder-gated, unchanged by this record |

## 2. DR-2: the process that serves the Pay owner during Phase B

### 2.1 Question

W643 section 3.2 and section 3.4: after the Marketplace business process moves to `kiorly_marketplace` it holds none of the 19 money tables; its 11 routed money methods must reach the Pay owner over the signed `pay-owner` port (`PAY_OWNER_PORT_REMOTE=true`, the mechanism the Provider already runs). Which process is the owner while that happens? *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]*

### 2.2 What runs today (CODE-READ, workspace `fc91d362`, `infra/tofu/deploy/compose`)

| Container | Role and key env | Note |
|---|---|---|
| `platform-api` (port 4000) | `KIORLY_SERVICE_ROLE=marketplace`, `JOBS_ENABLED=false`, `PRISMA_MIGRATE_ON_BOOT=true`; test override `mem_limit` 640m and the `*_MARKETPLACE_SERVE` flags true | the only container on the platform database besides jobs; serves every business route and the Pay owner port (`PayOwnerPortModule` LOCAL, W550) |
| `platform-jobs` (port 4001) | role `marketplace`, `JOBS_ENABLED=true`, migrate off | the single scheduler; which database it must use after the switch is open (O-3) |
| `platform-provider` (port 4020) | role `provider`; peer `SEPARATION_PEER_MARKETPLACE_URL=http://platform-api:4000` | already on its own database |
| edge (Caddy) | `@platform` default to `platform-api:4000`; `@webhooks` to `platform-api:4000`; `@kernel_owner_route` (9 prefixes, flag `KX_KERNEL_OWNER_ROUTE` default off) to `platform-api:4000`; provider paths to `platform-provider:4020` when `KX_PROVIDER_SPLIT=on` | the kernel-owner block says it exists "so a later unmount of the marketplace default upstream cannot strand them", i.e. it was written for a move of the default, not of the owner |

There is no kernel-owner container and no second Marketplace container. The library roles are `all`, `marketplace`, `provider`, `admin`; the Marketplace image maps `""`, `platform`, `all` and `marketplace` to the same composition (`entrypoint-role.mjs`, `main.ts` and `main-marketplace.ts` both call `runService('marketplace')`).

### 2.3 Options

| Option | What | Provider env change | Edge change | Code change | Rollback |
|---|---|---|---|---|---|
| **P-A** (proposed) | `platform-api` stays the owner on the kernel database (money, identity, audit, webhooks, owner-only admin). A NEW container (same image, role `marketplace`, own `DATABASE_URL`) serves Marketplace business traffic on `kiorly_marketplace` with `PAY_OWNER_PORT_REMOTE=true` and `SEPARATION_PEER_SHARED_URL` pointing at the owner; `*_MARKETPLACE_SERVE` true on the new container, false on the owner | `SEPARATION_PEER_MARKETPLACE_URL` to the new container (1 variable); the Pay peer stays `platform-api:4000` (the `kx-provider-split-env.sh` default) | `@platform` default to the new container; `@webhooks` and the kernel-owner block stay on `platform-api` | F4 wiring (route options); a compose service in the workspace repo | repoint the default and the one Provider variable, stop the new container; no data deleted (the `platform` copy stays) |
| P-B | `platform-api` becomes the business process (its `DATABASE_URL` switches, as design step 4 says) and a NEW container becomes the owner on the kernel database | `SEPARATION_PEER_SHARED_URL` (Pay) to the new owner (1 variable, `KX_PROVIDER_PAY_PEER_URL` already overrides the default); the marketplace peer stays | `@webhooks` and every kernel-owner path to the new owner; default unchanged | F4 wiring plus an owner composition for the new container (it must not run the business composition on the kernel database) | `DATABASE_URL` back and stop the owner; the owner container's data is the live kernel database |
| P-C | a new library role `kernel` (service-profile, entry point, `Dockerfile.service`, boot check) hosting the owner | as P-B | as P-B | library and Marketplace changes in several repos | as P-B |
| P-D | the Pay owner runs on the Provider process | n/a | n/a | n/a | n/a. Rejected: the 19 tables are PLATFORM-owned (rule D6, single writer); the Provider holds none by design and its guard denies them *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |

### 2.4 Evidence for P-A over P-B (all CODE-READ unless stated)

| # | Evidence | Favours |
|---|---|---|
| 1 | Every durable name already points at `platform-api`: Provider Pay peer default, `@webhooks`, `@kernel_owner_route` | P-A (keeps the Pay peer, webhooks and kernel paths unchanged; P-B moves all three) |
| 2 | The edge block comment is written for a move of the default upstream with kernel paths pinned to `platform-api` | P-A |
| 3 | `platform-api` migrates the existing ledger on boot and holds the live Pay state; P-A does not change which process owns the live money state during the window | P-A (smaller blast radius on money; money stays MOCK) |
| 4 | The business process is the one that changes database in the design (step 4: "restart only marketplace"); P-A restarts a NEW container and leaves the old one running | P-A (rollback never touches the owner) |
| 5 | P-B needs an owner composition that does not exist (F6) before it can start | P-A |
| 6 | P-A needs a second always-on container: `platform-api` is limited to 640 MB on TEST; the 19 Dec runtime note recorded about 2.9 GB of 4 GB already limited (STALE, 8 days old; not re-measured) | P-B or P-C if the host cannot take it |
| 7 | P-A leaves the owner container mounting every business module against the kernel database, where the Marketplace-owned tables are now frozen copies. Safe only if nothing but the owner paths is routed there and the Marketplace owner ports are not served there | risk of P-A; mitigations: edge default off the owner, `*_MARKETPLACE_SERVE=false` on the owner, T-B3 counts rows on both sides |

### 2.5 Recommendation (PROPOSAL)

1. **P-A for Phase B.** Same image, role `marketplace`, environment and edge only, plus the F4 wiring change in Marketplace `service-bootstrap.ts`.
2. **P-C later.** After the Marketplace switch is proven (closure windows B1 to B5), split the kernel into its own role; this is the "kernel service split after the Marketplace switch" of W643 3.4.
3. Order of work, all agent-doable and none a window: (a) F4 wiring with a red-first unit test (REMOTE boots, LOCAL unchanged, missing route options still refused); (b) workspace compose service for the business container, dormant under a profile; (c) the Provider guard extension 14 to 15 (Option B) (W643 3.4 step 2) with the writer proof; (d) T-B3 two-service CI case and T-A8 boot test; only then the TEST windows. *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]*
4. Add `admin/qualification` to the workspace Caddy kernel-owner block: the generated map and snippet have 10 prefixes, the workspace Caddyfile has 9 (CODE-READ). Harmless while the default and the owner are the same upstream; it strands the qualification routes the moment the default moves under P-A.

### 2.6 Classification and conditions

| Item | Class | Why | Changes to |
|---|---|---|---|
| P-A with the F4 wiring | A | implementation of the Phase B design inside approved architecture; mechanism already DEPLOYED on TEST for the Provider (W550, W558, MEASURED then) | G if the business container is given any credential or route to the kernel database; any exception to closure criterion 2 or 3 |
| A second always-on container on the TEST host | A if the memory and disk gates pass | no new account, plan or fee | E for a larger host or paid capacity; cost UNKNOWN today, not estimated |
| LIVE | unchanged | launch guard, G01 to G20, manual deploy workflow | founder-only |
| Money | unchanged | D2 stays PENDING_LEGAL (class F); money stays MOCK | none |

## 3. Open questions (not decided here)

| # | Question | Label | Who |
|---|---|---|---|
| O-1 | Does the kernel database become a NEW `kiorly_platform` (K3 then applies and 175 tables are copied) or stay `platform` | UNVERIFIED | coordinator |
| O-2 | Library role or Marketplace-side entry for the owner composition that mounts `ControlPlaneModule` (flag writes, `control/v1/flags/snapshot`) | UNVERIFIED | coordinator, after the routing read |
| O-3 | Which database and process the single scheduler (`platform-jobs`, role `marketplace`) uses once business and owner differ; jobs of Marketplace-owned tables must run on `kiorly_marketplace`, owner jobs on the kernel | UNVERIFIED | coordinator, Phase B design |
| O-4 | Is the image deployed on TEST older than the W688 swap (so flags still come from the local control plane today) | UNVERIFIED | release check |
| O-5 | Will the Provider guard extension (14 to 15 tables, Option B) be blocked by a legitimate Provider writer (`PayControlPlaneService`, `PspConfigService` may be mounted) | UNVERIFIED, W643 3.4 step 2 | the guard PR *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |

## 4. Acceptance (coordinator fills; empty means not accepted)

| Decision | Accepted | Rejected | Chosen option | By | Date | Note |
|---|---|---|---|---|---|---|
| DR-1 A3 for `kiorly_marketplace`, K3 for a new kernel database | yes (A3 only) | | A3 for `kiorly_marketplace`; K3 not needed while the kernel stays `platform` (O-1) | claude-coordinator (class A, within approved architecture) | 2026-12-28 | Reversible; TEST only; no LIVE; money MOCK. Acceptance is of the design, not of any run.
| DR-2 Pay owner process | yes | | P-A: `platform-api` stays the Pay owner; a NEW dormant business container `platform-marketplace` (port 4010, compose profile `marketplace-split`) with role `marketplace`, `JOBS_ENABLED=false`, `PAY_OWNER_PORT_REMOTE=true`, own `DATABASE_URL` for `kiorly_marketplace` | claude-coordinator (class A) | 2026-12-28 | F4 wiring already merged (Marketplace PR 683). O-1: kernel stays `platform` for Phase B. O-3: `platform-jobs` keeps the kernel database; Marketplace-owned jobs stay off in the new container until a separate ruling. Host headroom must be re-measured before the container ever starts on TEST. Env file: example file `env/marketplace-split.env.example` in the workspace; no real credentials.

## 5. Non-claims

0 of criteria 6 to 9 are MET. No ledger, role, database, container or flag was created or changed. The scratch numbers in section 1.2 are W643's (one run each, synthetic schema, PostgreSQL 18; TEST runs 16.16); the committed manifest numbers are from the 16.16 generation. Reading the compose and Caddyfile at `fc91d362` does not prove what is running on TEST today. LIVE untouched and unproven. Proposed thresholds are proposals until accepted.

`[creative-tools]` n/a.
