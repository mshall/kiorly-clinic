# AH-D2 Versioning and compatibility state (read-only audit, 23 Dec 2026)

## Scope
Directive section 11. Repos read via `gh api` at current `main`: marketplace, provider-services, clinic, pharmacy, lab, radiology, dental, account, migration-hub, contracts, pay-contract, ui-components, backend-components, plus kiorly-workspace (compat tooling), patient-identity. No file edited. Note: API use was above the ~40-call budget (about 70 calls, mostly one tree read per repo plus raw file reads); no workflow triggered, no pagination.
Not covered: private repos kiorly-erx-core / premium-components internals, runtime/deployed versions (UNVERIFIED), mobile store versions.

## Findings (ranked)

### F1. Pin matrix: pins are exact and mostly consistent, but there are two schemes and three outliers
Evidence labels: CODE-READ unless stated. Pins read from `apps/*/package.json` and `libs.lock.json` on main.

| Consumer | contracts | pay-contract | patient-identity | engines | vertical-framework | commerce-kernel | erx-core | other |
|---|---|---|---|---|---|---|---|---|
| marketplace (api, web, mobile) | 2.0.0 tgz | 2.0.0 tgz | 0.5.0 tgz | 1.0.0 tgz | n/a | n/a | 0.6.0 | `@kiorly/platform` 0.1.0 @ SHA 4de02872 (libs.lock.json), mobile-foundation 0.1.0 |
| provider-services | 2.0.0 @ c2a96638 | 2.0.0 @ bdb1e23b | 0.5.0 @ 58615f27 | 1.0.0 @ workspace f6afd865 | n/a | n/a | n/a | platform 0.1.0 @ 4de02872 |
| clinic | **2.0.1** tgz | 2.0.0 | **0.6.0** | 1.0.0 | **1.10.0** | n/a | 0.6.0 | field-visit `0.1.0` (registry-style, not a tarball) |
| pharmacy | 2.0.0 | 2.0.0 | 0.5.0 | 1.0.0 | **1.4.0** | 0.1.2 | 0.6.0 | |
| lab | 2.0.0 | 2.0.0 | 0.5.0 | 1.0.0 | n/a | **0.1.0** | n/a | field-visit 0.1.0 tgz |
| radiology | 2.0.0 | 2.0.0 | 0.5.0 | 1.0.0 | workspace package (source 2.0.0) | 0.1.1 | n/a | |
| dental | 2.0.0 | 2.0.0 | 0.5.0 | 1.0.0 | 2.0.0 | 0.1.3 | 0.6.0 | |
| account | 2.0.0 | n/a | n/a | 1.0.0 | n/a | n/a | n/a | otp-sender 0.1.0 |
| migration-hub | no pinned shared tgz found | | | | | | | UNVERIFIED how it consumes contracts |
| backend-components | contracts 2.0.0 @ c2a96638, pay 2.0.0 @ bdb1e23b, pi 0.5.0 @ 58615f27, engines 1.0.0 @ f6afd865 (libs.lock.json) | | | | | | | |

Source high-water at main: contracts 2.0.1 (package.json), pay-contract 2.0.0, patient-identity 0.7.0, commerce-kernel 0.1.4 (workspace folder), vertical-framework 2.0.0 (radiology packages/), erx-core 0.6.0, ui-components 0.5.0 (unreleased in CHANGELOG), platform 0.1.0.

How far behind main of the shared repo (MEASURED, `gh api compare <pin>...main`, ahead_by):
- contracts c2a96638: 4 commits, 13 files (2.0.0 to 2.0.1; the changelog says 2.0.1 is a flag-default change plus CI commits).
- pay-contract bdb1e23b: 1 commit, 1 file.
- patient-identity 58615f27 (0.5.0): 3 commits, 16 files; main is 0.7.0, so two minors behind. The workspace policy window for patient-identity is `maxMinorsBehind: 2` (CODE-READ release-manifest.mjs POLICY), at the edge.
- engines f6afd865 in kiorly-workspace: 131 commits behind main of the whole workspace, but **0 files changed under `platform/engines` or `platform/testkit`** (MEASURED, compare filtered by path). So the engines pin is effectively current; the raw commit count is misleading because the lib lives in a monorepo.
- platform 4de02872: identical to backend-components main (0 behind, MEASURED).
- provider.ref in marketplace (`apps/api/test-two-service/provider.ref`, addcd9cb): 11 commits behind provider main, 0 of them touching `openapi` files (MEASURED).
- vertical-framework: pharmacy 1.4.0 vs source 2.0.0 is a **major** behind (CODE-READ). clinic 1.10.0 is also on 1.x. Dental on 2.0.0.
- commerce-kernel: four different pins across four consumers (0.1.0, 0.1.1, 0.1.2, 0.1.3) vs 0.1.4.

