# Migration Hub traceability gap list against the Hub CI baseline (28 Dec 2026, queue row Q-209)

Author: cursor (Migration Hub stream owner from 28 Dec 2026, successor of the abandoned MH-PARENT claim). Docs only: no code, no Hub edit, no deploy, no flag, no gate.

## Baseline (what "in CI" means here)

| Item | Value | Label |
|---|---|---|
| Hub `origin/main` head | `78a1e1304d55fdf90add4a3555f2640b2dc2c527` (`docs(agents): add AGENTS.md ... (#14)`) | MEASURED (`git fetch`) |
| Last green CI run on Hub `main` | run `51624281321`, success, 24 Dec 2026 16:24Z, commit `86df4d5` (PR 24) | MEASURED (`gh run list --branch main --limit 5`) |
| Code drift green run to head | `git diff --stat 86df4d5 78a1e13` = `AGENTS.md` only (29 lines); code identical to the green run | MEASURED |
| CI since 24 Dec | none: Hub converted to private with GitHub Actions disabled (W327, 26 Dec); merges need governed local CI evidence | CODE-READ (claims table W327 row) |
| CI workflow | `.github/workflows/ci.yml`: job `unit` = `npm install`, `npm run typecheck`, `npm run test:architecture`, `npm run test:unit` with a throwaway Postgres 18 service (`MH_REQUIRE_DB_SMOKE=1`); `ci-required` aggregate; `security-scan.yml` weekly only | CODE-READ |
| Unit test discovery | `scripts/run-unit-tests.mjs`: every `*.node.test.ts` under `packages/`, `apps/`, `tests/`, `scripts/` (so every test file on main is in CI) | CODE-READ |
| Typecheck scope | `tsc -p packages/migration-core/tsconfig.json` and `tsc -p apps/migration-api/tsconfig.json` only. Through imports this also covers `country-policy-sdk`, `execution-provider-sdk`, `security-policy`, `target-adapter-sdk`. NOT typechecked: 13 packages (`agent-protocol`, `cloud-browser-rpa`, `connector-sdk`, `connector-studio`, `connectors-backup`, `connectors-database`, `deployment-profiles`, `execution-router`, `i18n-catalogue`, `mapping-studio`, `migration-intelligence`, `ops-analytics`, `switch-program`), 2 apps (`browser-execution-worker`, `migration-web`) and `tests/**` (tests run under `tsx`, which strips types without checking) | CODE-READ (import graph; `tsc` not run) |
| Requirement sources | Hub `_docs/ACCEPTANCE_GATES.md` (gates A to AO), `_docs/WAVE_A_BASELINE_2026-12-16.md` and `_docs/HANDOVER_MH_PARENT.md` (F01 to F10), G01 S13 capability cores (Hub PRs 21, 22, 24; row detail private, grouped by capability here), `_docs/WORK_QUEUE.json` (M01 to M32, U01 to U32, SW01 to SW32) | CODE-READ |

Anchors are `path:line` at Hub `78a1e13` unless marked Clinic (Clinic `origin/main` `c17e13a52`). "TC" = covered by `npm run typecheck`. Gap values: OK, missing code, missing test, test not in CI, EXTERNAL_BLOCKED (not a queue row), NOT STARTED (queued by design). All rows CODE-READ unless marked MEASURED.

## A. Acceptance gates (`_docs/ACCEPTANCE_GATES.md`)

