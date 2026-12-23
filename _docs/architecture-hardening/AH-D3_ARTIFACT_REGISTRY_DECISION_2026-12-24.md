# AH-D3 / AH-V4: immutable artifacts and registry decision (ADR-214)

Status: **PROPOSED**, 24 Dec 2026, W92 (claude). Reviewer: deepseek, coordinator. Tracker rows AH-D3 (P1) and AH-V4 (P0). Docs only: no repo other than this one was edited, nothing was deployed, no cloud call was made.
Evidence labels: CODE-READ (`git grep` / `git show` on `origin/main` of the local checkouts, 24 Dec 2026), DOC (existing Kiorly policy), ESTIMATE (from published vendor pricing as remembered, not re-fetched), UNVERIFIED (needs a test).
Public repo: no secrets, account ids or IPs here. Exposure detail for the vendored private package stays in the private findings folder (ID `ah-b3-b6-2026-12-23`).

Builds on: `RELEASE_AND_DEPENDENCY_POLICY.md` (D-F, principles and SemVer), `AH-B3_B6_AUDIT_2026-12-23.md` (findings 4, 5, 6, 8, 9), `_docs/governance/IP_PROTECTION.md` (D-N), workspace #499 (`tools/artifacts/bin/artifact-manifest.mjs`, generate and verify), Clinic #483 (private bucket + OIDC roles). This document picks the mechanism; it does not repeat those policies.

## 1. Decision in one paragraph