### F2. Versioning schemes in use
- Shared packages (contracts, pay-contract, patient-identity, engines, vertical-framework, commerce-kernel, erx-core, ui-components): semver in package.json plus CHANGELOG (contracts, pay-contract, ui-components; CODE-READ). Pins are exact (`file:...-X.Y.Z.tgz` or SHA), no ranges, consistent with the pay-contract checker rule. Three delivery mechanisms coexist: (a) tarballs committed in `vendor/` of each consumer (clinic, pharmacy, lab, radiology, dental, account, marketplace partly); (b) build-from-SHA via `libs.lock.json` + `scripts/libs.mjs` / `bootstrap.mjs` into gitignored vendor (provider, backend-components, marketplace for `@kiorly/platform`); (c) ui-components copied files verified by `kit.*.lock.json` hash maps in each web app (CODE-READ), which is a copied-generated target the shared-components rule says to avoid.
- Tags and releases: contracts latest tag is **v1.24.0** while package.json is 2.0.1; no v2.x tag (MEASURED, `gh api tags`). pay-contract tags stop at v1.3.0 while the package is 2.0.0. patient-identity tags v0.1.x vs 0.7.0. backend-components, ui-components, workspace have zero tags. GitHub releases: 0 in all six repos queried (MEASURED). So the "immutable release artifact" is mostly a SHA or a vendored blob, not a tagged release. `contracts/publish.yml` is manual only and says not executed (CODE-READ). ui-components `release.yml` does attach a tarball on tag, but no tag exists.
- Stale tarballs accumulate in git: radiology vendor/ holds 13 vertical-framework tarballs (1.4.0 to 2.0.0), dental holds 8 (CODE-READ tree listing). Unreferenced old versions add repo weight and obscure what is pinned.
- Service API/OpenAPI: provider `kiorly-provider.v1.openapi.json` and marketplace `kiorly-api.v1.openapi.json` carry `v1` in the file name; no deprecation policy file found. Pharmacy/lab/clinic commit `Docs/openapi.json` / `apps/api/openapi/openapi.json`.
- Events: contracts has per-event `*.schema.json` and growth baselines (`test/growth-baseline-1.x.json`, `phi-events-baseline.json`); clinic exports its own event schemas. Header `X-Kiorly-Contract-Version` exists (renamed in 2.0.0).
- DB migrations: timestamped Prisma migrations (marketplace 242, clinic 303, pharmacy 83, lab 80, provider 8); radiology uses numbered SQL. Marketplace has `scripts/migration-comment-only.mjs` (applied-migration immutability). No expand/contract or destructive-change lint found in provider, marketplace or clinic trees (name-search only, so UNVERIFIED for logic inside other scripts).
- Mobile/web: apps have package version 0.1.0/0.0.1 only; no min-supported-client-version or force-update mechanism found by tree search (UNVERIFIED, name search only).
- Config schemas: flags are versioned through contracts (flag catalogue, flags default-on); no separate config-schema version found.