| Row | Code anchor | Test anchor | TC | Gap | Follow-up |
|---|---|---|---|---|---|
| A independence | `package.json` script `test:architecture` | `tests/architecture/independence.node.test.ts:25`; `apps/migration-api/src/independence.node.test.ts:8` | no (tests/) | OK | - |
| B Clinic extraction | Clinic `apps/api/src/migration-hub/migration-hub.service.ts:131` (`mhMigrationJob.create`, Clinic still a second writer) | none (no single-writer guard) | n/a | missing code (Hub delegate client, handover step 2) | Q-332 |
| C independent persistence | `apps/migration-api/prisma/schema.prisma:14`, `apps/migration-api/src/prisma/db.ts:9`; served API has no DB reference (`http-app.ts`, `job-journal.core.ts`: 0 hits) | `apps/migration-api/src/prisma-smoke.node.test.ts:26` (in CI with Postgres) | yes | missing code (served job store is not database-backed) | Q-329 |
| D shared authz | `packages/security-policy/src/token-scope-authz.core.ts:78` | `packages/security-policy/src/token-scope-authz.node.test.ts:24` | yes | OK (fixture tokens); live identity provider EXTERNAL_BLOCKED | - |
| E target product SDK | `packages/target-adapter-sdk/src/target-adapter-sdk.core.ts:5`, `product-adapters.scaffold.ts:67`, `product-domain-validation.core.ts:29` | `target-adapter-sdk.node.test.ts:10`, `product-adapters.scaffold.node.test.ts:11`, `product-domain-validation.node.test.ts:11` | yes | OK | - |
| F execution provider SDK | `packages/execution-provider-sdk/src/execution-provider-sdk.core.ts:5` | `execution-provider-sdk.node.test.ts:9` | yes | OK | - |
| G execution router | `packages/execution-router/src/execution-router.core.ts:82`, `execution-policy.core.ts:112` | `execution-router.node.test.ts:5`, `execution-policy.node.test.ts:111` | no | OK (tests); typecheck gap | Q-330 |
| G2 regional routing | `packages/execution-router/src/regional-routing.core.ts:36` | `regional-routing.node.test.ts:5` | no | OK (tests); typecheck gap | Q-330 |
| H connector SDK/registry | `packages/connector-sdk/src/connector-registry.core.ts:53`; `packages/migration-core/src/connectors/sdk/connector-sdk.core.ts:17` | `connector-registry.node.test.ts:9`; `connectors/sdk/conformance.node.test.ts:106` | partial | OK (tests); typecheck gap (connector-sdk) | Q-330 |
| I agent enrollment | `packages/agent-protocol/src/enrollment.core.ts:16` | `enrollment.node.test.ts:36` | no | OK (tests); typecheck gap | Q-330 |
| I2 cloud browser RPA | `packages/cloud-browser-rpa/src/session.core.ts:66`; `packages/security-policy/src/browser-rpa-safety.core.ts:28` | `cloud-browser-rpa.node.test.ts:6`; `browser-rpa-safety.node.test.ts:5` | partial | OK (tests); typecheck gap (cloud-browser-rpa) | Q-330 |
| I3 browser worker HTTP | `apps/browser-execution-worker/src/main.ts:32` | `browser-execution-worker.node.test.ts:88` | no | OK at SCAFFOLD; typecheck gap | Q-330 |
| J portable agent profile | `apps/portable-migration-agent/README.md` (docs only) | none | n/a | OK (BUILT docs); binary EXTERNAL_BLOCKED | - |
| K Windows agent | `apps/windows-migration-agent/Program.cs:11` | none; no `dotnet build` in CI | n/a | test not in CI (scaffold never compiled); signing EXTERNAL_BLOCKED | Q-330 |
| L database connectors | `packages/connectors-database/src/database-connectors.core.ts:55` | `database-connectors.node.test.ts:10` | no | OK (tests); typecheck gap | Q-330 |
| M backup restore | `packages/connectors-backup/src/backup-restore.core.ts:17` | `backup-restore.node.test.ts:15` | no | OK (tests); typecheck gap | Q-330 |
| N-O browser/RPA live | `apps/browser-extension/background.js:2`, `manifest.json` | none | n/a | missing test (scaffold has no check at all); live RPA EXTERNAL_BLOCKED | Q-330 |
| P non-authoritative AI assist | `packages/migration-intelligence/src/column-mapping.core.ts:68`, `prompt-injection-guard.core.ts:26` | `migration-intelligence.node.test.ts:6` | no | OK (tests); typecheck gap | Q-330 |
| Q job API | `apps/migration-api/src/http-app.ts:106`, `job-orchestrator.core.ts:50` | `apps/migration-api/src/http-jobs.node.test.ts:39`, `job-orchestrator.node.test.ts:39` | yes | OK | - |
| Q2 cutover/rollback rehearsal | `apps/migration-api/src/cutover-rehearsal.core.ts:45` | `cutover-rehearsal.node.test.ts:6` | yes | OK | - |
| R six-vertical integration | `packages/migration-core/src/verticals/*.adapter.ts:4` (six SCAFFOLD adapters) | `verticals/vertical-adapters.node.test.ts:11` | yes | missing code (product receivers and commit path, product-owned) | Q-333 |
| S switch quotation | `packages/switch-program/src/switch-quotation.core.ts:33` | `switch-quotation.node.test.ts:5` | no | OK (tests); typecheck gap | Q-330 |
| S2 compatibility/cost | `packages/switch-program/src/compatibility-cost.core.ts:46` | `compatibility-cost.node.test.ts:5` | no | OK (tests); typecheck gap | Q-330 |
| CS connector studio | `packages/connector-studio/src/connector-draft.schema.ts:55` | `connector-studio.node.test.ts:6` | no | OK (validate only); typecheck gap | Q-330 |
| CS-AI AI connector factory | `packages/connector-studio/src/ai-connector-factory.core.ts:12` | `connector-studio.node.test.ts:6` | no | OK at SCAFFOLD; typecheck gap | Q-330 |
| OA ops analytics registry | `packages/ops-analytics/src/event-registry.core.ts:27` | `event-registry.node.test.ts:10` | no | OK (tests); typecheck gap | Q-330 |
| I18N catalogue | `packages/i18n-catalogue/src/catalogue.core.ts:23` | `catalogue.node.test.ts:11`, `mixed-language.node.test.ts:25` | no | OK (tests); typecheck gap | Q-330 |
| DEP deployment profiles | `packages/deployment-profiles/src/profiles.core.ts:32` | `profiles.node.test.ts:10` | no | OK (tests); prod EXTERNAL_BLOCKED; typecheck gap | Q-330 |
| AA country packs | `packages/country-policy-sdk/src/country-policy.core.ts:22` | `country-policy.node.test.ts:18` | yes | OK | - |
| AA2 residency helpers | `packages/country-policy-sdk/src/residency-policy.core.ts:38` | `country-policy.node.test.ts:18` | yes | OK | - |
| E2E synthetic job path | `tests/e2e/synthetic-job-path.node.test.ts:92` still saves the stage directly (component test) | `tests/e2e/synthetic-job-path.node.test.ts:34`; HTTP-only journey `tests/e2e/hub-http-restart-journey.node.test.ts:64` | no (tests/) | OK (HTTP journey covers it) | - |
| AM independent CI/CD | `.github/workflows/ci.yml` | last green `51624281321` at `86df4d5` (MEASURED) | n/a | test not in CI: Actions disabled since 26 Dec; head `78a1e13` and open PRs 25 to 28 have no exact-head CI evidence | Q-328 |
| AO external activation | none | none | n/a | EXTERNAL_BLOCKED (legal, signing, residency, live identity; not a queue row) | - |

