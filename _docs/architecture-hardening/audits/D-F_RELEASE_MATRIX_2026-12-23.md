# D-F release and dependency governance audit (W48, 23 Dec 2026)

Policy that follows from this: `../RELEASE_AND_DEPENDENCY_POLICY.md`. Read-only audit of `origin/main` of every Kiorly repo through the GitHub API, plus MEASURED rebuilds in a scratch directory (nothing published, committed to a consumer or vendored). Labels: MEASURED, CODE-READ, UNVERIFIED. Builds used Node 24.15, npm 11.12.

## A. Shared artifacts (what products consume)

Columns: reproducible = rebuilt at the stated commit, sha256 equal to the vendored file. Pins = exact `dependencies`. Tag = a git tag for that version exists in the source repo. SBOM and attestation: none exist in any Kiorly repo (CODE-READ: grep of every workflow in 15 repos for cyclonedx, npm sbom, attest-build-provenance, cosign, slsa).

| Artifact | Versions in use (consumers) | Source commit | sha256 (first 12) | Reproducible | Pins | Tag | Changelog | Contract tests | Finding |
|---|---|---|---|---|---|---|---|---|---|
| contracts | 2.0.0 (marketplace x2, pharmacy, lab, radiology, dental, account; provider and backend-components build from SHA), 2.0.1 (clinic) | 2.0.0: `c2a96638` | 3bb5d623745c (2.0.0), d4e3165456ca (2.0.1) | 2.0.0 YES (MEASURED); 2.0.1 UNVERIFIED | `ajv ^8.17.1`, `ajv-formats ^3.0.1` floating; typescript `~5.9.3` dev, lockfile yes | none for 2.x (latest v1.24.0) | yes | yes (compat) | no 2.x tag; production deps are ranges; publish.yml manual and never run |
| pay-contract | 2.0.0 (marketplace, pharmacy, lab, radiology, dental, clinic) | `bdb1e23b` | d64fa49f95a2 | YES (MEASURED) | none; typescript `~5.9.3`; NO lockfile | none after v1.3.0 | yes | yes | no tag; no lockfile; the `libs.lock.json` builders install with `--no-package-lock` so dev toolchain floats |
| patient-identity | 0.5.0 (marketplace, pharmacy, lab, radiology, dental), 0.6.0 (clinic); source main 0.7.0 | 0.5.0: `58615f27` | 75586a9df40a, bf6521ff65de | 0.5.0 YES (MEASURED); 0.6.0 UNVERIFIED | none; typescript `~5.9.3`; lockfile yes | v0.1.x only | NO | pin tests per consumer | no tags for 0.5 to 0.7; no changelog; same `--no-package-lock` builder |
| engines | 1.0.0 (all products) | workspace `platform/engines` at `f6afd865` (pin) | f36e74077600 | UNVERIFIED (not rebuilt) | none | none | UNVERIFIED | in workspace | no tag; lives in the 218 MB workspace repo |
| erx-core | 0.6.0 (marketplace, pharmacy, dental, clinic) | UNVERIFIED (private repo not read) | 477f857cb5b9 | UNVERIFIED | none | UNVERIFIED | UNVERIFIED | | |
| ui-components | 0.5.0 vendored in marketplace; source main 0.5.1 | tag `v0.5.0` = `283d20a1` | vendored a205449afb6d; release asset 23245a821deb | release asset YES: rebuild of tag v0.5.0 = release asset (MEASURED, also deterministic across two builds) | none; typescript `^6.0.3` dev (lock) | v0.5.0, v0.5.1 | yes | yes (pack-smoke) | **vendored 0.5.0 is NOT the released 0.5.0**: it lacks `./brand/preact` and its changelog says "unreleased"; it was packed before the tag. Same version string, two contents |
| vertical-framework | 1.10.0 (clinic), 2.0.0 (dental, pharmacy), radiology workspace source | 2.0.0: `113f773` (radiology) | 05b15931 (1.10.0), c19df589b60e (2.0.0) | 2.0.0 YES at 113f773 (W39); 1.10.0 UNVERIFIED | none (zero deps); typescript `^5.9.0` in radiology-api, lock 5.9.3 | none | none (added by radiology#58) | unit tests, pay-compat | main after `07ef10d` adds `owner?` without a bump: "2.0.0" names two contents. `FRAMEWORK_VERSION` constant says 1.11.0 while the package says 2.0.0 |
| commerce-kernel | 0.1.2 (pharmacy), 0.1.3 (lab, radiology, dental), source 0.1.4 (no tarball) | 0.1.3: `b96dd0f0` (workspace) | deb826c29091 (0.1.2), 14bebbe878e9 (0.1.3) | 0.1.3 YES with pinned compiler (MEASURED); 0.1.2 UNVERIFIED | none; built with floating `typescript@5` (fixed in workspace#520) | none | yes | 27 unit tests | floating compiler; tarball committed although `.gitignore` lists `*.tgz` |
| field-visit | 0.1.0 (lab) | UNVERIFIED | 192dcec4 | UNVERIFIED | none | UNVERIFIED | none in tarball | | |
| mobile-foundation | 0.1.0 (marketplace mobile) | UNVERIFIED | dc06d386 | UNVERIFIED | none | UNVERIFIED | none in tarball | | |
| platform (`@kiorly/platform`, backend-components) | 0.1.0 via SHA `1a015812` (marketplace, provider) | `1a015812` (pin) | n/a (built per consumer, not a tarball) | UNVERIFIED | none; typescript `~6.0.3`; lockfile yes | none | none | unit tests | no tag, no changelog, no checksum of the built output |

Integrity records: only marketplace has a sha256 map for committed tarballs (`libs.lock.json` `vendored`, `vendor-integrity.mjs`, #485). Pharmacy, lab, radiology, dental, account and clinic commit tarballs with no digest map (CODE-READ trees). Identical files across repos (MEASURED): contracts 2.0.0, pay-contract 2.0.0, engines 1.0.0, erx-core 0.6.0, patient-identity 0.5.0, commerce-kernel 0.1.3 have one sha256 each across all copies. Marketplace holds the contracts tarball twice (root and mobile), same digest.

## B. Product repos: independence of build, test, release, deploy, upgrade, rollback

| Repo | Build/test independent | Release path | Deploy path | Upgrade of shared libs | Rollback path | Tags | Findings |
|---|---|---|---|---|---|---|---|
| marketplace | yes (own CI, vendored libs, platform built from pinned SHA) | `release.yml` manual, tag input, prod OpenTofu (push triggers commented out) | `deploy-kx-test.yml` auto after main CI; `deploy-kx-test-services.yml` manual | consumer PR; digests verified | documented for services: re-release previous `<sha>-tag`; prod: re-run release with older tag (CODE-READ) | none | the only repo with digest-verified vendor; calls shared `kx-test-release.yml@main` |
| provider-services | yes | none | `deploy-kx-test.yml` manual, tag `<sha>-provider-svc` | `libs.lock.json` SHA pins, builds into gitignored vendor | re-release previous tag (CODE-READ) | none | no release workflow, no digest of built libs; `kx-test-release.yml@main` |
| clinic | yes | `release.yml` manual (tag input) | `deploy.yml`, `deploy-aws.yml`, `deploy-aws-demo.yml` manual; push to main deploys live pilot unless `[skip ci]` (AGENTS.md) | consumer PR; no digest map | none found as a workflow | `kiorly-launch-v1` only | main push deploy and no rollback workflow: highest-risk path |
| pharmacy | yes | `release.yml` manual | `deploy-kx-test.yml` auto, `deploy.yml` manual | consumer PR; no digest map | re-release previous tag (CODE-READ) | none | 28 of 35 production deps are ranges (lockfile pins) |
| lab | yes | `release.yml` manual | `deploy-kx-test.yml` auto, `deploy.yml` | same | same | none | 31 of 37 ranges |
| radiology | yes | none (library plus app) | `deploy-kx-test.yml` auto | consumes vertical-framework as workspace source; other libs vendored | re-release previous tag | none | also the producer of vertical-framework: product and library release lines share one repo, so a library release must not wait for a product release (kvf-release.yml is separate) |
| dental | yes | none | `deploy-kx-test.yml` auto | vendored, no digest map | re-release previous tag | none | 8 stale vertical-framework tarballs reported in AH-D2 (need reference check) |
| account | yes | `release.yml` | `deploy-kx-test.yml` auto, `deploy.yml` | vendored, no digest map | same | none | 24 of 27 ranges |
| migration-hub | CI only | none | none found | no shared tarball found | n/a | none | UNVERIFIED how it consumes shared packages |
| business-mobile | CI only | store release UNVERIFIED | n/a | UNVERIFIED | n/a | none | |

Cross-cutting (CODE-READ): every kx-test deploy calls `mshall/kiorly-workspace/.github/workflows/kx-test-release.yml@main` (a floating ref into another repo; it serializes the TEST host with an S3 lock). Releases are not synchronized, but they all depend on one workflow that moves with workspace main; D-E and D-F want shared workflows independently pinnable. Images are tagged by commit sha; ECR tag immutability is UNVERIFIED. Production dependency ranges in product apps: marketplace 88/110, provider 16/22, clinic 69/76, pharmacy 28/35, lab 31/37, radiology 7/12, dental 2/10, account 24/27 (MEASURED counts over `apps/*` and `packages/*` package.json; every repo has a lockfile, so installs with `npm ci` are pinned).

## C. Open defects fixed by PRs from this task (not merged)

| Defect | PR | Evidence |
|---|---|---|
| commerce-kernel built with floating `typescript@5` | kiorly-workspace#520 | pinned 5.9.3; rebuild of b96dd0f0 with the pin = committed 0.1.3 tarball sha256 `14bebbe878e97583f2a15ac0c4df9522466825330bad68c3685db8d6e1b6a029` (MEASURED); guard test fails with the floating form (negative check) |
| vertical-framework 2.0.0 artifact vs main | kiorly-radiology#58 | 2.0.1 contains `owner?`, exact compiler, byte-identical double pack (test), PROVENANCE.json; 2.0.0 untouched |
| no release/attestation/SBOM path | both PRs | manual `*-release.yml`, never run |

commerce-kernel 0.1.3 needs no corrected version (its tarball is reproducible). 0.1.4 has never been packed; it is the next release.

## D. PR-by-PR plan (independent, parallel; none touches another agent's paths)

Order only matters where "needs" is written. Each PR: one repo, small, reversible, exact-head CI green, never merged by the author before the coordinator's review where a hold stands.

| # | Repo | PR | Needs | Parallel now |
|---|---|---|---|---|
| 1 | kiorly-workspace | merge #520, then run `commerce-kernel-release` for 0.1.4 (founder gate: first release run, publishes release assets) | review | yes |
| 2 | kiorly-radiology | merge #58, run `kvf-release` for 2.0.1 | review | yes |
| 3 | kiorly-contracts | exact `ajv`/`ajv-formats` in dependencies (lock must still resolve), release workflow (copy of template), back-fill tags `v2.0.0` at `c2a96638` after `--expect 3bb5d623...` and `v2.0.1` at its release commit | none | yes |
| 4 | kiorly-pay-contract | add lockfile, release workflow, tag `v2.0.0` at `bdb1e23b` after `--expect d64fa49f...`; provider/backend-components builders stop using `--no-package-lock` (separate PRs 5 and 6) | none | yes |
| 5 | kiorly-patient-identity | CHANGELOG for 0.5.0 to 0.7.0, release workflow, tags `v0.5.0` at `58615f27` (after `--expect 75586a9d...`), 0.6.0 and 0.7.0 at their commits | none | yes |
| 6 | kiorly-ui-components | add SBOM + attestation to `release.yml`; decide the 0.5.0 mismatch (consumer moves to the 0.5.1 release asset) | none | yes |
| 7 | kiorly-backend-components | CHANGELOG, tag `v0.1.0` at `1a015812`, release workflow | none | yes |
| 8 | kiorly-workspace | engines: CHANGELOG, `engines-v1.0.0` tag at `f6afd865` after rebuild proof, release workflow (same file area as #520: do after merge) | 1 | after 1 |
| 9 | each consumer (clinic, pharmacy, lab, radiology, dental, account, provider) | port `vendor-integrity.mjs` + `vendored` digest map (marketplace #485 pattern), fail-closed test | none | yes, 6 to 7 independent PRs |
| 10 | each deploying repo | pin `kx-test-release.yml@main` to a workspace SHA | a workspace SHA (DeepSeek owns the deploy path: coordinate through the mailbox) | no, wait for owner |
| 11 | clinic | rollback runbook or workflow input (previous image tag) and removal of the implicit main-push deploy only by founder decision | founder | no |
| 12 | consumer pin bumps (after review, never before): dental, pharmacy to vertical-framework 2.0.1; marketplace to the ui-components 0.5.1 asset; lab, radiology, dental, pharmacy to commerce-kernel 0.1.4; contracts 2.0.1 across consumers | 1, 2, 3, 6 | one PR per consumer | after review |
| 13 | libs repos | rulesets for tag protection (settings change: owner or founder) | founder | no |
| 14 | mailbox/decision | `FRAMEWORK_VERSION` 1.11.0 vs package 2.x: align or document | founder or KVF owner | decision |
| 15 | erx-core, field-visit, mobile-foundation | find source repo and commit, add reproducibility proof | access to private repo | no |

## E. Not covered
Private repos (erx-core, premium-components) internals; runtime versions on TEST or the live pilot; mobile store versions; whether ECR tag immutability and GitHub tag rulesets exist; engines, erx-core, field-visit, mobile-foundation and clinic's 1.10.0 and 2.0.1 tarballs were not rebuilt.

## F. Addendum 23 Dec 2026 (W48): ui-components 0.5.0, two tarballs

| Item | Release asset of `v0.5.0` | Vendored in marketplace `vendor/kiorly-ui-components-0.5.0.tgz` |
|---|---|---|
| sha256 | `23245a821deb3a406a6e9d6dd806d2d30aad8fc84e0b164c3dfed9b68526adc9` | `a205449afb6df423e978d11114235ebef0cf62e51da54ce7dd28328e14842ee1` |
| source commit | `283d20a1` (tag `v0.5.0`, 11:17Z 23 Dec) | `ce41eb1c` (PR #8 "tokens ... (0.5.0)", 21 Dec; also equal to `15065fa5`); rebuilt byte for byte (MEASURED) |
| changelog heading | "0.5.0 (2026-12-23)" | "0.5.0 (unreleased)" |

File-level difference (MEASURED, `diff -rq` of the extracted tarballs): the vendored file lacks `dist/brand-preact.{js,cjs,d.ts,d.cts}` and the `./brand/preact` export in `package.json`, and its `api/surface.json` and `CHANGELOG.md` differ accordingly. Every other file (all other dist files, docs, scripts) is byte-identical. The `./brand/preact` entry came with PR #12 (widget Preact logo) after the vendored pack, before the tag.

Functional impact: additive only. Marketplace web (`apps/web`, `file:../../vendor/...`) does not use `./brand/preact` (its only ui-components reference is the dependency line); the provider widget is the user of that entry. No behavioural difference for existing imports. Both 0.5.0 variants omit `scripts/prepare.mjs` while `package.json` has `"prepare": "node scripts/prepare.mjs"`: a `file:` tarball install works (npm 11.12, MEASURED, both variants and 0.5.1), a directory or git install would fail; fixed in 0.5.1 (release asset sha256 `108e63d75c14a4bbe64387edcdcdb8bdc7ee00ffac23815979656bc339957c1d`).

Other consumers: no other repo vendors a ui-components tarball (CODE-READ, trees of pharmacy, lab, radiology, dental, account, clinic, provider, migration-hub, business-mobile). Pharmacy, lab and clinic hold copied kit files verified by `kit.*.lock.json` hash maps (a different, copy-based mechanism, version not recorded in the lock: UNVERIFIED which ui-components version they were copied from).

D-F resolution: no new version is required because 0.5.1 already exists and corrects the packaging. 0.5.0 is not republished, no tag moves. Steps: (1) ui-components PR #17 records the audit note and adds SBOM + attestation to `release.yml`; (2) marketplace pin PR (after review): `vendor/kiorly-ui-components-0.5.0.tgz` becomes the 0.5.1 release asset, `apps/web/package.json`, lockfile and the `libs.lock.json` `vendored` digest updated, delete the old file after a reference check; (3) pharmacy, lab, clinic: record the source version in their kit lock when next regenerated.

## G. Addendum 23 Dec 2026 (W48): contracts

2.0.0 (`c2a96638`) and 2.0.1 (`43b86104`, also equal at main `f9563e87`) rebuild byte for byte to the vendored tarballs (MEASURED). Neither has a tag. kiorly-contracts#28 adds 2.0.2 (exact `ajv` 8.20.0 and `ajv-formats` 3.0.1, `typescript` 5.9.3, `tsup` 9.0.0), a reproducibility check in CI, and a dry-run-first `release.yml` that can also back-fill `v2.0.0` and `v2.0.1` by rebuilding the source commit and requiring the vendored sha256. No tag has been created; the dry-run plan is `docs/RELEASE_DRY_RUN_PLAN.md` in that PR. Plan rows 3 and 6 above are covered by #28 and ui-components#17 (not merged).
