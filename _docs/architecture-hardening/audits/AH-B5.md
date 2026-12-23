# AH-B5: `@kiorly/platform` package graph (repo mshall/kiorly-backend-components)

Evidence labels: CODE-READ (file:line or file), MEASURED (command and number), UNVERIFIED.
Basis: `origin/main` 4de0287 (22 Dec 2026 14:12Z), extracted read-only with `git archive` into the scratchpad. Consumer sources: `gh api .../tarball/main` of kiorly-marketplace and kiorly-provider-services, both pinned to platform 4de0287. About 9 GitHub API calls used.

## Scope
Package exports, deep imports by consumers, `tools/libs.mjs`, the pinning mechanism, Prisma coupling, import-time side effects, test code in the runtime artifact, size, module cycles, and the impact of a messaging-only change. Not covered: AH-B1, B3, B4, B6, B7, B9, per the task brief.

## Findings (ranked)

### 1. The "logical entry points" are not used. All real consumption is deep imports through the `./*` wildcard.
- CODE-READ `package.json` exports: `.`, `./core`, `./pay`, `./comms`, `./identity`, `./test-kit`, `./tools/*`, `./*.json`, and the catch-all `"./*": dist/*.js`.
- MEASURED (rg over consumer sources): marketplace has 1925 `from '@kiorly/platform/...'` imports. 0 use `@kiorly/platform`, `/core`, `/pay`, `/comms` or `/identity`. Provider-services has 799, also 0.
- MEASURED: only 507 of 1925 marketplace imports (26%) and 257 of 799 provider imports (32%) go through a `*-public` barrel. The rest reach into internal files. Examples: `common/errors` 183 times, `prisma/prisma.service` 255 times, `common/providers/vendors/*`, `pay/orchestration/adapters/kashier`, `ops/control-center-*`, `passport-v2-g1/sdk/*`.
- MEASURED: 320 distinct deep subpaths are used by the two consumers together (306 in marketplace, 112 in provider-services). The package has 789 non-spec modules, so every internal file is effectively public API. Any rename or move is a breaking change, which freezes the layout.
- MEASURED: there are 51 `*-public.ts` barrels with 293 `export` statements.
- CODE-READ: `src/entry/*.ts` are generated `export * as x from '../x/x-public'` files. `groups.json` itself says the group edges are cyclic and that this is why they are not separate packages.
- MEASURED (load test, `require()` from a vendored copy, single run, so cold-cache noise applies):

| Import | Time | Platform modules loaded |
|---|---|---|
| `common/errors` | 290 ms | 1 |
| `messaging/messaging-public` | 888 ms | 55 |
| `ops/ops-public` | 246 ms | 85 |
| `pay/pay-public` | 643 ms | 275 |
| `core` / `.` | 481 ms | 394 of 789 |

  Barrels do not give isolation. Importing `messaging-public` pulls in 55 modules, including common, prisma and outbox.

### 2. One 21-module runtime import cycle sits at the centre of the graph, so there are no independent packages today.
- MEASURED (Tarjan SCC over relative imports in non-spec `src`, `import type` excluded as best I could):
  - 1033 cross-module runtime edges.
  - One strongly connected component of 21 modules: `auth, channel-config, commissions, common, content-i18n, control-plane, engagement, market, messaging, ops, organization-registry, outbox, partners, passport, patient, pay, platform, prisma, providers, safety, service-ports`.
  - Counting type imports too, the same set results, plus `address` etc. as dependents.
- Back-edges that hold the cycle together (CODE-READ, file:line):
  - `common/auth.ts:3` imports `auth/assignments-public`.
  - `common/growth-flags.ts:1` imports `market/market-core-public`.
  - `common/resolution-center-core.ts:6` imports `safety/safety-public`.
  - `common/ports/owner-reads.port.ts:1` imports `prisma/prisma.service`.
  - `prisma/data-split/cross-db-events.ts:3` imports `outbox/outbox-public`. `outbox/outbox.service.ts:4` imports `prisma/prisma.service`, which makes a prisma <-> outbox cycle.
  - `auth/jwt-auth.guard.ts:33` imports `ops/ops-public`.
  - `market/market.service.ts:3` imports `service-ports/port-config-public`.
  - `service-ports/service-ports.module.ts:2,4,5` import engagement, patient and pay. `service-ports/shared-port-handlers.ts:4` imports engagement.
  - `channel-config/channel-config.service.ts:6` imports messaging. `providers/providers.config.ts:1` and `providers.service.ts:2` import channel-config. `pay/pay.module.ts:21` imports providers.
  - `webhooks/webhooks.module.ts:4` imports comms.