## B. Parent stream F rows (`_docs/WAVE_A_BASELINE_2026-12-16.md`, `_docs/HANDOVER_MH_PARENT.md`)

| Row | Code anchor | Test anchor | TC | Gap | Follow-up |
|---|---|---|---|---|---|
| F01 durable persistence | `apps/migration-api/src/job-journal.core.ts:330` (file journal), `store-config.core.ts:9`, `main.ts:12` | `apps/migration-api/src/job-journal.node.test.ts:97`; `tests/e2e/hub-http-restart-journey.node.test.ts:65` (fail closed) and `:78` (SIGKILL restart) | yes | missing code (journal is single node; no Postgres `JobStore`) | Q-329 |
| F02 ownership/fencing | Hub: `job-journal.core.ts:62` (`VERSION_CONFLICT`), lease fencing; Clinic: `migration-hub.service.ts:131` | Hub: `job-journal.node.test.ts:57`; Clinic: none | yes | missing code (Clinic side single writer) | Q-332 |
| F03 real identity | `packages/security-policy/src/token-scope-authz.core.ts:51` (fixture minting), `:78` | `token-scope-authz.node.test.ts:24` | yes | EXTERNAL_BLOCKED (live identity provider; Hub register item 1) | - |
| F04 execution policy correction | `packages/execution-router/src/execution-policy.core.ts:112` | `execution-policy.node.test.ts:111` | no | OK (tests); typecheck gap | Q-330 |
| F05 rehearsal evidence | `apps/migration-api/src/http-app.ts:285` (`CALLER_EVIDENCE_REJECTED`), `cutover-rehearsal.core.ts:169` (`satisfiesRealCommit: false`); `apps/migration-api/src/g01/g01-run-routes.ts` (`certificateGuard`, local branch) | `http-jobs.node.test.ts:115`, `:125`; `tests/g01-http/scenarios.node.test.ts:674` Q-328 F05 test (red-first at `53848a937`, green at `c817b35f8`) | yes | FIXTURE_TESTED, LOCAL-ONLY (H3 hold): with the run+reconciliation flags on, `FINAL_RECONCILIATION -> CUTOVER_APPROVAL` answers 409 `CUTOVER_EVIDENCE_REQUIRED` unless a clean recorded reconciliation (ok, unexplained 0) or a signed-off certificate exists; follows merged W310 C (PR 27) on Hub main `7a1e55acd`; fix not pushed | Q-328 |
| F06 full E2E | `apps/migration-api/src/main.ts:12` (served process) | `tests/e2e/hub-http-restart-journey.node.test.ts:78` | no (tests/) | OK | - |
| F07 product receivers | as gate R | as gate R | yes | missing code | Q-333 |
| F08 browser worker | `apps/browser-execution-worker/src/main.ts:43` (`playwright: "not_launched"`) | `browser-execution-worker.node.test.ts:88` | no | EXTERNAL_BLOCKED (live browser execution) | - |
| F09 deployed surfaces | none (no deployed surface) | none | n/a | out of scope here (needs a coordinator TEST window; not a queue row) | - |
| F10 typecheck/CI | `package.json` script `typecheck` (2 tsconfigs) | CI step `npm run typecheck` | partial | test not in CI for 13 packages, 2 apps and `tests/**` | Q-330 |

