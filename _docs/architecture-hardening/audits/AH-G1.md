# AH-G1: Product onboarding touchpoint audit (directive §22, Addendum scenario 18)

Read-only audit, 23 Dec 2026. Example product: Kiorly Dental (first wave 30 Nov to 4 Dec 2026), cross-checked with Radiology. No Aesthetics.
Evidence labels: CODE-READ (repo:path:line), MEASURED (git/gh command, number), UNVERIFIED.
Method: `git log -S` on registry strings in Clinic and Marketplace checkouts (fetched), `gh api repos/mshall/<r>/commits/<sha>` file lists, `gh api .../git/trees` for repo trees, file reads of kiorly-workspace infra. About 30 GitHub API calls.

## 1. Scope
Which existing repos and files had to change to add Dental, and what a new synthetic product would need today. Excludes AH-B1, B3, B4, B6, B7, B9.
Limit: `gh pr list` per-PR counts were replaced by commit-level counts (most pushes were direct to main with `[skip ci]`, so PRs do not exist for them).

## 2. Findings (ranked)

### F1. MEASURED: adding Dental edited 8 other repos, not just its own
Counted from the first-wave commits (file touches, only commits I could attribute to Dental onboarding):

| Repo | Commits (SHA) | File touches | What |
|---|---|---|---|
| kiorly-contracts | 564d0b8, ec396a6, 7ea588d, 307efd7 | 21+24+35+30 = 110 | flag catalogue, generated flags.ts, events, version bump |
| kiorly-clinic | 4952e0fa, f25291c2, 964603ac | 7+1+5 = 13 | KDE bridge, 36 `dental.*` keys in feature-flag-keys.ts, flag-enforcement.ts, module-contexts.ts, registry parity test |
| kiorly-marketplace | 24950076, 76bbe3c6, f135ccd2 | 21+3+15 = 39 | dental-care module, app.module.ts, control-plane/flag-catalogue.ts, prisma schema+migration, mobile screens and i18n, contracts pin bump, comms product key seed |
| kiorly-workspace | e0b47e1, 3d4c648 | 7+22 = 29 | compose, Caddyfile, kx-deploy.sh, kx-pg-reconcile.sh, deploy.sh, tfvars, plus 14 traceability registries rewritten for the repo move (ADR-107) |
| kiorly-provider-services | (mirror of marketplace dental-care) | UNVERIFIED count | `apps/api/src/dental-care/*` (7 files), `catalog/dental-category.ts`, prisma migration `20261219233851_provider_site_dental_models` exist (CODE-READ, tree) |
| kiorly-business-mobile | UNVERIFIED | `app/(tabs)/(more)/dental/*` 8+ screens | staff app screens (CODE-READ, tree) |
| kiorly-account | UNVERIFIED | 4 brand SVGs `apps/kiorly-site/assets/brand/kiorly-dental-*` | brand |
| kiorly-radiology | KVF 1.2.0 hosted there | n/a | the vertical framework (KVF) lives inside the Radiology repo and Dental imported it as a tarball until ADR-107 |
Total: 7 existing repos with at least 191 file touches in 12 commits (MEASURED lower bound), plus the new repo and one out-of-repo AWS OIDC trust (per memory "AWS deploy role trust", not visible in code: UNVERIFIED).
Two of the follow-ups were pure fixes after a gate failed: `f25291c2` ("module-boundaries test failed on origin/main after 4952e0fa") and the Clinic parity test red with 24 missing dental keys (`964603ac`). Registration is discovered by failing tests, not by a checklist.

### F2. CODE-READ: every contracts release edits about 15 to 20 unrelated test files
`564d0b8` touched 15 existing `test/*-1.xx.test.ts` files only to bump a version assertion; `d23d705` (Passport product) touched 29 files for a 19-line catalogue change. Adding any product to `flags/catalogue.json` therefore rebuilds and re-asserts every other product's contract tests. This is the main reason a product registration is wide and noisy. Edit of existing product code: YES (test files of other products).