### F3. Breaking-change detection exists, but only for contracts, and it is partly dead
- `kiorly-workspace/platform/compat/` has: `contract-diff.mjs` (OpenAPI path/method/operationId/required-param/schema/enum/event diff), `package-matrix.mjs`, `release-manifest.mjs` (POLICY with major-must-match and maxMinorsBehind windows, 90-day dual support text), `vendor-provenance.mjs`, and `platform/test/contracts-compat.test.ts` (HEAD vs previous release tag, approved-breaking records) (CODE-READ). This is the nucleus of a compatibility matrix.
- Problems (CODE-READ): (1) these scripts still use the retired names (`kiorex-contracts`, `@kiorex/contracts`, `kiorex-platform`, `clinics-management`) so on current repos they find nothing and skip (`skip = ... not available`); (2) the gate compares against "previous release tag", and the contracts tags end at v1.24.0 while the code is 2.0.1, so the base would be the wrong version even if the paths matched; (3) the saved matrix `SHARED_PACKAGE_COMPATIBILITY_MATRIX.json` dates from 9 Dec and the T14 pin matrix from 13 Dec, both pre-rename and pre-2.0.0, so neither describes the present; (4) it runs inside the workspace `architecture.yml`, which needs `WORKSPACE_READ_TOKEN` and fresh clones of every product repo, i.e. cross-repo coupling the directive wants removed; it also runs on every PR.
- Consumer-side pin tests exist per repo: radiology `test/contracts-pin.test.ts` (pin = vendored tarball = installed, lag at most one minor, **skips when no sibling kiorly-contracts checkout**, so it is skipped in CI unless one is cloned), pharmacy `contracts-pin.node.test.ts`, lab `contract-pin.node.test.ts`, radiology and dental `pay-compat.yml` running `npx kiorly-pay-compat --require ^2.0.0` (CODE-READ). pay-contract has its own `scripts/compat-check.mjs` and `test/compat.test.ts`.
- Service OpenAPI: provider and marketplace tests assert the **committed OpenAPI equals the live routes** and responses match their schema (`openapi-contract.int.spec.ts`; marketplace CI `git diff --exit-code apps/api/openapi` and Redocly lint). This detects drift, not breaking change versus the previous release. No `oasdiff`-style old-vs-new diff of service APIs found.
- Marketplace CI checks out provider at the pinned `provider.ref` and verifies the emergency-gate route inventory against its committed OpenAPI (CODE-READ ci.yml lines 80-84): the one existing consumer-expectation check against a pinned (not main) provider. That is a good pattern to reuse.
- contracts 2.0.0 changelog says "Producers and consumers MUST upgrade together; a 1.x peer and a 2.0.0 peer will reject each other's wire values" (CODE-READ CHANGELOG). That is a synchronized-upgrade event, the opposite of directive section 11, and it has already happened; the wire-name rule it set cannot be rolled back one service at a time. Today every consumer is on 2.0.x so the risk is future, not current.

### F4. Gap table against directive section 11
| Requirement | State | Evidence |
|---|---|---|
| Immutable artifacts | Partial. SHA pins and committed tgz are immutable in effect; no tags for 2.x, no releases, no registry; publish is manual and unexecuted | MEASURED tags/releases, CODE-READ publish.yml |
| Supported-version policy | Policy text exists only for 5 packages in `release-manifest.mjs` (windows 2 to 6 minors) and "one minor" in pin tests; not published as a repo-visible policy, not enforced in CI; no policy for service APIs, events, mobile, config, migrations | CODE-READ |
| Semver | Yes for shared packages; 0.x for ui-components/platform/patient-identity (breaking in minor allowed) | CODE-READ |
| Additive evolution and deprecation windows | 90 days dual support written in contracts CHANGELOG; the 2.0.0 break used zero window | CODE-READ |
| Breaking-change detection | Contracts only, dormant (F3); services none; events baseline only in contracts | CODE-READ |
| Consumer compatibility matrix | Stale generated JSON, wrong names | CODE-READ |
| Mixed-version tests (current/current, previous/current, current/previous, partial rollout, rollback after additive DB change) | None found. Only current/current, and marketplace-to-provider at a pinned provider SHA (11 commits behind main) which is effectively "current consumer vs recent provider" | CODE-READ, MEASURED |
| Independent rollback | Not tested; no rollback job; migrations not classified additive vs destructive | UNVERIFIED (name search) |
| Automated compatible upgrade proposals | None found (no Renovate/dependabot-style bump bot for tgz pins; `release-manifest` can say OUT_BEHIND but proposes nothing) | UNVERIFIED |
| Release notes | CHANGELOG in contracts, pay-contract, ui-components; none for provider, marketplace, platform, patient-identity | CODE-READ tree |
| Impact analysis | `package-matrix.mjs` lists runtime import file counts per consumer (good), stale | CODE-READ |
| No automatic propagation of every release | Satisfied: pins are manual | CODE-READ |

