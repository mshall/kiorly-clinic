# AH-D1 design: modularizing `@kiorly/platform` (23 Dec 2026)

Status: DESIGN ONLY, no code changed. Evidence labels: CODE-READ (file:line, repo `mshall/kiorly-backend-components` main, read via `gh api`), MEASURED (taken from audits AH-B5, AH-B2, AH-D2, not re-measured here), UNVERIFIED.
Inputs: `audits/AH-B5.md` (graph), `AH-B2.md` (provider mounts about 30 platform modules), `AH-D2.md` (versioning, pins, mixed-version gaps).

## 1. Problem in numbers (MEASURED, AH-B5)
- One package, one SHA: `libs.lock.json` pins `platform` at `4de0287` in marketplace and provider-services. `version` stays 0.1.0, so the SHA is the only version. Any change rebuilds 789 modules (`tools/build.mjs:8`, `nest build`, 8 GB heap) in both services.
- 320 distinct deep subpaths are imported (1925 marketplace and 799 provider imports). 0 imports use `.`, `/core`, `/pay`, `/comms`, `/identity`. Cause: catch-all export `"./*": dist/*.js` (`package.json:37-40`) makes every file public API.
- One strongly connected component of 21 runtime modules. 1033 cross-module edges. Messaging, pay and auth changes reach the same 45 dependents.
- Tarball 4,974,886 bytes, installed 28.8 MB (`dist` 20.1 MB: 762 `.js`, 762 `.d.ts`, 762 `.js.map`; `src` 8.5 MB). `ops` is 39.6% of LOC and 4.9 MB of `dist`. Test-kit, fixtures and test-support ship to production images.
- The group file already says the groups are cyclic and "not separate packages yet" (`groups.json:2`; `docs/EXTENDING.md:56`).

## 2. Target package set
Layers are strict: a package may depend only on lower layers (peer dependencies). The package graph must be a DAG and is gated (section 5). Names are `@kiorly/platform-<x>`; they live as npm workspaces under `packages/` in `kiorly-backend-components` (no new repo, no registry, no spend).

| Layer | Package | Takes (existing dirs) | Notes |
|---|---|---|---|
| L0 | `platform-kernel` | `common/*` (excl. `ports`, `providers`), `health`, `status`, `policy`, `safety` detectors, `service-profile`, role/claim types now in `auth` | no Prisma, no Nest module with state |
| L0 | `platform-ports` | `common/ports/*` (18 files, 560 LOC), `service-ports/port-contract*` | interfaces and handles only, so `PrismaService` becomes an interface here |
| L1 | `platform-data` | `prisma/*`, `data-split`, `client-factory`, `zone-reads` | implements `DatabasePort` |
| L1 | `platform-events` | `outbox/*` (175 LOC) + `cross-db-events.ts` | depends on `ports` only, not on `data` (cut in 4.1) |
| L1 | `platform-regions` | `market`, `kiorly-markets`, `address`, `content-i18n`, locales | `isPortRemote` moves in |
| L2 | `platform-auth` | `auth/*` | `ops` coupling replaced by a port (4.1 cut 5) |
| L2 | `platform-flags` | `control-plane/*` | |
| L2 | `platform-service-ports` | `service-ports/*` runtime | handlers register themselves (inversion) |
| L2 | `platform-channel-config` | `channel-config/*`, `common/providers` (vendor-neutral part) | no import of messaging |
| L3 | `platform-messaging` | `messaging`, `comms`, `engagement`, `webhooks`, messaging vendors (`meta-whatsapp`, `twilio-sms`, `ses`, `smtp`, `push`, `apns`) | the unit in the acceptance test; about 4.5k LOC (MEASURED sum: 2185 + 1438 + 884) |
| L3 | `platform-pay` | `pay`, `commissions`, `patient-pay`, `finance-documents`, `product-plans`, payment vendors | 6,260 + 4,518 LOC |
| L3 | `platform-identity` | `patient`, `passport`, `passport-v2-g1`, `relationships`, `organization-registry`, `empi`, `providers`, `partners`, `family-hub`, `qualification`, `enterprise-ops` | already one group (`groups.json:6`) |
| L4 | `platform-ops-console` | `ops/*` (42,885 LOC), `help/*` (15,355 LOC incl. two generated bundles, 14,710 LOC) | top layer: may import everything, nothing imports it |
| dev | `platform-test-kit` | section 6 | devDependency only |
| tool | `platform-tools` | `tools/*` | `./tools/*` export today (`package.json:31`) |
| facade | `@kiorly/platform` | shims only (section 3) | keeps the name and the 320 paths |

