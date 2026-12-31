---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: OSS audit D2, quality and governance tooling (StrykerJS, PIT, ArchUnit, dependency-cruiser, OpenRewrite, OPA, OpenFeature, gitleaks, syft, SWE-bench)
---

# OSS audit D2: quality and governance tooling

Read-only audit. Nothing installed, no upstream code run, no AWS, no secrets or PHI, no separation PR or `_docs/separation/` file touched. Upstream facts come from `gh api` public reads (31 Dec 2026). Kiorly facts come from a fresh worktree of Clinic `origin/main` at `fee40a818` plus read-only `git ls-files` in the other local clones. Labels: VERIFIED = read in this session, UNVERIFIED = not checked or inferred, ESTIMATE = my number, not measured.

## 1. Decisions at a glance

| # | Tool | Class | One-line reason |
|---|------|-------|-----------------|
| 1 | StrykerJS 10.3.0 | **Pilot** (local, dispatch-only, no new PR/weekly CI) | No JS mutation tool exists; tap runner works with `node --test`; pure `*.core.ts` money/consent/flag logic is the right first target |
| 2 | PIT 1.31.1 | **Rejected** | No JVM code in 12 Kiorly checkouts (VERIFIED) |
| 3 | ArchUnit 1.5.1 | **Rejected** | JVM only; same evidence |
| 4 | dependency-cruiser 18.9.1 | **Pilot** (report-only, then Direct reuse as one rule file per repo) | Real gap: no import-boundary rule engine; only ad hoc scanners exist |
| 5 | OpenRewrite 8.149.0 | **Deferred** (reference only for TS recipes) | Java/Kotlin/Maven/Gradle centric; JS/TS support is thin and no JVM build exists; mass refactor is forbidden during separation |
| 6 | OPA 1.23.3 | **Rejected** (no genuine policy gap) | Authorization/flags/entitlements are in-process, tested, and already consumed through Passport and Platform snapshot; a second PDP adds a runtime dependency and a second source of truth |
| 7 | OpenFeature spec 0.9.0 / server-sdk 1.23.0 | **Reference only** | Flag system is richer than the OpenFeature model (6-step resolution, launch gates, dependency, plan, MFA-gated locks); adopting it adds a layer without a gap. Maybe a thin read-only adapter later |
| 8 | gitleaks 8.30.1 | **Already implemented** (upgrade path exists) | Weekly full-history scan runs via the shared workflow, pinned 8.21.2 blocking, 8.30.1 report-only preview already running |
| 9 | syft 1.58.0 | **Pilot, no new workload** (one SBOM step in the existing release path, only when a release already builds) | No SBOM anywhere (VERIFIED); `npm audit` and trivy-config exist, SBOM does not |
| 10 | SWE-bench v5.0.1 | **Reference only** | Benchmark design reference for agent evaluation; no install; existing agent-eval material is not duplicated |

## 2. Founder constraints applied

- Separation stays at 85 percent or more of capacity: every pilot below is local or `workflow_dispatch` only, runs in a scratch copy, and adds no required check and no PR job.
- No unapproved paid dependency: every tool here is Apache-2.0 or MIT. Stryker's hosted dashboard reporter and any cloud service stay off.
- Reuse existing scanners; no redundant CI workload: gitleaks, semgrep, npm audit and trivy already run; nothing here re-runs them.
- Authorization/Passport decisions untouched: OPA and OpenFeature are not proposed to replace `authorization-matrix.ts`, Passport consent, or the flag resolver.
- Launch guards, country availability rules, flag defaults, separation manifests: no file in those areas is edited by any proposal.
- No mass refactor: OpenRewrite is Deferred; Stryker never edits the repository (it works in a sandbox copy).

## 3. Stack facts (VERIFIED)

- JVM: `git ls-files` for `*.java|*.kt|*.scala|pom.xml|build.gradle*` returns 0 in Clinic, Marketplace, Radiology, Dental, Account, UI-components, Provider-services, Backend-components, Workspace, Contracts, Admin-control-center, Lab, Pharmacy. Not checked (UNVERIFIED): `kiorly-pay-contract`, `kiorly-business-mobile` (Expo/React Native could contain generated Android Kotlin after prebuild, which would still not justify PIT or ArchUnit for product code).
- Clinic API is NestJS TypeScript with Prisma 7 (`apps/api/package.json`), tests on Node's built-in runner: `node --import ./test-env-setup.mjs --import tsx --test "src/**/*.node.test.ts"` (unit) and `*.integration.test.ts` with `--test-concurrency=1` against real Postgres.
- Existing coverage gate: `apps/api/scripts/money-path-coverage.mjs` (line coverage of at least 85 percent in `src/billing`, `src/billing-platform`, `src/credits`). Line coverage, not mutation score.
- Existing hand-rolled mutation work, for scripts only: `scripts/separation/ah-c2-mutants.mjs` (mechanical mutants in a scratch copy, dev tool, not CI) and `scripts/separation/ah-c2-q522-mutation-check.mjs` (named mutants M01.., restored byte for byte). These prove the team already needs mutation checks and already runs them by hand where a generic tool cannot.
- Existing boundary and ownership scanners (all hand-written, none a general import-rule engine): `scripts/separation/provider-nonowned-read-scan.mjs`, `scripts/separation/foreign-secret-audit.mjs`, `scripts/separation/catalog-ownership-diff.mjs`, `scripts/ci/document-capture-fitness.mjs` (import-site fitness rule), `scripts/ci/check-shared-package-versions.mjs`, `scripts/ci/shared-pin-check.mjs`, `scripts/ci/pr-scope-guard.mjs`, Marketplace `apps/api/boundaries/*.json` (`table-database-map.json`, `ownership-registry.json`, `data-split-access.json`, `identity-consent-reach-baseline.json`).
- ESLint: only `apps/web/eslint.config.js` (typescript-eslint recommended plus react-hooks). No `no-restricted-imports`, `import/no-restricted-paths` or boundaries config in any repo (VERIFIED by grep). The API has no ESLint config at all (`npm run lint` is `-w web` only).