## Risks
1. A consumer is a full major behind (pharmacy on vertical-framework 1.4.0 vs 2.0.0) with no gate; if the 2.0.0 break touches shared runtime or DB behaviour, mixed operation is untested.
2. contracts main already contains 2.0.1 behaviour (a flag default change) that only clinic has pinned: flag defaults differ between consumers pinning 2.0.0 and 2.0.1 (CODE-READ changelog vs pins). Low risk, but it shows version skew changes behaviour with no matrix cell recording it.
3. Compat gate looks green because it skips (wrong names, missing tags, missing checkouts). False assurance.
4. Rollback after DB change is unproven for every service; only comment-only immutability is checked in marketplace.
5. Version-sensitive mobile/web clients have no min-version signal found, so independent API rollout cannot protect old clients (UNVERIFIED).
6. Pin outliers raise the cost of the shared-library fixes (commerce-kernel four versions, vertical-framework three majors/minors across clinic, pharmacy, dental).

## Recommended next actions (owner, priority)
1. P0, owner: AH-D2 follow-up with contracts owner. Tag and release what exists: `v2.0.0`, `v2.0.1` on kiorly-contracts, `v2.0.0` on pay-contract, `v0.7.0` on patient-identity, `v0.1.0` on backend-components and ui-components 0.5.0 when cut; attach the packed tarball plus sha256 to a GitHub release (free, GITHUB_TOKEN; ui-components `release.yml` is the template). A release asset is the immutable copy; the vendor tgz stays as second copy.
2. P0, owner: Compatibility lane owner. Write one machine-readable `compat/matrix.json` per provider-side repo (provider, contracts, pay-contract) with `{supportedConsumerRanges, deprecations, minVersion}`, and one `compat/pins.json` check per consumer. Minimum viable matrix below.
3. P0, owner: platform/compat maintainer. Port `contract-diff.mjs` and `contracts-compat.test.ts` into kiorly-contracts' own CI (it needs only its own git tags and `openapi/`, no cross-repo token), fix names (`@kiorly/*`), base on the last tag, fail rather than skip when the base tag is missing, and use `approved-breaking/` records. Add the same old-vs-new OpenAPI diff to provider and marketplace using the previous release's committed `openapi/*.json` from git (`git show <last-tag>:path`), so no cross-repo dependency.
4. P1, owner: each consumer. Make the pin tests fail (not skip) when the source version is unknown: read the version from the pinned artifact's own metadata plus a small `compat/supported.json` mirrored in the provider's release asset, not a sibling checkout.
5. P1, owner: Provider/marketplace. Add migration classification check: every new migration SQL labelled additive (CREATE, ADD COLUMN nullable/defaulted) or flagged destructive and blocked unless an expand/contract note is present; run on PRs only for changed paths.
6. P1, owner: product teams. Bring outliers inside the window: pharmacy vertical-framework 1.4.0 to current in a normal PR (consumer-initiated, not propagated), lab and radiology commerce-kernel, one `migrate-pin` PR per consumer. Delete unreferenced old tarballs from vendor/ (radiology 12, dental 7) after a reference check.
7. P2: scheduled (weekly, non-blocking) workflow in kiorly-workspace that reads `compat/pins.json` from each consumer via `gh api` and opens one "upgrade proposal" issue when a pin exceeds its window. This replaces the nightly cross-clone in `architecture.yml` for matrix purposes.
8. P2: add an `X-Kiorly-Contract-Version` / min-client-version policy for mobile and web (decide in design, not yet code).