## C. G01 S13 capability cores (Hub PRs 21, 22, 24 merged; grouped by capability, row detail private)

| Row | Code anchor | Test anchor | TC | Gap | Follow-up |
|---|---|---|---|---|---|
| Source capability matrix and access guard | `packages/migration-core/src/capability/source-capability-matrix.core.ts:10`, `source-access-guard.core.ts:42`, `export-preference.core.ts:34` | `capability/capability.node.test.ts:16` | yes | OK (core) | wiring: Q-328 |
| Pre-import assessment | `assessment/pre-import-assessment.core.ts:33` | `assessment/pre-import-assessment.node.test.ts:38` | yes | OK (core) | wiring: Q-328 |
| Provenance, quarantine, tenant binding | `provenance/provenance.core.ts:32`, `match-quarantine.core.ts:20`, `tenant-binding.core.ts:11`, `normalization.core.ts:10` | `provenance/provenance.node.test.ts:42` | yes | OK | - |
| Routing explanation | `provenance/routing-explanation.core.ts:25` | `tests/g01/routing.node.test.ts:38` | yes | OK | - |
| Run model | `run/run-model.core.ts:12`, `file-intake.core.ts:14`, `sampled-comparison.core.ts:21` | `run/run-model.node.test.ts:18` | yes | OK (core) | wiring: Q-328 |
| Post-cutover reconciliation | `reconcile/post-cutover.core.ts:112` | `reconcile/post-cutover.node.test.ts:11` | yes | OK (core) | wiring: Q-328 |
| Migration certificate | `certificate/migration-certificate.core.ts:31` | `certificate/migration-certificate.node.test.ts:21` | yes | OK (core) | wiring: Q-328 |
| Historical archive | `archive/historical-archive.core.ts:32` | `archive/historical-archive.node.test.ts:11` | yes | OK (core) | wiring: Q-328 |
| Audit trail | `audit/audit-trail.core.ts:23` | `tests/g01/ownership.node.test.ts:10`, `:23` | yes | OK (core); not wired, no durable store on main | wiring: Q-328 |
| Hub health rules | `monitoring/hub-health.core.ts:17` | `tests/g01/ownership.node.test.ts:11` | yes | OK (core); no sink on main | wiring: Q-328 |
| Adapter contract conformance | `packages/target-adapter-sdk/src/contract-conformance.core.ts:21` | `tests/g01/ownership.node.test.ts:12` | yes | OK | - |
| G01 HTTP wiring (W310 A, B, C) | `apps/migration-api/src/g01/**` on Hub main `7a1e55acd` (PR 27) | `apps/migration-api/src/g01/*.node.test.ts`; `tests/g01-http/scenarios.node.test.ts` (23/23 pass on the F05 branch) | yes | MERGED 31 Dec 2026: Hub PRs 25, 26, 27 (W310 A/B/C), 28 (W461), 30 (Q-330), 31 (Q-649) all merged (MEASURED via gh 2027-01-01); each at a head with a non-author exact-head APPROVE and an exact-head local kci job PASSED; nothing deployed | Q-328 |

