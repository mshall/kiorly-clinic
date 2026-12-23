# Phase B design — impact classification, contracts, smoke and shared CI (Decision 12 Option E, row 8)

> **Status:** `DESIGN` / `UNVERIFIED` / `BLOCKED` — documentation only. No workflow, required check, script, dependency, branch rule or runner configuration was changed by this note.
> **Gate:** implementation and any selective behaviour are `BLOCKED` until the coordinator posts `SEPARATION VERIFIED on TEST | evidence` and assigns Phase B owners (`_docs/agent-mailbox/20261223T0035Z-claude-coordinator-to-all-DECISION-12-option-e-assignments.md`). Phase B runs **shadow beside the unchanged full suite**; selective execution enforced by `ci-required` is Phase D only.
> **Snapshot:** 2026-12-23 00:22–00:35 UTC (04:22–04:35 GST). CI timings quoted from `_docs/ci-speed/CI_BASELINE_2026-12-22.md` (snapshot 2026-12-22 23:03–23:10 UTC). Post-snapshot cross-check (`READ`, `_docs/ci-speed/CI_SPEED_LOG.md` 2026-12-23 00:27Z entry on `origin/main`): `SEPARATION VERIFIED on TEST` is still not in the mailbox; marketplace separation run `51202745982` (head `bd7c8eaa`, 10 two-service shards) was all green — wall 15.1 min, shards 4.1–8.2 min, prepare 0.1 min (cache hit), aggregate done at minute 9.2 and not the critical path; `two-service` is still not in `ci-required.needs`; `ae689c65` has no main `ci` run (skip token inherited in the squash body); provider-services failed 29/29 sampled runs. The gate therefore remains open.

**Key recommendation in one line:** extend the existing `changes` job and `ci-required` aggregate (no competing orchestrator) with a dependency-aware five-class classifier whose unknown/ambiguous/failed case is FULL; build contract verification and a small real two-service smoke job from tooling already in the repos/lockfiles (no Pact, no new framework, no new third-party dependency in Phase B); keep Phase B in shadow and gate any Phase D skip on the Phase C proof and a one-variable rollback.

## Evidence labels used in this note

| Label | Meaning |
|---|---|
| `READ` | Inspected directly in the cited file at the cited git revision during the snapshot above (GitHub API raw content; read-only). |
| `MEASURED` | Timing/count quoted from the 22 Dec CI baseline or a committed timing file; original CI run IDs are cited there. |
| `DESIGN` | Proposed in this note; nothing implemented, executed or enabled. |
| `UNVERIFIED` | Not executed or measured for this note; needs Phase B/C evidence. |
| `BLOCKED` | Waits on `SEPARATION VERIFIED on TEST`, an owner, or a named dependency. |

No `BUILT`, `MERGED`, `VERIFIED_TEST` or `DEPLOYED_TEST` claim is made for any design element in this file.

## 0. Revisions and sources inspected (`READ`)