Rationale for not splitting further: the 51 `*-public.ts` barrels (293 exports, AH-B5 finding 1) are the existing seams; each barrel stays whole inside one package. Splits finer than a barrel are out of scope. `pay` and `identity` stay coarse because 3 pay-to-identity edges (`docs/EXTENDING.md:56`) are cut later (phase 5), not first.
Provider-side note (AH-B2 finding 1): after the split the provider can depend on only the packages it mounts; dropping the mounted `admin/payments` surface becomes an app-module decision instead of a library constraint.

## 3. Compatibility facade and release mechanics
1. `@kiorly/platform` keeps its name, `main`, `types` and `.`/`/core`/`/pay`/`/comms`/`/identity` entries (`package.json:7-29`). It contains no logic: generated files `dist/<old/deep/path>.js` and `.d.ts` that do `export * from '@kiorly/platform-<pkg>/<barrel>'`. Source of truth: generated `import-map.json` (old subpath, new package, new entry), built from the 320 used subpaths plus every existing `dist/*` path (so unused paths keep working too).
2. The facade declares the new packages as peer dependencies with exact pins managed through `libs.lock.json` (below). The facade file contents depend only on `import-map.json`, so a messaging release does not change the facade tarball.
3. Internal-file deep paths (about 70% of imports, AH-B5: 507 of 1925 and 257 of 799 go through barrels) map to the owning package's barrel. Where a symbol is not exported by the barrel, the owning package gets an additive barrel export first (no behaviour change), then the map points at it. A path with no sensible public home (for example `prisma/prisma.service`, 255 uses) maps to `platform-data` `./prisma-service`, documented as "kept for compatibility".
4. Pinning: `libs.lock.json` gets one entry per package, `{repo, ref, version}`; today the single `platform` entry (`tools/libs.mjs:34-37` checks `git rev-parse HEAD == ref`) stays valid for the facade-only period. `tools/libs.mjs` is extended to build each locked package from its own subdirectory, cache key `hashFiles` over that package's lock entry plus its dependents-in-range only. Existing consumers keep working with the old lock until they migrate.
5. Versions: semver per package, tags `platform-messaging-v1.2.0` (AH-D2 gap: no tags or releases today). Start at 0.1.0 equal to today's behaviour, 1.0.0 after the facade period. Release artefact = packed tarball plus sha256 as a GitHub release asset (AH-D2 action 1), vendor tarball stays the second copy.
6. Rule for dependents: a compatible (minor or patch) release of a lower package never forces a rebuild or repin of a higher package. A package only needs a new release when its own source or its declared peer range changes. A breaking change is a major plus a codemod and a 90-day dual-support window (AH-D2 F4).
7. Reproducible packs: `pack-vendor.mjs` (`:15-20`) must produce byte-identical tarballs for identical source (fixed mtime, sorted entries, no source maps with absolute paths). Needed for the digest assertion in section 7.

## 4. Breaking the 21-module cycle
### 4.1 Cuts, in order (each one small PR in `kiorly-backend-components`, no behaviour change, `import type` or interface extraction)
| # | Edge (CODE-READ) | Cut |
|---|---|---|
| 1 | `common/auth.ts:3` imports `auth/assignments-public` | already `import type` (erased at emit, comment at `:2`), so no runtime cycle, but `.d.ts` still links the packages. AH-B5 listed it as a runtime back-edge: correction. Move `RoleAssignment`/`AssignmentClaimState` types into `platform-kernel`; `auth` re-exports them |
| 2 | `common/growth-flags.ts:1` imports `market/market-core-public` (runtime, `DEFAULT_MARKET`) | take the default market as a parameter, or move the constant to `kernel` |
| 3 | `common/resolution-center-core.ts:6` imports `safety/safety-public` | move the detectors used into `kernel` (safety already assigned to kernel) |
| 4 | `common/ports/owner-reads.port.ts:1` imports `prisma/prisma.service` (type) | `ports` declares `DatabasePort`/`Tx` interfaces; `data` implements them |
| 5 | `outbox/outbox.service.ts:4` imports `prisma/prisma.service`; `prisma/data-split/cross-db-events.ts:3` imports `outbox/outbox-public` | outbox uses `DatabasePort` from `ports`; `cross-db-events` moves into `events` |
| 6 | `auth/jwt-auth.guard.ts:33` imports `ops/ops-public` | auth-owned `OpsPolicyPort`; `ops-console` provides the implementation (inversion) |
| 7 | `market/market.service.ts:3` imports `service-ports/port-config-public` | move `isPortRemote` into `regions` (config) |
| 8 | `service-ports/service-ports.module.ts:2,4,5` import engagement, patient, pay | handlers register through a `registerPortHandler` call in the owning module; `service-ports` imports none of them |
| 9 | `channel-config/channel-config.service.ts:6` imports `messaging/messaging-public` (and `providers`, `pay` reach channel-config) | channel-config exposes a `ChannelProbePort`; messaging implements it. Check that `messaging` does not import `channel-config` back: UNVERIFIED |
| 10 | `webhooks/webhooks.module.ts:4` imports `comms` | webhooks moves into `platform-messaging` (same package, edge becomes internal) |
Remaining cycle edges (`pay -> providers`, `pay <-> identity`, `identity -> core` 47 edges) are measured only at directory level (`docs/EXTENDING.md:56`); phase 5 re-runs the SCC after cuts 1-10 before choosing further cuts. UNVERIFIED how many survive.

