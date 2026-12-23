# AH-D1 steps: `@kiorly/platform` import graph, split order without a flag day, migration, rollback, fitness checks

Status: DESIGN ONLY, read-only analysis. Author: Claude (W15, extension of W16), 2026-12-23. Labels: CODE-READ (file:line or file), MEASURED (command run today, number), UNVERIFIED.
Builds on, does not repeat: `designs/PLATFORM_MODULARIZATION_DESIGN_2026-12-23.md` (W16: target packages section 2, facade 3, ten cuts 4.1, codemod 5.2, test-kit 6, acceptance test 7), `designs/ARCHITECTURE_FITNESS_FUNCTIONS_DESIGN_2026-12-23.md` (F-01, F-03, F-04, F-05), `audits/AH-B5.md`.
Sources (read via `gh api` tarball into a scratch folder, deleted after): `kiorly-backend-components` (`bc`) main today (head `32d4cfea` at the earlier read; the tarball is "main now"), `kiorly-provider-services` (`ps`) main, `kiorly-marketplace` (`mp`) `origin/main` `a0753ac5`. Both consumers pin `platform` ref `1a01581` (CODE-READ `libs.lock.json` in each; AH-B5 saw `4de0287`, so the pin moved).
Method (MEASURED, scratch scripts not committed): top-level folder of `bc/src` = module; relative imports of non-spec, non-test-kit `.ts` files, `import type` counted separately; Tarjan SCC; consumer figures from `grep -o "@kiorly/platform/..."` over `apps/**/*.ts` (includes specs; a few matches are comments or strings, so counts are upper bounds within about 1%).
Gate status (CODE-READ via `gh pr`): `bc` PR #74 (cycle gate) is CLOSED, not merged; PR #78 (same title) is OPEN; PR #29 (break the `service-ports-public` cycle in `patient`) is MERGED. Nothing in this document depends on #78 merging, but F-01 below needs it.

## 1. What each product imports (MEASURED)
Totals: marketplace 1,985 references, 320 distinct deep paths, 691 files (487 non-spec). Provider 821 references, 118 distinct, 265 files (203 non-spec). Zero use `.`, `/core`, `/pay`, `/comms`, `/identity` (consistent with AH-B5 finding 1).
| Module (`bc/src/`) | LOC | Fan-in (modules importing it) | In 21-cycle | mp refs / distinct | ps refs / distinct |
|---|---|---|---|---|---|
| common | 5,916 | 44 | yes | 834 / 91 | 379 / 57 |
| prisma | 611 | 36 | yes | 304 / 5 | 139 / 4 |
| control-plane | 2,966 | 19 | yes | 115 / 8 | 44 / 2 |
| outbox | 726 | 12 | yes | 71 / 2 | 17 / 1 |
| market | 803 | 8 | yes | 68 / 4 | 10 / 2 |
| service-ports | 1,988 | 7 | yes | 57 / 15 | 25 / 4 |
| pay | 6,314 | 6 | yes | 97 / 30 | 33 / 8 |
| patient, auth | 893, 3,752 | 6, 6 | yes | 34 / 2, 29 / 12 | 8 / 2, 2 / 1 |
| messaging | 2,208 | 5 | yes | 48 / 13 | 6 / 1 |
| ops | 43,037 | 2 (auth, enterprise-ops) | yes | 52 / 30 | 9 / 5 |
| commissions, engagement, safety | 4,553, 895, 317 | n/a | yes | 34, 33, 31 | 11, 11, 5 |
| passport, channel-config, providers, partners | 667, 983, 327, 256 | n/a | yes | 15, 14, 11, 11 | 14, 2, 9, 16 |
| comms, webhooks, relationships, site-plans-lib, kiorly-link, product-plans, address, policy, family-hub, reliability | 1,453 and smaller | n/a | no | 11 and smaller | 3 to 18 each |
Other facts: `prisma/prisma.service` 374 references (both); `test-kit` 12 (mp, all `surgical-registry-fixture`) and 9 (ps, includes `global-setup`, `global-teardown`, `env-setup`, `db-url`). Modules imported by mp only: `demo, empi, enterprise-ops, finance-documents, help, kiorly-markets, passport-v2-g1, patient-pay, qualification, reference-catalogue, sandbox, service-profile, status`. Provider imports no module that marketplace does not (33 modules vs 54). Total library: 109,606 LOC in 46 module folders (non-spec); the 21-cycle holds 80,157 LOC (73%), of which `ops` is 43,037 (39%).