- Consequence (MEASURED, reverse and forward closure on the module graph): a change in any of messaging, outbox, prisma, common, auth or pay reaches the same 45 dependent modules, and each of them reaches 20 others. Dependency analysis cannot tell a messaging change from a pay change.
- `docs/EXTENDING.md:56` already records this ("group entry points are cyclic at directory level... moving [ops, channel-config, webhooks, service-ports] into a top layer and breaking the four pay/identity edges allows separate packages later"). I did not find a ticket or owner for it. UNVERIFIED that none exists.
- Smallest cycle-breaking cuts (proposed, each a 1 to 3 file move):
  - Move `common/auth.ts`'s role types into `auth` or `common` itself.
  - Make `common/growth-flags.ts` take the default market as a parameter.
  - Move `safety` detectors below `common`.
  - Put `PrismaService`/`Tx` behind an interface in `database`, so outbox and `cross-db-events` stop depending on each other.
  - Move `auth -> ops` (jwt-auth.guard) into an auth-owned port.
  - Move `market -> service-ports` `isPortRemote` into `market` or a config module.
  - Invert `service-ports -> engagement/patient/pay` into registrations.

### 3. A single release unit: every change moves the pin for both services.
- CODE-READ `libs.lock.json` in marketplace and provider-services: `platform: {repo, ref: 4de0287241638098c18d5e157e6b5563bb1abf7e, version: 0.1.0}`. They are identical today. `version` stays 0.1.0, so the SHA is the only version.
- CODE-READ `tools/libs.mjs`: with `--root`, it runs `dev-setup.mjs` and `pack-vendor.mjs` of the package checkout and untars the result into `<service>/vendor/kiorly-platform`. It fails unless `git rev-parse HEAD` equals the pinned ref. So each consumer CI job builds the whole package from source with `nest build` of 789 modules and `NODE_OPTIONS=--max-old-space-size=8192` (`tools/build.mjs:8`). Cache key: `hashFiles(libs.lock.json)` (marketplace `.github/actions/setup/action.yml:34`; provider `libs-key` in ci.yml).
- `dev-setup.mjs` generates the package's own dev Prisma client from the marketplace schema at `moved.json` `source.sha` (f8d5368, which is not the current marketplace main). So the compiled `.d.ts` is typed against one schema snapshot (CODE-READ `tools/dev-setup.mjs:14-21`).
- libs.lock `_doc` in the package still names the retired `scripts/libs.mjs` (CODE-READ `libs.lock.json:2`). Cosmetic.
- Pin bump granularity is one SHA for everything, so no "messaging-only" version exists.

### 4. Messaging-only change: who is affected today (for the acceptance test "messaging-only release forces no unrelated deploy")
- Consumers of `@kiorly/platform` (CODE-READ `consumers.json` plus MEASURED rg): exactly two, `kiorly-marketplace` (apps/api only; mobile, ops, web and widget do not import it) and `kiorly-provider-services` (apps/api). `kiorly-clinic` / this Clinic repo has 29 mentions of the package only in `_docs` (MEASURED: 0 in code or `package.json`). Clinic is not a consumer. Pharmacy, lab, dental, radiology: UNVERIFIED (local checkouts showed 0 hits, no GitHub code search result because the search returned 0).
- Direct messaging-family import sites (MEASURED, paths `messaging|comms|engagement|channel-config`):

| Consumer | Files | Of which non-spec src |
|---|---|---|
| marketplace | 60 | 35 |
| provider-services | 17 | 16 |

  Provider-services imports: 6 `messaging-public`, 3 `comms-public`, 11 `engagement-public`, 2 `channel-config-public`.