## 4. Records

### R1 StrykerJS (VERIFIED upstream, VERIFIED local)

- Release: `v10.3.0`, published 2026-12-27, commit `5e55519553f447357b271a80fb38133e25a99b27`. Node requirement `>=22` (core `package.json`). Kiorly runs Node 24/26 (security-scan uses 26; local toolchain v24.15.0).
- Licence: Apache-2.0 (repo, core, tap-runner all Apache-2.0).
- Intended components: `@stryker-mutator/core` plus `@stryker-mutator/tap-runner` (docs say tap runner drives Node's built-in test runner, `nodeArgs: ["--import","tsx"]`; the user compiles TS) plus optionally `@stryker-mutator/typescript-checker` to drop type-invalid mutants. No `vitest`/`jest` needed: Kiorly uses neither.
- Kiorly existing equivalent: none for JS/TS (no `stryker` file or config in any checked repo, VERIFIED). Only the hand-rolled script mutation harnesses above. Line coverage gate `apps/api/scripts/money-path-coverage.mjs`.
- Capability gap: tests are green at 85 percent line coverage but nothing measures whether assertions would catch a changed operator, boundary or branch (the PR 1115 `ROLLBACK` to `COMMIT` mutant survived 30 green tests: review `_docs/agent-mailbox/20261231T0911Z-claude-independent-reviewer-302-...-pr1115-b7b88459.md`, blocking item 2).
- Security: runs your own tests and your own code in a sandbox copy. Dev dependency only; no production surface. Do not give it DB URLs with real data: integration tests need the scratch Postgres the repo already uses. Supply-chain risk is a normal npm devDependency tree (pin by lockfile, `npm ci`).
- Telemetry: no usage telemetry known; the only outbound path is the optional `dashboard` reporter (default `baseUrl https://dashboard.stryker-mutator.io/api/reports`, VERIFIED in docs). Keep reporters at `clear-text`, `html`, `json` and never add `dashboard`. Treat update checks as UNVERIFIED; run with network denied in the pilot to prove it.
- CI runtime: each mutant re-runs the covered tests; cost scales with mutants times test time. ESTIMATE for a 60-line pure core with sub-second node tests: 1 to 5 minutes locally; the `src/billing` area with DB integration tests would be hours and is out of the pilot. Use `--incremental`, per-file `mutate` globs and `coverageAnalysis: "perTest"` (tap runner supports `all` only per docs, UNVERIFIED which modes; plan for `all`).
- Storage: `.stryker-tmp/` sandbox copies (repo size dependent; Clinic is large, so limit the `mutate` glob and symlink `node_modules`) plus `reports/mutation/`. ESTIMATE under 1 GiB per run if the sandbox excludes `node_modules`; delete after the run (disk floor rule).
- Expected benefit (ESTIMATE): finds weak assertions in pure money, consent and flag logic. On similar TypeScript cores, first runs commonly leave 15 to 35 percent of mutants surviving; I expect a handful of real test additions per file, not a score target.
- Class: **Pilot** (local, no CI).
- Pilot scope: see section 5.
- Acceptance: (a) the pilot runs fully offline with `dashboard` unset; (b) baseline run is green (all tests pass on unmutated code) and reproducible twice; (c) the report lists each surviving mutant with file, line, operator; (d) at least one survivor per file is triaged as equivalent or turned into a named test (tests only, no production file edited); (e) `git status` of the real checkout is clean after the run; (f) wall time and disk are recorded as MEASURED, replacing the estimates above.
- Rollback: delete `stryker.config.*`, the devDependency lines and `.stryker-tmp`; nothing in production, CI or manifests changed. If the dependency is added to the root `package.json`, that is its own tiny PR outside separation milestones.

### R2 PIT (pitest) (VERIFIED upstream, VERIFIED local)

- Release: `1.31.1`, published 2026-12-21, commit `a410abf7a2482f991b6f414b4e9290d1a8471071`. Licence Apache-2.0.
- Kiorly existing equivalent: not applicable. No JVM source in 13 checkouts (UNVERIFIED for `kiorly-pay-contract` and `kiorly-business-mobile`).
- Capability gap: none for Kiorly (JVM bytecode mutator).
- Security, telemetry, CI, storage, benefit: not assessed, tool is inapplicable.
- Class: **Rejected** (no JVM code). Revisit only if a JVM service is introduced.
- Pilot, acceptance, rollback: none.

### R3 ArchUnit (VERIFIED upstream, VERIFIED local)

- Release: `v1.5.1`, published 2026-09-25, commit `6c2d659e5681b50541930d236a8c46aed5e44a5c`. Licence Apache-2.0.
- Kiorly existing equivalent: none needed. Architecture rules in TS belong to dependency-cruiser (R4) and existing scanners.
- Class: **Rejected** (JVM only). Same evidence as R2.
- Pilot, acceptance, rollback: none.

### R4 dependency-cruiser (VERIFIED upstream, VERIFIED local)

- Release: `v18.9.1`, published 2026-12-08, commit `2f8e02254ea961cbca47c75759738604d0e09438`. Licence MIT.
- Intended component: the `depcruise` CLI with a single `.dependency-cruiser.cjs` per repo, text and `json` output, `--output-type err`.
- Kiorly existing equivalent (VERIFIED by file search): no `dependency-cruiser`, `depcruise`, eslint `no-restricted-imports` or boundaries config anywhere. Ad hoc scanners exist for specific facts: `scripts/separation/provider-nonowned-read-scan.mjs` (non-owned Prisma models), `scripts/separation/foreign-secret-audit.mjs` (secret names vs owner), `scripts/separation/catalog-ownership-diff.mjs` (table ownership), `scripts/ci/document-capture-fitness.mjs` (one import-site rule), Marketplace `apps/api/boundaries/table-database-map.json` and `ownership-registry.json`.
- Capability gap: cross-module and cross-repo import direction (module A must not import module B internals, no deep imports into `vendor/kiorly-platform`, no web code importing API code, no private product importing public repo internals) is checked only for the few facts above, by bespoke scripts. A general rule file would replace future one-off scanners rather than add a workload.
- Security: reads source and `tsconfig`, executes nothing from the scanned code. Dev dependency.
- Telemetry: none known (offline CLI); UNVERIFIED, prove with network denied in the pilot.
- CI runtime (ESTIMATE): 10 to 40 seconds for Clinic API with `--max-depth` default and `doNotFollow: node_modules`; no DB.
- Storage: negligible (a JSON report, optional cache).
- Expected benefit (ESTIMATE): catches new cross-boundary imports at PR time without per-boundary scripts; first value is the baseline report for separation evidence.
- Class: **Pilot**, report-only first (run by hand, output attached to a mailbox note), then **Direct reuse** as one extra step in an existing sparse `scripts/ci` job (no new workflow) after the baseline is frozen in a `.dependency-cruiser-known-violations.json` (shrink-only, like `.github/ip-exposure-baseline.json`).
- Pilot scope: Clinic `apps/api/src` only, `forbidden` rules below, `severity: "warn"` first. Marketplace and Provider adopt the same file by pinned SHA after Clinic accepts it.
- Acceptance: (a) clean run reproduces the known-violation baseline; (b) one injected violating import in a scratch copy turns the run red; (c) removal of that import returns green; (d) under 60 seconds in CI; (e) no new required check name (extend `scripts/ci/expected-checks.json` only if the founder or coordinator agrees; otherwise run inside an existing job).
- Rollback: delete the config and the step; the baseline file is the only artefact.

#### Proposed forbidden-dependency rules (names and paths from this repo; others UNVERIFIED until the target repo is read)

| Rule | From | To (forbidden) | Why (separation boundary) | Exists today? |
|------|------|----------------|---------------------------|---------------|
| `not-web-to-api` | `apps/web/src` | `apps/api/src` | web talks to API over HTTP and generated types only (`src/lib/openapi-types.gen.ts`) | no |
| `not-api-to-web` | `apps/api/src` | `apps/web` | server never imports client code | no |
| `no-marketplace-internals-in-clinic` | `apps/api/src/**` (clinic modules) | `apps/api/src/marketplace/**` private files outside its `index` | Marketplace is its own repo/runtime after separation; Clinic keeps only the thin port | partly (separation inventories, no import rule) |
| `no-admin-from-product` | `apps/api/src/{clinics,patients,billing,...}` | `apps/api/src/admin/**` internals | Admin control center is separating into its own repo and runtime (27 Dec addendum) | no |
| `pay-through-port-only` | everything except `src/billing-platform`, `src/passport-instalments` | `src/billing-platform/*.service.ts`, `src/passport-instalments/*.core.ts` | money entry points via declared ports (`pay-port.ts`, `index.ts`) | no |
| `passport-through-port-only` | everything except `src/passport-*` | `src/passport-consent/*.core.ts`, `src/passport-identity/**` internals | Passport owns identity and consent; callers use the exported index | no |
| `ai-platform-isolation` | `src/clinic-ai`, `src/assistant` | `src/passport-*`, `src/billing-platform/**` | AI platform must not reach identity/money internals | no |
| `no-prisma-outside-owned-models` | modules outside the owner | `@prisma/client` delegates of non-owned models | already scanned by `provider-nonowned-read-scan.mjs` for Provider; dependency-cruiser cannot see model-level reach, keep that script | scanner exists (Provider only) |
| `no-deep-vendor` | any | `vendor/kiorly-platform/**` except its public entry | pinned platform pack consumed via entry point only | UNVERIFIED path in this repo |
| `public-not-to-private` | public repos (`kiorly-ui-components`, workspace, dental) | private repos' packages (`kiorly-premium-components`, the held-vertical repo) | public-repo and IP rules (`ip-exposure.yml`, private repo directive 25 Dec) | ip-exposure covers terms, not imports; UNVERIFIED |
| `no-circular` | all | all | cycles hide ownership; start as warn | no |
| `not-to-test-from-prod` | non-test source | `*.test.ts`, `test/` | test helpers must not ship | no |

Rules 3 to 7 use module paths that I confirmed exist in this checkout (`apps/api/src/{marketplace,admin,billing-platform,passport-instalments,passport-consent,passport-identity,clinic-ai,assistant}`); whether the internals-versus-index split matches reality is UNVERIFIED until the baseline report is read.

### R5 OpenRewrite (VERIFIED upstream, VERIFIED local)

- Release: `v8.149.0`, published 2026-12-31, commit `972c37b7079b396ee707ecc5396777bb72da731e`. Licence Apache-2.0 for the core repo (some commercial recipes live in separate Moderne modules, so treat any non-core recipe pack as UNVERIFIED licence).
- Kiorly existing equivalent: ad hoc codemods in the repo (`scripts/fd01-refactor-role-checks.py`, one-off), and TypeScript's own tooling.
- Capability gap: automated large-scale refactors. Kiorly has no JVM build, and the founder forbids mass refactor during separation milestones.
- Security: executes recipe code through a Maven or Gradle plugin; would require a JVM toolchain that Kiorly does not have.
- Class: **Deferred** (reference only for later TS recipe ideas). Rejected for JVM use.
- Pilot, acceptance, rollback: none now. Re-evaluate after the separation milestone if a fixed, repeated migration (for example a rename across many files) justifies a codemod; use `ts-morph` or `jscodeshift` first (UNVERIFIED comparison, not researched).

### R6 OPA (VERIFIED upstream, VERIFIED local)

- Release: `v1.23.3`, published 2026-12-16, commit `709b0ad609bf523d997db014361069a2e2ba56c2`. Licence Apache-2.0.
- Kiorly existing equivalent (VERIFIED, no `.rego`, no OPA/Cedar/Casbin/Cerbos in any source file): in-process policy in typed TS with tests:
  - roles and permissions: `apps/api/src/auth/authorization-matrix.ts` (394 lines) with `authorization-matrix.node.test.ts` and `apps/api/src/common/e02-authorization-parity.integration.test.ts`;
  - tenant scope: `apps/api/src/common/clinic-scope.ts`, `apps/api/src/auth/require-tenant.ts`, `e03-tenant-isolation.integration.test.ts`, `e03b-body-id-sweep.integration.test.ts`;
  - privileged MFA: `apps/api/src/auth/privileged-mfa-policy.service.ts`, `privileged-mfa.guard.ts`;
  - entitlements and plan gates: `apps/api/src/entitlements/{entitlements.service.ts,entitlement.guard.ts,plans-matrix.ts}`;
  - flags and launch locks: `apps/api/src/feature-flags/feature-flag-resolution.ts` plus `launch-state.ts`, `safety-controls.ts`;
  - consent: `apps/api/src/passport-consent/consent-engine.core.ts`, `compliance/consent-policy.service.ts`, `consent-share-guard.service.ts`;
  - infrastructure policy checks: `trivy config` in `.github/workflows/infra-plan.yml`; tofu `agent-roles` SQL role checks (`infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-check.sh`).
- Capability gap: none genuine. A policy engine pays off when many services share one policy language or non-engineers edit policy. Kiorly's policy is shared as typed code and pinned packages (`kiorly-backend-components`, Platform snapshot), and Passport is the decision authority that the founder said not to replace blindly.
- Security: adds a PDP in the request path (latency, availability, policy bundle distribution, and a second place where access decisions can drift from the Passport and matrix decisions).
- Telemetry: OPA has no phone-home in the server; UNVERIFIED.
- Possible narrow use later: `opa test` or `conftest` on tofu/Kubernetes configs, but `trivy config` already runs on infra PRs, so it would be redundant.
- Class: **Rejected** for runtime authorization; **Reference only** for policy-testing ideas.
- Pilot, acceptance, rollback: none.

### R7 OpenFeature (spec and server SDK) (VERIFIED upstream, VERIFIED local)

- Releases: spec `v0.9.0` (2026-07-29, release in `open-feature/spec`; the repo's "latest" release object is a provider-TCK asset tag, ignore it), commit of the tag not captured (UNVERIFIED sha; tag exists: `gh api repos/open-feature/spec/tags` lists `v0.9.0` first). JS server SDK `server-sdk-v1.23.0`, published 2026-07-28, commit `ba1bfd0627ef63ffe9c26c600899f7aedd6f0087`. Licence Apache-2.0.
- Kiorly existing equivalent (VERIFIED): a custom, tested flag platform. Resolution in `apps/api/src/feature-flags/feature-flag-resolution.ts` (global, market, organisation, plan entitlement, launch gate evidence, dependencies; any OFF wins), keys in `feature-flag-keys.ts` (`launchLocked`, `gate`, `dependsOn`, `edition`, `product`), guards (`feature.guard.ts`, `requires-feature.decorator.ts`), snapshots (`clinic-flag-snapshot.factory.ts`, `kiorly-flag-snapshot.service.ts`, `kiorly-flag-webhook.controller.ts`), last-known-good cache (`ff-lkg-cache.node.test.ts`), inventory export (`scripts/export-flag-inventory.ts`, `scripts/export-flag-effective-state.ts`), default-on provider safety (`default-on-provider-guard.ts`), and about 26 flag test files. No OpenFeature, LaunchDarkly, Unleash or GrowthBook references exist in source.
- Compatibility: OpenFeature evaluates a flag key for an evaluation context and returns a value with a reason. Kiorly's context is tenant, market and organisation plus plan and gate state; the mapping is possible (a custom `Provider` wrapping `resolveFlag`), but OpenFeature has no native concept of launch-lock gate evidence, MFA-gated flags, or OFF-wins hierarchy. Those would remain in Kiorly code, so the SDK would be a pass-through layer.
- Capability gap: vendor-neutral client API and hooks for telemetry. Kiorly is one codebase family on one flag service, so the gap is small today.
- Security and telemetry: SDK has no phone-home by itself; providers define transport. Adds one more runtime dependency in the evaluation path of every guarded route.
- Worth adopting? Not now. Flag defaults, launch-locks and separation manifests are sensitive; a wrapper adds a second evaluation path to keep in parity with `e06-flag-parity.node.test.ts`. Revisit only if a non-Kiorly consumer needs a standard flag client.
- Class: **Reference only** (spec vocabulary: evaluation context, reason codes, hooks, for documenting flag evaluation).
- Pilot, acceptance, rollback: none.

### R8 gitleaks (VERIFIED upstream, VERIFIED local)

- Release: `v8.30.1`, published 2026-03-21, tag commit `83d9cd684c87d95d656c1458ef04895a7f1cbd8e`. (Default branch head `5f6ec56c...` of 2026-10-23 is newer than the release; no 8.31 release yet.) Licence MIT.
- Kiorly existing equivalent (VERIFIED): `.github/workflows/security-scan.yml` calls `mshall/kiorly-workspace/.github/workflows/kiorly-security-scan.yml@5824d6a87fd33249206c56d243728954add7db90`. It runs weekly (Mondays 03:23 UTC) and on dispatch: gitleaks over full git history in Docker `zricethezav/gitleaks:v8.21.2` (blocking, `--redact`, SARIF kept 30 days, baseline honoured via `.gitleaks-baseline.json`), a report-only `gitleaks 8.30.1` job (counts per rule, no locations, `continue-on-error`), semgrep OSS `p/typescript` plus `p/secrets` (v1.99.0), and `npm audit --audit-level=high`. Other repos carry `.gitleaks-baseline.json` and `.gitleaksignore` (Marketplace, Radiology, Dental). Local pre-push: `scripts/local-ci/config.example.json` lists a `gitleaks` toolchain entry (local gitleaks 8.28.0 in test fixtures). Also `scripts/check-no-openai-secrets-in-git.sh`, `scripts/ci/mailbox-secret-scan.mjs`, `.github/workflows/ip-exposure.yml`.
- Capability gap: none for secret scanning. The only open item is promoting the already-running 8.30.1 preview to the blocking pin once its counts are triaged (the workflow already guards the `[[allowlists]]` incompatibility). This is an existing workspace task, not a new tool.
- Security: scans history with `--redact`; SARIF artefacts could include file paths (30 day retention) in the workflow, acceptable for a private repo, and the preview job deliberately prints counts only for public repos.
- Telemetry: gitleaks has none known; UNVERIFIED.
- CI runtime: weekly job, 20 minute timeout, already budgeted.
- Class: **Already implemented**. Proposal: no new work; track "bump blocking pin 8.21.2 to 8.30.1 after preview triage" in the existing CI library backlog.
- Pilot, acceptance, rollback: for the pin bump only, acceptance is preview finding count after baseline is 0 or fully triaged; rollback is reverting the pin SHA in the workspace workflow.

### R9 syft (VERIFIED upstream, VERIFIED local)

- Release: `v1.58.0`, published 2026-12-16, commit `0849d9ac0695f61ecbfa508ae7371db90d35ddea`. Licence Apache-2.0.
- Kiorly existing equivalent (VERIFIED): no SBOM generation or artefact anywhere (`git ls-files` and content grep for `sbom|cyclonedx|spdx|syft` return nothing outside mailbox text; Clinic worktree). Related but different controls: `npm audit` high gate (`scripts/npm-audit-prod.sh`, workspace scan job), `trivy config` on infra PRs (`.github/workflows/infra-plan.yml`, `aquasecurity/trivy-action@ed142fd0673e...` v0.36.0), lockfile pin checks (`scripts/ci/check-shared-package-versions.mjs`, `shared-pin-check.mjs`), weekly semgrep. Trivy as an image/filesystem vulnerability scan is not wired for app images (UNVERIFIED for other repos).
- Capability gap: no machine-readable inventory of what ships in each release image (needed for supply-chain evidence, incident response "are we affected by CVE X", and regulated-health buyer questionnaires). Not a vulnerability scanner, so it does not duplicate `npm audit`.
- Security: reads image or directory; can run without network (`SYFT_CHECK_FOR_APP_UPDATE=false`; the update check and any telemetry flag are UNVERIFIED, set them off and prove with network denied). Output contains package names and versions, no secrets.
- CI runtime (ESTIMATE): 20 to 60 seconds for the API image or a lockfile-only scan of `package-lock.json` (seconds).
- Storage: SBOM JSON of 1 to 10 MiB per image (ESTIMATE), kept as a release artefact for 30 to 90 days.
- Expected benefit (ESTIMATE): fast answer to "which release contains package X"; a precondition for later signing/provenance work.
- Class: **Pilot, no new workload.** Do not add a workflow. First pilot is a local lockfile SBOM (`syft dir:. -o cyclonedx-json`) attached to a mailbox evidence note. Only after acceptance, add one step to an existing release or deploy job that already builds the image (`release.yml` or `deploy-aws.yml`; not touched during separation H0).
- Acceptance: (a) SBOM produced offline for the Clinic lockfile in under 60 seconds; (b) component count equals `npm ls --all --parseable` count within 5 percent (explain the rest); (c) no secret value in the file (grep for the repo's token patterns plus the existing `mailbox-secret-scan.mjs` logic); (d) licence field reviewed so the SBOM can be published without leaking private package names (private packages are an IP concern, see `ip-exposure.yml`).
- Rollback: delete the added step and artefact.

### R10 SWE-bench (VERIFIED upstream)

- Release: tag `v5.0.1` (no GitHub Release object; tags only), tag commit `87ab1f6ced28f75ba73ca899dc759b019310944a`; default branch head `02e7a74ffd0b707aab73d203fe87bdc7c76afc8e` (last push 2026-09-18). Licence MIT.
- Kiorly existing equivalent: agent work is judged by independent review records, mutant checks and CI (`ah-c2-*` harnesses, `scripts/ci/exact-head-gate.mjs`, review records by SHA). I did not search for a dedicated agent-evaluation benchmark corpus (UNVERIFIED); `scripts/ci/semantic-corpus/` is a change-analysis corpus, not an agent benchmark.
- Capability gap: no repeatable benchmark of "agent resolves a real Kiorly task and tests prove it". SWE-bench's method (real issue plus tests fail-to-pass and pass-to-pass, containerised) is a design reference.
- Security: executing SWE-bench means running agent-generated patches in Docker; not proposed. No install.
- Telemetry, CI, storage: not applicable (no install).
- Class: **Reference only.** If the founder wants an internal agent evaluation set, derive 10 to 20 tasks from merged Kiorly PRs with fail-to-pass tests (the PR 1115 `COMMIT` mutant is a natural one), local only, after separation.
- Pilot, acceptance, rollback: none.

## 5. StrykerJS: first small high-risk pilot scopes

Principle: start with pure `*.core.ts` or resolver files whose tests are unit tests on `node --test` with no database, so a mutant run is minutes, then widen. Line counts VERIFIED; test file existence VERIFIED where named; whether the existing tests are strong enough is exactly what the pilot measures.

| Order | Domain | Exact Kiorly paths (Clinic `apps/api/src`) | Tests to run | Size | Why first |
|-------|--------|---------------------------------------------|--------------|------|-----------|
| P1 | Flag controls | `feature-flags/feature-flag-resolution.ts` | `feature-flags/ff02-resolution.node.test.ts`, `ff-c11-monotonic.node.test.ts`, `ff-gate-hold-bound.node.test.ts` | 64 lines | Smallest, pure, safety-critical (OFF wins, launch lock). Also `feature-flags/default-on-provider-guard.ts` (25 lines) with `default-on-provider-guard.node.test.ts` is referenced in its own header |
| P2 | Refunds | `enterprise-org/refund-policy.core.ts` | `enterprise-org/refund-policy.node.test.ts` | 41 lines | Money rule, pure |
| P3 | Ledger allocation | `invoices/g01-w329-invoice-ledger-allocation.core.ts` | `invoices/g01-w329-invoice-ledger-allocation.node.test.ts` | 54 lines | Ledger arithmetic, pure |
| P4 | Consent | `passport-consent/consent-engine.core.ts` | tests under `passport-consent/` (name not confirmed, UNVERIFIED which file) plus `compliance/consent-policy.node.test.ts`-class tests | 209 lines | Consent decisions; do not change Passport behaviour, tests only |
| P5 | Payouts and instalments | `passport-instalments/real-money-guard.core.ts`, `passport-instalments/reconcile.core.ts` | tests in `passport-instalments/` (names UNVERIFIED) | not counted | Real-money guard is the "providers stay mock" safety net |
| P6 | Entitlements | `entitlements/entitlements.service.ts` (215), `entitlements/plans-matrix.ts` | `entitlements/pl03-entitlements.node.test.ts`, `quota-atomicity.node.test.ts`, `ai04-ai-plan-gates.node.test.ts` | 215 lines | Quota atomicity and plan gates; service touches Prisma, so mock or use scratch DB only |
| Later | Authorization | `auth/authorization-matrix.ts` (394) | `auth/authorization-matrix.node.test.ts` | 394 lines | Pure table plus tests; good second wave, large mutant count |
| Later | Tenant isolation | `common/clinic-scope.ts` (145), `auth/require-tenant.ts` (10) | integration tests `e03-tenant-isolation.integration.test.ts`, `e03b-body-id-sweep.integration.test.ts` | needs scratch Postgres | Highest value, highest cost; integration tests are `--test-concurrency=1` against real Postgres, so run last, local only |
| Later | Ledger, wider | `common/visit-fee-ledger.ts` (647) with `visit-fee-ledger.node.test.ts`; `credits/usage-bundles/usage-unit-ledger.ts` (13) with `credits/fixtures/credit-ledger-vectors.json`; `billing-platform/kiorly-pay-refunds.service.ts` (96) with `ws5-kiorly-pay-refunds.integration.test.ts` | as named | large | After P1 to P3 prove the harness |
| Later | Migrations | `apps/api/prisma/migrations/**` (317 directories) | none: SQL, see section 6 | n/a | Stryker cannot mutate SQL migrations; use targeted checks |

First pilot batch recommendation: **P1 plus P2 plus P3** (about 160 lines, three pure files, all with existing `*.node.test.ts`). Config sketch (do not commit yet): `testRunner: "tap"`, `tap.nodeArgs: ["--import","./test-env-setup.mjs","--import","tsx"]`, `tap.testFiles` set to exactly the three test files per run, `mutate` set to exactly one source file per run, reporters `clear-text` and `json`, `dashboard` absent, `incremental: false`.

## 6. What generic mutation tools cannot cover (targeted mutation script checks)

Stryker mutates JS/TS expressions. It cannot see these classes, and the repository already has evidence that they bite (PR 1115, review above):

| Class | Example mutant | Where in Kiorly (VERIFIED existence) | Targeted check |
|-------|----------------|---------------------------------------|----------------|
| Transaction verb swap in shell and SQL | `ROLLBACK;` to `COMMIT;` in a probe pipeline | PR 1115 `platformsplit-switch-probe-lib.sh` (PR branch, not yet on main); main analogues: `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-check.sh`, `providersplit-switch2-lib.sh`, `platformsplit-roles-split.sh`, `platformsplit-roles-reverse.sql` | static assertion that the exact pipeline string is present, plus a scratch-Postgres run that proves the row is unchanged after the probe |
| Probe `WHERE false` writes | removing the `WHERE false` guard | same files | scratch DB count before and after; assert zero rows changed |
| Fail-closed exit codes | exit 0 where 2 expected, "INCOMPLETE treated as PASS" | `scripts/separation/*-verify*.sh` family, `platformsplit-switch-verify.sh` (PR 1115) | stub harness table of (state, expected exit); a mutant list like M1 to M5 in `ah-c2-q522-mutation-check.mjs` |
| Container state accepted as proof | `exited` or `restarting` container reported as PASS (PR 1115 blocking item 1) | verify scripts | state matrix test |
| Secret in argv or file mode | `umask 077` to `022`, `PGPASSWORD` in argv | `scripts/*.sh`, tofu helper scripts | mode and `ps` argv assertions with fake secrets |
| Prisma migration SQL | `DROP` instead of `ADD`, missing `IF NOT EXISTS`, dropped `NOT NULL` default, additive-only rule | `apps/api/prisma/migrations/**` (317 directories); gate `scripts/separation/clinic-migrate-diff-gate.mjs` with `clinic-migrate-diff-exceptions.json` | mutate the SQL in a scratch copy and run the migrate-diff gate (the existing `ah-c2-mutants.mjs` pattern); then `prisma migrate diff` on a scratch DB |
| Workflow YAML gates | `if:` condition flipped, required check removed, `continue-on-error: true` added | `.github/workflows/*.yml`, `scripts/ci/expected-checks.json`, `scripts/separation/ci-gate-inventory.mjs` | existing negative-control approach (`c14-negative-control.yml`, `scripts/separation/c14-negative-control.mjs`) |
| JSON manifests and registries | threshold changed, owner flipped | `launch-gates/launch-manifest.json`, Marketplace `apps/api/boundaries/*.json`, `scripts/separation/*manifest*` | field-level mutants as in `ah-c2-mutants.mjs` (manifest family) |
| Flag default and launch-lock data | a flag key's `launchLocked` or default changed | `feature-flags/feature-flag-keys.ts` (data, not logic), `scripts/export-flag-inventory.ts` | inventory diff tests (`ff-new-flag-default-enabled.node.test.ts`, `unmanaged-default-on.node.test.ts`) already cover defaults; add mutant check only if a survivor shows a gap |
| Database constraints | removed CHECK or unique index | Prisma schema `apps/api/prisma/schema.prisma`, real-Postgres integration tests | scratch DB with constraint dropped must make a named integration test fail |

Recommended generic pattern (no new tool): reuse `ah-c2-q522-mutation-check.mjs` structure (named mutants, scratch copy, byte-for-byte restore, expected named failing test) for each shell/SQL script a PR introduces, run by the independent reviewer, as already done for PR 1115.

## 7. Scanner comparison (no duplicate workloads)

| Control | Runs now (VERIFIED) | Cadence | Gap | Proposal |
|---------|--------------------|---------|-----|----------|
| Secrets, git history | gitleaks 8.21.2 blocking; 8.30.1 report-only | weekly and dispatch | none | bump pin after preview triage (existing backlog) |
| SAST | semgrep OSS `p/typescript`, `p/secrets` | weekly | no PR-time semgrep (UNVERIFIED if elsewhere) | none now |
| Dependency vulnerabilities | `npm audit` high and above (weekly workflow, `scripts/npm-audit-prod.sh` in CI) | weekly and PR | none for npm | none |
| IaC | trivy config, tflint, tofu fmt/validate (`infra-plan.yml`) | PR | none | none |
| Terms and IP leakage | `ip-exposure.yml` (private denylist) | push to main | n/a | none |
| Mailbox secrets | `scripts/ci/mailbox-secret-scan.mjs` | CI | none | none |
| SBOM | none | none | yes | syft pilot (R9), no new workflow |
| Image vulnerability scan | none seen for app images | none | UNVERIFIED across repos | defer; do not add Grype or Trivy image scan now |
| Import boundaries | bespoke scripts only | varies | yes | dependency-cruiser pilot (R4) |
| Mutation testing | hand-rolled for scripts only | on demand | yes | Stryker pilot (R1) |

## 8. UNVERIFIED items

1. `open-feature/spec` `v0.9.0` commit sha not captured.
2. Stryker: whether `tap-runner` supports per-test coverage analysis; any update-check or telemetry call (docs show only the optional dashboard reporter); real runtime and disk figures (all ESTIMATE).
3. Whether the P4 consent and P5 instalment cores have named unit test files (paths not confirmed).
4. No JVM check for `kiorly-pay-contract` and `kiorly-business-mobile` (Expo native folders).
5. dependency-cruiser rules 3 to 10 depend on whether module internals versus index exports match the proposed split; rule 9 and 10 need the other repos read.
6. Syft and gitleaks telemetry or update-check behaviour (not found in README grep; prove offline in the pilot).
7. OpenRewrite licence of non-core recipe packs.
8. Whether any other Kiorly repo has image scanning or PR-time semgrep (only Clinic workflows read in full).
9. SWE-bench: whether Kiorly has a dedicated agent-evaluation corpus elsewhere.
10. PR 1115 script files are on the PR branch, not on `origin/main`; I cited the review record, not the script lines.

## 9. Matrix, tab-separated (copy block)

```
tool	release	commit_sha	licence	class	existing_equivalent	gap	pilot_scope	rollback
StrykerJS	v10.3.0 (2026-12-27)	5e55519553f447357b271a80fb38133e25a99b27	Apache-2.0	Pilot (local only)	none for JS/TS; scripts/separation/ah-c2-mutants.mjs and ah-c2-q522-mutation-check.mjs for scripts; apps/api/scripts/money-path-coverage.mjs line gate	assertion strength unmeasured	feature-flags/feature-flag-resolution.ts; enterprise-org/refund-policy.core.ts; invoices/g01-w329-invoice-ledger-allocation.core.ts	delete config and devDependency
PIT	1.31.1 (2026-12-21)	a410abf7a2482f991b6f414b4e9290d1a8471071	Apache-2.0	Rejected	none (no JVM code in 13 repos)	none	none	none
ArchUnit	v1.5.1 (2026-09-25)	6c2d659e5681b50541930d236a8c46aed5e44a5c	Apache-2.0	Rejected	none (no JVM code)	none	none	none
dependency-cruiser	v18.9.1 (2026-12-08)	2f8e02254ea961cbca47c75759738604d0e09438	MIT	Pilot then Direct reuse	bespoke scanners provider-nonowned-read-scan.mjs, document-capture-fitness.mjs, Marketplace apps/api/boundaries/*.json; no eslint boundaries	no general import rule engine	Clinic apps/api/src report-only, warn severity, known-violations baseline	delete config and step
OpenRewrite	v8.149.0 (2026-12-31)	972c37b7079b396ee707ecc5396777bb72da731e	Apache-2.0 (core)	Deferred	scripts/fd01-refactor-role-checks.py (one-off)	large codemods; no JVM build	none	none
OPA	v1.23.3 (2026-12-16)	709b0ad609bf523d997db014361069a2e2ba56c2	Apache-2.0	Rejected	auth/authorization-matrix.ts; entitlements/*; feature-flags/*; passport-consent/*; trivy config on infra	none genuine	none	none
OpenFeature spec / server SDK	spec v0.9.0 (2026-07-29) / server-sdk-v1.23.0 (2026-07-28)	spec UNVERIFIED / ba1bfd0627ef63ffe9c26c600899f7aedd6f0087	Apache-2.0	Reference only	custom flag platform apps/api/src/feature-flags/ (6-step resolver, launch locks, snapshots)	vendor-neutral client API only	none	none
gitleaks	v8.30.1 (2026-03-21)	83d9cd684c87d95d656c1458ef04895a7f1cbd8e	MIT	Already implemented	.github/workflows/security-scan.yml -> kiorly-workspace kiorly-security-scan.yml@5824d6a8 (8.21.2 blocking, 8.30.1 preview)	pin bump after preview triage	none new	revert pin SHA
syft	v1.58.0 (2026-12-16)	0849d9ac0695f61ecbfa508ae7371db90d35ddea	Apache-2.0	Pilot (no new workload)	none (no SBOM anywhere); npm audit and trivy config only	no software inventory	local lockfile SBOM then one step in existing release job	delete step
SWE-bench	v5.0.1 (tag)	87ab1f6ced28f75ba73ca899dc759b019310944a	MIT	Reference only	review records, ah-c2 mutant harnesses	no agent benchmark (UNVERIFIED)	none	none
```
