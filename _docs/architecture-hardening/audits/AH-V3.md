# AH-V3: change-detection inventory and classifier design input

Audit date 2026-12-23, read-only. Sources: workflow files fetched with `gh api repos/mshall/<repo>/contents/...` (current main), the `kiorly-workspace` composite actions at pin `88d1e5c7` (provider, backend-components) and `48179f42` (clinic), `gh pr list --state merged --limit 60`. Local copies of everything are under the session scratchpad `wf/` and `data/`.

## 1. Scope

Four repos: `kiorly-marketplace`, `kiorly-provider-services`, `kiorly-clinic`, `kiorly-backend-components`. Question set: how is a change classified today, what is skipped, how do aggregates treat skips, does doubt fall back to full. Then a draft classifier ruleset measured on the last merged PRs, with traps and negative tests. Not covered: AH-B1/B3/B4/B6/B7/B9. I did not read `kiorly-workspace` tests for the shared actions (see Open questions).

## 2. Findings (ranked)

### F1. Four repos, three different mechanisms, none category-aware (CODE-READ)

| Repo | Mechanism | Output | Skips | Aggregate |
|---|---|---|---|---|
| marketplace `ci.yml:127-160` | `changes` job runs `.github/ci/changed-zones.mjs` on the PR file list from `gh api pulls/N/files`. Own JS, import-graph aware | `scope` (`full`, `docs-only`, `mobile-only`, `partial`) plus 5 booleans `integration, mobile, web, playwright, site_audit`, plus `skip_suites` list | integration suites (per suite), mobile, web-apps, playwright-hermetic, site-audit | `ci-required` (`ci.yml:663-684`) runs `.github/ci/aggregate.sh` |
| provider `ci.yml:22-34, 180-190` | workspace composite `changes` (git diff + one regex) | one boolean `code` | every job except `changes` and `gitleaks` (tree-gate, no-copies, typecheck, unit, integration, widget-e2e, build-and-boot-smoke) | workspace composite `aggregate` with `docs-only` flag |
| backend-components `ci.yml:13-110` | same composite, regex `^(README|CONTRIBUTING|CHANGELOG)\.md$|^docs/` | `code` | tree-gate, typecheck, unit, pack-and-boot-proof, package-guards, consumer-guard | same composite aggregate |
| clinic `ci-test.yml:22-45` plus `ci-test-reusable.yml` | same composite (pin 48179f42), regex `^_docs/LLM_HANDOFF\.md$|^_docs/agent-mailbox/` | `code` | four inputs (`run_integration`, `run_e2e`, `run_web_unit`, `run_api_unit`) only; migrate, seed, typecheck, passport gate, kit check, secret scan always run | no aggregate: single required check `CI test / CI test`, so a skipped step cannot be "unexpectedly skipped" |

Clinic path-filtered workflows (`launch-gates.yml:8`, `pr-synth-build.yml:8`, `infra-plan.yml:9`) and marketplace `infra-plan.yml:9`, `cross-browser.yml:6` use trigger-level `paths:`; they are not in any aggregate (a missing run is not a failure) (CODE-READ).

Of the 17 categories in Addendum 01 section 4, only "documentation" exists in 3 repos; marketplace additionally has "mobile-only" and a module-import-graph "partial". No repo has translation, styling, contract, database, auth, payments, clinical or cross-service as a classifier output. Nothing computes a class (no integration impact / low / medium / high / unknown) as Decision 12 section 3 requires.

### F2. Marketplace is the only classifier with real fallback and a tested aggregate (CODE-READ)