### 4.2 Gates
- Module-level cycle gate in `kiorly-backend-components` CI (dependency-cruiser or the Tarjan script from AH-B5, committed under `tools/`, since the scratch copy is not durable). Baseline file: size 21 today, may only shrink. Counts type-only edges separately, because cut 1 shows they matter for `.d.ts`.
- Package-level gate: build the package graph from the `peerDependencies` of `packages/*/package.json`, fail on any cycle or any upward (higher-layer) edge. Active from phase 2 on.
- Import-time registries (`pay/orchestration/adapter-registry.ts:89`, `adapters/kashier.ts:112`, `engagement/templates.i18n.ts:115`, `comms/comms-templates.i18n.ts:98`, `service-ports/port-definitions.ts:53,84`, AH-B5 finding 6) are owned by the package that defines the registry; extensions use the explicit register call from the Nest module, never a module-load side effect across packages. Each package sets `"sideEffects": false` except files listed.

## 5. Moving 320 deep subpaths without breaking consumers
Phases (each phase is merged only with both consumer builds green against the PR SHA, see 5.4):
1. **Inventory and gate** (no code move). Generate `import-map.json`; add consumer build matrix to the package CI (AH-B5 action 1, today `ci.yml` has no consumer job: jobs `typecheck`, `unit`, `pack-and-boot-proof`, `package-guards`, `consumer-guard`, `gitleaks`, `ci.yml:26-99`). Add the ratchet lint (5.3).
2. **Workspace split, facade only**: create `packages/*`, move files with `git mv` (history kept), generate facade shims. Consumers change nothing but the lock ref. Acceptance: both consumers pass typecheck, unit, route-map and boot-proof with the facade.
3. **Codemod consumers per package** (5.2), one small PR per package per consumer, lowest layer first.
4. **Per-package pins** in consumer `libs.lock.json`; facade becomes empty of use in that consumer.
5. **Remove deprecated paths**: after the count reaches 0 in both consumers and the window ends, the facade's deep shims are deleted (major bump of the facade or removal of it).