## 2. Findings that change the order (MEASURED, `bc/src` relative imports)
1. Cycle reproduced: one SCC of the same 21 modules; 1,030 cross-module runtime import statements; 94 module-pair edges inside the cycle, 78 of them are one import statement; only 2 type-only module edges (statement-level `import type`; mixed `import { type X }` not separated, so the type-only count is a lower bound).
2. **No module inside the cycle imports any module outside it** (except the generated `entry`). The 24 other modules (`address, comms, demo, empi, enterprise-ops, family-hub, finance-documents, health, help, kiorly-link, kiorly-markets, passport-v2-g1, patient-pay, policy, product-plans, qualification, reference-catalogue, relationships, reliability, sandbox, service-profile, site-plans-lib, status, webhooks`; 29,403 LOC, `help` alone 15,365) only import downward. They can be extracted first with ZERO code cuts. Their own mutual edges: `enterprise-ops>reliability`, `finance-documents>policy`, `webhooks>comms`.
3. **`ops` (39% of LOC) is held in the cycle by one import statement**: its in-edges are `auth>ops` (1; `jwt-auth.guard.ts:33`, W16 cut 6) and `enterprise-ops>ops` (5, outside the cycle). Cutting `auth>ops` makes `ops` extractable (it still imports commissions, organization-registry, engagement, messaging, pay downward: allowed).
4. **Nine statements break every cycle** (greedy search over the 94 edges, each step removes the edge that shrinks the largest SCC most; SCC size after each step): `common>market`(1) and `common>safety`(1) 21 to 13; `prisma>outbox`(1) 13; `auth>ops`(1) 7; `service-ports>pay`(2) 4; `market>service-ports`(1) 3; `engagement>patient`(1); `patient>service-ports`(1) 3; `passport>commissions`(1) 0. Total 10 import statements. This is a search result at folder level: file-level feasibility (is a move or an interface really possible) is UNVERIFIED. It overlaps W16 cuts 2, 3, 5, 6, 7, 8 (W16 cut 1 is type-only in its reading, so absent here) and adds two W16 does not list: `engagement>patient` and `passport>commissions`; W16 cut 9 and 10 (`channel-config>messaging`, `webhooks`) are not needed to reach an acyclic module graph (`webhooks` is already outside the cycle).
5. Aggregation point: generated `src/entry/*.ts` imports 38 modules (fan-out 38). It is why `.`/`core` loads 394 modules (AH-B5). The facade must not be built from `entry`.
6. The `platform` folder (748 LOC) and `service-profile`, `demo` ownership: UNVERIFIED (not read); assumed to stay in core and tail respectively.

## 3. Package split, semver, order with no flag day
Target names and layers are W16 section 2. This section only fixes the ORDER and the compatibility rule, using findings 2 to 4.
Rules: (a) the existing name `@kiorly/platform` becomes the facade EARLY and the unsplit rest becomes `@kiorly/platform-core`; a shim inside the core that imports an extracted package, which imports the core, would be a runtime package cycle, so the facade is always a separate package that only re-exports. (b) Each stage changes consumers' `libs.lock.json` only; no import line changes before stage 4. (c) Every stage keeps all 320 + 118 current deep paths resolvable.
| Stage | What moves | Cuts needed | New packages (start 0.1.0, behaviour equal to today) | Measurable result |
|---|---|---|---|---|
| 0 | nothing; add gates (section 6); split `entry` into per-package entries instead of one aggregate | 0 | none | baseline numbers committed |
| 1 | the 24-module tail out of the cycle: `platform-support` pieces grouped by W16 names (`platform-messaging` gets `comms, webhooks` as far as they sit above core; `platform-identity` gets `relationships, empi, passport-v2-g1, family-hub, qualification, reference-catalogue`; `platform-ops-console` gets `help`; the rest to `platform-tail` until named) and `@kiorly/platform` becomes the facade over `platform-core` + these | 0 | `platform-core`, tail packages, facade | about 29k LOC (27% of the library) leave the core build (arithmetic on LOC, build time UNVERIFIED) |
| 2 | cut `auth>ops`; extract `platform-ops-console` (`ops`, plus `enterprise-ops`) | 1 | `platform-ops-console` | 43k LOC (39%) leave the core; the core shrinks from 80k to 37k LOC |
| 3 | remaining 8 statements in the order of finding 4; extract `platform-pay` (`pay, commissions, patient-pay, finance-documents`), `platform-messaging` (`messaging, engagement, channel-config, providers`), `platform-identity` rest (`patient, passport, partners, organization-registry`) | 8 | per W16 | cycle gone (SCC 0); packages become independently releasable |
| 4 | codemod consumers to package entries (W16 5.2), per-package pins | 0 | none | deep-path ratchet falls |
| 5 | delete shims after the 90-day window (W16 5.3) | 0 | none | facade removed or empty |
Semver: before 1.0 a minor bump may break, so peer ranges between our packages use the tilde form (`~0.1.0`); tag per package `platform-<name>-vX.Y.Z` (W16 3.5). A compatible change in a lower package never forces a release of a higher one (W16 3.6). The facade version is a pure function of `import-map.json`. 1.0.0 per package when its deep-path shims are gone from both consumers.
**Minimal core** (what stays in `platform-core` until stage 3 finishes, then becomes W16 L0/L1): `common` (5,916), `prisma` (611), `outbox` (726), `control-plane` (2,966), `market` (803), `service-ports` (1,988), `auth` (3,752), `safety` (317), `content-i18n` (706) = 17,785 LOC (16% of the library), chosen because each has fan-in of at least 5 or is needed by one (measured above). `ops`, `pay`, `messaging` families and the tail leave it. `common` (91 + 57 distinct paths used) is the first candidate to be split further, because it is both the biggest and the most depended on (UNVERIFIED which of its 112 files are leaf utilities).