**Libraries (public, class P3): GitHub Release assets with SHA-256, pinned by the consumer in `libs.lock.json` and verified before use (option b). Libraries (private, class P1, today only `@kiorly/erx-core`): private S3-compatible bucket with OIDC (option c, already built in #483). Images: ECR (option d, already used) made immutable and deployed by digest. Not chosen: GitHub Packages npm (a), and the status quo of committed tarballs plus build-from-SHA with `--no-package-lock` (e).** One pattern per artifact kind, no new paid service, no new account, portable to Huawei Cairo (OBS speaks the S3 API, SWR is an OCI registry, release assets are plain HTTPS).

## 2. Constraints that decide the question

| Constraint | Consequence |
|---|---|
| GitHub Free personal account, no organisation, repos mostly public | Org-level features, Enterprise attestations for private repos and paid packages are out. Public-repo features (attestations, release assets, free Actions on public repos) are in. |
| Zero new paid spend without approval | Nothing that adds a recurring bill beyond what exists (ECR storage, one private S3 prefix). |
| TEST on AWS, Egypt prod on Huawei Cairo (OBS, S3-compatible) | Consumers may use only `GetObject`/`PutObject`/HTTPS GET and OCI push/pull. No AWS-only feature in the consumer path. |
| Cloud-agnostic, each repo builds and releases alone (D-F principle 1) | No central registry that every build needs at runtime; fetch at build time only. |
| Fork PRs get no secrets and no OIDC token (DOC, GitHub behaviour; not exercised here, UNVERIFIED in this account) | P3 libraries must be fetchable anonymously. Anything needing a credential cannot be on the fork-PR path. |
| Public repos must not carry P1 build output (D-N) | `erx-core` cannot be a release asset or a public package. |

## 3. Current state (CODE-READ, `origin/main`, 24 Dec 2026)

| Pattern | Where | Integrity check | Problem |
|---|---|---|---|
| Committed `vendor/*.tgz` | marketplace (6 root + 2 mobile), Clinic (6), pharmacy (7), lab (6), dental (7), radiology (5), account (2), business-mobile (3), workspace (commerce-kernel 0.1.3, engines 0.13.x/0.14.0), patient-identity (root 0.5.0) | marketplace only (`scripts/vendor-integrity.mjs` + `libs.lock.json` `vendored`); none elsewhere | Second copy of the artifact, no check in 8 consumers; `kiorly-erx-core-0.6.0.tgz` is tracked in four public repos (marketplace, Clinic, pharmacy, dental) against D-N rule 1; version skew (marketplace ui-components 0.5.0, provider 0.5.1; engines 1.0.0 everywhere but built from different sources) |
| Build from pinned SHA | provider-services `libs.lock.json` via `scripts/bootstrap.mjs` and backend-components `tools/libs.mjs`; marketplace for `@kiorly/platform` | commit only; `bootstrap` checks the fetched commit | pay-contract and patient-identity and engines install with `--no-package-lock` (provider `libs.lock.json` lines 27, 43, 63), `@types/node@22` floats, pay-contract has no lockfile at all, built output has no digest, provider `vendor/` unchecked (B6 findings 4, 5) |
| Image build | marketplace `apps/api/Dockerfile`, Dockerfile.seed, Dockerfile.service, provider/Clinic/account/pharmacy/lab/dental/radiology Dockerfiles | none | base images by tag (`node:26-bookworm-slim`, `node:24-alpine`, `public.ecr.aws/lambda/nodejs:24|26`, `nginxinc/nginx-unprivileged:1.27.5|1.29`), `npm install --no-save --no-package-lock @aws-sdk/client-secrets-manager@3` (marketplace Dockerfile line 46), `npm install --omit=dev` in pharmacy and lab prisma-cli stages |
| Reusable workflow | 8 deploy workflows call `mshall/kiorly-workspace/.github/workflows/kx-test-release.yml@main` | none | a change on workspace `main` changes every release; not an artifact but the same trust gap (D-F section 5) |
| Releases | ui-components `release.yml` writes `SHA256SUMS.txt`, no attestation; contracts `publish.yml`; commerce-kernel and vertical-framework release workflows are open PRs (workspace #520, radiology #58) | partial | attestation and SBOM not yet wired anywhere on `main` (no `attest-build-provenance` in workspace `.github`) |
| Private store | #483: versioned, SSE-KMS, no deletes, conditional writes, OIDC read role pinned to named repos and workflow files, publish role behind a reviewer Environment | designed | not applied (founder action), nothing published, fork-PR behaviour UNVERIFIED |

## 4. Options evaluated

Cost columns use our volumes: about 12 library packages of 0.1 to 1 MB each, a few releases a month, 10 to 20 CI fetches a day, 8 service images. ESTIMATE unless stated.

### (a) GitHub Packages npm registry
- Cost: free for public packages; private packages on a Free account have a small storage and transfer quota (about 0.5 GB and 1 GB a month, ESTIMATE). We would stay under it, so USD 0.
- Fork PRs: **a registry login is required to install even public npm packages** from `npm.pkg.github.com` (ESTIMATE from GitHub docs, UNVERIFIED here). A fork PR gets a read-only `GITHUB_TOKEN`, whether that token may read a package depends on the package's Actions access setting. Fragile on the exact path that must be secret-free.
- Naming: the npm scope must equal the owner (`@mshall/...`). Our packages are `@kiorly/*`, so every consumer import, `package.json`, lockfile and Dockerfile would change. Large blast radius, no benefit.
- Immutability: versions cannot be re-published, but can be deleted. Integrity is in the lockfile (`integrity`), good.
- Portability: lock-in to GitHub; a Huawei build must still reach GitHub with a token. Private erx-core would need the same secret in every build.
- Verdict: **rejected** (rename cost, token on every consumer, no portability).

### (b) GitHub Release assets with SHA-256 manifests (CHOSEN for P3 libraries)
- Cost: USD 0 on public repos. Anonymous HTTPS download, no token, so fork PRs and Huawei builds work unchanged. Existing: ui-components already produces `SHA256SUMS.txt`; D-F policy already defines tag, tarball, `.sha256`, SBOM, attestation.
- Immutability: tag rulesets (block delete and non-fast-forward) plus the workflow guard "tag or release already exists: stop" (D-F section 3); GitHub "immutable releases" setting if available on this plan (UNVERIFIED, check once per repo). The consumer pin (version + sha256) is the real control: a changed asset fails the digest, it is never silently accepted.
- Provenance: `actions/attest-build-provenance` is free on public repos (DOC, D-F section 6). Verify with `gh attestation verify`.
- Weakness: URL is only as available as GitHub; mitigated by an Actions cache keyed by sha256 and by the committed copy being removable only after the fetch path has run green for a release cycle.
- Verdict: **chosen**.

### (c) Private S3 bucket + OIDC (CHOSEN for P1 libraries, today `erx-core`)
- Cost: ESTIMATE under USD 1 a month for one prefix (as in #483; one object per version). OIDC roles and bucket policy are free.
- Fork PRs: no OIDC token, so no access (DOC; to be proven by the negative test in section 7). Same-repo PRs reach it only if `allow_same_repo_pull_request` is on, which equals trust in all pushers (single owner today).
- Immutability: versioning, no deletes, conditional `If-None-Match` writes (UNVERIFIED until applied). Integrity: SHA-256 in the consumer pin plus the `artifact-manifest` record.
- Portability: only `GetObject`/`PutObject`, so Huawei OBS works later with an adapter, same layout (design note in #483).
- Provenance: GitHub attestations for private repos need a paid plan, and keyless Sigstore on a private repo would publish the repo name to a public log. Not used. The manifest (commit, build run id, digest) plus conditional writes is the provenance for P1.
- Verdict: **chosen for P1 only.** Not used for P3 libraries (adds a credential path where none is needed).

### (d) ECR for images (CHOSEN for images, already in use)
- Cost: already paid. ESTIMATE about USD 0.10 per GB-month. A lifecycle policy that keeps the last N images and every digest referenced by a deployed manifest bounds it. Huawei SWR is the Egypt equivalent (same OCI flow).
- Immutability: set repository tag immutability on (today UNVERIFIED per D-F), deploy by `image@sha256:<digest>`, never by a moving tag. Base images by digest.
- Provenance: `actions/attest-build-provenance` with the image digest; storing the attestation in the registry (referrers) on ECR and SWR is UNVERIFIED, so fall back to the GitHub attestation store (public repos).
- Verdict: **chosen**.

### (e) Status quo (committed tarballs plus build-from-SHA)
- Cost: USD 0 cash, real cost in drift: 8 consumers with no digest check, `--no-package-lock`, a private package in four public repos, skew between two services. It fails AH-V4 on all four points (immutable, verified, hermetic, provenance).
- Verdict: **rejected**, kept only as the rollback path while each repo migrates.

### Summary

| Option | Cash cost | Fork PR fetch with no secret | Rename needed | Portable to Huawei | Fits | 
|---|---|---|---|---|---|
| (a) GitHub Packages npm | 0 | doubtful (UNVERIFIED) | yes, all of `@kiorly/*` | no | reject |
| (b) Release assets + SHA-256 | 0 | yes | no | yes (HTTPS) | **P3 libraries** |
| (c) Private S3 + OIDC | under USD 1/mo (ESTIMATE) | no, by design | no | yes (OBS) | **P1 libraries** |
| (d) ECR (+ SWR later) | existing | n/a (images are not built from fetched packages in forks) | no | yes (OCI) | **images** |
| (e) Status quo | 0 | yes | no | yes | reject |

## 5. Recommended pattern

### 5.1 Libraries (P3): release asset, digest-pinned, fetched not committed
1. Producer repo releases through its `release.yml` (D-F): `npm ci`, build, `npm pack`, `SHA256SUMS`, CycloneDX SBOM, `attest-build-provenance`, GitHub Release `<pkg>-v<x.y.z>`, run only on `main`, refuses an existing tag.
2. Consumer `libs.lock.json` gets one new section, additive, beside `libs` and `vendored`:
   `"artifacts": { "<name>": { "version": "2.0.1", "url": "https://github.com/mshall/<repo>/releases/download/<tag>/<file>.tgz", "sha256": "<64 hex>", "source": "<40-char commit>" } }`.
3. A single shared tool fetches into the gitignored `vendor/`, checks the digest (fail closed on missing, extra or mismatching entry, same rules as `vendor-integrity.mjs`), then `npm ci` consumes `file:vendor/...`. The tool lives in backend-components `tools/` (it already hosts `libs.mjs` and is the shared-component home; marketplace `vendor-integrity.mjs` is the reference implementation). The `integrity` field in `package-lock.json` is a second, independent check.
4. CI caches `vendor/` with a key of the lockfile of pins (`hashFiles('libs.lock.json')`), so a fetch costs nothing on a hit. A cache miss re-downloads and re-verifies.
5. Optional, non-blocking in fork PRs, blocking on `main`: `gh attestation verify` for the artifact (public repos, free).
6. `artifact-manifest generate` (workspace #499) runs in each consumer's image build and records the library digests that went into the image; `verify --deploy-refs` runs in the release job so a deploy cannot reference an artifact the manifest does not list.

### 5.2 Libraries (P1, `erx-core`): private S3, build-time fetch
Same `artifacts` entry with `"store": "s3"`, `"bucket"`/`"key"` from non-secret repo variables, fetched by the shared tool after OIDC `AssumeRoleWithWebIdentity` (read role from #483). Digest check identical. Publication only by the `erx-core` repo through its reviewer Environment. Public consumers keep no tarball. Fork PRs: the erx-dependent jobs are skipped with an explicit named reason (`fork-pr-no-private-artifacts`); `ci-required` treats exactly that reason as neutral for fork PRs only, never for same-repo or `main` runs. (No forks exist today; this is a guard, not a daily path.)

### 5.3 Images
- ECR: tag immutability on, one repo per service, lifecycle keeps last 30 plus anything referenced by a deploy manifest; deploy by digest from the build job's output, written into the `artifact-manifest`.
- Dockerfiles: base images `name:tag@sha256:<digest>` (the tag stays for readers); renovate-style bump by deliberate PR. `npm ci` only (no `--no-package-lock`, no floating `@3`). Add `@aws-sdk/client-secrets-manager` as an exact dependency in `apps/api/package.json` and let the lockfile pin it.
- Provenance: attest the image digest in the release job (public repos).
- Egypt prod: same Dockerfiles, same digests, pushed to SWR by the deploy adapter; the manifest records both registries. No registry-specific feature in Dockerfiles.

### 5.4 Hermetic installs (rules, enforced by a check)
1. Every library repo commits `package-lock.json` and builds with `npm ci`. Missing today: **pay-contract** (no lockfile; CI uses `npm install`). Present but ignored by provider: patient-identity, contracts.
2. No `--no-package-lock`, no unpinned `@types/node@22`, no `typescript@5` in any build path, workflow or Dockerfile. Exceptions: `npm install --package-lock-only` in security-scan workflows (lockfile generation for scanning, no install) and `npm i --no-save playwright@1.65.1 ...` in CI-only browser jobs (exact pin, not shipped).
3. Third-party reusable workflows by commit SHA; Kiorly reusable workflow `kx-test-release.yml` by commit SHA, not `@main` (8 call sites).
4. A fitness check in each repo (copy-free, one script in backend-components, called from CI) fails on: `--no-package-lock`, `npm install` outside the allowlist, `FROM` without `@sha256`, `@main` reusable workflow refs, a committed `*.tgz` not listed in `libs.lock.json`, any tracked private-package tarball name.

### 5.5 Rollback
- Consumer: re-pin the previous version and sha256 (one PR), rebuild. Old releases are never deleted (D-F section 9), the committed copy remains valid until the migration step that removes it, so rollback is available throughout.
- Image: redeploy the previous digest from the recorded manifest; lifecycle never expires a referenced digest.
- Producer: a bad version is deprecated by release edit plus changelog line, then a new version is released. Never re-pushed or deleted.
- Each migration PR below is independently revertible; the old path (committed tarball or `libs.mjs` build) is removed only in its own later PR after one green release cycle.

### 5.6 Cost and approvals
New recurring spend: **none expected.** (b) USD 0; (c) already designed in #483, ESTIMATE under USD 1 a month, apply is a founder action already on the register; (d) existing ECR, lifecycle policy reduces cost. Attestation: free on public repos.

## 6. Phased migration (each step is its own reversible PR)

| Phase | What | Repo and owner | Exit evidence | Revert |
|---|---|---|---|---|
| P0 | This decision accepted; ADR-214 status set | coordinator | tracker rows AH-D3 and AH-V4 updated | revert docs |
| P1 | Lockfile for pay-contract; `npm ci` in provider `libs.lock.json` for pay-contract, patient-identity (lockfile exists), contracts; pin `@types/node@22.x.y`; sha256 field for each built lib verified by `libs.mjs` and `bootstrap.mjs` (closes B6 4, 5 for provider without changing where libs come from) | pay-contract (claude), backend-components `tools/libs.mjs` (ab6e41e2/claude), provider `libs.lock.json` (ab6e41e2) | provider CI green with rebuild digest equal on two clean builds | revert provider PR; lib repo lockfile is harmless |
| P2 | Release workflows with SBOM, attestation, tag guard for contracts, pay-contract, patient-identity, engines, ui-components, commerce-kernel, vertical-framework (merge open workspace #520 and radiology #58 first); tag rulesets by owner | each lib repo owner; founder for rulesets | first release per lib: asset + `.sha256` + attestation verifies | delete nothing; stop using the release |
| P3 | `artifacts` section and fetch-and-verify tool (additive, `libs` and `vendored` still work); provider-services consumes ui-components, contracts, pay-contract, patient-identity, engines by release asset; closes version skew via one shared pin set (CI check that provider and marketplace pins equal) | backend-components (tool), provider (ab6e41e2), marketplace (aa724) | provider image built with no `libs.mjs` build step; digests in `artifact-manifest` | restore `libs` entries |
| P4 | Marketplace and remaining consumers: replace committed `vendor/*.tgz` with `artifacts` entries, extend `vendor-integrity` to read both sections, remove tarballs only after one green release cycle (never erx-core here) | marketplace, Clinic, account, pharmacy, lab, dental, radiology, business-mobile (each repo owner) | fitness check green; no tracked `*.tgz` except allowlist | re-add tarball from release asset |
| P5 | Images: base digests, exact `@aws-sdk` dependency, `npm ci` in prisma-cli stages, `kx-test-release.yml@<sha>` in 8 workflows, ECR tag immutability and lifecycle policy (tofu, founder apply), deploy by digest | each service repo; infra owner; founder for apply | image digest in manifest equals deployed digest on TEST | revert Dockerfile PR; set mutability back |
| P6 | `erx-core` private distribution: founder applies #483, erx-core publishes to the bucket, consumers fetch by digest, then remove `kiorly-erx-core-0.6.0.tgz` from marketplace, Clinic, pharmacy, dental working trees | W59/erx-core owner; founder (history exposure and any rewrite stays a founder decision, DOC IP_PROTECTION section 5.4) | negative test: fork PR and unlisted repo cannot read; consumer builds from bucket on `main` | re-vendor from the bucket |
| P7 | Huawei: OBS adapter for the private store, SWR for images, same digests | Egypt prod programme | rebuild on Cairo gives identical digests | n/a until prod |

Start order the coordinator asked for: **P1 and P3 in provider-services `vendor/` and the backend-components consumers first**, because they carry the P1 findings and need no change to where artifacts live.

## 7. Verification (what proves each claim)
- Hermetic: two clean builds of each lib give the same sha256 (`--expect`, `repro-check`, D-F section 7); `npm ci` fails if the lockfile and `package.json` disagree.
- Integrity: tamper test (flip a byte in a fetched tarball, expect the tool to fail closed); missing and extra entries fail.
- Fork PR: a PR from a fork (or a dry-run workflow with no `id-token`) fetches every P3 artifact and skips only the named P1 jobs (UNVERIFIED until run).
- Private store: unlisted repo and fork PR both denied; overwrite of an existing key denied (needs apply, founder).
- Rollback: one drill per phase: re-pin to the previous version, build, compare digest.

## 8. Exact files to change, per repo (CODE-READ, `origin/main`)

| Repo | Files | Phase |
|---|---|---|
| kiorly-provider-services | `libs.lock.json` (install of pay-contract, patient-identity, engines; `@types/node@22`; later `artifacts`), `scripts/bootstrap.mjs` (digest verify, `artifacts` fetch), `package.json` `setup` script (`npm install` to `npm ci`), `Dockerfile` (FROM lines 3, 19 by digest), `.github/workflows/deploy-kx-test.yml:60` (`@main` to SHA) | P1, P3, P5 |
| kiorly-backend-components | `tools/libs.mjs` (`npm ci`, digest of built output, `artifacts` fetch-and-verify), `libs.lock.json`, new `tools/artifact-verify.mjs` and a fitness script, `package.json` scripts | P1, P3 |
| kiorly-marketplace | `libs.lock.json` (`artifacts`), `scripts/vendor-integrity.mjs` (+ test) read both sections, `scripts/bootstrap.mjs`, `apps/api/Dockerfile` (lines 8, 31 digests; 45 to 46: exact `@aws-sdk/client-secrets-manager` as a dependency, drop `--no-package-lock`), `apps/api/Dockerfile.seed` (FROM lines 7, 21), `apps/api/Dockerfile.service` (`BASE_IMAGE`), `.github/workflows/deploy-kx-test.yml:138`, `deploy-kx-test-services.yml:130,197`, `release.yml` (manifest, attestation), `vendor/*.tgz` (remove after P4; `kiorly-erx-core-0.6.0.tgz` after P6) | P3 to P6 |
| kiorly-clinic (this repo) | `apps/api/Dockerfile` (lines 2, 13), `.github/workflows/release.yml`, new `libs.lock.json` plus integrity script (none exists today), `vendor/*.tgz` (6; erx-core in P6), `.gitignore` | P4 to P6 |
| kiorly-account | `Dockerfile` (lines 9, 26), `.github/workflows/deploy-kx-test.yml:138`, `release.yml`, new `libs.lock.json`, `vendor/kiorly-contracts-2.0.0.tgz`, `vendor/kiorly-engines-1.0.0.tgz` | P4, P5 |
| kiorly-pharmacy | `apps/api/Dockerfile` (7, 17, 24, 27 `npm install --omit=dev`, 32), `apps/api/Dockerfile.seed` (5, 19), `apps/web/Dockerfile` (8, 25), `deploy-kx-test.yml:112`, `release.yml`, new `libs.lock.json`, `vendor/*.tgz` (7; erx-core in P6) | P4 to P6 |
| kiorly-lab | `apps/api/Dockerfile` (7, 17, 24, 27, 32), `Dockerfile.seed` (5, 19), `apps/web/Dockerfile` (8, 25), `apps/gateway/deploy/Dockerfile:3`, `deploy-kx-test.yml:112`, `release.yml`, new `libs.lock.json`, `vendor/*.tgz` (6) | P4, P5 |
| kiorly-dental | `apps/dental-api/Dockerfile` (6, 14), `apps/dental-web/Dockerfile` (6, 16), `deploy-kx-test.yml:109`, new `libs.lock.json`, `vendor/*.tgz` (7; erx-core in P6) | P4 to P6 |
| kiorly-radiology | `apps/api/Dockerfile` (6, 18), `apps/web/Dockerfile:5`, `deploy-kx-test.yml:108`, new `libs.lock.json`, `vendor/*.tgz` (5) | P4, P5 |
| kiorly-business-mobile | `vendor/kiorly-contracts-2.0.1.tgz`, `vendor/kiorly-field-visit-0.1.0.tgz`, `vendor/kiorly-mobile-foundation-0.1.0.tgz`, new `libs.lock.json` | P4 |
| kiorly-pay-contract | add `package-lock.json`, `.github/workflows/ci.yml:38` (`npm ci`), `scripts/vendor-into.sh` (read digest), new release workflow | P1, P2 |
| kiorly-patient-identity | root `kiorly-patient-identity-0.5.0.tgz` (move to a release asset), release workflow | P2 |
| kiorly-contracts | `.github/workflows/publish.yml` (SBOM, attestation, tag guard, asset) | P2 |
| kiorly-ui-components | `.github/workflows/release.yml` (add SBOM and `attest-build-provenance`; keep `SHA256SUMS.txt`), `release-dry-run.yml`, reconcile 0.5.0 vs 0.5.1 | P2 |
| kiorly-workspace | `.github/workflows/kx-test-release.yml` (version tag or SHA for callers), `.github/workflows/architecture.yml:75` (`--no-package-lock`), `tools/artifacts/**` (consume from consumer repos), commerce-kernel and engines release workflows (#520), `kiorex-engines/*.tgz` (legacy names, remove after reference check, AH-D2 N23) | P2, P5 |
| kiorly-erx-core | publish workflow to private bucket (reviewer Environment), `pack:check`, manifest output | P6 |
| kiorly-clinic infra (`infra/tofu/live/staging/frankfurt/private-artifacts`, ECR modules) | ECR tag immutability and lifecycle, read roles list consumers (workflow file names pinned) | P5, P6 |

## 9. Risks and open items
1. GitHub "immutable releases" availability and tag-ruleset creation on this plan: UNVERIFIED, owner or founder repo-settings action.
2. `If-None-Match` conditional writes on S3 and OBS: UNVERIFIED until applied.
3. Fork-PR behaviour (no OIDC token; anonymous asset fetch): documented GitHub behaviour, not yet exercised.
4. Attestation storage for images in ECR/SWR: UNVERIFIED; fallback is the GitHub attestation store.
5. Release assets depend on GitHub availability during builds; mitigated by the sha256-keyed cache. If GitHub proves unreliable the same `artifacts` entries can point at an S3-compatible mirror (same digest), no consumer change.
6. History exposure of `erx-core` 0.1.0 to 0.6.0 in four public repos cannot be undone by deleting files; any history rewrite is a founder decision (IP_PROTECTION section 5).

## 10. Founder decision needed
**None for the recommendation itself, no new spend.** Existing register items this depends on: apply of the #483 private store (P6), tag rulesets (P2), ECR immutability and lifecycle apply (P5), and the history-exposure plan for erx-core (P6).

## Changelog
- 24 Dec 2026: first version (W92).