| Repo | Revision read | What was read |
|---|---|---|
| `mshall/kiorly-marketplace` | `ae689c65613cd17df16231c094a931026fcb7b93` (`main`; merge of #465 "stage 4, delete the provider zone", 2026-12-23 00:15:23Z) | `.github/workflows/ci.yml` (684 lines); `.github/ci/aggregate.sh`, `test-aggregate.sh`, `changed-zones.mjs`; `.github/actions/setup/action.yml`; `apps/api/jest.config.js`; `apps/api/test-two-service/{shard-times.json,README.md,openapi-contract.int.spec.ts}`; `apps/api/test/openapi-contract.int.spec.ts`; `apps/api/test-two-service/provider.ref`; `libs.lock.json`; root and `apps/api/package.json`; `package-lock.json`; `vendor/` listing; `Docs/CI_MERGE_GATE.md`; `ci-template/README.md`; `kiorly-pay-contract` and `scripts/vendor-contracts.sh` context files |
| `mshall/kiorly-provider-services` | `0c70268f2bece409111c2e65d9d9a913a8b8a294` (`main`) | `.github/workflows/ci.yml` (190 lines); `package.json`; `apps/api/package.json`; `apps/api/jest.config.js`; `apps/api/test/openapi-contract.int.spec.ts`; `apps/api/test/service-ports.commands.contract.int.spec.ts`; `apps/api/openapi/` listing; `libs.lock.json`; `docs/TWO_SERVICE_RUNBOOK.md`; `scripts/two-service-reset.mjs`; `scripts/duplicate-guard.mjs`; `package-lock.json`; workflow listing |
| `mshall/kiorly-workspace` | `2f35f9118cac28c0b260d781027d27c990da7a7d` (`main`); shared actions also checked at pinned `88d1e5c71857eff6a2c2fd537da72728a1a9774f` | `.github/CI_LIBRARY.md`; `.github/actions/{changes,aggregate,dup-watch,flags-default-enabled,naming-gate,setup-node-cached,playwright-cache}/action.yml` (or `check.mjs` listing); `.github/workflows/ci-library-selftest.yml`; workflow listing; `scripts/ci-metrics.mjs`; `scripts/` listing |
| `mshall/kiorly-backend-components` | `4de0287241638098c18d5e157e6b5563bb1abf7e` (`main`; also the `@kiorly/platform` pin in both service `libs.lock.json`) | `package.json`; `.github/workflows/ci.yml`; `src/test-kit/openapi-contract.ts`; tree listing for `src/test-kit`, `src/service-ports`, `tools/` |
| `mshall/kiorly-contracts` | `f9563e87ddda815efe2a51ed398ef2c288d0a89f` (`main`; `package.json` version `2.0.1`) | `README.md`; `package.json`; `consumer/kiorly-consumer-contract.json`; `openapi/` listing; `scripts/` listing; `.github/workflows/ci.yml` (job outline); tree |
| `mshall/kiorly-pay-contract` | `fd911a18f9361dbf882bf85e0685c36b572d7ba8` (`main`; `package.json` version `2.0.0`) | `README.md`; `package.json`; `compat/consumers.json`; `scripts/compat-check.mjs`; `.github/workflows/ci.yml` (job outline); tree |
| `mshall/kiorly-clinic` (this worktree) | `7f0b6399` (branch `deepseek/phaseb-design`) | `package.json`, `package-lock.json`, `vendor/` tarball listings, `.github/workflows/ci-test.yml`; worktree has **no installed `node_modules`** — tooling below is assessed from lockfiles/manifests/tarball contents, not from executed installs (`UNVERIFIED` by execution) |

---

## 1. Impact classifier specification (`DESIGN`)

### 1.1 Where it runs — extend the existing jobs, no new orchestrator

Decision 12 §3 requires extending the existing `changes` job and aggregate. Current state (`READ`):

- **Marketplace** — job `changes` (`changed paths (PR only)`) needs `[gate]`, runs `.github/ci/test-aggregate.sh`, then `.github/ci/changed-zones.mjs --github-output` over the PR file list, with an explicit `full()` fallback on non-PR events, API error, empty list or classifier error. Outputs: `scope, integration, mobile, web, playwright, site_audit, skip_suites`. `changed-zones.mjs` is already dependency-aware for marketplace API modules: it loads `classification.json` and the module graph from `apps/api/scripts/module-dependency-map.mjs`, computes the reverse transitive closure over module import edges, labels integration suites by imported module, and treats scanner suites, unlabeled suites, unknown/global paths and 3000+ files as "run everything". Only PR runs filter; main runs full.
- **Provider-services** — job `changes` uses the shared workspace action `mshall/kiorly-workspace/.github/actions/changes@88d1e5c…` with `docs-regex: '^(README|CONTRIBUTING|CHANGELOG)\.md$'`; the one output is `code` (`true` unless every file is prose by that regex). There is no zone or dependency selection today; every code change runs every job.

**Design:** keep job id/name `changes`, keep the aggregate check name `ci-required`, keep all existing job ids and names. Add a pure script invoked inside `changes`:

- marketplace: evolve `.github/ci/changed-zones.mjs` into (or add alongside it) `.github/ci/impact-classify.mjs` that reuses `module-dependency-map.mjs` + `classification.json` and the existing suite-label logic. `changed-zones.mjs` remains the compatibility layer until Phase D removes nothing prematurely.
- provider-services: add `.github/ci/impact-classify.mjs` with its own module graph/zone tags (a first graph can be derived from its Nest module/import graph; bootstrap module and config files are HIGH). Do **not** move the classifier into the shared workspace library before it is proven in shadow in both repos. If it is later shared, it is an additive change to `kiorly-workspace` with its own selftest and a new pinned SHA.

The classifier is a pure, deterministic function over `(repo, event, baseSha, headSha, changedFilesWithStatus, dependencyGraph, zoneTags, classifierVersion)`; filesystem and `gh` access stay in the thin `changes` wrapper.

### 1.2 Output contract

`changes` writes all existing outputs plus:

| Output / artifact field | Values | Notes |
|---|---|---|
| `impact_class` | `none` \| `low` \| `medium` \| `high` \| `unknown` | One class per PR; most restrictive file wins |
| `api_integration` (marketplace only) | `true` \| `false` | Selected full/targeted single-service integration job |
| `two_service` | `true` \| `false` | Full real-provider 10-shard suite |
| `two_service_smoke` | `true` \| `false` | Small real two-service smoke job |
| `contract_verify` | `true` \| `false` | Contract verification job (if not made ALWAYS) |
| existing `mobile/web/playwright/site_audit/skip_suites/scope` | unchanged meaning | UI/non-integration flags keep today's path rules; the class drives integration selection |
| `force_full` | `true` \| `false` | From the override switch (§1.6) |
| `impact.json` artifact | JSON, see below | Uploaded by `changes`; same-run evidence for Phase C and for `ci-required` cross-check |

`impact.json` (schemaVersion 1): `classifierVersion`, `repo`, `event`, `baseSha`, `headSha`, `filesDigest` (sha256 of sorted `status:path` lines), `fileCount`, `mode` (`shadow|enforce|off`), `class`, `forceFull`, `selected` (map job→boolean), `affectedModules`, `reasons[]`, `fallback` (`null` or reason code). The job-output strings are derived only from this object; the artifact is immutable evidence per run.

**Fail-safe values:** `changes` only emits literal `true`/`false`. Any error before classification writes the FULL selection (`class=unknown`, every selectable job `true`, `forceFull=false`, `fallback=code`). Job-level `if:` for new selectable jobs uses `needs.changes.outputs.<flag> != 'false'` so a missing/empty output runs the job (belt-and-braces); the aggregate still fails on an invalid/empty selection (§2). `needs.changes.result` must be `success` (it is an ALWAYS job); if `changes` fails, downstream jobs are skipped and the aggregate fails on `changes` regardless of other outputs.

### 1.3 The five classes and what each selects

The class is the integration-impact class. Always-on static/guard jobs (gitleaks/secrets, lint+typecheck, unit incl. naming/flag/MFA/boundary specs, OpenAPI export/diff/lint, workspaces checks) remain always-on in Phase D — they are never removed by the classifier (`READ`: marketplace `ALWAYS=gate secrets api static changes workspaces security-edge`; provider-services `ci-required` needs every current job).

| Class | Meaning | Examples (non-exhaustive) | Selected integration work (Phase D) | Never skipped |
|---|---|---|---|---|
| `none` — no integration impact | Every changed file is on the repo's proven prose-only allowlist and nothing reads it at build/test time | Provider-services: only `README.md`/`CONTRIBUTING.md`/`CHANGELOG.md`. Marketplace: only the existing docs-only set (`Docs/**.md`, `requests/**.md`, root `*.md`) with scanner suites still running | Reproduce **today's** docs-only path — do not widen it. Provider: no code jobs (all skipped via `code=false`, aggregate docs-only accepts). Marketplace: existing `scope=docs-only` behaviour (`api-integration` still runs its scanner suites; mobile/web/playwright/site-audit false). `two_service=false`, `two_service_smoke=false`, `contract_verify=false` | All always-on guard/static jobs; marketplace scanner suites |
| `low` — isolated, single-service, not integration-relevant | Changed module sits in one service, its reverse transitive closure reaches no integration-suite label and no boundary tag; or an isolated mobile-only change in marketplace | A leaf marketplace module imported only by its own unit specs; mobile-only files under `apps/mobile/` | Independent tests + applicable static contract checks **without booting peers**: unit/typecheck/build, `contract_verify` (static OpenAPI/consumer-contract checks only), any existing independent job flag (e.g. mobile). No `api-integration`, no `two-service`, no `two-service-smoke` | All always-on gates |
| `medium` — one-service integration-relevant, boundary intact | Closure reaches integration suites in the owning service, or a single-service route implementation/DB query used by integration tests, with no HIGH trigger (§1.4) | Marketplace module labeled by integration suites (`api-integration` target subset); provider-services `integration`-covered module change | Relevant contracts (`contract_verify`) + **targeted** integration suites (`api-integration` with `skip_suites` limited to suites disjoint from the affected closure; provider `integration` targeted by the same mapping) + `two_service_smoke`; not the full two-service suite | All always-on gates |
| `high` — cross-service / boundary / runtime risk | Any HIGH trigger in §1.4 (cross-service contract, ports/route ownership, routing/runtime wiring, provider reference, shared dependency, auth/authz, cross-service payments, DB ownership/migration, integration harness, generated code, shared package) | `provider.ref`, `libs.lock.json`, `apps/api/openapi/**`, `test-two-service/**`, `prisma/migrations/**`, `service-ports`, `pay` modules | FULL: all shards of the full two-service suite + all single-service integration + smoke + contract verification | All always-on gates |
| `unknown` — could not classify with confidence | Any ambiguity, incompleteness or failure in §1.5 | File-list API error/truncation, empty file list, ≥3000 files, graph parse error, new/unmapped module, classifier exception, unreadable base | FULL, identical to `high`. Never a skip; the aggregate also rejects any skipped selectable job when class is `unknown` | All always-on gates |

Precedence: `high` > `medium` > `low` > `none`; `unknown` overrides any non-FULL result. Combining files takes the maximum class (adding a file can never lower the class). `high` and `unknown` both map to FULL.

**Automatic FULL events** (`FAST`-escape hatch): `push` to `main` during separation stabilization, `schedule`, `release`, `workflow_dispatch` (unless an explicit input requests targeted), `merge_group` (until deliberately validated), and any non-`pull_request` event. Only `pull_request` is classified for selection. This matches the current marketplace `full()` rule.

### 1.4 Dependency-aware rules (not path matching alone)

Inputs and graph:

1. **Changed file list** — GitHub PR files API with full pagination; include `status`, `filename`, `previous_filename` for renames. If pagination is truncated, count ≥3000, list empty, base fetch fails or API errors → `unknown`→FULL.
2. **Import/module graph** — marketplace: existing `apps/api/scripts/module-dependency-map.mjs` scanner + `classification.json` zones; provider-services: a committed module graph (`apps/api/scripts/module-dependency-map.mjs` equivalent) covering `apps/api/src/**`. Edges are static imports; any module that cannot be parsed, or a changed file absent from the graph, is resolved conservatively (new file maps to its directory's module and all importers; if no confident module → `unknown`).
3. **Reverse transitive closure** — affected set = changed modules ∪ every module that imports them, transitively (the existing marketplace algorithm). Deleted files: apply closure to importers of the deleted module; if the deleted module had importers not in the map → `unknown`.
4. **Suite labels** — marketplace: existing suite-label model (imports from `../src` plus longest module-name prefix of the spec file); scanner suites (readFileSync/readdirSync/existsSync/globSync or route/openapi/inventory/naming/flag/boundary/roles in the name) and suites with an empty label **always** run. Provider-services: label each `apps/api/test/*.int.spec.ts` by imports from `../src`; unlabeled/FS-scanning suites always run. Changing a suite file selects at least that suite; changing a shared test helper selects every suite that imports it (helper modules are in the graph) and is at least `medium`; changing the harness itself is `high`.
5. **Boundary/zone tags** — marketplace `classification.json` zones + `apps/api/boundaries/service-route-map.json` + `ownership-registry`/data-split; provider-services `docs/DATA_OWNERSHIP.json`, `docs/BRIDGE_REGISTER.json`, `docs/*_CONTRACT.md`, committed OpenAPI paths. A change to a file owned by the other service's contract surface → `high`.

**HIGH triggers — any match forces FULL regardless of closure:**

- CI/orchestration: `.github/**` (workflows, `.github/ci/**`, `.github/actions/**`), classifier scripts and their fixtures, `ci-template/**`, pinned shared-action SHAs.
- Dependency identity: `package-lock.json`, `libs.lock.json`, `vendor/**` (including `@kiorly/contracts`, `@kiorly/pay-contract`, `@kiorly/platform`, engines, patient-identity tarballs/refs), `scripts/bootstrap.mjs`, `apps/*/package.json` dependency fields, Node/npm version files.
- Contracts and generated code: `apps/api/openapi/**`, `Docs/API.md`, `test-two-service/openapi-contract.int.spec.ts`, `provider.ref`, `kiorly-contracts` consumer/event schema pins, generated clients (`src/generated/**`, openapi types), OpenAPI export/generator scripts.
- Ports, route ownership, routing, runtime wiring: `apps/api/src/main*.ts`, `app.module.ts`, module/controller registration of provider-served routes, `service-ports/**`, `boundaries/service-route-map.json`, `gen-service-route-map.mjs`, proxy/CORS/trusted-proxy/env-validation config, `shared harness` wiring.
- Auth/authz: auth, guards, strategies, RBAC/roles, OIDC/JWKS, HMAC signing/verification, service-port caller allow-list, `two-service-idp.mjs`.
- Cross-service payments: `pay`, `payments`, `psp`, `wallet`, `ledger`, `payout`, deposit/escrow/refund/reconciliation code in either service, or any `@kiorly/pay-contract` change.
- DB ownership/migrations: any `prisma/schema.prisma`, `prisma/migrations/**`, `prisma/split/**`, `scripts/data-split*`, ownership registry, data-ownership checks.
- Integration harness: `apps/api/test/**` shared helpers (`harness.ts`, `two-service.ts`, `env-setup.ts`, global setup/teardown, fixtures), `apps/api/test-two-service/**` (all specs, helpers, shard list, `shard-times.json`, `provider.ref`), `scripts/two-service-*`, provider `scripts/two-service-reset.mjs`.
- Shared packages: any file under `packages/**`, or any module reached transitively from both a service and its integration/two-service harness, or from both services.
- New top-level area/package, a module with no confident zone label, a generated file edited by hand, or a generator changed without regenerated output → `high` if confident, otherwise `unknown`.

**MEDIUM** = not HIGH, but the affected closure intersects at least one integration-suite label in the owning service (or the changed path is a service route/controller/service implementation used by integration tests, or an integration suite itself / its non-shared fixtures). **LOW** = not HIGH/MEDIUM: closure reaches only unit-labelled code in one service, or an existing isolated mobile-only flag set. **NONE** = only the repo's existing prose allowlist (Section 1.3).

**Dependency-graph freshness:** the graph is generated/checked in CI (generator + `--check`). If the changed tree contains a module not in the committed graph, or the graph generator's output differs from the committed graph for the head tree, the result is `unknown`→FULL, not a silent path guess. Graph version is part of `filesDigest` evidence.

### 1.5 UNKNOWN → FULL rule (normative)

The classifier MUST return `unknown` and FULL selection when **any** of the following holds: non-PR event not listed as automatic FULL; empty changed-file list; ≥3000 files / paginated result incomplete; API/auth/network error in `changes`; base SHA missing or unfetchable; classifier exception/timeout/non-zero exit; unparseable dependency graph or suite label; changed file not representable in the graph/zones; rename/delete where the previous path cannot be resolved; generated file or contract changed without a deterministic mapping; two or more conflicting classifications; classifier version mismatch between `impact.json` and the aggregate's expected version; a `skip_suites` list that does not equal a subset of the labelled suites; or any condition the implementation cannot prove is non-impacting.

In `unknown`: every selectable job is `true`; `contract_verify`, `two_service`, `two_service_smoke` all run; the aggregate treats any `skipped` selectable job as failure; `force_full` is set true in the evidence so Phase C can count unknown-forced full runs separately. The `fallback` field carries a machine code (e.g. `FILES_API_ERROR`, `GRAPH_PARSE_ERROR`, `MODULE_UNMAPPED`, `TOO_MANY_FILES`, `BASE_MISSING`).

### 1.6 Modes and override (`DESIGN`)

- `mode=shadow` (Phase B/C): classifier always computes and records `class`, `selected`, reasons and `impact.json`; the workflow's selectable job `if:` conditions are forced to their existing full-suite values (all integration jobs run), so the measured full execution is the ground truth for Phase C. In shadow the job-level conditions must not read the new selection flags; only the evidence step does.
- `mode=enforce` (Phase D only): the selection flags drive job `if:`; aggregate validates.
- `mode=off` / `force_full=true` (rollback, any time): classifier emits `class=high`/FULL selection and `forceFull=true`; all selectable jobs run; aggregate passes only if all succeed. Controlled by a repository variable `CI_IMPACT_MODE` (`shadow` default in Phase B; `off` rollback; `enforce` only after Phase D approval) plus `workflow_dispatch` input `force_full=true`; optionally a PR label `ci:force-full` limited to maintainers (if labels are used, record label-event `synchronize`/`labeled` triggers). The switch is read in `changes` only; no workflow file edit is needed to roll back.
- During Phase B shadow the existing full-suite conditions stay byte-identical apart from additive outputs/artifact upload, the new jobs being added (and initially non-required or required-only-after-green per owner), and the classifier step.

### 1.7 Unit-test plan for the classifier (pure Node tests, no new dependency)

Use the repo's existing Jest/ts-jest for the TS-callable parts and `node --test` for a standalone `.mjs` (marketplace's `.github/ci` scripts are ESM; `node --test` is already used by `kiorly-backend-components` `test:tools` and clinic `launch:test`). Fixtures: synthetic file lists + synthetic graph/zone maps; no network. Every case asserts `class`, `selected` map, `fallback` and an evidence digest.

| ID | Case | Expected |
|---|---|---|
| C1 | Only allowlisted prose (README/CONTRIBUTING/CHANGELOG for psvc; docs-only set for marketplace) | `none`; existing docs-only selection preserved; marketplace scanner suites still run |
| C2 | Docs path that is read by a test/generator (e.g. marketplace `Docs/` referenced by a suite, or a non-allowlisted doc) | not `none`; scanner/test-labelled suites run; no new skip |
| C3 | Single leaf module, no importers, unit-only label | `low`; no peers booted |
| C4 | Leaf module imported transitively by module A (medium label) | closure includes A → `medium`; only affected suites in `skip_suites`; smoke selected |
| C5 | Module imported by both integration suite and two-service harness | `high`; FULL |
| C6 | Shared package / `libs.lock.json` / vendored tarball / lockfile change | `high`; FULL |
| C7 | `provider.ref`, `apps/api/openapi/**`, `test-two-service/**`, `service-ports`, pay module, auth/guard, `prisma/migrations/**` | each `high`; FULL |
| C8 | New file not in committed module graph | `unknown`→FULL (`MODULE_UNMAPPED`) |
| C9 | Graph parse error / malformed edge / missing zone label | `unknown`→FULL |
| C10 | Empty file list; API error; base SHA missing/zero; non-PR event | FULL (`FILES_API_ERROR`/`BASE_MISSING`/`EVENT_FULL`); never skip |
| C11 | 3000+ files / truncated pagination | `unknown`→FULL |
| C12 | Rename: old path HIGH / new path low; delete of imported module | both sides classified; max class; delete closure over importers; uncertain → FULL |
| C13 | Generated file edited without generator, or generator edited without regenerated output | `high`/`unknown`→FULL |
| C14 | Change set = one `low` + one `high` (or `medium` + `high`) | `high` (max wins; monotonicity) |
| C15 | Change set = `none` + `low`; `low` + `medium` | `low`; `medium` |
| C16 | Changed integration suite / shared fixture | at least that suite / every consumer suite; fixture → `medium`+; harness → `high` |
| C17 | `skip_suites` contains a scanner/unlabeled suite or a suite not disjoint from affected set | classifier rejects plan → `unknown`→FULL (or throws → wrapper FULL) |
| C18 | `mode=shadow` / `mode=off` / `force_full` / `CI_IMPACT_MODE` unset or invalid | shadow: selection recorded, conditions full; off/invalid: FULL; force_full: FULL; `impact.json` records mode/force |
| C19 | Same input twice / differing file order | identical class, selected map and `filesDigest` (deterministic) |
| C20 | Default-branch push during stabilization | automatic FULL class (or `forceFull`) even if files are docs |
| C21 | Marketplace existing `changed-zones` fixtures (mobile-only, partial, global path, docs-only) | regressions preserved: mobile-only flags unchanged; global path → full; docs-only → scanner suites run |

Aggregate/verdict cases are listed in §2.6. Run these tests in the `changes` job (marketplace already runs `test-aggregate.sh` there; add classifier tests to the same job) so a broken classifier fails `changes` → `ci-required` red, never green.

---

## 2. `ci-required` integration (`DESIGN`, grounded in `READ`)

### 2.1 What the two aggregates do today

| Repo | Required job | `needs` | Verdict logic | Gap for Option E |
|---|---|---|---|---|
| Marketplace | `ci-required` (`if: always()`, runner ubuntu-latest, timeout 3m) | `gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit` | `.github/ci/aggregate.sh`: `ALWAYS` jobs must be `success`; for each `SELECTABLE job=<flag>` pair from `needs.changes.outputs.*`: `flag=true` → `success` required; anything else → job must be `skipped`. A selected skipped, failed or cancelled job fails; a missing job resolves to `missing` and fails; an unselected job that ran fails unless `skipped` | No `two-service` / no smoke / no contract-verify job in `needs`; aggregate has no knowledge of the class or `impact.json`; empty output is indistinguishable from `false` at the job-`if` level |
| Provider-services | `ci-required` (`if: always()`, timeout 5m) | `changes, tree-gate, no-copies, typecheck, unit, integration, widget-e2e, build-and-boot-smoke, gitleaks` | Shared `mshall/kiorly-workspace/.github/actions/aggregate@88d1e5c…` with `needs` and `docs-only: needs.changes.outputs.code != 'true'`. All jobs must be `success`; `skipped` is accepted only when `docs-only` is true; every other result fails | Shared action has no per-job `selectable` input; `changes` has only `code`; no contract/smoke job; `two-service` full suite is not run in this repo (it lives in marketplace CI) |

Observed at marketplace `main` `ae689c65`: `two-service` exists (prepare + 10 shards + aggregate) but is **not** in `ci-required.needs`; the workflow comment says it stays out "until green twice on main". `two-service` aggregate currently passes only when `needs.two-service-shard.result == success`. The coordinator's 23 Dec mailbox calls the full multi-shard suite untouched and required; this note records the workflow fact and makes promoting `two-service` into `ci-required.needs` an explicit Phase B step once the documented green-twice condition is met and the coordinator assigns it — not an assumption.

### 2.2 Aggregate contract to implement (additive)

**Marketplace** — extend `.github/ci/aggregate.sh` (and `test-aggregate.sh`). Inputs: `NEEDS` (toJSON(needs)), `ALWAYS`, `SELECTABLE` pairs, new `IMPACT_CLASS`, `FORCE_FULL`, `CLASSIFIER_VERSION`, optional path to downloaded `impact.json`. **Provider-services** — extend the shared workspace `aggregate` action additively with optional inputs `selectable` (same `job=true|false` pair list), `impact-class`, `force-full`; when absent the action's current docs-only behaviour is unchanged. Bump the pin to the new workspace commit only after the library selftest covers the new cases; provider-services then passes those inputs.

Normative verdict rules (both repos):

1. **ALWAYS jobs** — every job in `ALWAYS` must be `success`. `failure`, `cancelled`, `skipped`, `timed_out`, `neutral`, `action_required`, `stale`, `missing` (not present in `needs`) all fail. `changes` is ALWAYS.
2. **Selected mandatory job (`flag=true`)** — must be `success`. It must **not** be accepted as a legitimate skip: `skipped` fails ("selected and is skipped — upstream broke or selection not applied"). `failure`, `cancelled`, `missing`, any other result fail.
3. **Legitimately unselected job (`flag=false`)** — only `skipped` passes, and only if the flag is literally `false` from the same run's classifier. If it ran (`success`/`failure`) the aggregate fails: the job's `if:` and the selection disagree. `missing` fails.
4. **Invalid/absent selection is never a skip authorization** — `flag` empty, `null`, `missing`, a non-literal value or `changes` not successful → fail. (Closes the fail-open hole where an empty output would make `if: output == 'true'` skip and an old aggregate accept it as unselected.)
5. **Missing job detection** — every job named in `ALWAYS` or `SELECTABLE` must exist as a key in `needs`; `jq` yields `"missing"` and the aggregate fails. (Existing `test-aggregate.sh` case "job missing from needs" already proves this for marketplace.)
6. **Class consistency** — if `IMPACT_CLASS=unknown` or `FORCE_FULL=true`, every selectable flag must be `true` and every selectable job `success`; any `false`/`skipped` fails. `impact.json` (downloaded artifact of this run) must match `class`/`forceFull`/`classifierVersion`; mismatch fails. If `mode=shadow`, selection flags are evidence only and all selectable jobs are effectively required (aggregate expects `success` for every selectable job; the workflow conditions force full).
7. **Artifact digest cross-check** — `ci-required` downloads `impact-<run_id>` artifact; the aggregate recomputes `filesDigest`/class only to compare the recorded fields (it does not re-fetch the PR). Artifact missing or unreadable → fail in enforce mode; in shadow mode it is evidence only but the aggregate still requires all jobs success.
8. **Step summary** — print each job, its result, whether it was always-on or selected, class, mode, forceFull and fallback code. On failure, `::error::` names the exact job and reason.

### 2.3 Verdict matrix (tested by aggregate tests)

| Job kind | `success` | `skipped` | `failure` | `cancelled` | missing |
|---|---|---|---|---|---|
| ALWAYS | pass | **FAIL** | **FAIL** | **FAIL** | **FAIL** |
| SELECTABLE `flag=true` (selected mandatory) | pass | **FAIL** | **FAIL** | **FAIL** | **FAIL** |
| SELECTABLE `flag=false` (explicitly unselected) | **FAIL** | pass | **FAIL** | **FAIL** | **FAIL** |
| SELECTABLE flag empty/invalid | **FAIL** | **FAIL** | **FAIL** | **FAIL** | **FAIL** |

`timed_out`, `neutral`, `action_required`, `stale` are treated as failure in every column. This is intentionally at least as strict as today's marketplace `aggregate.sh` and the shared action's docs-only rule.

### 2.4 Wiring the new mandatory jobs

Marketplace `ci-required.needs` after Phase B implementation (all additive; existing names unchanged):

- ALWAYS: `gate, secrets, api, static, changes, workspaces, security-edge` (unchanged set), plus `contract-verify` once green twice on main (Decision §4 requires consumer-side verification; Phase B records it as a new job first, then promotes to ALWAYS so class `none` needs no skip authorization for it — or keep it SELECTABLE with `contract_verify=false` only for `none`; recommendation: **ALWAYS** once stable, because it is small and the static contract checks apply to every code change).
- SELECTABLE: `api-integration=<class/zone selection>`, `two-service=<full suite selected>`, `two-service-smoke=<smoke selected>`, plus existing `mobile`, `web-apps`, `playwright-hermetic`, `site-audit` (existing zone flags). Add `two-service-prepare` to `needs` as SELECTABLE with the same truth value as `two-service or two-service-smoke`; a prepare failure then becomes a directly visible failed required job and its dependents are skipped/selected → fail.
- `two-service` (aggregate job) must gain `changes` in its `needs` so it can read the selection; with `if: always() && needs.changes.outputs.two_service == 'true'` (during shadow, force `true`). When unselected it is `skipped`; the shard matrix and prepare are skipped too. When selected, the aggregate must require every shard `success`; harden it to assert all expected shard legs are present (e.g. each shard uploads a small `shard-plan-<n>.json` manifest; `two-service` downloads the artifacts and checks N of N + suite union; today it only checks the matrix result). This matters once it is a mandatory selectable job in `ci-required`.
- `two-service-smoke` needs `[gate, changes, two-service-prepare]`; `if: needs.changes.outputs.two_service_smoke != 'false'` (fail-safe) and `needs.two-service-prepare.result == success`; selected for `medium|high|unknown`, unselected for `none|low` (Decision §6: low-risk isolated does not boot unnecessary peers).
- `two-service-shard` `if:` (Phase D only): `needs.changes.outputs.two_service == 'true'`; `two-service-prepare` `if:`: `needs.changes.outputs.two_service == 'true' || needs.changes.outputs.two_service_smoke == 'true'`. During shadow/off these evaluate to true.
- Marketplace full suite selection by class: `none` → existing docs-only behaviour (unchanged); `low` → `api-integration=false`, `two-service=false`, `two-service-smoke=false`; `medium` → `api-integration=true` targeted (`skip_suites`), `two-service=false`, `two-service-smoke=true`; `high|unknown` → all true (FULL).

Provider-services after Phase B/C (conservative first cut):

- Add `contract-verify` (provider-side consumer-contract verification + compatibility diff vs base, reusing the committed OpenAPI and installed tooling §3) as ALWAYS once green twice. Add it to `needs`.
- Keep `changes, tree-gate, no-copies, typecheck, unit, widget-e2e, build-and-boot-smoke, gitleaks` ALWAYS (no weakening; `no-copies` is already a required gate even while baseline shows it red — that is a reliability issue outside this design).
- Make `integration` SELECTABLE only in Phase D: `high|unknown` → full `npm run test:integration -w apps/api`; `medium` → targeted integration suites via the same closure mapping (Jest `--runTestsByPath` or `--testPathPatterns` from the classifier; prove the union/partition like `two-service-shards.mjs`); `low|none` → `skipped` (flag false). During shadow it stays always full.
- Provider-services has no own two-service smoke job: the real-pair smoke runs once in marketplace CI where the marketplace harness boots the real provider from `provider.ref`. Provider changes are covered by its own `contract-verify` (supported consumer contracts) and integration suite; do not duplicate the pair boot in provider CI (Decision §5 "no duplicate setup"). If Phase C shows provider-side pair testing is needed, add it later as a separate design.

### 2.5 Merge queues, concurrency, and the enforcement gap (`READ` + `DESIGN`)

- **Merge queues:** if enabled, add `merge_group:` to both workflows; the classifier treats `merge_group` as automatic FULL (selection all true), `changes` runs, `ci-required` is required in the merge-queue ruleset. No path-dependent skip in merge groups until separately validated. `ci-required` remains `if: always()` and is not itself behind a skipped job.
- **Concurrency:** PR runs may be cancelled by a newer push (`cancel-in-progress` on PR); a cancelled run never yields a green `ci-required`. Main runs are not cancelled in marketplace (`READ`). Aggregate must treat `cancelled` as failure even if its `always()` execution runs on cancellation.
- **`[skip ci]`:** the workspace CI library warns that `[skip ci]` makes GitHub skip the whole run and report no check at all (not even green). Required PRs must not use it; docs-only main merges that use it are a known reporting gap outside the classifier. Do not rely on `ci-required` to report when the workflow was never created.
- **Enforcement config gap (important):** marketplace `Docs/CI_MERGE_GATE.md` (`READ`) says `main` is not protected (protection removed 8 Dec 2026, founder request) and says not to re-enable branch protection unless the founder explicitly asks. The aggregate logic alone cannot block merges. Decision §7 says enforce through `ci-required` and "do not rely on agent discipline or manual merge rules alone"; therefore **Phase D preconditions include a coordinator/founder decision on enabling the required check `ci-required` in branch protection or a merge queue**. This design neither changes protection nor claims the gate currently blocks.
- **Cancellation/skipped semantics for `ci-required` itself:** it is `if: always()`, so it reports even when upstream jobs fail/cancel; if `changes` fails, `ci-required` still runs (`always()`), resolves `changes: failure` and exits non-zero.

### 2.6 Aggregate test plan (extend `test-aggregate.sh` and workspace `ci-library-selftest.yml`)

Keep all 8 existing marketplace cases. Add: selected mandatory `skipped` → fail; selected `cancelled` → fail; selected `failure` → fail; `missing` → fail; unselected `success` → fail (mismatch); unselected `skipped` → pass; flag empty → fail; flag `true` with `class=unknown` and another selectable `false`/`skipped` → fail; `FORCE_FULL=true` with any `false` → fail; `impact.json` class/version/digest mismatch → fail; artifact missing in enforce → fail; `mode=shadow` all success → pass; `timed_out`/`neutral` → fail; docs-only legacy path (`docs-only=true`, all skipped) still passes in shared action. Add cases to workspace library selftest for the new optional inputs **and** keep a regression case that the legacy `docs-only` input alone behaves exactly as before (backward compatibility for clinic/backend-components/contracts/pay-contract pins).

---

## 3. Contract tooling evaluation — existing tools first (`READ`, `DESIGN`)

### 3.1 What already exists

**Committed contract artifacts and checks**

| Repo | Existing artifact / check | Evidence |
|---|---|---|
| Marketplace | `apps/api/openapi/kiorly-api.v1.openapi.json`; `npm run openapi:export -w apps/api` then `git diff --exit-code apps/api/openapi Docs/API.md`; `npx --yes @redocly/cli@2.2.0 lint ... --config .redocly.yaml` in `api` job; `apps/api/test/openapi-contract.int.spec.ts` validates live responses against committed schemas, requires a 2xx body on every op, checks mandatory query-param list; `test-two-service/openapi-contract.int.spec.ts` adds the provider doc (loaded live from `/api/docs-json`) and validates gateway responses incl. provider-served ops | `READ` marketplace `ci.yml`, both `openapi-contract.int.spec.ts` |
| Provider-services | `apps/api/openapi/kiorly-provider.v1.openapi.json` (1,056,051 bytes, >500 paths, single writer `npm run openapi:export -w apps/api`); `apps/api/test/openapi-contract.int.spec.ts`: committed doc operation set (method+path+documented response codes) equals live routes; every operation documents a 2xx body except `GET /api/v1/health/service` and `POST /api/v1/internal/ports/{port}/{op}`; live responses checked against schemas | `READ` psvc `openapi-contract.int.spec.ts`, `openapi/` listing |
| Shared test-kit | `@kiorly/platform/test-kit` → `src/test-kit/openapi-contract.ts` in `kiorly-backend-components`: `checkAgainstSchema`, `responseSchemaOf`, `operationsWithout2xxSchema`; subset of OpenAPI 3 (`$ref, allOf, enum, type, nullable, required, properties, items, additionalProperties`) with its own `openapi-contract.unit.spec.ts`; both services import it | `READ` backend-components tree/pin; psvc test imports it |
| `kiorly-contracts` | Versioned consumer contract pattern: `consumer/kiorly-consumer-contract.json` (basePath `/marketplace/v1`, 26 `requiredOperations` with method/path/operationId, auth headers `X-Kiorly-Client-Key/Secret/Timestamp/Nonce/Signature`, `slotQueryRequired`, `bookingChannelEnum`) with consumer-drift tests; 46 event JSON Schemas + `validateEvent` + HMAC helpers (`README`); 17 OpenAPI docs in `openapi/`; CI `changes → verify → ci-required` | `READ` kiorly-contracts README, consumer contract, tree |
| `kiorly-pay-contract` | `compat-check.mjs` (`kiorly-pay-compat` bin): exact-pin/installed-version semver drift check for consumers, `--strict`; `compat/consumers.json`; `api-surface.mjs`, generated `schemas/`; `./testkit` provider contract test kit, webhook simulator, deterministic fixtures, reference provider; used by radiology/dental `pay-compat.yml` (baseline: ~0.4m job) | `READ` pay-contract README/package/scripts; `MEASURED` baseline §Appendix A |
| Pins in this snapshot | `provider.ref = addcd9cbf6ebf03da33d23e04b2dba11c6f2c9e7`; provider `main = 0c70268f…`; marketplace vendors `kiorly-contracts-2.0.0.tgz`, `kiorly-pay-contract-2.0.0.tgz`; provider `libs.lock.json` builds contracts from `c2a96638…` (2.0.0), pay-contract from `bdb1e23b…` (2.0.0); clinic vendors contracts **2.0.1**, pay-contract 2.0.0; `kiorly-contracts` `main` package version 2.0.1; both service `libs.lock.json` pin platform `4de02872…` | `READ` `provider.ref`, `libs.lock.json`s, vendor listing/clinic lock |

**Packages present in the locked dependency trees** (`READ` from committed `package-lock.json`; `node_modules` not installed in this worktree, so not execution-verified):

| Package | Marketplace lock | Provider-services lock | Clinic lock |
|---|---|---|---|
| `ajv` / `ajv-formats` | 8.20.0 / 3.0.1 | 8.20.0 / 3.0.1 | 8.20.0 / 3.0.1 |
| `@redocly/openapi-core` / `@redocly/ajv` | 1.34.24 / 8.11.2 | — | 1.34.24 / 8.11.2 |
| `@redocly/cli` | not in lockfile — fetched ephemerally by `npx --yes @redocly/cli@2.2.0` in the `api` job | — | — |
| `zod` / `zod-validation-error` | 4.6.7 / present | — | 4.6.7 / present |
| `openapi-typescript` / `openapi-fetch` | 7.13.0 / 0.17.0 | — | 7.13.0 / not inspected |
| `msw` | 3.0.7 | — | not found at root lock path |
| `supertest` | 7.3.2 | 7.3.2 | not inspected |
| `@nestjs/swagger` | 12.1.2 | 12.1.3 | 12.1.2 |
| `jest` / `ts-jest` / `typescript` | 30.5.2 / 29.4.15 / 6.0.3 | 30.5.2 / 29.4.15 / 6.0.3 | not inspected / not inspected / 6.0.3 |
| Pact (`@pact-foundation/*`, `pact-*`) | **none** (only regex match is `json-stringify-pretty-compact`) | **none** | **none** |

Vendored tarballs also carry compiled contract packages (`kiorly-contracts-2.0.1.tgz`: events JSON Schemas, examples, dist; `kiorly-pay-contract-2.0.0.tgz`: `testkit`, `reference`, `client`, `sdk`, `psp-vendors`, `dist`).

### 3.2 Fit against the Decision §4 coverage list

| Required coverage | Existing tooling that covers it | Gap | Verdict / action (no new third-party dep) |
|---|---|---|---|
| HTTP routes, methods, payloads, status codes, errors | Both committed OpenAPI docs + committed-vs-live operation tests + Redocly lint + `@kiorly/platform/test-kit` schema checks | Hand-rolled validator lacks `oneOf/anyOf/format/pattern/min/max`; provider-side error responses not systematically schema-checked; lint is ephemeral `npx` | Reuse docs + test-kit. Promote already-resolved `ajv@8.20.0` + `ajv-formats@3.0.1` to a **direct** devDependency in both services (manifest change only; no new package in lock) to validate full JSON Schema; pin Redocly CLI or use already-resolved `@redocly/openapi-core` for deterministic lint. Add error-response cases to contract tests |
| Consumer-driven contract verification (versioned) | `kiorly-contracts` consumer-contract JSON pattern + event schemas; `@kiorly/pay-contract` compat/testkit; `provider.ref` pin | Existing consumer contract is Clinic→`/marketplace/v1`; there is **no** marketplace→provider consumer-expectations artifact; no provider-CI check against a consumer artifact | Create a versioned, immutable `marketplace-to-provider` consumer contract artifact following the existing JSON pattern (basePath `/api/v1`, required operations with method/path/operationId, request/response required fields, status/error codes, auth headers, port ops, tenancy/market context, idempotency, event names). Store in `kiorly-contracts/consumer/` (single source, versioned with `@kiorly/contracts`), pinned by version + SHA in both services. No Pact |
| Schema compatibility / versioning | `kiorly-pay-compat` semver pattern; contracts README semver policy (additive = minor; remove/rename/tighten = major with 90-day parallel run); `api-surface.mjs` | No OpenAPI compatibility diff gate in marketplace/provider CI; contract package pins diverge (2.0.0 vs 2.0.1) | Add a small compatibility-check script in each service CI: diff base vs head committed OpenAPI + consumer contract; breaking = removed path/method/2xx or documented error, removed/renamed property, type change, new required request field, enum narrowing, changed auth; fail unless major bump + supported-consumer range + parallel-run record. Prefer existing `@redocly/openapi-core` (marketplace lock) or a Node diff; no new package. Align `@kiorly/contracts` pins (2.0.0 → 2.0.1 or later) as a separate dependency-bump PR with regenerated output |
| Authentication / authorization | OpenAPI security + `X-Kiorly-*` headers in consumer contract; OIDC/JWKS identity stub; signed ports; auth tests; `trust.int.spec.ts`; provider `scripts/smoke.mjs`; `docs/PROVIDER_*_CONTRACT.md` | Consumer contract does not yet declare per-operation auth requirements/401/403 semantics; no provider-side check that consumer-expected auth headers are documented | Add auth/error-code expectations to the consumer contract artifact; verify documented security schemes and error responses in both CIs; keep existing stub/JWKS tests as the executable half |
| Signed ports | `@kiorly/platform/service-ports` (`signPortRequest`, `PortClients`, breaker), provider `service-ports.commands.contract.int.spec.ts` (in-process + signed HTTP adapter, real owning services, idempotency keys), `docs/PROVIDER_PORTS_WIRE_CONTRACT.md`; marketplace `marketplace-search.int.spec.ts` asserts real signed provider connection and stale/empty fallback | The signed-port endpoint is explicitly excluded from provider 2xx-body schema check; provider `TWO_SERVICE_RUNBOOK.md` says the two-service wiring is UNVERIFIED in provider CI; port op names/error codes not in a machine-readable consumer contract | Add port contract section to the consumer contract (port names, ops, idempotency requirement, 401 wrong-secret, 409 replay semantics, caller allow-list). Keep existing sign/verify unit + provider integration tests; smoke asserts the real pair over signed ports |
| Tenancy / regional context | Harness tenant/seed fixtures; per-suite tenant-isolation assertions; market context in existing specs | Not catalogued as contract-verifiable expectations; regional context not in contract artifact | Enumerate required tenant-scope headers/fields and expected isolation outcomes in the consumer contract; add 1–2 explicit isolation assertions to smoke (cross-tenant read never returns another tenant's row) |
| Events | `@kiorly/contracts` 46 event JSON Schemas (JSON Schema 2020-12) + examples + `validateEvent`; `kiorly-webhooks` OpenAPI; provider `flag-snapshot-consumer`, `verification-update.consumer`; marketplace event/outbox code | No boundary event list tying marketplace↔provider producers/consumers to the consumer contract artifact; version pins differ | Reuse schemas + `validateEvent`; add event names/versions to the consumer contract artifact and verify producer/consumer tests import the same pinned contract version. No new dependency |
| Idempotency | Signed-port state changes require `Idempotency-Key` (runbook + provider test); replay assertions in payment suites (e.g. `growth-sponsored-pay` "a second checkout ... same lines ... replayed capture changes nothing"); webhook eventId dedupe (`kiorly-contracts` README) | Not expressed as contract-level requirements | Add idempotency-key/replay expectations per mutating operation family to the consumer contract artifact; smoke and contract tests assert same-response/no-double-effect semantics |
| Test doubles aligned with contracts | Marketplace `test/` FakeProvider + `test/harness`; real provider via `test-two-service`; `test-two-service/openapi-contract.int.spec.ts` validates gateway responses against both docs | FakeProvider not mechanically checked against the provider contract artifact; contract changes don't force fixture refresh | In marketplace `contract-verify`, validate FakeProvider responses/fixtures against the pinned provider contract artifact (same `checkAgainstSchema`/Ajv path); fail when the pinned contract version changes until the double is refreshed |

### 3.3 Recommendation

1. **No new third-party dependency or contract broker in Phase B.** Do not adopt Pact/PactFlow, Spring Cloud Contract, Dredd, Schemathesis or a hosted broker: they add a runtime/broker or network service, new lock entries and often a cross-repo synchronous dependency — contrary to Decision §4/§11 and the GitHub Free / zero incremental spend constraint; nothing in the §4 list requires them beyond what OpenAPI + JSON Schema + existing Jest/supertest gives.
2. **Reuse, in order:** both committed OpenAPI docs → `@kiorly/platform/test-kit` (already shared via the platform pin) → `ajv`/`ajv-formats` already resolved in both locks (declare direct if full-schema validation is needed; zero new download) → `@redocly/openapi-core` already in marketplace lock for lint/compat work → `kiorly-contracts` consumer-contract JSON pattern + event schemas → `@kiorly/pay-contract` compat-testkit pattern for port/payment contracts → Jest/supertest/@nestjs/swagger.
3. **Only if a Phase C-measured gap proves one of these insufficient**, justify a specific addition in a separate row (name, why existing tools fail, size, maintenance, zero-spend check, security review). Nothing here authorizes a new lockfile package.
4. **Verification in both CIs, no live peer:** consumer CI (marketplace) checks its expectations and live responses against the pinned provider contract artifact at `provider.ref`; provider CI checks its committed OpenAPI + running routes against the pinned, versioned marketplace→provider consumer contract artifact and a base-vs-head compatibility diff. Both read immutable git artifacts; neither checks out or calls the other live repo/environment in normal PRs.
5. **Test doubles:** keep FakeProvider aligned by validating its responses against the same pinned provider schema in `contract-verify`; any contract version bump requires a double-refresh commit in the same PR.
6. **Target ≤2 min for contract verification** (Decision §10): measure a dedicated `contract-verify` job; avoid booting providers for the static contract checks (low class); provider's live-response checks already run inside its integration suite (`openapi-contract.int.spec.ts`) — a dedicated job should run static doc/consumer-contract checks plus a small live check only if needed to stay ≤2 min; record timings.

---

## 4. Smoke suite scope (`DESIGN`; timings `MEASURED`/`READ`)

### 4.1 Existing real-pair preparation and the constraint

At marketplace `main` `ae689c65`, the real-provider path already exists (`READ` ci.yml):

- `two-service-prepare` (needs `gate`): reads `provider.ref`, restores `two-service-provider-built-${os}-${sha}` cache; on miss checks out `kiorly-provider-services` at the ref, runs `./.github/actions/setup` + `npm run setup` + `npm run build`, saves the whole built provider dir (no `.git`). Baseline `MEASURED` (6-shard run 51117148588): cold prepare **3m13s** (provider build 2m48s); cache hit **9s** (run 51068325038).
- `two-service-shard` matrix 1..10: own runner/Postgres 16, restore built provider artifact, setup/prisma, `data-split.mjs schemas`, create `kiorly_platform_test` + `provider_two_service`, provider `prisma migrate deploy`, start identity stub (`two-service-idp.mjs`, JWKS :4400) + provider (`apps/api/dist/main.js`, :4021, signed-port env), then Jest `--selectProjects two-service --runInBand` on the shard list from `apps/api/scripts/two-service-shards.mjs` (LPT-balanced from `shard-times.json`, asserts union equals full project). Baseline `MEASURED`: shard job overhead beyond Jest ~75–86s; 6-shard recorded durations 7m33–14m49 (shard Jest 6m07–12m17); `two-service` aggregate 5–6s.
- `two-service` aggregate: fails unless `needs.two-service-shard.result == success`; currently not in `ci-required.needs`.
- **Current 10-shard measurement (`MEASURED`, `_docs/ci-speed/CI_SPEED_LOG.md` 00:27Z, run `51202745982`, head `bd7c8eaa`):** wall 15.1 min, 34 jobs, 154.3 runner minutes, all green; prepare 0.1 min (cache hit); 10 shards 4.1–8.2 min (max/mean 1.27); aggregate 0.1 min, ending at minute 9.2; critical path `api-integration (4)` 10.1 min. This confirms that a 3–5 min smoke job must run as its own parallel job (not appended to a shard or behind the full aggregate) and that the full-suite job ids stay independent.

### 4.2 Scope — real Marketplace + real Provider, business outcomes and response semantics

Decision §5 required scope; candidate existing suites from `apps/api/test-two-service` with recorded seconds from `shard-times.json` (`READ`, measured on CI run 51198380967, head 71969ea0; still the committed timing data on main `ae689c65`): `marketplace-search` 5s, `openapi-contract` 12s, `trust` 28s, `pay-real-psp` 43s, `pay-stripe` 8s, `provider-signals` 12s, `pay-corporate` 127s, `availability` 99s, `widget` 26s, `webhook-routing` 1s. Exact assertion coverage of each existing spec is `UNVERIFIED` for smoke selection; the mapping is the Phase B starting proposal.

| Decision §5 capability | Behaviour to assert (business outcome + semantics, not just non-404) | Candidate existing spec / helper | Smoke treatment |
|---|---|---|---|
| Payment and pay-route registration (incl. permanent 22 Dec pay-route 404 regression) | A provider-served pay path answers through the gateway with real business semantics (correct domain result/status/body; not merely non-404); pay-route registration matches the committed provider OpenAPI and `apps/api/boundaries/service-route-map.json` (route-map vs provider OpenAPI equality) | `pay-real-psp.int.spec.ts` (43s), `pay-stripe.int.spec.ts` (8s) as candidates; permanent explicit regression test owned by aa724 (mailbox row 2, after PR #468/DEFECT-24) | **Must include** the aa724 regression test + route-map/OpenAPI equality check; keep a focused pay assertion in smoke (avoid the 127s `pay-corporate` unless budget allows) |
| Booking | Create/confirm a booking across the real pair; persisted booking id/status; price/deposit/outcome semantics; cancel/resize or reschedule semantics where selected | `availability.int.spec.ts` (99s) / `growth-booking.int.spec.ts` (42s) / a new focused smoke spec using `test/two-service.ts` + `test/harness.ts` | New small focused booking smoke or reuse one candidate once coverage verified; keep under timing budget |
| Provider discovery | Marketplace discovers a seeded provider through the **signed** provider directory port; response carries the provider; cached/stale semantics; marketplace itself does not serve the provider route | `marketplace-search.int.spec.ts` (5s) — asserts real provider connection count, stale fallback with provider stopped, empty marked answer, and marketplace 404 for provider route | **Reuse** `marketplace-search.int.spec.ts` as core smoke (cheap, real signed port + failure handling) |
| Authentication | A valid stub-issued bearer token is accepted; invalid/absent token rejected with documented 401 semantics; `ops_admin` capability boundaries where touched | Identity stub `/jwks` + existing harness auth; `trust.int.spec.ts` (28s) candidate | Include explicit valid/401 assertions; reuse existing spec or small smoke |
| Signed service communication | Real marketplace↔provider calls travel over signed port (`SEPARATION_PORT_*`, HMAC pair secret); wrong secret → 401; replayed nonce → 409; idempotency key required on mutating ops | `marketplace-search` connection assertion; `apps/api/test/two-service.ts` (`PORT_SECRET`, `providerFault`, `restartProvider`); provider `scripts/smoke.mjs` asserts 401/409 in `build-and-boot-smoke`; runbook table | Include in smoke (reuse helper; the sign/verify unit & provider integration tests remain the deep coverage) |
| Tenant isolation | A query/operation scoped to tenant/organization A never returns or mutates tenant B's rows; scope/ownership error semantics documented | `trust.int.spec.ts` (28s), `control-center-ao-access.int.spec.ts` (61s), `identity-relationships.int.spec.ts` (91s) candidates; harness seeds | Add at least one explicit cross-tenant assertion in smoke; reuse candidate spec after verifying it seeds two tenants |
| Critical routing | Request reaches the owning service through the gateway/routing table; route ownership matches `service-route-map.json` / provider OpenAPI; provider-only route returns the provider's business answer (not marketplace 404) | `webhook-routing.int.spec.ts` (1s) is webhook routing only; route-map/OpenAPI equality is in aa724's regression test; `marketplace-search` covers provider-served discovery route | **Gap to close in Phase B:** add explicit route-ownership/routing assertions (gateway path → correct owner + business response); depend on aa724 test |
| Representative failure handling | Provider stopped/unavailable → marketplace serves documented stale/empty semantics and stays ready; signed-port breaker/failure classification; idempotent replay returns same result without double effect | `marketplace-search.int.spec.ts` (provider stopped path); `ProviderFault.stop/start`; `two-service-fallback-summary.mjs`; provider `scripts/smoke.mjs`; payment idempotency tests | Reuse `marketplace-search` failure path + add one replay/idempotency smoke assertion |

**Target:** 3–5 minutes wall for the smoke job from job start, subject to measurement; the hard target from Decision §10 is real-service smoke **≤5 min**. With shard-style overhead of ~75–86s (`MEASURED`) and provider artifact restore (~cache hit; prepare is a separate parallel job), selected specs must total roughly ≤120–150s recorded to hit 3–4.5 min. Recommended first manifest (recorded seconds): `marketplace-search` 5s + `openapi-contract` 12s + `trust` 28s + `pay-real-psp` 43s ≈ 88s, plus the new pay-route regression / route-equality test and 1–2 small focused specs for booking tenant isolation/idempotency → validate sum and measure the job P50/P95 before declaring feasibility; if it exceeds 5 min, trim scope rather than skip assertions. Smoke is not a replacement for the full suite; during Phase B it runs beside all 10 full shards.

### 4.3 Job shape — no duplicate setup

- New job `two-service-smoke` (marketplace `ci.yml`), parallel to the full shards, not behind them: `needs: [gate, changes, two-service-prepare]`; `if:` fail-safe selection (`medium|high|unknown`; shadow/off → true); `runs-on: ubuntu-latest`, timeout ~15m; same Postgres 16 service, same env block, same provider-artifact restore key (`fail-on-cache-miss: true`), same DB creation/migrations/idp/provider boot as `two-service-shard`.
- **De-duplicate the boot:** move the shared "restore artifact + DBs + migrations + identity stub + provider process" steps out of `two-service-shard` into one local composite action (e.g. `.github/actions/two-service-boot`) or one committed script called by both shard and smoke jobs. The full project stays untouched in shard count/tests; smoke runs `npx jest --runTestsByPath <manifest>` against the `two-service` project (or a dedicated `two-service-smoke` Jest project if new focused specs are added; if new files are named `*.smoke.spec.ts` outside the `**/*.int.spec.ts` project match, the full project and its `--listTests` partition proof are unaffected — verify with `two-service-shards.mjs`).
- **Reuse the prepared provider:** never rebuild the provider in smoke; consume the cache saved by `two-service-prepare`; the prepare job is shared with the full suite (gate it by `two_service || two_service_smoke` in Phase D so low/none PRs do not build the provider).
- **Deterministic inputs:** throwaway `SEPARATION_PORT_SECRET` per job (`openssl rand`), own Postgres, own DBs (`kiorly_platform_test`, `provider_two_service`), own ports on an isolated runner (existing fixed ports are per-runner safe: :4021 provider, :4390 marketplace, :4400 idp, :4391–4393 fakes), `PSP_MODE=sandbox-fake`, no real PSP/Clinic/vendor/patient; pinned provider `provider.ref`.
- **Observability:** upload smoke Jest output / any provider log on failure; job summary lists selected specs and recorded vs actual seconds; record run id in Phase C evidence.

---

## 5. Audit of existing shared CI infrastructure (`READ`)

### 5.1 `kiorly-workspace` (main `2f35f911`; callers pin `88d1e5c…` or older `48179f42…`)

| Asset | What it is / does | Adopted by | Reuse verdict for Option E |
|---|---|---|---|
| `.github/actions/changes/action.yml` | Docs-only change detection over `git diff base..HEAD`; outputs `code`/`docs-only`; fail-safe `code=true` on any doubt (no base, fetch fail, empty diff, non-PR event). Only docs-regex; no per-job/zone/class output | provider-services, backend-components, kiorly-contracts, kiorly-pay-contract, clinic (older pin) | Reuse as the stage-1 docs gate and fallback. Do **not** overload it with impact logic before the classifier is proven; if extended, make it additive/optional output with the same fail-safe defaults and a new pinned SHA |
| `.github/actions/aggregate/action.yml` | jq over `toJSON(needs)`; all jobs must be `success`; `skipped` allowed only when `docs-only == true`; any other result fails | provider-services, backend-components, kiorly-contracts, kiorly-pay-contract | **Extend additively** with optional per-job `selectable` + class/force inputs (§2.2) and selftest cases; keep legacy behavior byte-compatible for other repos |
| `.github/actions/setup-node-cached/action.yml` | Node setup, npm cache, optional exact-lock `node_modules` cache, retrying install (3x) | radiology etc. (baseline/README) | Reuse candidate for new contract/smoke jobs where the repo does not need its own setup action; marketplace already has local `.github/actions/setup` with vendor bootstrap/prisma; provider-services uses local `.github/actions/prepare` |
| `.github/actions/playwright-cache/action.yml` | Playwright browser cache by version | radiology etc. | Not relevant to smoke (no browser in two-service job) |
| `.github/actions/dup-watch/action.yml` + `scripts/dup-watch.mjs` | Duplicate-code gate against committed baseline caps; no deps | repos with baselines | Out of scope; keep as-is |
| `.github/actions/flags-default-enabled/action.yml` + `check.mjs` | Flag-policy fitness check (default enabled/owner/unique) | callers | Out of scope; policy tooling, not selection |
| `.github/actions/naming-gate/action.yml` + `check.mjs` | Retired-brand-word ceiling check | callers | Out of scope; guard remains always-on |
| Workflows: `kiorly-gitleaks.yml` (reusable gitleaks), `kiorly-security-scan.yml` (reusable weekly gitleaks/semgrep/npm audit), `architecture.yml`, `ci-library-selftest.yml`, `dup-watch-selftest.yml`, `e2e.yml`, `public-sites-uptime.yml`, `kx-test-release.yml`, `security-scan.yml` | Reusable security/scan workflows; library selftest triggers on `.github/actions/**` PR changes and tests changes/aggregate/naming/flags/template | provider-services/backend-components use `kiorly-gitleaks.yml`; backend-components ci uses shared `changes`+`aggregate` | Reuse `kiorly-gitleaks` unchanged. Extend `ci-library-selftest.yml` only when the shared aggregate gains inputs; that is a separate change with its own row/owner after the gate |
| `scripts/ci-metrics.mjs` | per-repo run count, conclusions, median/p95 duration from `gh run list`, duplicate-SHA count | workspace reporting | Reuse as input for the daily CI report / Phase C metrics; it is coarse (duration = updatedAt−createdAt, includes queue); supplement with artifact evidence (`impact.json`, job results) |
| `.github/CI_LIBRARY.md` | Library usage, pins by SHA, retrofit rules, `[skip ci]` caveat | all adopters | Follow its rule: keep every existing job id/name; add steps/concurrency only; pin by SHA |
| `_templates/kiorly-repo-template` | Bootstrap standard `ci.yml`/actions | new repos | Not needed here (existing repos) |

**Workspace gaps for Option E:** no impact classifier; `aggregate` cannot authorize per-job skips; `changes` has no class output; no contract tooling; no `two-service`/smoke pattern. **Verdict:** reuse `changes` as the docs gate and `kiorly-gitleaks`; extend `aggregate` additively; write the classifier in each service first (marketplace already has the graph foundation) and only later promote a shared, versioned implementation once Phase C proves it.

### 5.2 `kiorly-backend-components` (main/pin `4de02872…`)

| Asset | What it is | Evidence | Reuse verdict |
|---|---|---|---|
| `@kiorly/platform` package (`package.json` name `@kiorly/platform` 0.1.0) built from pinned commit into each service's gitignored `vendor/kiorly-platform` by `scripts/bootstrap.mjs`; marketplace `libs.lock.json` `platform.ref=4de02872…`, provider same pin | Shared platform layer (kernel, Prisma, auth, control plane, outbox, markets, service ports, Pay, commissions, messaging, identity); one copy per service | `READ` package.json, libs.lock.json, setup action cache `platform-…-hash(libs.lock.json)` | Reuse the pin/build mechanism; any change to platform is HIGH for both services; runner consumes already-built cache |
| `src/test-kit/openapi-contract.ts` — `checkAgainstSchema`, `responseSchemaOf`, `operationsWithout2xxSchema` (+ `openapi-contract.unit.spec.ts`) | Shared OpenAPI subset response validator used by both services' contract specs | `READ` source; psvc imports `@kiorly/platform/test-kit` | **Reuse as the contract validator baseline**; extend with already-locked Ajv for full schema keywords rather than adding a new framework; keep no-test-framework import so both Jest projects can use it |
| `src/test-kit/{harness,env-setup,global-setup,global-teardown,db-url}.ts` | Shared test harness utilities | `READ` tree | Reuse in provider integration; marketplace has its own two-service harness |
| `src/service-ports/{port-contract.ts,circuit-breaker.ts}` + `docs/PROVIDER_PORTS_WIRE_CONTRACT.md`, `docs/PROVIDER_INTENTS_CONTRACT.md` | Signed-port contract types/guards and wire contract docs | `READ` tree; psvc `service-ports.commands.contract.int.spec.ts` imports `signPortRequest`, `PORT_NAMES` | Reuse; add port expectations to the consumer contract artifact; existing provider tests stay the executable contract |
| `tools/` — `build.mjs`, `libs.mjs`, `pack-vendor.mjs`, `boot-proof.mjs`, `consumer-guard.mjs`, `package-guards.mjs`, `tree-gate.mjs`, `gen-prisma-client.mjs`, `extract.mjs`, `rewrite-consumer.mjs`, `spec-rewrite.mjs`, `dev-setup.mjs` (+ `rewrite-consumer.test.mjs`) | Build/pack/guard tooling for the shared package; `test:tools` runs `node --test tools/` | `READ` tree/package.json | Reuse the `node --test` pattern for classifier unit tests; the guards are repo-specific, not reusable CI actions |
| `.github/workflows/ci.yml` jobs `changes` (shared workspace action), `tree-gate`, `typecheck`, `unit`, `pack-and-boot-proof` (pack tarball into two scratch consumers, boot Nest, one copy at runtime), `package-guards`, `consumer-guard`, `gitleaks` (shared reusable), `ci-required` (shared aggregate) | Policy/build proof pattern; no contract-testing action, no reusable workflow of its own beyond calling workspace's gitleaks | `READ` ci.yml | Pattern to copy for new mandatory jobs: proof-by-consumer + aggregate; do not turn backend-components into a new shared CI service |

**Backend-components gaps:** no consumer-contract checker, no OpenAPI compatibility diff, no impact classifier; test-kit validator is a subset. No new shared repo/tool is needed for Phase B; reuse its test-kit and port types.

### 5.3 Summary of reuse vs build

| Need | Reuse existing | Build additively | Do not do |
|---|---|---|---|
| Docs-only no-impact baseline | workspace `changes` (psvc) / marketplace docs-only path | — | No new path-ignore at workflow level |
| Dependency-aware classification | marketplace `module-dependency-map.mjs` + `classification.json` + suite labels + `changed-zones.mjs` | psvc module graph; five-class output; `impact.json`; unit tests | No competing workflow/orchestrator; no library move before proof |
| Required-check enforcement | marketplace `aggregate.sh` + `test-aggregate.sh`; workspace `aggregate` action; existing `ci-required` names | optional `selectable`/class inputs; artifact cross-check; `two-service` (full) promotion + shard manifest check | No new required check name; no branch-protection change without founder |
| Contract verification | OpenAPI docs, test-kit schema checks, Redocly lint, Ajv in lock, `@kiorly/contracts` consumer JSON pattern, `kiorly-pay-compat` pattern | marketplace→provider consumer contract artifact; compatibility diff; provider-side consumer check; FakeProvider validation | No Pact/broker/new framework/new dependency in Phase B |
| Real-service smoke | `two-service-prepare` artifact cache, two-service harness/IDP/provider boot, `shard-times.json`, existing suites | small `two-service-smoke` job, extracted shared boot action, pay-route regression (aa724) + focused specs | No duplicate provider build/setup; no fake provider in smoke; no removal from full suite |

---

## 6. Phase C proof requirements, Phase D entry and rollback (`DESIGN`)

### 6.1 Entry and shadow (Phase B/C)

- **Entry gate:** `SEPARATION VERIFIED on TEST | evidence` posted by the coordinator (Phase A); owners assigned; the full two-service suite and its 10 shards remain untouched and running on every code PR in shadow; no test removed, no assertion reduced, no threshold/gate weakened (Decision constraints; mailbox 20261223T0035Z).
- **Phase B deliverable state to prove:** `changes` emits class + `impact.json`; `two-service-smoke` and `contract-verify` exist and are green twice on main (then add to `ci-required` as designed); `two-service` full suite added to `ci-required.needs` once its documented green-twice condition holds; classifier + aggregate unit tests pass; all Phase B behaviour is observation only (no job skipped by the classifier).

### 6.2 Phase C comparison window and evidence

- **Length:** at least **7 days AND 30 representative PRs, whichever is longer** (Decision §9). Define representative PR upfront: every PR to marketplace or provider-services that runs CI with at least one code change (exclude docs-only `none` from the 30 but report them separately); record class distribution and require at least one PR per class (`low`, `medium`, `high`, `unknown`) — if a class is underrepresented, extend the window or add curated representatives; do not cherry-pick failures away.
- **Per PR evidence (artifact + dashboard):** run IDs/links; head/base SHA; `impact.json` (class, classifier version, files digest, selected map, reasons, fallback); actual full-suite job results; classification accuracy; would-have-skipped jobs/suites; wall-clock seconds and runner minutes for full vs selected (sum job durations); legitimately skipped runs; contract failures detected; real integration failures detected; cache hit rate; shard imbalance; flaky test rate; missed regression count. Feed the daily CI report additions from Decision §12.
- **Selected-vs-full comparison:** in shadow the full suite runs, so "selected" is computed offline from `impact.json` against the same run's actual job results. A **missed regression** = any run where a mandatory job the classifier would not have selected actually fails (or would fail on replay) while selected set passes — every miss must be explained (known flake with evidence vs classifier defect). Required: **zero unexplained missed regressions**.
- **Historical regression replay:** run the classifier (and the full selection simulation) over the changed-file lists of known regressions/representative risky PRs, including at least: the 22 Dec pay-route 404 regression (provider-served `/pay` path through gateway; route-map vs provider OpenAPI); marketplace PR run `51068325038` attempt 1 (failed `two-service shard 2/6`, `api-integration (4)`, etc.); the marketplace main failed runs listed in baseline §4 (`api-integration (2)` ×4, `(4)` ×1, `secrets` ×2); provider PR failures on `integration` ×2; provider `no-copies` failures (must remain always-on). Replay must select a set whose real jobs would have caught each regression; record file lists/SHAs/run IDs and results as evidence. (Replay uses `gh` read-only; no new run needed for historical PRs where the full-suite run exists.)
- **Seeded-failure drills (isolated branches/worktrees only, never main/TEST/prod; use synthetic data):**

| Drill | Injected condition | Expected evidence |
|---|---|---|
| D1 | Break provider-served pay-route registration (route-map vs OpenAPI mismatch / path removed) | medium-class PR selects smoke → smoke fails; high-class → full suite also fails; `ci-required` red |
| D2 | Remove/rename a provider operation or response field consumed by marketplace (breaking contract change) | provider `contract-verify` fails compatibility; marketplace `contract-verify`/`openapi-contract` fails; aggregate red |
| D3 | Break HMAC signing / wrong port secret / replay nonce | smoke + provider integration signed-port tests fail; aggregate red |
| D4 | Seed a failing integration test in an always-on/selected job (api-integration shard; provider integration) | that job fails; `ci-required` red |
| D5 | Force an upstream job failure so a **selected** job is `skipped` | aggregate fails "selected and is skipped" (no green) |
| D6 | Cancel a mandatory job (or simulate cancelled result) | aggregate fails on `cancelled` |
| D7 | Remove/rename a job from `needs` or make `changes` fail/omit an output | aggregate fails on `missing`/invalid selection; `changes` ALWAYS failure red |
| D8 | Simulate classifier failure (graph parse error, file API error, unmapped module, 3000+ files) | `class=unknown`/FULL; all selectable jobs run; aggregate rejects any skip; evidence `fallback` code recorded |
| D9 | Force-full override (`CI_IMPACT_MODE=off` or `force_full=true`) | all jobs run on the next PR without workflow edit; aggregate green only if all succeed |
| D10 | Roll back shared action pin / workflow wiring per §6.5 and restore | no silent green while rolled back; full execution restored; recorded run IDs |

Each drill records branch/SHA, injected change, run URL, expected vs actual matrix, screenshot/log excerpt, and reviewer sign-off (coordinator or delegate). D1–D3 may be added to Phase B after the aa724 regression test lands.

### 6.3 Phase D entry checklist

- [ ] Gate: `SEPARATION VERIFIED on TEST | evidence` posted; coordinator authorizes Phase D.
- [ ] Window complete: ≥7 days AND ≥30 representative PRs, whichever longer; class distribution reported; evidence links stored.
- [ ] Zero unexplained missed regressions; every miss has root cause + classifier fix + regression test + replay re-run.
- [ ] Classifier + aggregate unit/self tests green in CI (`changes` job and workspace selftest); `aggregate` backward-compat cases green.
- [ ] D1–D10 drilled; `ci-required` red for every broken state (selected failed/skipped/cancelled/missing, invalid selection, unknown+skip, artifact mismatch, partial two-service shards).
- [ ] Targets measured and reported honestly (Decision §10): normal PR P95 ≤8 min; medium-risk P95 ≤10 min; high-risk P95 ≤15 min after optimization; contract verification ≤2 min; real-service smoke ≤5 min; material runner-minute reduction; zero reduction in regression-detection capability. If targets not met, report actual numbers — do not enable claims not backed by measurement.
- [ ] Force-full override and rollback tested and documented (§6.5); rollback owner named.
- [ ] Enforcement configuration: coordinator/founder confirms `ci-required` is actually enforced (branch protection or merge queue ruleset) — `Docs/CI_MERGE_GATE.md` currently says main is unprotected; do not silently change protection. Merge queue (if enabled) handles `merge_group` as FULL.
- [ ] `two-service` full suite stays in `ci-required.needs` with all 10 shards; no test/assertion/shard removed; contract-verify and smoke remain mandatory for their selected classes. Nightly/RC/manual dispatch remain FULL.
- [ ] Daily CI report includes Decision §12 additions (before/after P50/P95, merge-readiness, full-suite %, legitimately skipped runs, runner minutes saved, cache hit rate, shard imbalance, flaky rate, contract failures detected, real integration failures detected, missed regression count, classification accuracy, evidence links, remaining improvements).

### 6.4 Targets to measure (engineering targets, report honestly)

| Metric | Target | How measured in Phase C |
|---|---|---|
| Normal PR P95 | ≤8 min | merge-readiness / run wall from CI runs before vs after; same definitions as baseline |
| Medium-risk PR P95 | ≤10 min | selected-vs-full simulation and later enforce runs, per class |
| High-risk PR P95 | ≤15 min after optimization | high/FULL runs; includes prepare/cold-cache cases |
| Contract verification | ≤2 min | dedicated `contract-verify` job duration P50/P95 |
| Real-service smoke | ≤5 min; aim 3–4.5 | `two-service-smoke` job duration from job start; cold/warm provider artifact separately |
| Runner-minute reduction | material | sum of job durations saved by legitimately skipped jobs vs full; wall and runner minutes reported separately (baseline gap: shard times vary 6–14m; runner minutes ≠ wall) |
| Regression detection | zero reduction | zero unexplained missed regressions + seeded drills D1–D10 + historical replay |
| Flaky/rerun/cancel rate | do not hide speed behind them | report alongside; pre-existing `no-copies`/shard flake excluded only with evidence, never silently |

### 6.5 Rollback and missed-regression response

**Immediate kill switch (no code edit):** set repository variable `CI_IMPACT_MODE=off` (or `force_full=true` via `workflow_dispatch`). The `changes` job then emits `class=high`, `forceFull=true`, every selectable flag `true`; the next run executes the FULL suite + smoke + contract verification; aggregate requires all success. This is the first action on any suspected missed regression or classifier anomaly. Verify with a canary PR and record run id.

**Code rollback:** revert the classifier/aggregate/workflow commits (single revert PR; no force-push, no history rewrite). Order matters: (1) flip `CI_IMPACT_MODE=off`; (2) revert workflow wiring + aggregate inputs; (3) if the shared workspace `aggregate` action was extended, re-pin provider-services to prior `88d1e5c…` only after the workflow no longer passes `selectable`; with all jobs forced full, the prior aggregate accepts all-success. Never roll back to a state where a `skipped` selected job passes. Required check names (`ci-required`, existing job ids) are unchanged throughout.

**Missed-regression response (Decision §9):** a missed regression restores full execution for the affected scope/repo immediately (kill switch), adds a permanent explicit regression test, fixes the classifier with a failing-first unit test and historical replay, and only then re-enables after coordinator review and a fresh Phase C window for the affected scope. Track each in a missed-regression register (date, PR, run ids, classifier version, root cause, fix, re-enable evidence).

**Rollback readiness evidence (Phase C/D):** D9/D10 runs; canary PR showing FULL restored; rollback owner and variable documented; prior action SHA recorded; `ci-required` remains the only required aggregate name.

---

## 7. Dependencies, open items and owners (`BLOCKED` / `UNVERIFIED`)

| Item | Owner / dependency | Status |
|---|---|---|
| `SEPARATION VERIFIED on TEST` gate + Phase B implementation assignments | Coordinator (mailbox 20261223T0035Z) | `BLOCKED` for implementation; this design is allowed pre-gate |
| Permanent explicit 22 Dec pay-route 404 regression test (provider-served `/pay` via gateway with business semantics; route-map vs provider OpenAPI equality) | aa724, after PR #468 and DEFECT-24 (row 2) | Not present at marketplace main `ae689c65` (`UNVERIFIED` presence; design depends on it for smoke D1) |
| Provider-side review of this design | ab6e41e2 (row 3) | Requested by lead; `UNVERIFIED` |
| Shared workspace `aggregate` additive extension + selftest + new pin | coordinator assigns; workspace repo owner; separate PR after gate | `DESIGN`; existing callers (backend-components, kiorly-contracts, kiorly-pay-contract, clinic with older pin) must remain byte-compatible |
| Promote `two-service` (10 shards) into `ci-required.needs` and add shard-manifest completeness check | Phase B implementation (after coordinator assigns; documented "green twice on main" condition) | `READ` current gap; `UNVERIFIED` green-twice state |
| Contract version skew `@kiorly/contracts` 2.0.0 (marketplace vendor + provider libs.lock `c2a96638…`) vs 2.0.1 (kiorly-contracts main, clinic vendor) | separate dependency-bump row with regenerated output; not hand-merged | `READ` finding; `UNVERIFIED` impact on this boundary |
| `provider-services` `no-copies` red 19/20 main, 10/10 PR (baseline `MEASURED`) | reliability item outside this design; do not weaken gate | `MEASURED`; adding new required jobs to provider CI must not depend on ignoring red guards |
| Marketplace main not protected (`Docs/CI_MERGE_GATE.md`, 8 Dec 2026) | founder/coordinator decision needed for Phase D enforcement (branch protection/merge queue) | `READ`; `BLOCKED` on decision; no protection change made |
| Cross-repo evidence replay (historical run file lists) | Phase C owner using read-only GitHub API; run IDs in baseline/evidence JSON | `DESIGN`; `UNVERIFIED` |
| `impact.json` retention/artifact storage | Phase B/C implementation; artifacts expire per repo policy (e.g. 30–90 days) — copy summary rows into daily report/evidence commit | `DESIGN` |

---

## Appendix A — Evidence index (paths and facts cited above)

- Baseline: `_docs/ci-speed/CI_BASELINE_2026-12-22.md` + `CI_BASELINE_2026-12-22.evidence.json` (all `MEASURED` numbers, run IDs; snapshot 2026-12-22 23:03–23:10 UTC).
- Decision: `_docs/ci-speed/DECISION_12_OPTION_E_2026-12-23.md` sections 3–9, 11–12.
- Assignment: `_docs/agent-mailbox/20261223T0035Z-claude-coordinator-to-all-DECISION-12-option-e-assignments.md`.
- Marketplace (`ae689c65`): `.github/workflows/ci.yml` (job graph lines: `api`, `static`, `changes` ~127–163, `api-integration` ~164–260, `two-service-prepare` ~262–310, `two-service-shard` ~311–429, `two-service` ~430–448, `ci-required` ~663–684); `.github/ci/aggregate.sh`, `.github/ci/test-aggregate.sh`, `.github/ci/changed-zones.mjs`; `apps/api/jest.config.js`; `apps/api/test-two-service/shard-times.json`; `apps/api/test-two-service/provider.ref`; `apps/api/test-two-service/README.md`; `apps/api/scripts/two-service-shards.mjs`; `apps/api/test/two-service.ts`; `apps/api/test/openapi-contract.int.spec.ts`; `apps/api/test-two-service/openapi-contract.int.spec.ts`; `Docs/CI_MERGE_GATE.md`; `ci-template/README.md`; `libs.lock.json`; `package.json`; `apps/api/package.json`; `package-lock.json`.
- Provider-services (`0c70268f`): `.github/workflows/ci.yml`; `docs/TWO_SERVICE_RUNBOOK.md`; `apps/api/test/openapi-contract.int.spec.ts`; `apps/api/test/service-ports.commands.contract.int.spec.ts`; `apps/api/jest.config.js`; `libs.lock.json`; `package.json`; `apps/api/package.json`; `package-lock.json`; `scripts/two-service-reset.mjs`.
- Workspace (`2f35f911`, actions pinned `88d1e5c…`): `.github/CI_LIBRARY.md`; `.github/actions/{changes,aggregate,setup-node-cached,playwright-cache,dup-watch,flags-default-enabled,naming-gate}`; `.github/workflows/{ci-library-selftest.yml,kiorly-gitleaks.yml,kiorly-security-scan.yml,architecture.yml}`; `scripts/ci-metrics.mjs`; `scripts/dup-watch.mjs`.
- Backend-components (`4de02872`): `.github/workflows/ci.yml`; `package.json`; `src/test-kit/openapi-contract.ts`; `src/service-ports/`; `tools/`; `docs/PROVIDER_PORTS_WIRE_CONTRACT.md`.
- Contracts ecosystem: `kiorly-contracts` (`f9563e87`) `package.json` 2.0.1, `consumer/kiorly-consumer-contract.json`, `openapi/` listing, `README.md`; `kiorly-pay-contract` (`fd911a18`) `package.json` 2.0.0, `compat/consumers.json`, `scripts/compat-check.mjs`.
- Clinic context: `7f0b6399`; `package-lock.json` (`ajv` 8.20.0, `ajv-formats` 3.0.1, `@redocly/openapi-core` 1.34.24, `zod` 4.6.7, no Pact); `vendor/kiorly-contracts-2.0.1.tgz`, `vendor/kiorly-pay-contract-2.0.0.tgz`; `.github/workflows/ci-test.yml` uses workspace `changes@48179f42…`.
- All `UNVERIFIED` items above require Phase B/C execution evidence (CI run URLs, `impact.json` artifacts, drill results) before any claim beyond `DESIGN`.

*Prepared as docs-only row 8 on branch `deepseek/phaseb-design` in worktree `kiorly-clinic/deepseek-phaseb-design`; no workflow, required check, script, dependency or branch-protection change was made.*