### Minimum viable compatibility matrix (proposal)
Rows: provider API (kiorly-provider.v1), marketplace API (v1), contracts events, pay-contract, DB schema, per product.
Cells that must be tested in CI, not a doc:
1. current/current: consumer main against provider main (already partly present).
2. previous consumer / current provider: consumer pinned at the last tagged release (git ref) against provider PR build; implemented as the consumer's committed `openapi` + contract tests at the previous tag, run against the provider PR build. Needs only `git show` of the previous tag.
3. current consumer / previous provider: marketplace already checks out provider at `provider.ref`; make `provider.ref` the previous **release** SHA and run the consumer contract suite against it (and keep a second run at main).
4. partial rollout: run contract suite twice with provider at N and N-1 behind the same consumer (cells 2 and 3 together) plus mixed event schema versions in contracts growth baseline.
5. rollback after additive DB change: job that applies migrations of version N to a fresh DB, then boots version N-1 API image/commit and runs the smoke test (the marketplace and provider already boot against a fresh Postgres service container, so only the second boot is new).
Which CI can host it (all existing, no new spend): provider `ci.yml` job at lines ~89-112 (boot + migrate deploy against Postgres 16 service) for cell 5; marketplace `ci.yml` contract job (lines ~76-102, already provider.ref sparse checkout and OpenAPI diff) for cells 2 and 3; kiorly-contracts `ci.yml` (verify, pack, smoke) for the breaking-change gate; pay-compat.yml in radiology/dental as the template for per-consumer pin checks; kiorly-workspace `architecture.yml` only for the non-blocking weekly proposal. Gate mode: PR-path-filtered in each repo; main always full (consistent with CI speed rule).

## Open questions
1. Is contracts 2.0.0 "MUST upgrade together" intended to be the last synchronized break, with an explicit dual-support policy from now on? (founder or contracts owner)
2. Should GitHub releases with asset tarballs replace committed `vendor/*.tgz` as the source (licences for redistribution are noted in libs.lock.json `_doc`; public repos), or stay as second copy only? Overlaps with AH-B6 and section 12 owner.
3. migration-hub: how does it consume shared packages (no pinned tgz found in `package.json` greps)? UNVERIFIED.
4. Who owns `platform/compat` after the rename; it is currently unmaintained against current repo names.
5. Is there any deployed-version inventory (what version of provider/marketplace/clinic runs on kx-test and live pilot)? Not examined; needed for real previous/current pairs. UNVERIFIED.

## Addendum (W39, 23 Dec 2026): provenance of the vendored `vertical-framework` and `commerce-kernel` tarballs
Method: rebuilt each package in a throwaway worktree at the candidate source commit with its own documented script (`npm run pack:kvf`, `npm run build` + `npm pack`), output to scratch only (nothing committed, republished or vendored), then compared sha256 and extracted content with the vendored file. Evidence: MEASURED.