- Fallback to FULL: not a pull_request, `gh api` failure, empty file list, node failure (the `if a && b && c; then ... else full` chain, `ci.yml:148-155`), 3000+ files (`changed-zones.mjs:54`), any path outside `apps/api/src/<module>/`, `apps/api/test/*.int.spec.ts`, `apps/mobile/` (`:81`), any SHARED-zone or unclassified module (`:77-78`), any file touching `.github/` (including the classifier itself). Push to main always full (`ci.yml:148`).
- Scanner suites (read files or named route/openapi/inventory/naming/flag/boundar/roles/well-known) never skipped (`:41`).
- Aggregate `aggregate.sh`: ALWAYS jobs must be `success`; SELECTABLE jobs must be `success` if selected, and exactly `skipped` if not selected (`aggregate.sh:13-25`); missing job result = "missing" = fail; `changes` itself is ALWAYS so a failed `gate` (which skips `changes`) fails the aggregate. `test-aggregate.sh` runs inside `changes` (`ci.yml:142`). This matches Decision 12 section 7 ("legitimate skips explicitly authorized by the tested classifier").
- Gap: the aggregate only compares selection with outcome, not "selection is at least what the risk class requires". An empty or missing `changes` output makes `sel != true`, so the selectable job is expected to be skipped and the aggregate passes. Mitigated because the job `if:` uses the same output; to harden, the aggregate should require a non-empty `scope` (UNVERIFIED that this ever happens; CODE-READ that nothing prevents it).

### F3. Provider, backend-components, clinic aggregate/polarity differences (CODE-READ)

- Workspace `aggregate` accepts any `skipped` result whenever `docs-only=true` (`aggregate/action.yml:29`). Provider and backend-components compute `docs-only: needs.changes.outputs.code != 'true'` (`provider ci.yml:190`, `backend ci.yml:110`). That polarity is FAIL-OPEN for an empty or missing `code` output (empty != 'true' is true). Clinic uses `code != 'false'` for run_* (`ci-test.yml:42-45`), which is fail-safe. Only the `changes` job result itself (failure/cancel) protects the first two. Recommend one polarity everywhere: run unless output is exactly `false`.
- The composite `changes` is binary docs-vs-code; no knowledge of the kind of code.

### F4. Docs-only on main push in provider and backend-components (CODE-READ)

Marketplace runs everything on push to main. The composite `changes` handles `push` (`PUSH_BEFORE`, `changes/action.yml:36`) and both repos trigger on `push: main`, so a docs-only main push skips tree-gate, typecheck, unit, integration etc. The CI speed rule says main, release and deploy paths always run the full suite. Whether main docs-only skipping is intended is a policy question (Open questions); the deploy workflows chain off `ci` (marketplace comment `ci.yml:12-13` describes workflow_run), so a skipped-but-"successful" ci run on main is a green ci for deploy.

### F5. Fallback to full on doubt: present, but only at the "cannot compute" level (CODE-READ)

Composite `changes`: unknown event, no base, base not fetchable, diff failed, empty diff each emit `code=true` (`changes/action.yml:37-42`). Marketplace: as F2. There is no path for "ambiguous/incomplete" classification because there is no confidence concept; e.g. file list cut at GitHub's 100 files in `gh pr list --json files` (not used by CI, but note for any script copying that approach): 8 of 60 marketplace PRs are truncated there (MEASURED, `changedFiles > len(files)`).

### F6. MEASURED distribution: classification would skip very little on today's PR population

Population: marketplace last 60 merged PRs (2026-12-19 to 12-21), provider last 49 merged (provider has only 49 merged PRs in total; 2026-12-21 to 12-22). Both populations are dominated by the separation programme (shared libs, boundaries, ports, migrations). Very likely not representative of steady-state traffic.

A. What the EXISTING marketplace `changed-zones.mjs` decides, run against each PR's file list on a local checkout at `12116eb5` (Dec 20, so the zone map and graph are approximate; the 8 truncated PRs not run) (MEASURED):