- Inside the package, `messaging/comms/engagement` are imported by channel-config (1), comms (1), engagement (3), ops (1), service-ports (2), webhooks (1) and `entry` (CODE-READ, MEASURED rg). Via channel-config, `providers`, `pay` and `address` are indirect dependents.
- Current answer: any change to the package, messaging or not, changes the SHA that both consumers pin. Both consumers then rebuild the package and must re-run CI. Neither deploy workflow is path-filtered on the pin: `deploy.yml`, `deploy-kx-test*.yml` are `workflow_dispatch` or push main and pick up the pin (marketplace `deploy.yml` push trigger is commented out, CODE-READ lines 8-13). Provider-services `deploy-kx-test.yml` is separate. UNVERIFIED whether the provider push trigger runs on any `libs.lock.json` change.
- Marketplace CI has change detection (`changes` job, `changed-zones.mjs`, ci.yml:127, 218). I did not check whether a `libs.lock.json` change is treated as "affects everything". UNVERIFIED.
- Test design suggestion: see Recommended actions item 2.

### 5. Shared Prisma use: the package is typed against one consumer's schema and accesses 159 models.
- MEASURED: 117 non-spec files, 1584 `prisma.<model>.<op>` calls, 159 distinct model delegates used by the package. `@kiorly/prisma-client` is a peer and each consumer generates its own client from its own schema (`tools/libs.mjs --prisma-client`). A consumer whose schema lacks a model the package touches fails at type-check or runtime. `test-fixtures/consumer-inputs/model-databases.json` maps models to PLATFORM, MARKETPLACE, PROVIDER or ALL zones. Schema ownership is AH-B3, so no more analysis here.
- 17 of 46 modules import `@kiorly/prisma-client` directly (MEASURED, `edges.json`). 1 imports `@prisma/adapter-pg`.

### 6. Import-time side effects (CODE-READ and MEASURED counts; none are fatal, but they are real and make tree-shaking impossible)
- Import-time registries and mutation:
  - `pay/orchestration/adapter-registry.ts:89` and `adapters/kashier.ts:112` call `registerAdapter(...)` at module load.
  - `engagement/templates.i18n.ts:115`, `comms/comms-templates.i18n.ts:98`, `reference-catalogue/reference-defaults.i18n.ts:41` call `registerContentSources(...)`.
  - `service-ports/port-definitions.ts:53,84` mutates `PORT_DEFS` via `Object.assign`.
  - Order and presence of these registries depend on which deep paths a consumer imports.
- 79 top-level declarations read `process.env` (MEASURED rg). Most are lazy arrow functions, but some evaluate at load, for example `test-kit/db-url.ts:6`. `passport/passport-redeem.service.ts:13` and `passport.service.ts:11` define `num()` helpers that read env lazily. No `setInterval` or `process.on` at module top level. Timers are in `OnModuleInit`-style services (outbox, flags, policy, relationships, passport-v2 hub, pay orchestrator) with `.unref()`. `installProcessSafetyNet` is an exported function, called explicitly (CODE-READ `common/outbound-http.ts:26`). That is the correct pattern.
- 14,710 of the 789 modules' LOC are two generated help bundles (`help/content/help-bundle.generated.ts` 8192 LOC, `help-media.generated.ts` 6518 LOC) that load when `help` is imported. Help is in `core`, so `@kiorly/platform` and `/core` load them. The generated file is shipped in `src/` and `dist/`.