## 4. Consumer migration per repo
Common to all: `tools/libs.mjs` and `scripts/bootstrap.mjs` build the package from the pinned ref (CODE-READ `libs.lock.json` `_doc`); `libs.lock.json` today has one `platform` entry (`{repo, ref, version}`).
1. **kiorly-provider-services (first; not held).** Stage 0 to 3: only the lock ref changes; run bootstrap, typecheck, unit, route-map and boot-proof. Stage 4: one codemod PR per package, lowest first (`common/errors` and `prisma/prisma.service` first: 139 + 379 references in provider, 304 + 834 in marketplace, mapping 1:1), then `libs.lock.json` gains per-package entries. The provider needs only the packages it uses (about 33 modules): after stage 3 it can drop `ops-console` entirely if the mounted ops surface is removed (AH-B2, app decision).
2. **kiorly-marketplace (second; separation HOLD).** PRs may be opened and driven green, never merged without the coordinator. The same stage sequence; PR titles and bodies must not contain the CI-skip token. 54 modules, 320 paths: stage 4 is about 10 PRs (W16 section 9).
3. **Clinic and other products**: not consumers (0 code hits, AH-B5); pharmacy, lab, dental, radiology UNVERIFIED. A new consumer starts on package entries directly.
4. **Per stage, per consumer, in order**: (i) package PR merged and released with tag and checksum; (ii) consumer PR changes only `libs.lock.json` (and the codemod from stage 4); (iii) consumer CI green on the exact head; (iv) mailbox FYI with the new pins; (v) the other consumer follows. A consumer never needs a release of a package it does not import.

## 5. Rollback
- Stages 0 to 3 are additive: repin both consumers to the pre-split ref `1a01581` (stays buildable; do not delete the commit or tag it `platform-monolith-last`). No data or schema change is involved.
- A stage PR is reverted alone; because each stage keeps every deep path, a revert never needs a consumer change.
- Stage 4 codemod PRs are per package and per consumer; revert one without touching the others. The facade stays until the removal conditions (W16 5.3).
- Cut PRs (stage 2 and 3) are small interface extractions; each has a red-green test (the cycle gate baseline) so a revert shows as a baseline increase, not a silent drift.
- Trigger to roll back: a consumer boot-proof or route-map failure that is not a flake, or a duplicate-singleton at runtime (two copies of a registry, W16 section 8).

## 6. Fitness checks (extend F-01, F-03, F-04, F-05; no duplicate)
| Check | Rule | Baseline today (MEASURED) |
|---|---|---|
| F-01 module cycle | SCC size shrink-only (needs #78); new cycles fail | 21 modules, 94 edges in cycle, 1,030 total |
| F-01b package DAG | package graph from peer dependencies is acyclic and layered; fails on upward edge | no packages yet |
| Tail-isolation (new, cheap, stage 0) | no module of the 24-module tail may be imported by a cycle module; keeps finding 2 true while stage 1 is pending | 0 violations |
| `entry` fan-out (new) | generated aggregates must not import more than N modules; stage 0 target: no aggregate | 38 |
| F-03 deep-import ratchet | per consumer count and distinct paths never rise | mp 1,985 / 320; ps 821 / 118 |
| F-04 size budget | tarball bytes per package, +10% needs a recorded bump | monolith 4,974,886 bytes (AH-B5) |
| F-05 synchronized release | a change under one package path moves only that package's lock entry (W16 section 7 acceptance test) | fails today by design |
| Facade resolution | every path in `import-map.json` and every old `dist` path resolves through the facade after each stage | 438 distinct used paths (320 + 118, overlap not removed) |
| Runtime tarball content | no `test-kit`, fixtures, `*.map` in runtime packages (W16 section 6 step 3) | test-kit shipped today |
| Pin parity | both consumers pin the same ref per package, or the difference is recorded | equal (`1a01581`) |

## 7. Open questions
1. Is a temporary `platform-tail` acceptable, or must each tail module land in its W16 package at stage 1 (needs W16 package names to exist first)?
2. Do `enterprise-ops` and `ops` belong in one package? `enterprise-ops` imports `ops` (5 statements) and is the only other importer.
3. File-level feasibility of the nine cuts (finding 4) needs a read of each file: UNVERIFIED; the first to attempt are the weight-1 ones.
4. Who owns `packages/` workspace layout in `bc` while #78 and the lease/claims designs also touch it; claim paths in the claims table before stage 0.
5. TypeScript `moduleResolution` of both consumers (decides whether `typesVersions` is needed, W16 5.1): UNVERIFIED.
