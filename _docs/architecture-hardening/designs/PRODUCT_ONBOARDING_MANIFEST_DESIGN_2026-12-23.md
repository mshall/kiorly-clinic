# G1 design: manifest-driven product onboarding (PRM v1), files only

Status: DESIGN ONLY (no product code changed). Author: Claude (wave-3 agent W24), 2026-12-23. Reviewer: coordinator.
Inputs: `audits/AH-G1.md` (F1 to F7, touchpoint matrix rows 1 to 25), Addendum 01 scenario 18, `VerticalManifest` in `kiorly-radiology/packages/vertical-framework/src/manifest.ts:36-71`.
Labels: CODE-READ (taken from the audit's reads), DESIGN (proposal), UNVERIFIED. Nothing here is MEASURED or DEPLOYED.

## 1. Goal and rule
A new vertical is onboarded by ADDING files only: its own repo plus one registry folder `registry/products/<id>/`. No line of an existing product, shared service, contracts test or deploy script is edited. Everything that today enumerates products (audit F3, 9+ places) is generated from the registry, never hand-written.
Baseline to beat (MEASURED in audit): Dental edited 7 existing repos, at least 191 file touches in 12 commits, 2 gate-failure fix-ups.

## 2. Design in one picture
```
product repo (new)            registry repo (data only)            consumers (existing, unchanged code)
  manifest.prm.json  --PR-->  registry/products/<id>/prm.json  --> build-time generators (EP2)
  src, CI, Dockerfiles        validated by prm-validate (CI)        read a PINNED registry snapshot
                              snapshot = tag + sha256 digest        adopt via bot PR on their own cadence
```
Extension points (EP), the only ways a consumer learns about a product:
- EP1 manifest sections: product-owned data, extends `VerticalManifest` as a KVF minor (additive, optional sections).
- EP2 build-time generator: a script in the consumer or shared tooling turns registry data into a generated fragment (flag catalogue, comms products, compose, Caddy, tfvars, launch rows).
- EP3 data-driven dispatch: shell `case` and `for p in a b` lists replaced by a loop over registry-derived JSON.
- EP4 pinned remote catalogue: Clinic and Marketplace read remote-product flags and entitlements from the pinned contracts catalogue (parity test exists), not hand-copied keys.
- EP5 versioned shared package: copied scripts (launch-block) become one package with a SHA pin.
- EP6 infrastructure-as-data: tofu `for_each` over registry products (IAM trust, databases, services). Applying stays a founder-gated human step.

## 3. The 25 touchpoints and what replaces each edit
Class today from the audit (C config, A additive, E edit of existing code). "File added" is what the new product contributes.
| # | Touchpoint | Today | Replacement | File added by the product |
|---|---|---|---|---|
| 1 | Product repo | A | scaffold from template (`renderVerticalScaffold`) | whole new repo |
| 2 | Manifest and registry entry | E (hard-coded relative import `manifests/common.ts:3`) | registry loads `registry/products/*/prm.json`; framework imported as published package, not sibling path | `prm.json` |
| 3 | Flag catalogue | E (release + 15 to 20 test edits, F2) | EP2: catalogue and `generated/flags.ts` generated from `prm.contracts.flags`; per-file version asserts replaced by one `version.test.ts` (one-time migration M2) | none |
| 4 | Consumer flag mirrors (Clinic, Marketplace) | E | EP4: consumers import keys from pinned catalogue; parity test becomes generator output check | none |
| 5 | Control Center presentation | E/C | label and category data in `prm.flags[].labels` (ar, en, fr, es); Control Center renders from catalogue | in `prm.json` |
| 6 | Module-boundary registry (`module-contexts.ts`) | E | EP2: map generated from `prm.consumers.clinic.moduleContext`; absent means "remote product, no Clinic module" | none |
| 7 | Entitlements and plans | E | `prm.entitlements` plus `prm.plans[]` as data; Clinic plan seeds read them through EP4 when `consumers.clinic.entitlement` is declared | in `prm.json` |
| 8 | Regional subscription pricing | E | `prm.regions[].plans[]` price points as data (no hard-coded currency) | in `prm.json` |
| 9 | Passport audience and org claims | A + UNVERIFIED registration | `prm.auth.audience`, claims keys; account service loads audiences from registry snapshot (EP4) | in `prm.json` |
| 10 | Tenant provisioning (DB, RLS role, secrets) | E (shell `case`) | EP3: `kx-pg-reconcile.sh` loops over `prm.deploy.db` (`name`, `appRole`) | none |
| 11 | Event contracts | A + E (tests) | event schemas live in product folder `registry/products/<id>/events/*.schema.json`; contracts `src/events.ts` generated (EP2) | schemas |
| 12 | Messaging product key and templates | E | `COMMS_PRODUCTS` and template `products:` derived from `prm.comms` (EP2) | in `prm.json` + template files |
| 13 | Region and country | C | `prm.countries` (already in manifest) | in `prm.json` |
| 14 | Observability | A | `prm.observability` points to product `ops/alerts.yml`, SLO file; shared dashboard list generated | product files |
| 15 | CI | C | product `ci.yml` calls shared composite actions by SHA; no edit elsewhere | product file |
| 16 | Launch gates | E (5 places in `launch-manifest.json`) | rows generated from `prm.launch.gates` (EP2); `launch-block` scripts become package `@kiorly/launch-block` pinned by SHA (EP5, migration M4) | in `prm.json` |
| 17 | Deploy (compose, Caddy, mem, tfvars, `deploy.sh`) | E (about 7 files) | EP2 and EP3: fragments generated from `prm.deploy`; hand-written files include the generated directory | in `prm.json` |
| 18 | OIDC and AWS deploy role trust | out of repo, manual | EP6: tofu `for_each` over registry names the repo; `plan` is shown in the registry PR, `apply` stays a founder-gated step | none (plan diff only) |
| 19 | Rollback | C, but E to unwind 1 to 12 | registration is one folder: rollback is `git revert` of one registry commit; image rollback via `prm.deploy.rollback.previousTagsFrom` | none |
| 20 | Shared libs pin | C | single mechanism `libs.lock.json` by SHA; committed `vendor/*.tgz` retired (migration M5) | `libs.lock.json` |
| 21 | i18n bundles | A + E (Marketplace +81 lines) | product-owned bundles; consumers merge bundles listed in `prm.i18n` at build (EP2) | bundles |
| 22 | Marketplace and Provider module (optional) | A + E (`app.module.ts`) | optional; modules self-register through a `ProductModule` discovery list generated from `prm.consumers.marketplace`; default off | module in product-owned package |
| 23 | Business mobile screens (optional) | A | route list from `prm.consumers.businessMobile.routes` (EP2, Expo router file generated); default off | screens |
| 24 | Brand assets | A/C | `prm.brand.assets`; brand registry JSON generated from registry | SVGs |
| 25 | Traceability registries | E (generated) | already generated: regenerate in the registry repo, never hand-merged | none |
Result: 25 of 25 rows reduce to "file added" or "generated". Residual non-file steps: row 18 `apply` (human gate) and the bot adoption PRs in section 6.

## 4. Manifest schema (PRM v1, additive KVF minor)
Existing fields (`id`, `version`, `frameworkRange`, `status`, `organizationTypes`, `countries`, `permissions`, `capabilities`, `entitlements`, `featureFlags`, `navigation`, `widgets`, `marketplace`, `integrations`, `configSchemas`, `events`, `dependsOn`, `productKey`, `flagBindings`, `safety`) are unchanged. New optional sections:
```
prm: {
  schema: "prm/1",
  id: "kx-<slug>",                       // unique, lowercase, prefix owns flags/events/db/route
  owner: "<team or agent>", status: "SCAFFOLD|BUILD|BETA|GA",
  contracts: { flags: [{key:"<id>.enabled", default:false, labels:{ar,en,fr,es}, category}],
               events: ["events/<name>.schema.json"] },
  comms:     { productKey, templates: ["templates/*.json"] },
  auth:      { audience, claims: [] },
  deploy:    { serviceId, images:[{name, repo}], port, healthPath, route:{host, header:"X-Kx-Service"},
               db:{name, appRole}, memLimit, profiles:["test"], rollback:{previousTagsFrom:"release.env"} },
  consumers: { clinic?:{entitlement, moduleContext}, marketplace?:{serviceTypes}, businessMobile?:{routes} },
  launch:    { gates:[{id, owner}] }, observability:{alerts, slos, dashboards},
  i18n: { bundles }, brand: { assets }, regions: [{country, plans:[{id, price, currency}]}]
}
```
Rules enforced by schema: flags default false; every key, event, db, route and productKey starts with `<id>`; no secret-shaped values (secrets are references only); `consumers.*` absent means off; `status` below `BETA` excludes the product from Clinic, Marketplace and mobile generators; `schema` bump is the only breaking change (major plus mailbox note).

## 5. Validation in CI (job `prm-validate`, in the registry repo, required via `ci-required`)
Runs only for changes under `registry/**`; product repos run it as a reusable check on their own manifest.
1. JSON Schema plus KVF `validate.ts` plus the conformance suite (all existing, unweakened).
2. Uniqueness across the whole registry: `id`, `serviceId`, `port`, `db.name`, `route.header`, `productKey`, flag and event prefixes.
3. Additive-only gate: the PR diff may contain only added files under `registry/products/<new-id>/`; any modified or deleted existing file fails (CODEOWNERS plus a diff-filter script). Modifying an existing product is a different, owned change.
4. Generator determinism: run every EP2 generator twice; outputs byte-identical and committed outputs in the consumer snapshot equal fresh output.
5. Safety scans: existing naming gate (old brand word), secret scan, no real data patterns, flags all default off.
6. Dry-run integration: generated compose, Caddy and tfvars fragments pass `docker compose config`, `caddy validate`, `tofu validate` using the pinned tool images (no apply, no TEST contact).
7. Blast-radius report in the PR: list of consumers that will see a change at their next bump (informational, not a gate).
Failure messages name the file and rule so registration is not discovered by an unrelated red test (audit F1).

## 6. Adoption without ecosystem-wide verification
- The registry publishes an immutable snapshot (`registry-vN` tag plus sha256). Consumers pin the snapshot, as they pin shared libs today.
- Onboarding a product publishes a snapshot but does not run any consumer CI. A bot opens a bump PR in each consumer; that PR is classified by the normal change classifier, so only affected consumers verify, on their own schedule.
- The new product reaches TEST through the deploy host: `kx-test-release.yml` (pinned by SHA, migration M3) reads the snapshot named in `release.env`. Existing products' image tags and fragments are unchanged because their generated fragments do not differ (checked by determinism gate 4).
- Safety: an unadopted product is invisible to a consumer; a bad snapshot is reverted by pointing the pin back (one line in `release.env`).

## 7. One-time migrations (these DO edit existing code, once, then never again per product)
| ID | Change | Repo | Owner |
|---|---|---|---|
| M1 | PRM sections added to KVF as optional minor; publish framework as package | radiology (KVF) | KVF owner |
| M2 | contracts: single `version.test.ts`, generate catalogue, `COMMS_PRODUCTS`, `events.ts` from registry | contracts | contracts owner |
| M3 | workspace infra: generate compose, Caddy, tfvars lists; loops replace `case`; pin `kx-test-release.yml` by SHA | workspace | infra owner (DeepSeek paths excluded until released) |
| M4 | `@kiorly/launch-block` package, launch rows generated | Clinic and product repos | launch-gates owner |
| M5 | `libs.lock.json` for Dental and Radiology, drop tarballs | those repos | product owners |
| M6 | backfill `registry/products/` for existing products (clinic, lab, pharmacy, radiology, dental) and prove generated output equals today's hand files | registry | coordinator |
M6 is the safety net: each generator must reproduce current hand-written output byte for byte before any hand file is deleted. Order: M1, M6 (shadow), M2 to M5, then delete hand lists. Aligns with Decision 12 Option E shadow phase; no step starts before the separation `SEPARATION VERIFIED` marker.

## 8. Disposable synthetic walk-through (`kx-synth`, no real product)
No patient data, TEST only, no pilot or prod, no AWS apply.
1. Scaffold `kx-synth` from the repo template (status SCAFFOLD, flags off), create `manifest.prm.json` from the example: one flag `kx-synth.enabled`, one event, one TRANSACTIONAL template, db `kx_synth`, port from the free range, EG region, one TEST plan.
2. Open a registry PR adding only `registry/products/kx-synth/`. `prm-validate` goes green; negative runs prove red for: duplicate port, flag without prefix, modified existing file, secret-shaped value.
3. Merge; registry snapshot published; generated fragments appear only in the snapshot artifact.
4. Deploy host run on TEST with the snapshot: DB and role created by the generic loop, route answers with the flag off (404 or disabled), flag on returns health.
5. Sign in with a TEST staff user (Passport audience from registry): permission-less user gets 403; tenant B cannot read tenant A.
6. Send the template through the comms hub mock; quiet-hours honoured.
7. Roll back: revert pin to previous snapshot; `kx-synth` route disappears, other products unchanged (their fragments byte-identical).
8. Teardown: delete the registry folder and repo; `grep -r kx-synth` across all pre-existing repos returns nothing.
Sizing target versus Dental: existing repos edited 0 (Dental 7); hand-edited enumerations 0 (Dental 9+); files added in registry about 4 to 6; consumer CI runs triggered by the onboarding commit 0.

## 9. Acceptance test for scenario 18 ("disposable synthetic product added without ecosystem-wide verification")
Executable spec `scenarios/18-synthetic-product.spec` (skeleton owned by W32). Pass only if ALL hold, each with command output as evidence:
1. Inventory baseline: `gh api repos/mshall/<r>/actions/runs?per_page=1` and `git rev-parse origin/main` recorded for Clinic, Marketplace, Provider Services, Pharmacy, Lab, Dental, Radiology, contracts, workspace, account, business-mobile before the run.
2. Diff scope: `git diff --stat <baseline>..origin/main` in every pre-existing repo is empty, except the registry repo where `git diff --name-status` shows only `A registry/products/kx-synth/**`.
3. Run isolation: for the registry merge SHA and the product repo SHA, `gh api .../actions/runs?head_sha=<sha>` returns runs only in those two repos; zero new runs in every other repo during the window (window plus 30 min).
4. Gates: `prm-validate` green on that exact head; negative cases (section 8 step 2) red for the stated reason, not for another.
5. Functional: section 8 steps 4 to 7 pass on TEST (or on the local compose stack if TEST lock is held; label which).
6. Generator proof: fragments for all existing products byte-identical before and after (determinism gate).
7. Teardown: grep across all pre-existing repos and the registry for `kx-synth` is empty; baseline run list unchanged.
8. Report: repos touched, files added, CI minutes per repo (product + registry only), wall-clock from first commit to green TEST smoke. Target: zero existing repos edited; time budget set after the first measured run, not before.
Fail conditions: any non-additive path, any existing-repo run, any hand-edited enumeration, or a generated fragment differing for another product.
Not proven by 18: adoption by consumers via bot PRs (separate evidence: one bump PR per consumer, classified and green on its own CI), and a real product's business logic.

## 10. Risks and open decisions
| # | Item | Proposal |
|---|---|---|
| 1 | Registry home: workspace (infra) or contracts (public, versioned) | recommend a new data-only folder in workspace, published as snapshot tarball; founder or coordinator to decide (audit open question 1) |
| 2 | Registry becomes a new global serialization point | additive-only gate, one folder per product, snapshots pinned by consumers, so no consumer waits on it |
| 3 | Generators drift from hand files before M6 proves parity | shadow mode only; hand files remain authoritative until byte-equal |
| 4 | AWS trust apply needs a human | stays a founder gate; the plan diff is attached to the registry PR |
| 5 | Public repos: registry must hold no secrets or findings | schema forbids secret values; scan in gate 5 |
| 6 | Clinic rule "must not import sibling repo" | satisfied: EP4 uses the pinned package, not a sibling import |
| 7 | UNVERIFIED: Passport audience registration and observability dashboards registry | confirm owners before M2 |
Next steps after review: ADR for PRM v1, then M1 and M6 shadow as separate small PRs; G1 proof (the section 9 run) stays blocked until separation is verified.