### F3. CODE-READ: the product list is hard-coded in at least 9 places outside the product
- Contracts: `scripts/comms-defs.mjs:16` `COMMS_PRODUCTS = ["kiorly", "kiorly-clinic", ... "kiorly-dental", ...]`, and per-template `products:` arrays (lines 29 to 46).
- Workspace `infra/tofu/deploy/host/kx-deploy.sh:30` `for p in radiology dental`; `kx-pg-reconcile.sh:17` `case "$db" in radiology) app=rm_app;; dental) app=kd_app`; `scripts/deploy.sh:82,108` `for pair in RADIOLOGY DENTAL` and `case "$svc" in ... kiorly.dental) f=dental`; `envs/test/terraform.tfvars:25,43,44` (service, images, databases lists); `compose/docker-compose.yml:211+` (services, profiles, `*_TAG`); `Caddyfile:104-111` (`@dental header X-Kx-Service kiorly.dental`); `test/docker-compose.override.yml:13-14` (mem limits).
- Clinic: `feature-flag-keys.ts` (36 dental keys), `flag-categories.ts:42-63`, `platform/module-contexts.ts:97` `dental: "clinical"`, `launch-gates/launch-manifest.json` (5 places), `scripts/j01/product-dental.sh`, `Docs/guides/clinic/inventory/*`.
- Marketplace: `control-plane/flag-catalogue.ts` (a second copy of the catalogue), `prisma/seed.ts`, `test/flag-off.contract.int.spec.ts`, `app.module.ts`.
All of these are per-product enumerations, so each new product is an edit of shared files. Deployment hosts enumerate products by shell `case`, which is an edit of the shared deploy scripts every time.

### F4. CODE-READ: a manifest contract already exists but covers only part of the surface
`kiorly-radiology/packages/vertical-framework/src/manifest.ts:36-71` defines `VerticalManifest`: id, version, frameworkRange, status, organizationTypes, countries, permissions, capabilities, entitlements, featureFlags, navigation, widgets, marketplace eligibility, integrations, configSchemas, events, dependsOn, productKey, flagBindings, safety. There is a validator (`validate.ts`), a controlled `VerticalRegistry` (`registry.ts`: "no runtime discovery of arbitrary modules"), a scaffolder (`scaffold.ts`, status always SCAFFOLD, flags always off) and a conformance suite.
`kiorly-workspace/platform/registry/manifests/{clinic,lab,pharmacy}.ts` consume it, and `manifests/common.ts:3` imports the framework by a relative path into the sibling checkout (`../../../kiorly-radiology/packages/vertical-framework/src/index.ts`): the registry is coupled to the Radiology repo layout (CODE-READ). Radiology and Dental have no manifest file in that registry directory (CODE-READ, tree listing).
What the manifest does not cover: contracts flag catalogue and event schemas, comms product key, deploy (compose, Caddy, tfvars, DB role), CI/launch-manifest entries, consumer-side flag mirrors (Clinic, Marketplace), brand assets, region/subscription pricing.