| Package | Built from | Vendored copies | Result |
|---|---|---|---|
| `@kiorly/vertical-framework` 2.0.0 | `mshall/kiorly-radiology` `packages/vertical-framework`, script `scripts/pack-kvf.ts`; commit `113f773` (21 Dec 2026 00:17 +0100, "libs hard cutover", the commit that set 2.0.0). Dental committed the tarball in `e71d2af` 25 seconds later. | dental, pharmacy (after kiorly-pharmacy#60) | **Reproducible, byte-identical**: fresh pack at `113f773` has sha256 `c19df589b60ee886...` equal to dental's file. |
| `@kiorly/commerce-kernel` 0.1.3 | `mshall/kiorly-workspace` `kiorly-commerce-kernel/`, `npm run build` then `npm pack` (build uses floating `typescript@5`, was 5.9.3); commit `b96dd0f0` (4 Dec 2026, which committed the tarball). | dental (`23609d5`), lab, radiology (after lab#50, radiology#57) | **Reproducible, byte-identical**: sha256 `14bebbe878e97583...` equals the workspace tarball and dental's. |

Findings:
1. The earlier "`owner?` differs" observation is explained: radiology main moved on after the tarball. `07ef10d` (SP-5, `FeatureFlagDef.owner`, merged 21 Dec by `07c9d3e`) added an optional field to `manifest.d.ts` without a version bump. So **radiology `main` is not the source of 2.0.0**; commit `113f773` is. Two different contents now carry the string 2.0.0 (the tarball and a fresh pack of main). Any repack from main under 2.0.0 would be a silent change to an immutable-looking version.
2. Neither repo has a git tag for these versions (radiology has no tags; workspace has none for commerce-kernel), so the source commit can only be found by this kind of search. The package `version` is not tied to a content hash anywhere in the consumers (`package-lock.json` integrity only covers the file).
3. commerce-kernel reproducibility depends on an unpinned `typescript@5`; it matched with 5.9.3 today but can drift.
4. commerce-kernel main is 0.1.4 (V8 Business Balance core); no 0.1.4 tarball is committed, so nothing can consume it yet.

Proposal (one source of truth, no new registry, nothing built or published by W39):
- Tag the source commits: radiology `kvf-v2.0.0` at `113f773`; workspace `commerce-kernel-v0.1.3` at `b96dd0f0`. Bump the framework to 2.0.1 on main for the `owner?` addition (it is additive) and tag it when packed.
- Make a GitHub release asset (free, GITHUB_TOKEN) on each tag the canonical copy: tarball plus sha256, as AH-D2 #1 already recommends for the contracts family. Consumers keep the committed `vendor/*.tgz` as second copy and pin the sha256 in `libs.lock.json` (marketplace#485 pattern).
- Pin the `typescript` version in `kiorly-commerce-kernel/build.mjs` (replace `typescript@5`) so a rebuild stays byte-identical.
- Add a provenance line per tarball (source repo, commit, sha256) to the release notes or a `vendor/PROVENANCE.md` in each consumer, so the next audit does not need a search.

## Addendum (W39, 23 Dec 2026): N23 repo health, read-only
Measured on `origin/main` git trees (blob sizes, counts and sizes only; history size not measured, UNVERIFIED).

| Repo | Tracked files | Total | Files over 1 MB | Their total | Largest kinds |
|---|---|---|---|---|---|
| kiorly-workspace | 3560 | 218.1 MB | 16 | 22.4 MB | closure-32 manifest/ledger JSON and MD (3.4, 2.4, 1.2, 1.1 MB), 4 published PDFs, 6 screenshots, semgrep.json |
| kiorly-clinic | 6297 | 96.6 MB | 15 | 26.2 MB | 11 design reference PNGs (1.8-1.9 MB each, in two duplicated folders), contracts 2.0.1 tarball 1.6 MB, dependency-graph JSON 1.5 MB, openapi.json 1.3 MB, logo PNG 1.4 MB |
| kiorly-marketplace | 4307 | 56.4 MB | 9 | 19.5 MB | 3 generated `schema.d.ts` (2.6 MB each), 2 OpenAPI JSON (2.1, 2.6 MB), 2 inventory JSON (2.0, 1.8 MB), contracts tarball twice (1.6 MB each: `vendor/` and `apps/mobile/vendor/`) |

- Retired old-brand tarballs in marketplace `vendor/`: **0 tracked on main.** The 19 retired-brand tarballs (kiorex-contracts 1.83.0; kiorex-engines 0.13.1, 0.14.0, 0.16.0-0.16.2, 0.18.0, 0.19.0-0.19.3, 0.23.0, 0.25.0; kiorex-erx-core 0.4.0; kiorex-patient-identity 0.1.1, 0.2.0, 0.3.0, 0.3.2; kiorex-pay-contract 1.2.0) were removed by marketplace `92d3f0cd` (#473, 23 Dec) after a reference check; `git grep 'vendor/kiorex-'` on main finds no reference. Main now holds 6 tarballs in `vendor/` plus 2 in `apps/mobile/vendor/` (contracts 2.0.0 duplicated). The local marketplace checkout is a stale detached HEAD that still shows them; they exist only in history.
- Duplicates worth a decision (not acted on): contracts tarball duplicated in marketplace mobile; clinic design reference boards duplicated under `reference-boards/` and `implementation-assets/reference-boards/`; generated `schema.d.ts` x3 and OpenAPI JSON x2 in marketplace (regenerable).
- Growth budget proposal (ceilings = measured plus about 10 percent): workspace 3900 files / 240 MB / 18 blobs over 1 MB; clinic 6900 / 105 MB / 16; marketplace 4700 / 62 MB / 10. Rule of thumb: no new tracked blob over 1 MB without a PR reason; generated or binary evidence goes to release assets or CI artifacts. Implemented as a report-only check `tools/ci-metrics/budget.mjs` + `repo-budget.json` over the existing counts-only series (kiorly-workspace PR #516); `collect.mjs` already records `health` per repo, so no new collector was added.