### 7. Test code in the runtime artifact
- MEASURED/CODE-READ: `src/test-kit/` is compiled into `dist/test-kit` (88 KB) and reachable through `./test-kit` and the `./*` wildcard. `test-kit/harness.ts` imports `@nestjs/testing` and `supertest`; other files import `jose`, `pg`, `node:child_process`. Both test peers are `optional`, so the package does not force them on consumers (CODE-READ `peerDependenciesMeta`). `./test-kit` depends on 4 other modules (auth, control-plane, prisma, common).
- Also in dist (not behind `./test-kit`): `prisma/zone-reads.test-support.ts` (consumers import it, marketplace 2x), `safety/search-relevance.fixture.ts`, `platform/adapters/growth/fixtures/*.json` (fixture JSON, MEASURED 7 files). `pack-vendor.mjs` strips `*.spec.ts` from `src` only. Fixture and test-support files ship to production images.
- `tools/package-guards.mjs` skips `test-kit`, `fixtures` and `generated` dirs, so rules (no host literals, no AWS SDK outside adapters, no secret shapes) are unenforced there (CODE-READ lines 12-13).
- Provider-services also deep-imports `test-kit/global-setup`, `global-teardown`, `db-url` in 3 files (MEASURED).

### 8. Size of the vendored output and dependency footprint
- MEASURED (agent-psvc-platform worktree and a marketplace worktree `vendor/kiorly-platform`, build slightly older, 762 vs 789 JS files):
  - Tarball: 4,974,886 bytes (about 4.7 MiB).
  - Installed in a consumer: about 28.8 MB: `dist` 20.1 MB, `src` 8.5 MB, `tools` 68 KB.
  - `dist` has 762 `.js`, 762 `.d.ts` and 762 `.js.map`, so source maps and sources are both shipped.
  - Within `dist`: `ops` 4.9 MB, `common` 1.6 MB, `pay` 1.6 MB, `help` 1.5 MB, `messaging` 0.5 MB.