### F5. CODE-READ: pinning and distribution of shared libs is inconsistent
- Dental and Radiology commit tarballs to `vendor/` (Dental 14 files, e.g. 8 versions of `kiorly-vertical-framework-*.tgz`; Radiology 17). Tree listing, MEASURED: 488 and 699 paths per repo.
- `kiorly-backend-components/libs.lock.json` instead pins source by commit SHA and rebuilds into a gitignored `vendor/`. Dental/Radiology have no `libs.lock.json` (tree grep returned none). A new product would pick one of two mechanisms.
- Shared CI is clean: `ci.yml:30,35` pins `mshall/kiorly-workspace/.github/actions/...@48179f42...` by SHA (config only). Deploy calls `mshall/kiorly-workspace/.github/workflows/kx-test-release.yml@main` (floating `@main`, so workspace edits change every product's deploy: UNVERIFIED impact).
- `scripts/launch-block/*` (guard-policy, launch-eval, launch-guard, schema) is copied into each product repo (CODE-READ, Dental tree) and `launch-gates/` exists in Clinic: duplication, no shared package.

### F6. CODE-READ: Clinic keeps copies of the product's logic by rule
`apps/api/src/dental/kde-bridge.ts:1-8`: "copied, because Clinic must not import the sibling repo". The consumer (Clinic) therefore hard-codes `pack_dental -> dental.access` and 36 flag keys; parity is enforced by a test against pinned contracts (`964603ac`). Acceptable boundary, but registration is manual two-sided.

### F7. CODE-READ: Marketplace and Provider Services carry duplicated per-product modules
`dental-care` module exists in both marketplace (commit 24950076, 7 src files + migration + prisma model) and provider-services (tree). Each vertical with a patient-app link needs a new Nest module, prisma model and migration in the service, plus mobile screens and i18n (ar/en +81 lines each). This is additive code but in shared services.

## 3. Touchpoint matrix for a NEW synthetic product today
Legend: C = config only (data entry in an existing registry file, no logic), A = additive code (new file or new module that does not alter another product's behaviour), E = edit of existing product/shared code (coupling violation).

| # | Touchpoint | Where (repo:path) | Class today |
|---|---|---|---|
| 1 | Product repo itself (api, web, Dockerfiles, CI, deploy workflow) | new repo from scaffold | A |
| 2 | Vertical manifest + registry entry | product repo; workspace `platform/registry` has no entry for Rad/Dental | A (product), C if registry is auto-discovered, today E (import path hard-coded) |
| 3 | Flag catalogue (`<id>.enabled`, `<id>.marketplace`, module flags) | kiorly-contracts `flags/catalogue.json`, `src/generated/flags.ts`, `scripts/generate-flags.mjs` | C but forces release + about 15 to 20 test-file edits of other products: E |
| 4 | Consumer flag mirrors | Clinic `feature-flag-keys.ts`, `flag-categories.ts`, `flag-enforcement.ts`; Marketplace `control-plane/flag-catalogue.ts` | E (shared files) |
| 5 | Control Center flag presentation | marketplace control-plane catalogue, Clinic Docs inventory (`flags.json`, labels x4 langs) | E / C |
| 6 | Module-boundary registry | Clinic `platform/module-contexts.ts` | E (one line, but boundary test fails without it) |
| 7 | Entitlements and plans | manifest `entitlements`; Clinic `plans-matrix.ts`, `plan-catalog-seed.ts`, `billing.controller.ts` | E if the product is sold inside Clinic plans; C if standalone |
| 8 | Subscription and pricing per region | Marketplace/Clinic plan seeds, `business-growth` config | E |
| 9 | Auth: Passport sign-in, org claims, tenant registration | product `passport-signin.ts` (KVF), contracts `identity/passport-org-claims.schema.json`, kiorly-account | A, plus registration in Passport of the product audience: UNVERIFIED |
| 10 | Tenant provisioning (DB, RLS role, secret bag) | workspace `kx-pg-reconcile.sh:17` `case`, tfvars `databases`, cloud-init `KX_PRODUCTS` | E (shell case) |
| 11 | Event contracts | contracts `events/*.schema.json`, `src/events.ts` | A in contracts, E in tests |
| 12 | Messaging (comms hub product key, templates) | contracts `scripts/comms-defs.mjs:16` plus per-template `products:`; Marketplace seed `76bbe3c6` | E |
| 13 | Region / country config | manifest `countries`; hosting per country (Huawei Egypt, AWS) | C (manifest) |
| 14 | Observability | product `ops/alerts.yml` (Radiology), dashboards: UNVERIFIED shared registry | A |
| 15 | CI | product `.github/workflows/ci.yml` using pinned workspace composite actions | C (pinned SHAs) |
| 16 | Launch gates | product `scripts/launch-block/*` (copy) plus Clinic `launch-gates/launch-manifest.json` entries (5 places), `guard-policy.json`, `audit-deploy-paths.mjs` | E |
| 17 | Deploy (images, tags, compose service, Caddy route, mem limit, URL file) | workspace compose, Caddyfile, override, `deploy.sh`, `kx-deploy.sh`, tfvars (about 7 files) | E |
| 18 | OIDC/AWS deploy role trust | AWS IAM trust list (out of repo) | outside code, manual: UNVERIFIED |
| 19 | Rollback | `kx-test-release.yml` reusable workflow with image tags | C if tags passed; rollback of registration edits (1 to 12) is revert of up to 8 repos: E |
| 20 | Shared libs pin | `vendor/*.tgz` or `libs.lock.json` | C (pick one) |
| 21 | i18n bundles | product own bundles; Marketplace mobile `ar.json/en.json` (+81 lines each for Dental) | A in product, E in Marketplace |
| 22 | Marketplace/Provider integration (optional) | new Nest module in marketplace AND provider-services, prisma migration, app.module.ts | A + E (`app.module.ts`) |
| 23 | Business mobile screens (optional) | kiorly-business-mobile `(more)/<id>/*` | A |
| 24 | Brand | kiorly-account brand SVGs, `_brand/kiorly-brand/registry.json` | A / C |
| 25 | Traceability registries | workspace `platform/traceability/*.json` (14 files changed in ADR-107 move) | E (generated, regenerate) |

Count: C = 5 (rows 13, 15, 19 partly, 20, 5 partly), A = 8, E = 12 (rows 2 as is, 3, 4, 6, 7, 8, 10, 11 tests, 12, 16, 17, 25) plus 22 partly. Coupling violations are concentrated in contracts, Clinic, Marketplace and workspace infra.

## 4. Proposed registration contract (Product Registration Manifest, "PRM v1")
Principle: one signed JSON/TS document owned by the product repo, plus generic consumers that discover products from a registry of manifests, never from per-product code.

1. Extend the existing KVF `VerticalManifest` (additive, KVF minor) with these sections:
   - `deploy`: `{ serviceId, images[], ports, healthPath, route: {host, header}, db: {name, appRole}, memLimit, profiles, rollback: {previousTagsFrom: "release.env"} }`
   - `comms`: `{ productKey, templates[] }` (comms-defs derives `COMMS_PRODUCTS` and template `products:` from manifests)
   - `contracts`: `{ events: [..], flags: [..] }` (catalogue generated from manifests, not hand-written)
   - `consumers`: `{ clinic: {entitlement?, moduleContext?}, marketplace: {serviceTypes?}, businessMobile: {routes?} }` declared, never edited into consumers
   - `launch`: `{ gates[], owner }`, `observability: {alerts, slos, dashboards}`, `i18n: {bundles}`, `brand: {assets}`, `regions[]`, `plans[]` (subscription price points as data)
2. Registry repo/folder: one directory `registry/products/<id>.json` (kiorly-workspace or contracts), one new file per product, validated by the existing `validate.ts` plus a JSON schema. Adding a product = adding one file; no existing file is edited.
3. Generic consumers read the registry at build time (no runtime discovery, same rule as `registry.ts`):
   - `deploy.sh`, `kx-deploy.sh`, `kx-pg-reconcile.sh`, compose, Caddy generate from `deploy` sections (replace `case`/`for p in radiology dental` lists).
   - Contracts catalogue + `COMMS_PRODUCTS` generated; contracts tests stop asserting the global version in each file (use one `version.test.ts`).
   - Clinic/Marketplace load flag keys of remote products from the pinned catalogue (parity test already exists) instead of hand-copied keys.
   - Launch-manifest entries derived from manifest `launch`; the launch guard shipped as one versioned package, not a copy.
4. Product lifecycle fields: `status` (SCAFFOLD, BUILD, BETA, GA) gates what generated consumers include; flags default off per existing validator rules.

## 5. Disposable synthetic example: acceptance checklist
Product `synthetic-demo` (id `kx-synth`), not commercial, no patient data, TEST only, no deploy to pilot/prod.
1. Run scaffold CLI (`renderVerticalScaffold`) in a new repo from the repo template; status SCAFFOLD, flags off.
2. Add exactly one file `registry/products/kx-synth.json` (PRM v1). No other existing file in any existing repo is edited. Gate: `git diff --stat` in every pre-existing repo is empty.
3. Registry validation passes (manifest validator + JSON schema + conformance suite).
4. Generated outputs only (regenerated by scripts, not hand-edited): flag catalogue entry, `COMMS_PRODUCTS` entry, compose/Caddy/tfvars fragments, launch-manifest row, Clinic/Marketplace flag mirrors.
5. Discovery: product appears in capability discovery API and Control Center flag list (all flags off) in TEST.
6. Auth: Passport sign-in works with a TEST staff user; tenant registered; permissions enforced (negative path: user without permission gets 403).
7. Provisioning: DB + RLS role created by generic reconcile; tenant isolation test passes (tenant B cannot read tenant A).
8. Entitlement and subscription: a TEST plan unlocks the product; removing the plan hides it; regional config (EG) read from manifest.
9. Messaging: one TRANSACTIONAL template sent through comms hub mock; quiet-hours rule honoured.
10. Observability: health, metrics, alert rule and one SLO present; failure injected and detected.
11. CI: product repo CI green alone; no workflow run in Marketplace, Provider Services, Clinic, Lab, Pharmacy, Dental or Radiology (Addendum scenario 18: "added without ecosystem-wide verification"). Evidence: Actions run list of every other repo shows zero new runs for that SHA.
12. Deploy to kx-test by tag via the reusable workflow; rollback to previous tag restores previous state; flag-off returns 404/disabled without touching other products.
13. Optional integration (marketplace listing, business mobile tile) behind manifest `consumers`; off by default.
14. Teardown: delete the registry file and repo; all generated fragments disappear; no residue in other repos (grep for `kx-synth` returns nothing).
15. Report numbers: repos touched, files changed per repo, new dependencies, minutes of CI per repo.

Targets to document and compare with today's Dental baseline:

| Metric | Dental baseline (MEASURED) | Target for synthetic product |
|---|---|---|
| Existing repos edited | 7 (plus out-of-repo AWS trust) | 0 existing code repos; 1 registry file (counted as a data repo) |
| Files edited in existing repos | at least 191 file touches in 12 commits | 1 added file |
| Hand-edited per-product enumerations | at least 9 locations (F3) | 0 |
| New dependencies | 14 vendored tarballs in Dental | 0 new; shared libs via one pin mechanism |
| Repos whose CI runs | at least contracts, clinic, marketplace, workspace (UNVERIFIED runs) | 1 (the product) |

## 6. Risks
- Registration drift: manual two-sided keys (Clinic and Marketplace copies) fail only when a parity test happens to run (`964603ac` was red on main).
- Contracts is a global serialization point: every product addition releases contracts and edits unrelated tests.
- Deploy scripts with `case` lists make a new product an edit of a shared host script that deploys all products (blast radius of a typo includes Clinic deploy). `@main` workflow reference adds floating risk (UNVERIFIED impact).
- Registry importing framework by relative sibling path (`manifests/common.ts:3`) breaks if repos move (ADR-107 already forced 14 registry rewrites).
- Out-of-repo AWS OIDC trust list is a manual, unreviewed step: UNVERIFIED.

## 7. Recommended next actions
| # | Action | Owner (proposed) | Priority |
|---|---|---|---|
| 1 | Design and ADR for PRM v1 as an additive KVF minor plus JSON schema and generator list | platform architect (Claude coordinator) | P1 |
| 2 | Contracts: stop per-file version assertions (single version test); generate `COMMS_PRODUCTS` and catalogue from product manifests | contracts owner | P1 |
| 3 | Workspace infra: generate compose, Caddy, tfvars lists, `kx-deploy.sh`/`kx-pg-reconcile.sh` cases from `deploy` manifest data; pin `kx-test-release.yml` by SHA | infra owner | P1 |
| 4 | Move `launch-block` scripts into one versioned package; derive launch-manifest rows | launch-gates owner (Clinic) | P2 |
| 5 | Unify lib pinning (`libs.lock.json` for Dental/Radiology, drop committed tarballs) | each product owner | P2 |
| 6 | Fix workspace registry to import the framework from a published package, add Dental and Radiology manifests | workspace registry owner | P2 |
| 7 | Build the disposable `kx-synth` example per section 5, publish onboarding guide with the measured numbers | DeepSeek or a Sonnet agent, reviewed by coordinator | P1 for example, P2 for guide |
| 8 | Document AWS OIDC step and automate via tofu variable per registry file | infra owner with founder gate | P2 |

## 8. Open questions
1. Which repo owns the registry directory (workspace or contracts)? Contracts is public and versioned, workspace holds infra.
2. Provider-services Dental commits were not attributed individually (rate-limit budget): is the dental-care module in provider-services a copy from marketplace or the new owner after the split?
3. Is `kiorly.dental` status `planned` in the service registry (comment in docker-compose.yml:149) still true? UNVERIFIED.
4. Should consumer-side keys in Clinic (36 dental flags) be generated, or does the "Clinic must not import sibling repo" rule require a pinned package instead?
5. PR-level counts: most onboarding commits were direct pushes with `[skip ci]`; accept commit-level counts as the baseline?