### 5.1 Export map
- New packages: explicit exports only, `.` plus `./<barrel>` generated from the `*-public.ts` files; no `./*` (this is the change that stops files becoming API). `./package.json` stays. A deep file path that is not a barrel fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`, which is the intended protection.
- Facade: explicit generated list (`"./common/errors"` and the other known paths) instead of `./*`, plus the five logical entries and `./test-kit` (forwarding to `platform-test-kit` with a deprecation warning at import in non-production only).
- `tools/*`: forwarded to `platform-tools`; `./*.json` mapping (`package.json:32`) kept for `dist/*.json` consumers, listing exactly the JSON files in use.
- Types: each export has `types` and `default` conditions as today; add `typesVersions` only if TypeScript `moduleResolution: node` consumers exist (UNVERIFIED which resolution marketplace and provider use; check in phase 1).

### 5.2 Codemod plan
- Tool: `tools/codemod/rewrite-platform-imports.mjs` (ts-morph), driven by `import-map.json`; handles `import`, `import type`, `export ... from`, `require`, `jest.mock('@kiorly/platform/...')` and dynamic `import()` (the 2724 import sites include specs: UNVERIFIED how many are `jest.mock`).
- Run per package, in consumer repos, as a normal PR, dry-run output (`before/after` counts) attached. Reviewer checks: no unrelated formatting change, typecheck green, unit green. One consumer at a time; marketplace PRs are held until the separation HOLD ends.
- Order by risk: `kernel`, `ports`, `regions` (pure), then `data`, `events`, `auth`, `flags`, then `messaging`, `pay`, `identity`, last `ops-console`. `common/errors` (183 uses) and `prisma/prisma.service` (255 uses) go first because they are the bulk and map 1:1.
- Barrels missing a symbol: owner package adds the export first; the codemod refuses to rewrite to a path that is not in the export map.

### 5.3 Deprecation window and ratchet
- Window: 90 days of dual support from the facade release, same as the contracts policy (AH-D2 F4), starting only when phase 2 is merged. The 2.0.0 contracts break used no window (AH-D2 F3); this design does not repeat that.
- Ratchet: a lint rule `no-restricted-imports` for `@kiorly/platform/*` in each consumer with a committed baseline count (1925 and 799 today); CI fails if the count rises, and prints the delta. Facade logs one deprecation line per distinct legacy path at app boot (dev and test only, never production).
- Removal needs: count 0 in both consumers, one release containing the warning, and a mailbox notice.

### 5.4 Safety net during all phases
Consumer matrix job in package CI (path-filtered to `packages/**`, `tools/**`, `libs.lock.json`; main always runs everything): check out each consumer main, point the lock at the PR SHA, bootstrap, typecheck, unit subset, boot-proof. Cost estimate (UNVERIFIED): one package build per consumer per run, shared by cache key.

## 6. Moving test-kit and fixtures out of the tarball
Today: `src/test-kit/` compiled into `dist/test-kit` (88 KB, `package.json:33-36`), reachable also through `./*`. Also shipped: `prisma/zone-reads.test-support.ts` (2 marketplace imports), `safety/search-relevance.fixture.ts`, 7 fixture JSON files under `platform/adapters/growth/fixtures/`, plus provider deep imports of `test-kit/global-setup`, `global-teardown`, `db-url` (3 files). `pack-vendor.mjs:15-17` copies `dist` and non-spec `src` wholesale; `package-guards.mjs:12` skips `test-kit`, `fixtures`, `generated`.
Plan:
1. Create `platform-test-kit` containing all of the above; peers `@nestjs/testing`, `supertest`, `jose`, `pg` are its real (non-optional) peers, which removes `peerDependenciesMeta` optional hacks from the runtime packages.
2. Facade keeps `./test-kit` and the three provider deep paths as shims (deprecated). Consumers import from `@kiorly/platform-test-kit` as `devDependencies`; the codemod handles it as one more package.
3. Pack guard (new, blocking): `pack-vendor` fails when any runtime package tarball contains `test-kit/`, `*.fixture.*`, `*.test-support.*`, `fixtures/`, or `*.map`. Replaces the 700-file floor check (`pack-vendor.mjs:28`) by a per-package manifest check.
4. `package-guards.mjs`: stop skipping `test-kit` and `fixtures` for host-literal and secret-shape rules (keep skipping only `generated`, and for that dir run the secret-shape rule). Allow-list entries explicit and counted.
5. Size budgets in CI per package: tarball bytes recorded in `size-budget.json`; a PR that grows a package by more than 10% fails without an approved budget bump. Targets are measured after phase 2; no saving is promised here. UNVERIFIED expectation: dropping `.js.map` and shipped `src` (`pack-vendor.mjs:16-17`, kept only for consumer drift guards) saves 9 to 14 MB of the 28.8 MB installed (AH-B5 action 7), and `ops-console` removes 4.9 MB of `dist` from every consumer that does not mount it.
6. `src` shipping: replace by `moved.json` plus a file-list manifest once `consumer-guard` is converted; until then each package ships its own `src` only.

## 7. Acceptance test: "messaging-only release does not rebuild or repin the other modules"
Name: `tools/acceptance/messaging-only-release.test.mjs`, run in package CI on every PR touching `packages/**` (so it proves the property continuously, not once). Today it must fail (single SHA, every change moves both pins), which is the baseline and the proof the test is not vacuous.
Fixture: a synthetic commit that touches only `packages/platform-messaging/src/**` (patch change) and bumps that package to the next patch version.
Assertions:
1. **Affected set.** `tools/affected.mjs` (from `package.json` peers + file diff) returns exactly `platform-messaging` as "rebuild" and lists dependents (`platform-ops-console`, `platform-identity` if it depends on messaging after the cuts) only as "retest by contract", never "rebuild". Today the answer would be all 789 modules and both consumers.
2. **No rebuild.** Build twice (before and after the fixture commit) with reproducible packs (3.7). sha256 of every tarball except `platform-messaging` is equal. The CI job log shows `nest build` ran for one package (count of build steps = 1).
3. **No repin.** The generated bump of consumer `libs.lock.json` differs in the `platform-messaging` entry only. The lock entries of all other packages and of the facade are byte-identical. Run for marketplace and provider-services.
4. **Cache.** In a consumer CI run on the bumped lock, the setup cache hits for every package except `platform-messaging` (per-package cache key from 3.4); the vendor directories of the other packages have equal content hashes.
5. **Jobs.** In the package CI run for the fixture PR, change detection reports unaffected package jobs as skipped (pass under the `ci-required` semantics: skipped because unaffected = pass, skipped because broken = fail) and the consumer matrix runs only cells that import `platform-messaging`.
6. **Compatibility still proved.** Dependents are tested against the new messaging build (contract test, no rebuild): marketplace and provider typecheck and the messaging-using unit subset pass.
7. **Negative control (mandatory).** The same test with a fixture touching `packages/platform-kernel/src/**` must show every higher package in the "retest" set and rebuild only if its public API report changed (`api-extractor` style `.d.ts` hash). If a kernel patch shows zero dependents, the test fails (guards against an empty graph).
8. **Breaking messaging change** (major bump fixture) is allowed to force dependents to repin, and the test checks that the required codemod note and 90-day window record exist.
Evidence rule: the claim "messaging-only release verified" is allowed only with a green CI run of this test on the real graph (CI VERIFIED); the synthetic run on a copy is FIXTURE_TESTED.

## 8. Risks and rollback
| Risk | Mitigation |
|---|---|
| Facade shims diverge from real exports (missing path) | `import-map.json` generated from `dist` listing; test resolves all 320 used paths plus every `dist/*.js` through the facade |
| Two copies of a singleton at runtime (facade plus direct package) | Packages are peers, consumers install one copy each; `sideEffects` list; registry modules loaded only from the owning package; boot-proof asserts one instance per registry |
| Prisma typing against one marketplace schema snapshot (`tools/dev-setup.mjs:14-21`, AH-B5 finding 3) | Each package publishes a generated `required-models.json`; consumer gate checks its schema has them. Schema ownership itself is AH-B3, not decided here |
| Peer range drift across packages (`contracts`, `engines` refs differ between lock files, AH-B5 finding 9) | Single shared `libs.lock.json` for all packages in the repo; CI diffs it against both consumers |
| Long period with two import styles | Ratchet and window (5.3); coordinator may extend only by a recorded decision |
| Marketplace PRs held (separation HOLD) | Marketplace codemod PRs open but unmerged; provider goes first |
Rollback: phases 1 and 2 are additive and reversible by repinning to `4de0287` (the monolith SHA stays buildable). Phase 3 PRs are per-package and revertable individually. The facade is never deleted before the removal conditions in 5.3.

## 9. Order, size, owners (proposal)
| Phase | Content | PRs | Prereq | Owner (proposal) |
|---|---|---|---|---|
| 1 | import-map, consumer matrix, cycle gate baseline, ratchet lint | 3 | none | backend-components maintainer |
| 2a | cuts 1-5 (kernel, ports, data, events) | 5 | 1 | same |
| 2b | cuts 6-10, test-kit extraction, pack guard | 5 | 2a | same |
| 2c | workspace split with facade, per-package pack, reproducible build | 2 to 3 | 2b | same |
| 3 | codemod PRs, provider first | about 10 per consumer | 2c | consumer owners |
| 4 | per-package pins, acceptance test required in `ci-required` | 2 | 3 (at least messaging) | maintainer |
| 5 | re-run SCC, break pay/identity edges, remove deprecated paths | open | window end | maintainer |
Parallelism: phase 1 and the test-kit extraction are independent of the cycle cuts. Cuts 2, 3, 7 touch disjoint files. This design does not start any code; the first PR is phase 1 item "import-map plus consumer matrix" (also covers AH-B5 action 1).

## 10. Open decisions for the coordinator
1. Is `ops` (Control Center) one shared package mounted by both services or owned by one (AH-B5 open question 2, AH-B2 open question 2)? Design assumes shared `platform-ops-console` at L4.
2. Package CI path filters live in the package repo (this design) while Decision 12 Option E keeps consumer `changes` jobs; both are used.
3. Whether the facade may be removed at all while a third consumer (Clinic, V21) might adopt it later (AH-B5 open question 1; today Clinic is not a consumer, MEASURED 0 code hits).
4. Release asset tarballs versus committed `vendor/*.tgz` as primary (AH-D2 open question 2).