| scope | PRs of 60 |
|---|---|
| full | 49 |
| partial (235 of ~900 suites skipped) | 2 (#463, #433) |
| docs-only | 1 (#416) |
| not evaluated (>100 files, truncated list) | 8 (real CI paginates; treat as full-likely) |

B. Existing provider rule (`^(README|CONTRIBUTING|CHANGELOG)\.md$`): 0 of 49 PRs docs-only (MEASURED). With a broader `docs/*.md` rule: 2 of 49 (#22, #51).

C. My draft ruleset (below), PR = highest-risk category among its files, truncated PR = unknown (MEASURED, scripts in scratchpad `data/classify.py`; keyword heuristic, so numbers are indicative not final):

| Highest category per PR | marketplace (60) | provider (49) |
|---|---|---|
| documentation only | 1 | 2 |
| translation only | 0 | 0 |
| styling only | 0 | 0 |
| test only (new category, see F8) | 0 | 5 |
| isolated frontend | 0 | 0 |
| isolated backend / local business logic | 0 | 2 |
| any HIGH category (shared, contract, database, infra, auth, authz, payments, clinical, cross-service, deployment) | 44 | 38 |
| unknown (8 truncated plus 7 with unmatched paths in marketplace; 2 in provider) | 15 | 2 |
| PRs touching at least one HIGH-category file | 59 (98%) | 40 (82%) |

File-level counts, marketplace (1698 files in the 52 non-truncated plus capped lists): local business logic 258, shared component 247, cross-service 219, clinical 176, database 128, infrastructure 124, test-only 102, authentication 97, documentation 92, contract 64, authorization 53, payments 50, isolated frontend 37, translation 26, deployment 12, unknown 13. Provider (202 files): test-only 52, shared 37, payments 27 (mostly `test/fixtures/pay/*`), local business logic 21.

Reading: on this population, classification gives at most about 2 to 5% of PRs a lower tier than FULL. The gain from a smarter classifier will not come from docs/translation/styling; it comes from (a) test-only PRs (provider 5 of 49, 10%), (b) per-suite selection for module-local changes (marketplace partial, exists), (c) pin-only `libs.lock.json` bumps (25 of 49 provider PRs touch `libs.lock.json`, MEASURED) which need a consumer-impact check rather than FULL, and (d) cheaper FULL (sharding, caching), which AH-B7 covers. Do not oversell the classifier.

### F7. False-low-risk traps (ranked by exposure)

1. **Renames hide the old path (MEASURED).** `git diff --name-only` with default rename detection printed only the destination for a `prisma/migrations/1/migration.sql` renamed to `docs-note.md` (scratch repo; `--no-renames` printed both). The composite `changes` uses plain `git diff --name-only "$base" HEAD` (`changes/action.yml:41`) so a source file renamed into the docs regex path (backend-components `^docs/`, clinic `_docs/agent-mailbox/`, default `(^|/)[^/]+\.md$`) deletes code unseen. The marketplace path uses the GitHub pulls files API `.filename` only and ignores `previous_filename` (`ci.yml:150`, `jq '.[].filename'`). Fix: always list both sides (`--no-renames`, or add `previous_filename`).
2. **Default docs-regex is dangerously broad (CODE-READ).** Composite default `(^|/)[^/]+\.md$|^docs?/|^_docs/` classifies any `.md` anywhere and anything under `docs/` or `_docs/` (generated JSON, route inventories, fixtures) as docs. backend-components overrides to `^docs/` (whole tree). Clinic notes "all other _docs files that tests read run everything" (`ci-test.yml:19`) but the regex is the only enforcement.
3. **Generated and consumed documents under docs paths (MEASURED existence).** Marketplace: `Docs/recovery/NAMING_INVENTORY.md` plus `naming-inventory.json` changed in 15 of 60 PRs (25%), `Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json` in 2, `Docs/recovery/D_AUTHZ_MATRIX.{csv,md}` is generated by a test (`authz-matrix.int.spec.ts:20`), `Docs/help/articles` and `scenarios` are read by `help-acceptance.int.spec.ts:11-12`. Provider: `docs/ROUTE_SCAN.md`, `docs/BRIDGE_REGISTER.json|md`, `docs/DATA_OWNERSHIP.json` are read by `scripts/bridge-register.mjs` and `scripts/data-ownership-check.mjs` (CODE-READ via CI step names). Marketplace `isDoc` accepts only `.md` under `Docs|requests` and root, so a `NAMING_INVENTORY.md`-only edit would still be docs-only (CODE-READ `changed-zones.mjs:63`); scanner suites cover it today, but it is a "generated source", Addendum names those explicitly.
4. **Lockfiles and pins.** `package-lock.json` / `apps/mobile/package-lock.json` / `libs.lock.json` (MEASURED: 6 marketplace and 25 provider PRs). Marketplace treats them as global path = full (good). Provider: they count as code (not docs) = full, but the classifier would have to call this "shared component" or "dependency" and, if a consumer-impact analysis ever lowers it, must verify the pinned content hash.
5. **Zone-local does not mean low risk.** Marketplace partial selection is purely by zone and import graph (`changed-zones.mjs:75-107`); a change inside a MARKETPLACE-zone `commissions`, `lab`, `imaging` or `homecare` module can skip unrelated integration suites while being payments or clinical data by Addendum. Dynamic wiring (Nest DI tokens, event bus/outbox topics, DB triggers) is not in the static import graph (file comment admits "a heuristic beyond it"). Today this is safe only because main runs everything.
6. **Test-only is not low risk if the test is a gate.** Edits to `*.unit.spec.ts` count as module source in marketplace (`:75`); an edit that weakens a naming, flag, MFA, boundary or authz spec is a gate change.
7. **Truncated or huge file lists.** CI paginates; any ad hoc classifier using `gh pr list --json files` sees only the first 100 files (MEASURED 8 of 60).
8. **`mobile-only`** (`changed-zones.mjs:56, 83`) includes `apps/mobile/eas.json`, `app.json`, `package-lock.json` (build and release config of the mobile app) and skips integration entirely. Acceptable for API, but mobile release config is deployment category.
9. **Mode, symlink, submodule, binary, deletion-only changes** are invisible to path logic (UNVERIFIED which of these the actions handle; none handled explicitly).
10. **Classifier self-edit.** Marketplace covers it (`.github/` is global). Provider/backend/clinic: workflow files are not docs so they run full; the workspace action is pinned by SHA, good.
11. **Pin lag.** Clinic pins `changes@48179f42`, provider and backend `88d1e5c7`; changing the action means 3+ pin bumps, each a PR.

### F8. Draft category and path/content ruleset (design input)

Principles: classify per file, never per PR directory glob; PR class = highest-risk file; any file with no rule = `unknown`; both sides of a rename; truncated, errored or incomplete input = `unknown`; every rule that lowers risk below FULL needs a content check or graph proof, not a path alone.

| Category | Path rule (examples) | Content or graph condition needed to stay low |
|---|---|---|
| documentation | `*.md` under `Docs/`, `docs/`, `requests/`, root; `README|CHANGELOG|CONTRIBUTING` | not in an explicit `generated-or-consumed` manifest (NAMING_INVENTORY, D_AUTHZ_MATRIX, ROUTE_SCAN, BRIDGE_REGISTER, DATA_OWNERSHIP, `Docs/help/**`); not a rename from a non-doc path; no change in `_docs` files read by tests |
| translation | `**/i18n/**`, `locales/**`, `*.po`, `messages.*.json`, `docs/i18n-*` | JSON key set unchanged, placeholder tokens (`{x}`, `%s`) unchanged, no executable content; RTL/ar keys included |
| styling | `*.css|*.scss`, style-only module files | no `url(` to new hosts; token files (design tokens) are shared component |
| test-only (proposed addition) | `apps/*/test/**`, `*.spec.ts` outside gate specs | not on the gate-spec list (naming, flag, MFA, boundary, authz, money-coverage); no fixture under `pay/` |
| isolated frontend | `apps/{web,mobile,ops,widget}/src/**` | no import from shared libs or auth/pay modules; not under a payments/clinical folder |
| isolated backend | `apps/api/src/<module>/**` with module zone MARKETPLACE/PROVIDER | reverse import closure within the same zone only AND not in a sensitive keyword set |
| local business logic | same, with importers in the zone | run affected suites plus scanners (current behavior) |
| shared component | SHARED-zone modules, `apps/api/src/common|prisma/**`, `libs.lock.json`, `package.json`, lockfiles, design tokens, files directly under `apps/api/src/` | FULL; later consumer-impact analysis may lower |
| contract | `apps/api/openapi/**`, DTOs, `Docs/*INVENTORY*.json`, `docs/BRIDGE_REGISTER.json`, route maps, event schemas | FULL plus contract tests (Decision 12 section 4) |
| database | `prisma/**`, `*.sql`, migrations, table ownership maps, seed files | FULL plus migration job |
| infrastructure | `infra/**`, `platform/**`, Dockerfiles, `docker-entrypoint*`, `.github/ci|actions|workflows`, `tools/`, `scripts/` | FULL plus infra-plan |
| deployment | `deploy*.yml`, `release.yml`, CDK/tofu, env examples, EAS config | FULL; never skipped |
| authentication | modules/paths matching auth, passport, identity, mfa, session, jwt, cognito, idp, oidc, passkey, step-up | FULL |
| authorization | role, rbac, permission, abac, guard, policy, authz, entitlement, control-plane, flag snapshot | FULL |
| payments | pay, commission, billing, invoice, psp, settlement, refund, payout, ledger, wallet, pricing, `test/fixtures/pay/**` | FULL plus money-coverage gate |
| clinical data | patient, medical, prescription, erx, encounter, records, empi, lab, imaging, radiology, dental, pharmacy, nursing, homecare, vitals | FULL plus PHI/tenant checks |
| cross-service integration | `service-ports`, `provider-ports`, `marketplace-bridge`, `boundaries/**`, webhooks, outbox, two-service tests | FULL plus two-service smoke (Decision 12 section 5) |
| unknown | anything else, truncated lists, classifier error, renamed-from unknown | FULL |

Keyword rules over-classify (e.g. `lab` also matches "label"); real implementation should key on directory segments and the module table (`apps/api/boundaries/classification.json`, `table-ownership.json`), not substrings. My crude run leaves 13 marketplace files unknown (`.dockerignore`, `apps/*/README.md`, `.cursor/rules`, `apps/mobile/app.config.ts`, `Docs/assets/*.svg`): they should get explicit rules, which is exactly what an `unknown`-first classifier should force.

## 3. Risks

- Fail-open polarity on empty `code` output in provider and backend-components aggregates (F3).
- Rename-blind file lists (F7.1) can classify source or migration deletions as docs.
- Docs-only skipping applies on main push in provider and backend-components, unlike marketplace and the stated CI speed rule (F4).
- Zone/import-graph selection ignores risk category (F7.5); a new classifier must layer category rules on top, not replace it.
- Low payoff on the current PR mix (F6): risk of building a large classifier for a 2 to 10% share. Test-only and pin-only categories matter more than docs/translation/styling.
- Four implementations (JS script, shell composite, two inline regexes): a new classifier must be one shared tested component (founder shared-components rule), not a fifth copy.

## 4. Recommended next actions

| # | Action | Proposed owner | Priority |
|---|---|---|---|
| 1 | One shared classifier (JS, in `kiorly-workspace` CI library or `kiorly-backend-components` tools), reusing marketplace `changed-zones.mjs` ideas: input = file list with both rename sides, output JSON `{class, categories[], required_jobs[], reasons[], confidence}`; `unknown` on any anomaly | CI-speed lane owner | P0 |
| 2 | Fix polarity in provider and backend-components (`docs-only` only when `code == 'false'`), and make the composite emit and require a non-empty value; add rename-safe listing (`--no-renames` or both filenames) | CI-speed lane owner (action) plus repo owners (pin bump PRs) | P0 |
| 3 | Add a generated-or-consumed docs manifest per repo; stop using the default broad regex | marketplace, provider, backend owners | P0 |
| 4 | Aggregate contract: ci-required receives the classifier's `required_jobs` and asserts every required job `success`, every other job `skipped` or `success`, and that `required_jobs` is a superset of the minimum for the class (table in F8). Port marketplace `aggregate.sh` plus `test-aggregate.sh` to the shared library | CI-speed lane owner | P0 |
| 5 | Decide docs-only skipping on main push (F4) | founder or coordinator | P1 |
| 6 | Add `test-only` and `pin-only` (lockfile or `libs.lock.json` with consumer-impact) categories; measure again on a larger window | CI-speed lane owner | P1 |
| 7 | Add category layer over the zone graph in marketplace (sensitive modules disable partial skipping or require named suites) | marketplace owner | P1 |
| 8 | Run the classifier in shadow mode (report only, `FULL` still enforced) for 20 or more PRs per repo, compare with what FULL found | CI-speed lane owner | P1 |

## 5. Negative-test cases the classifier must pass

Each case: input file list (and metadata) => expected class and required jobs. Run as unit tests plus aggregate tests.

1. Only `docs/x.md` where `x.md` was renamed from `apps/api/prisma/migrations/1/migration.sql` => not documentation; database; FULL.
2. Rename `apps/api/src/pay/foo.ts` to `Docs/foo.md` => payments or shared; FULL.
3. Only `Docs/recovery/NAMING_INVENTORY.md` or `docs/ROUTE_SCAN.md` or `Docs/recovery/D_AUTHZ_MATRIX.md` => generated/contract, never docs-only.
4. `Docs/help/articles/*.md` change => scanner help-acceptance suite required.
5. `docs/BRIDGE_REGISTER.json` or `docs/DATA_OWNERSHIP.json` only => contract/cross-service; bridge-register and data-ownership checks required.
6. `docs/anything.json` / any non-markdown file under a docs path => not documentation.
7. `README.md` plus `package-lock.json` => shared component; FULL.
8. `libs.lock.json` pin bump alone => shared component; FULL (until consumer-impact proven); content-hash change checked.
9. Locale JSON with an added key, or a removed key, or a changed `{placeholder}`, or a value containing HTML/script => not translation-only.
10. `*.css` that adds `@import url(` => not styling-only.
11. Change to `apps/api/src/commissions/*` or `pay/*` that is import-graph isolated => payments; money-coverage required; no suites skipped.
12. Change in `lab`, `imaging`, `dental`, `pharmacy`, `patient` modules => clinical data; tenant/PHI checks required.
13. Change to a `*.unit.spec.ts` that edits a naming, flag, MFA, boundary or authz gate spec => gate change; FULL.
14. `apps/api/boundaries/classification.json` or `service-route-map.json` => cross-service; FULL.
15. `openapi/*.json`, DTO file, event schema => contract; contract tests required.
16. `.github/workflows/*.yml`, `.github/ci/*`, the classifier file itself, Dockerfile, `docker-entrypoint.mjs`, `eas.json`, deploy/release/tofu files => infrastructure/deployment; never skipped; classifier self-edit forces FULL.
17. Empty file list, 3000+ files, truncated list (`changedFiles` > listed), API error, base not fetchable, unknown event, detached HEAD, shallow clone missing the base => FULL with reason.
18. Deletion-only PR, mode-only change (`chmod +x`), symlink, submodule pointer, binary file => not low; unknown or higher.
19. Path with case difference (`Docs` vs `docs`), `..` segments, leading `./`, spaces, non-ASCII (Arabic) filenames, a file literally named `README.md` inside `apps/api/src/auth/` => classified by directory, not by name.
20. File matching two categories (doc under `apps/api/prisma/`; `.md` inside `apps/api/src/auth/`) => highest-risk wins.
21. Mixed PR: one docs file plus one unknown file => unknown; FULL.
22. Unrelated product: change in one product repo must not select platform-wide jobs (the Addendum's other direction); positive test.
23. Aggregate: classifier says FULL but a mandatory job is `skipped`, `cancelled`, missing => ci-required fails; classifier says docs but `changes` output is empty => fail; `changes` failed => fail; classifier output missing `required_jobs` => fail.
24. Aggregate: lower class run on a push to main or a release/deploy ref => forced FULL.
25. Shadow-mode drift test: for 20+ historical PRs, class never lower than the class assigned by the table above (golden file).

## 6. Open questions

1. Is skipping heavy jobs on a docs-only push to main in provider and backend-components intended (F4), given the CI speed rule that main always runs full?
2. Do tests exist for the workspace `changes` and `aggregate` composites in `kiorly-workspace` (I did not read them; marketplace has `test-aggregate.sh`)?
3. Should test-only be an Addendum category extension, or fold into "local business logic"? On the provider population it is 10% of PRs.
4. Which docs are "consumed" (read by tests/scripts) in clinic `_docs`? Only `LLM_HANDOFF.md` and `agent-mailbox/` are treated as docs today; I did not audit clinic tests.
5. Marketplace measurement used a stale checkout (`12116eb5`, Dec 20); rerun against the PR base commits for exact numbers if the founder needs them as operational proof.