- Source size, MEASURED on origin/main: 1006 `.ts` files, 789 non-spec, 108,238 non-spec LOC.
- LOC per module (non-spec): ops 42,885 (152 files, 39.6% of the package; 147 `control-center-*` files); help 15,355; pay 6,260; common 5,550; commissions 4,518; auth 3,731; control-plane 2,926; messaging 2,185; service-ports 1,965; passport-v2-g1 1,784; enterprise-ops 1,687; organization-registry 1,474; comms 1,438; empi 1,307; relationships 1,267. All other modules are below 1,200.
- Dependencies: 17 peer dependencies (7 optional via `peerDependenciesMeta`: contracts, engines, patient-identity, pay-contract, prisma-client, nestjs/testing, supertest), no `dependencies`. Package-level external imports (MEASURED, `edges.json`): `@nestjs/common` in 44 modules, `@nestjs/swagger` 36, `class-validator` 26, `node:crypto` 25, `@kiorly/contracts` 17, `@kiorly/prisma-client` 17, `@kiorly/engines` 8, `express` 8, `pg` 2. Transitive dependency count: UNVERIFIED (no consumer `npm ls` run). A consumer's `node_modules` in a worktree has 699 top-level entries, which is the whole service, not the package.
- Note `express` is imported in 8 modules but is not declared as a peer (CODE-READ package.json peerDependencies; relies on the consumer's platform-express).

### 9. Pinning model differs by consumer
- Marketplace `libs.lock.json`: `libs: {}` and `platform`, `prismaClient`; `scripts/bootstrap.mjs` is 24 lines. Provider-services also pins contracts, pay-contract, patient-identity, engines separately (CODE-READ). The package's own `libs.lock.json` pins the same four libraries at possibly different refs. UNVERIFIED whether the refs agree across the three lock files (I did not diff them). A mismatch is a real risk because `@kiorly/contracts` is a peer.
- `consumers.json` lists the 2 consumers with phases (marketplace `pending-removal` = report only; provider `enforced`). No consumer-version matrix test exists: `consumer-guard.mjs` checks for moved files only, not that the consumer builds against the new package (CODE-READ `consumers.json` doc).
- `ci.yml` has `unit`, `typecheck`, `pack-and-boot-proof` (pack plus `boot-proof.mjs`), `package-guards`, `consumer-guard`, `tree-gate`, gitleaks. Nothing builds either consumer against a PR SHA (CODE-READ job list). That is the missing contract test for the messaging-only goal.

## Proposed logical package boundaries (mapped to EXISTING directories)
Mapping only, no moves. "Back-edge" means current import that must be cut first.

| Proposed package | Existing code | Notes |
|---|---|---|
| core | `common/*` (excl. `ports`, `providers`), `health`, `status`, `demo`, `sandbox`, `policy`, `safety`, `service-profile` | 5,550 LOC `common`; back-edges to auth, market, safety, prisma |
| database | `prisma/*` incl. `prisma/data-split`, `client-factory`, `zone-reads` | needs outbox decoupling (`cross-db-events`) |
| config | `common/config.ts`, `channel-config/*`, `common/deployment-mode.ts`, `common/hosts.ts` | channel-config imports messaging |
| auth | `auth/*` (3,731 LOC) | back-edge to `ops` in `jwt-auth.guard.ts:33` |
| tenancy | `organization-registry`, `enterprise-ops`, `relationships`, `partners`, `providers` (registry side) | `enterprise-ops` also imports `ops` |
| regions | `market`, `kiorly-markets`, `address`, `content-i18n`, `common/market-time`, `common/locales*` | `market` imports `service-ports` |
| feature-flags | `control-plane/*` (flags.service, flag-catalogue, evaluator, governance) | 2,926 LOC; imports auth, prisma, outbox |
| service-ports | `service-ports/*`, `common/ports/*` (18 files, 560 LOC) | invert dependency on engagement, patient, pay |
| events | `outbox/*`, `prisma/data-split/cross-db-events.ts`, `common/ports/cross-product-events.port.ts` | tiny (175 LOC); cut prisma <-> outbox |
| outbox | same as events (keep as one package, `events` is the port, `outbox` the store) | n/a |
| observability | `reliability`, `pay/pay-metrics*`, `common/outbound-http.ts`, `status`, `health` | no logger/trace module exists today (MEASURED find), so this package is thin |
| pay-client | `pay/*` (6,260), `commissions` (4,518), `patient-pay`, `finance-documents`, `product-plans`, `common/providers/vendors/{paymob,fawry,stripe,...}` | pay -> providers/passport back-edges |
| messaging-client | `messaging/*` (2,185), `comms/*` (1,438), `engagement/*` (884), `common/providers/vendors/{meta-whatsapp,twilio-sms,ses,smtp,push,apns}`, `webhooks` | the minimal messaging cut set; today needs channel-config, providers, content-i18n, control-plane |
| audit | `ops/audit-integrity.*`, `ops/control-center-audit-center.ts`, `comms/comms-audit.ts`, `auth/auth-denial-audit.ts` | scattered; `ops` owns the main service |
| consent | `patient/consent/*` (4 files), `messaging/unsubscribe`, `patient/*` consent surface | `patient` imports auth, outbox, providers |
| identity (extra) | `patient`, `passport`, `passport-v2-g1`, `family-hub`, `empi`, `qualification` | already a group in `groups.json` |
| ops-console (extra) | `ops/*` (42,885 LOC, 147 control-center files), `help` | should leave the shared package: it is 40% of LOC and generated help is 15K LOC |
| test-kit | `test-kit/*`, `prisma/zone-reads.test-support.ts`, `safety/*.fixture.ts`, `platform/adapters/growth/fixtures` | separate, dev-only dependency |
| build-tools | `tools/*` (libs, pack-vendor, build, tree-gate, consumer-guard, gen-prisma-client, rewrite-consumer) | consumers fetch `tools/libs.mjs` via `./tools/*` export today |
| contracts | `service-ports/port-contract*`, `common/ports/*`, `test-fixtures/consumer-inputs/*`, `@kiorly/contracts` peer | wire shapes only, no logic |

Smallest first split that is actually separable by file moves: `ops-console` + `help` (largest, mostly depended upon by `entry` only; `ops` imports 11 modules but few import `ops` back: only `auth/jwt-auth.guard.ts` and `enterprise-ops`).

## Risks
- A messaging fix forces a new SHA and a full rebuild/re-test of 789 modules in two services; there is no way to ship it as messaging-only.
- The 21-module cycle prevents a clean publish of any subset. Splitting without first cutting the 7 or so back-edges produces circular package dependencies.
- 320 deep subpaths in use make internal moves breaking changes. Refactors must keep re-export shims, otherwise both consumers break.
- Import-time registries plus the wildcard export make runtime behaviour depend on which deep paths a consumer imports.
- Fixture, test-support and test-kit code is published and installed in production images.
- The compiled typings follow one marketplace schema snapshot, so a consumer-only schema change can break the package type-check.
- A mismatch between the package's `libs.lock.json` and the consumers' contract/engine refs is possible (UNVERIFIED).

## Recommended next actions
1. (P0, owner: coordinator + whoever owns `kiorly-backend-components`, e.g. DeepSeek) Add a consumer build matrix to the package CI: for each consumer in `consumers.json`, check out its main, set `platform.ref` to the PR SHA, run bootstrap, typecheck and the unit subset. This is the missing contract test. Budget cost: one build of 789 modules per consumer, so run only when `src/**` changes.
2. (P0, same owner) Define the acceptance test "messaging-only release forces no unrelated deploy" as a path-to-consumer map: publish `tools/` output `affected-consumers.json` per commit from the module graph (`tools/` already has `extract.mjs`; the Tarjan script used here is in `/private/tmp/.../scratchpad/graph.mjs`, UNVERIFIED as a durable location). Today it yields "both consumers, always". The test passes only after the cuts in item 3. Assertions to automate: (a) a change confined to `messaging/**`, `comms/**`, `engagement/**` changes no file in the pay-client set, (b) a pay-only consumer image digest is unchanged.
3. (P1, owner: backend-components maintainer) Break the back-edges listed in finding 2, in this order: `common -> auth/market/safety`, `prisma <-> outbox`, `auth -> ops`, `market -> service-ports`, `service-ports -> engagement/patient/pay`, `channel-config -> messaging`, `pay -> providers`. Each is a small PR with `import type`/interface extraction. Add a CI cycle gate (dependency-cruiser or the Tarjan script) with a baseline that must only shrink.
4. (P1, same) Close the wildcard: replace `./*` with `./<module>/<barrel>` entries, generated from the barrels, and migrate the 306 + 112 deep paths to barrels or add the missing barrel exports. Keep `./*` behind a deprecation flag until both consumers migrate, then measure the remaining count.
5. (P1) Move `test-kit`, `*.test-support.ts`, `*.fixture.ts`, `fixtures/` out of the runtime tarball into a `@kiorly/platform-test-kit` entry or a `files` exclusion, and update `package-guards.mjs` so it stops skipping those dirs. Consumers needing them should depend on the test-kit package.
6. (P2) Pull `ops` (+ `help`) out of the shared package into the service that owns the Control Center, or into its own package. It is 39.6% of LOC and 4.9 MB of dist.
7. (P2) Stop shipping `.js.map` and `src` unless a consumer guard requires them (`pack-vendor.mjs:12`: sources are shipped for consumer drift guards; replace with `moved.json` plus a file-list manifest). Expected saving, UNVERIFIED: about 9 to 14 MB of the 28.8 MB.
8. (P2) Version each logical package with semver rather than the SHA, so `libs.lock.json` can name per-package refs. Do this after items 3 and 4.
9. (P3) Fix the stale `libs.lock.json` `_doc` path and diff the `libs.lock.json` library refs between the package and both consumers in CI.

## Open questions
- Is any other repo (Clinic, pharmacy, lab, dental, radiology, platform) planned as a consumer? Mailbox notes suggest Clinic and V21 may consume after separation. Only 2 consumers exist today, and the package is a single unit by decision (README: "one copy per service").
- Should `ops` (Control Center) stay in the shared package because both services mount it? Marketplace mounts `ops.module` and provider-services imports `ops/ops.controller` and `control-center-*` too (MEASURED rg), so it is shared by design today.
- Which service owns the compile-time schema used by `dev-setup.mjs` after separation (it pins marketplace f8d5368)? Overlaps AH-B3.
- Decision 12 Option E (hybrid CI): do package-side path filters belong in the package CI or only in consumers' `changes` jobs? This affects how the acceptance test is wired.
- Whether provider-services push to main auto-builds and deploys on a pin bump (not read).