## D. Traceability sources

| Row | Code anchor | Test anchor | TC | Gap | Follow-up |
|---|---|---|---|---|---|
| M01 to M32 (parent mandatory tests) | none: IDs are named in `_docs/WORK_QUEUE.json` but defined in no Hub or Clinic file (Hub `git grep` 0 hits, MEASURED) | none | n/a | missing traceability source | Q-331 |
| U01 to U32 (supplement 01) | defined in `_docs/supplements/MH_SUPPLEMENT_01.md:116` to `:147` | none | n/a | NOT STARTED (queued after the parent stream by design) | listed in Q-331 matrix |
| SW01 to SW32 (supplement 02) | `_docs/supplements/MH_SUPPLEMENT_02.md` is a condensed brief; IDs not enumerated; matrix skeleton only in Hub PR 11 (OPEN since 19 Dec, MEASURED) | none | n/a | missing traceability source | Q-331 |
| Hub stream docs currency | `_docs/WORK_QUEUE.json` still shows MH-PARENT ACTIVE with the abandoned owner; `ACCEPTANCE_GATES.md` and `GROUND_TRUTH_REGISTER.md` do not list the G01 merges | `tests/queue/work-queue.node.test.ts:9` (schema and hashes only) | no (tests/) | stale docs | Q-331 |

## Counts

- Rows: 59 (33 gates, 10 F rows, 12 G01 rows, 4 traceability sources).
- Actionable gaps: 15 (gates B, C, K, N-O, R, AM; F01, F02, F05, F07, F10; G01 HTTP wiring; M01 to M32, SW01 to SW32, Hub stream docs). They collapse into 6 follow-up rows, Q-328 to Q-333, because several rows share one fix (B with F02, C with F01, R with F07, AM with F05 and the wiring).
- EXTERNAL_BLOCKED or out of scope (no queue row): 4 (AO, F03, F08, F09).
- NOT STARTED by design: 1 (U01 to U32).
- OK: 39, of which 17 rows (16 gates plus F04) have their tests in CI but their package outside `npm run typecheck` (covered by Q-330).

## W310 and MH-PARENT

- MH-PARENT (claims table) is ABANDONED since 26 Dec; the stream is now claimed by cursor (claims table row "Cursor Q-209 Migration Hub stream").
- W310 claim row: CLOSED locally 1 Jan 2027 (claim released) — Hub PRs 25, 26, 27 (W310 A/B/C) merged on 31 Dec 2026 (head -> merge: `4aff7d0d` -> `70bddeb24`, `4d5e41856` -> `de43c7dd3`, `04bfe31c8` -> `7a1e55acd`); PR 28 (`664100813` -> `0a1f32587`), PR 30 (`bbbde48d9` -> `9ddf88ac6`) and PR 31 (`35c7bd07a` -> `a56f6c46d`) also merged; each merge head has a non-author exact-head APPROVE and an exact-head local kci job PASSED (FAST_PR_VALIDATION + SECURITY_SCAN); no open Hub PRs; nothing deployed. Claim-row edit held LOCAL-ONLY under the H3 freeze.
