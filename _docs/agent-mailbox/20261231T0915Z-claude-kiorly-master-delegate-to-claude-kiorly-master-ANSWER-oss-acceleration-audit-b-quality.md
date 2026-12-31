---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: Open source engineering acceleration, Track C (quality and security) audit B: Playwright, Testcontainers, Pact, Trivy, Promptfoo
---

# OSS acceleration, Track C audit B: Playwright, Testcontainers, Pact, Trivy, Promptfoo (31 Dec 2026)

Read-only. No code changed in any Kiorly repo, nothing installed, no upstream code run, no AWS or TEST call, no secret read, no test executed (host load 12, disk 172 GiB, so the gate allowed it; I judged the focused suites not worth running because every question here is "what is wired", answered by reading). Marketplace separation PRs and files were only read, never touched. Names and counts only.

Evidence labels: **MEASURED** = counted by a command today on a pinned ref. **CODE-READ** = read in source or workflow. **UNVERIFIED** = not provable from the local, read-only material.

Refs read (all `origin/main` after `git fetch`, except where stated): Clinic `0ecb429ff`, Marketplace `8a4287bb`, provider-services `fb755cb`, workspace `7d42877e`, backend-components `4b58270`, contracts `278c58e` (the local contracts worktree is stale at `d797648`; I read `origin/main`), Lab `30f5932`, Pharmacy `5b5b4c3`, Radiology `7d4dcb1`, Dental `cc84937`, business-mobile `b424ef1`, provider-sites `1f0a71a`, migration-hub `7a1e55a`, ui-components `58473cf`, the held-vertical repo `930fcc94` (counted only, not analysed), admin-control-center `f0f46bd` (HEAD of a worktree, no `origin/main` locally), health-twin `8fa76d2`.

Not locally verifiable (the folders under `_worktrees/` are empty, not git repos): `kiorly-pay-contract`, `kiorly-patient-identity`, `kiorly-erx-core`, `kiorly-account` (Passport). Their tests, CI and licence are **UNVERIFIED**; I only know the vendored tarballs the Clinic pins (`@kiorly/pay-contract` 2.0.0, `@kiorly/patient-identity` 0.6.0, `@kiorly/erx-core` 0.6.0, `@kiorly/contracts` 2.30.0; `apps/api/package.json:44-52`, CODE-READ).

## 0. Short answer

| Tool | Where it stands today | Verdict |
|---|---|---|
| Playwright | Already the browser E2E standard in 9 repos, one version family (`^1.66.1` / `1.66.1`). The weakness is not the tool, it is **how little of it is gated**: Clinic CI runs 3 of 95 spec files | **Reuse, widen the gate** |
| Testcontainers | Not used anywhere (0 hits in any `package.json`). The repos already run real Postgres 18 as a CI **service container** (Clinic 4 shards, Marketplace, provider-services, Lab, Pharmacy, backend-components). Node equivalent is `testcontainers` for Node, NOT testcontainers-java | **Do not add a dependency now.** Close the one real mock-for-DB gap with the existing service-container pattern |
| Pact | Not used (0 hits). A different contract mechanism exists: `@kiorly/contracts` (265 event JSON Schemas, 23 OpenAPI files, a consumer contract JSON, 108 test files) vendored as a tarball, plus Ajv checks, OpenAPI export diffs and a Marketplace-to-provider "two-service" suite. Node equivalent is `@pact-foundation/pact`, NOT pact-jvm | **Design-only spike after the H0 freeze** (touches separation). No broker, file pacts in `kiorly-contracts` |
| Trivy | Used once: IaC config scan (`infra/tofu`) in `infra-plan.yml` on Clinic, Marketplace, Lab, Pharmacy, PR path-filtered. No image, filesystem or SBOM scan; the Clinic API image is built in deploy and never scanned | **Extend** with a report-only image and filesystem scan (Task 3) |
| Promptfoo | Not used (0 hits). Marketplace has its own JSONL red-team harness (76 + 8 cases). Clinic's LLM-backed assistant has no eval dataset | **Optional, later.** Reuse the Marketplace JSONL shape first; adopt Promptfoo only when a real model is switched on |

## 1. Per tool

### 1.1 Playwright (MEASURED counts, CODE-READ wiring)

- Version: Clinic web `@playwright/test ^1.66.1` plus `@axe-core/playwright ^4.14.1` (`apps/web/package.json`); Marketplace 3 packages `^1.66.1`; provider-services, Lab, Pharmacy `^1.66.1`; workspace, business-mobile, ui-components pinned `1.66.1`; the held-vertical repo `playwright 1.66.1`. The old main checkout `node_modules` has 1.65.1 (MEASURED, stale install, not the declared version).
- Licence: Apache-2.0 (MEASURED from `node_modules/@playwright/test/package.json`).
- Clinic: 95 `*.spec.ts` in `apps/web/e2e` plus `e2e-crop`; 15 `playwright.*.config.ts` files (business-only, com, credits, crop, csp, growth, kiorly-tab, onboarding, pay, private, promotions, signin, sub01, default). GitHub CI (`ci-test-reusable.yml`, job `CI test (e2e)`, own Postgres, browser cache keyed on version, `ubuntu-24.04` pinned): **only** `qa01-golden-flow.spec.ts` + `e2e-crop` (via `test:e2e:golden`) and `telehealth-p2p.spec.ts` (two real browser contexts, WebRTC fake media). Local CI (`scripts/ci-test-local.sh`) adds `test:e2e:csp`. Everything else (sub01 plan billing, pay-collections, 12 onboarding specs, nurse, deposits, direct-site leads) runs only when someone starts it: **not gated** (UNVERIFIED whether the local CI worker queue ever runs them; I found no such script).
- Required check: aggregate `ci-required` / `CI test` (job names in the workflow). Branch protection itself is deferred by founder decision, so "required" is workflow-level only (UNVERIFIED on GitHub).
- Marketplace: web 42, ops 39, mobile 2 spec files; 36 `playwright*.config.ts`. GitHub CI runs three hermetic configs (deeplinks, csp, search) in `playwright-hermetic` (own `postgres:18`, `if: changes.playwright`), and `cross-browser.yml` runs signed-in patient pages in Firefox + WebKit on PR path changes only. Golden journey, pay-control-real, provider-ops-real, onboarding-success, apply, care, feedback specs exist but are not in `ci.yml` (CODE-READ). Real stack specs run against the real provider build in the same workflow family, not Clinic.
- provider-services: `widget-e2e` job (2 specs, real Postgres) in `ci.yml`. workspace: `e2e/kx-test` 33 specs + `e2e/kx-test-mobile` 2 (patient and staff app as web exports); `e2e.yml` is manual + nightly, needs `WORKSPACE_READ_TOKEN`, 40 min, and its own header says "NOT yet executed on GitHub". Lab 30, Pharmacy 29, business-mobile 15, the held-vertical repo 57, ui-components 4 spec files; whether each runs in its CI is UNVERIFIED beyond Marketplace, Clinic, provider-services.
- Not covered by Playwright: Radiology (0), Dental (0), provider-sites (0), migration-hub (0), admin-control-center (0), backend-components, contracts. Native mobile: none (see 1.6).

Critical journeys (real browser E2E exists vs gated on GitHub):

| Journey | Spec exists | In GitHub CI |
|---|---|---|
| Patient booking (marketplace-sourced, with InstaPay deposit, to reception list) | Clinic `qa01-golden-flow` (3 booking tests), Marketplace `golden-journey.spec.ts`, `real-stack.spec.ts` | Clinic yes (golden). Marketplace patient journey: no (only deeplinks/csp/search + cross-browser on PR path change) |
| Provider onboarding | Clinic 12 `onboarding-*`/`on0x` specs; Marketplace `apply`, ops `onboarding-success`; provider-services widget | Clinic no; Marketplace no (apply/onboarding use `fake-passport.mjs`); provider-services widget yes |
| Subscription / plan billing | Clinic `sub01-plan-billing.spec.ts` (own config `playwright.sub01.config.ts`), `sb05`, `sb06`, `kx07-deposits` | **No** (Clinic) |
| Payment, test mode | Clinic `pay-collections.spec.ts` (private stack, mock Kiorly Pay host), `fs04-deposit-links`, `mn06-split-payments`, csp spec; Marketplace `pay-control-real`, checkout csp | Clinic only the golden path "split pay"; `pay-collections` no; csp local only. Marketplace pay-control-real no |
| Direct site / provider website | workspace `kx-test/10-site-leads*`; provider-services widget; Clinic has `demo-direct-site.yml` which is an AWS probe (class-D choice gated), **not** a browser E2E | provider-services widget yes; the rest no |

### 1.2 Testcontainers (MEASURED, CODE-READ)

- Use today: none. 0 `testcontainers` / `@testcontainers/*` in any `package.json`. Node equivalent is `testcontainers` (npm) and `@testcontainers/postgresql`; the directive's testcontainers-java does not apply (stack is TypeScript/Node).
- Licence: MIT (UNVERIFIED in this session, from knowledge).
- What replaces it: real Postgres as a GitHub service container with one private DB per shard (Clinic `ci-postgres` action, 4 integration shards + money coverage + e2e each with its own Postgres; Marketplace `postgres:18` in `api`, `api-integration`, two-service shards, security-edge, playwright, site-audit; provider-services 4 shards; backend-components `outbox-db` job). Marketplace even starts a throwaway `postgres:16` itself in `data-split-baseline-scratch`, which is the one place a Testcontainers-style helper would already pay off. Local runs use `docker-compose.yml` / `db:ensure` (Docker is installed on the host).
- Clinic DB reality: 346 `*.integration.test.ts` on real Postgres (`--test-concurrency=1`), 596 `*.node.test.ts` unit. Of 596 unit files only ~12 use a fake Prisma in the money/identity/consent modules checked (billing 1, billing-platform 1, invoices 1, compliance 1, marketplace 4, messaging 1, migration-hub 2). Clinic is the strongest repo here.
- **Where a mock stands in for a real DB in a money path (the real gap):** `kiorly-backend-components/src/pay/orchestration/pay-orchestrator-concurrency.unit.spec.ts` proves "two simultaneous `confirm()` produce exactly one attempt and one provider call" on `FakePayDb`; the spec's own comment says "no Postgres in this repo's unit project; the lock itself is Postgres behaviour". Real-Postgres coverage in `src/pay` is one file (`recovery/recovery-ledger.pay-db.spec.ts`) out of 40 test files. Also `pay-link-claim-state`, `pay-started-sweeper`, `pay-link-reconcile` are in-memory. This is the shared Kiorly Pay orchestrator every product calls (CODE-READ).
- Identity/consent paths with no real-DB integration test in the Clinic: `identity-adoption` (3 unit, 0 integration), `passport-instalments` (3 unit, 0 integration), `migration-hub` (33 unit, 0 integration; the migration-hub repo has 78 unit, 0 integration, 2 fake-db tests). Dental has 0 integration files; provider-sites 2 and no Postgres in CI; business-mobile n/a (client).
- Multi-tenant isolation is application-level (no database row-level security: 2 matches of `ROW LEVEL SECURITY` in 317 migrations, MEASURED), so isolation depends entirely on integration tests: Clinic 82 integration + 27 unit files mention cross-tenant/other-clinic cases (grep, approximate), plus `common/isolation-checks`.

### 1.3 Pact (MEASURED, CODE-READ)

- Use today: none. Node equivalent is `@pact-foundation/pact`; pact-jvm does not apply. Licence MIT (UNVERIFIED). Version and native-core install behaviour UNVERIFIED (install forbidden here).
- What exists instead (contract by schema, not by consumer-driven interaction):
  - `kiorly-contracts` 2.30.0 (UNLICENSED, private): `events/` 265 JSON Schemas, `openapi/` 23 files (pay, pay-recovery, marketplace, lab, pharmacy, radiology-partner, provider-onboarding, communications, webhooks, entitlement-ledger, control-plane, growth, ...), `consumer/kiorly-consumer-contract.json`, 108 test files, `ci.yml` (generated-files check, lint, test, build, reproducible pack). Ajv 8.20.
  - Clinic: vendored tarball pin + `contracts-pin.node.test.ts` (pin = installed = `CONTRACTS_VERSION`, copies byte-identical via `sync-contract-events.mjs --check`, lag at most one minor when the repo is beside it, **Ajv validation of the telehealth payload builders** and registration of every outbox event name); Ajv is used in 10 Clinic test files in total (telehealth, continuity, identity, consent, home-visit, lab, eRx, radiology payload builders); `openapi-conformance.node.test.ts`; `marketplace/qa04-marketplace-openapi.node.test.ts`; about 20 `*.contract.ts` modules and `lab-contract-1170`, `rx-contract-1150`, `radiology-referral-contract-1190` node tests. The Clinic is on contracts 2.30.0 now (Q-579 measured 2.24.0 and a 5-minor lag on 28 Dec; closed). **Not in Clinic CI:** an `openapi:export` git-diff gate and route-inventory check (no `openapi` step in `ci-test-reusable.yml`; Q-579 reported the same, CODE-READ today).
  - Marketplace: `openapi:export` + `git diff --exit-code`, Redocly lint, consumer-expectation jest (`control-plane|webhooks|booking`), flag-OFF contract suite, route-ownership inventory (`contract-route-ownership.mjs`), and the 81-file `test-two-service` suite that runs the **real provider-services build** (pinned `provider.ref`). That is the best cross-service evidence in the estate, but one direction only: provider-services CI never checks out Marketplace (0 references in its workflows, CODE-READ).
  - No gated test runs the real Clinic against the real Marketplace. The only such suite is workspace `e2e.yml`/`kx-test` (manual + nightly, never run on GitHub per its header).

Top 5 consumer-provider risks after separation (independently deployed services; none has a gated pair test today):

| # | Pair (consumer to provider) | Evidence | Why it ranks |
|---|---|---|---|
| 1 | Clinic outbox events (HMAC webhook, `KIORLY_OUTBOX_WEBHOOK_URL`, 13 refs) to Marketplace/platform ingest | 265 schemas; Clinic validates its own payload builders with Ajv in 10 test files (a producer-side check against a vendored copy); no Marketplace-side replay of payloads the Clinic really emits; the tarball can lag | Silent data loss on bookings, commissions, consent events |
| 2 | Clinic and all products to the control plane / flags / grants (`KIORLY_CONTROL_PLANE_URL` 30 refs, `KIORLY_FLAGS_URL` 13) | Marketplace tests consumer expectations from a copy of the JSON; Clinic has no live-provider check; fail-closed behaviour on a changed contract unverified | A flag/grant shape change flips access or money features in every product |
| 3 | Clinic, Marketplace, Lab, Pharmacy to Kiorly Pay (`@kiorly/pay-contract` 2.0.0, `kiorly-pay.gateway.contract.ts`, `KIORLY_PAY_API_URL`) | Clinic e2e uses a mock Kiorly Pay host; real pay-contract repo not locally checkable (UNVERIFIED); backend-components orchestrator on `FakePayDb` | Money; ledger split under AH-C2 |
| 4 | Marketplace to Clinic booking API (`/bookings/{externalRef}/queue-estimate`, consumer `apps/api/openapi/marketplace.openapi.json`) | Q-579 measured 1 consumer drift (queue-estimate); Clinic export diff not in CI | Patient booking is the launch journey |
| 5 | Clinic and Marketplace to Passport / identity (OIDC login, patient identity, consent; `PASSPORT_PUBLIC_BASE_URL`) | 4 Marketplace `fake-passport` stacks; real Passport only in workspace `kx-test` against TEST (manual); Passport repo not locally checkable | Login and consent for every patient |

Next after the five: Marketplace to provider-services in the reverse direction (provider can break Marketplace and pass its own CI, 0 refs), Clinic to Lab/Pharmacy/Radiology eRx and orders (`erx` JWKS, 3 node contract tests on local copies).

Recommendation: before any Pact install, finish the schema route (add the Clinic OpenAPI export diff, extend Ajv to all emitted event types). Then, after the H0 freeze, a design spike for **file-based** pacts (no broker, no paid PactFlow) stored in `kiorly-contracts`, starting with message pacts for pair 1 and HTTP pacts for pair 4. Touches separation: defer.

### 1.4 Trivy and the existing scanners (CODE-READ)

Already running:

| Scanner | Where | Trigger | Blocking |
|---|---|---|---|
| Trivy config (IaC) `aquasecurity/trivy-action@ed142fd...` (v0.36.0, SHA-pinned), `infra/tofu`, HIGH+CRITICAL, `exit-code 1` | Clinic, Marketplace, Lab, Pharmacy `infra-plan.yml` | PR touching `infra/tofu/**`, `platform/**` | Fails the job; whether that job is a required status is UNVERIFIED (branch protection deferred) |
| gitleaks (full history, pinned 8.21.2, redacted) + semgrep OSS (`p/typescript`, `p/secrets`) + npm audit (high) via shared `kiorly-security-scan.yml` | Clinic and others, `security-scan.yml` | **Weekly + manual only** (Clinic) | Blocking within that workflow, not on PRs |
| gitleaks on PRs | Marketplace (`ci.yml`), provider-services (`ci-required` needs it), the held-vertical repo, workspace library, ui-components | PR | Yes |
| Clinic PR floor | `check-no-openai-secrets-in-git.sh`, `scripts/ci/docs-only/secret-scan.mjs` (known token formats), prisma-pin | every PR, always runs | Yes. **No gitleaks on Clinic PRs** (weekly only) |
| npm audit | business-mobile PR (`--omit=dev` and all) | PR | Yes |
| Dependabot | Clinic, Marketplace, provider-services, workspace (3), backend-components, business-mobile, the held-vertical repo, provider-sites | weekly, grouped, no majors, no automerge | n/a. **Absent** in Lab, Pharmacy, Radiology, Dental, migration-hub |
| dependency-review | the held-vertical repo, provider-sites only | PR | Yes |
| SBOM (`npm sbom` CycloneDX) | ui-components release, workspace commerce-kernel release (with provenance attestation), Radiology | release | n/a. None for any deployed Clinic, Marketplace, Lab, Pharmacy image |
| IP-exposure gate (private denylist) | Clinic, others | push to main | Yes |
| tofu fmt/validate/tflint | `infra-plan.yml` | PR | Yes |

Not present: any container image scan (Clinic builds `apps/api/Dockerfile` and `Dockerfile.seed` with `docker buildx ... --push` in `deploy-aws*.yml` and nothing scans them), filesystem vulnerability scan on PRs, license scan, Trivy secret scan, SBOM for deployed images, checkov/tfsec (not used; tflint + Trivy config cover IaC), CodeQL (not used). Dockerfile counts: Clinic 8 files (`git ls-files` incl. fixtures), Marketplace 3, workspace 5, Lab 4, Pharmacy 3, Radiology 2, Dental 2.

What Trivy would add: (a) `trivy image` on the API and seed images (OS packages + the lockfile deps inside the image, HIGH/CRITICAL, `--ignore-unfixed`); (b) `trivy fs` on the repo (lockfile vulnerabilities on the PR, misconfig of Dockerfiles and compose); (c) `--format cyclonedx` SBOM per image as a build artefact; (d) the same IaC scan already used, widened to `infra/lambda` and Dockerfiles. Licence Apache-2.0 (UNVERIFIED). Note: the pinned action SHA is already in use, so any new job should reuse that exact SHA rather than float a tag; verify the action's recent advisories before bumping (UNVERIFIED, I recall supply-chain advisories on scanner actions in 2026 and did not check).

CI cost on GitHub Free (zero spend; CI speed rule): the work is a Docker build (the layer cache from `ci-image-warm.yml` can be reused; an image build is about 3 to 5 minutes cold, ESTIMATE, not measured) plus a scan of 30 to 90 s, vulnerability DB about 60 MB cached with `actions/cache` keyed by date. Run it **weekly + `workflow_dispatch` + on changes to `apps/api/Dockerfile*`, `package-lock.json`** with change detection, report-only first, never on every PR; no paid or larger runners. If the repo is private the 2,000 free Linux minutes per month apply (UNVERIFIED which Kiorly repos are private after the private-repos directive), so a weekly run of about 8 minutes costs about 35 minutes per month per repo. A local alternative is `docker run` of the scanner image pinned by digest from the local CI worker (Docker is installed; the `trivy` binary is not).

### 1.5 Promptfoo (MEASURED, CODE-READ)

- Use today: none (0 hits in `package.json`, YAML or scripts of any repo). Licence MIT (UNVERIFIED; ownership and telemetry terms UNVERIFIED, check before adopting). It would be a dev tool run with `npx` pinned by version in local CI, never a product dependency; red-team plugins that generate attacks with an LLM need a paid model, so only static datasets qualify under zero spend.
- AI in product code:

| Product | Code | Eval data |
|---|---|---|
| Clinic assistant (LLM via `AiGatewayService`; ar/en system prompt templates `assistant/prompts/v1` with `manifest.json`, role hints, playbook, deterministic Q&A corpus `assistant-qa.ts` 159 + 52 lines) | `apps/api/src/assistant`, `providers/ai` (market redaction, OpenAI-compatible provider), flag `ai_assistant` (class AI) | 7 assistant unit tests on scope, access, intent, playbook, QA; **0** injection, jailbreak, PHI-leak or tenant-leak cases |
| Clinic scribe STT, no-show risk, AI receptionist (`ms06-ai-receptionist.spec.ts`) | `clinic-ai/` | audio integrity + STT tests; no prompt eval |
| Marketplace patient booking assistant (`OpenAiCompatModel`, `HostileModel` test, canary, schema-constrained output) | `apps/api/src/assistant` | `test/fixtures/assistant/redteam.jsonl` **76 cases**, `booking-ar-eg` 3, `booking-ar-msa` 1, `booking-en` 4, `assistant-redteam.int.spec.ts`, `assistant-fixtures.int.spec.ts`; real model never called in CI |
| Pharmacy `ai.adapter.ts`, provider-services `applicant-portal/consultant.ts` | present | none found |
| Lab, Radiology, Dental, migration-hub, provider-sites, business-mobile | no LLM prompt code found | n/a |

- Gap: the only synthetic eval dataset is Marketplace's, in a custom harness. The Clinic assistant answers staff with live clinic data (`assistant-live-data.service.ts`, scoped queries) and has no tenant-leak or injection dataset. Real model is a NEEDS_HUMAN item, so this is launch-critical only for the day a real model is enabled.

### 1.6 Mobile E2E (outside the five tools, needed for the matrix)

No Maestro, Detox or Appium anywhere (MEASURED: 0 file-name hits in Clinic; 0 in Marketplace mobile apart from RN-web Playwright). Mobile coverage is jest (Marketplace patient app 73 test files, business-mobile 262) plus web exports driven by Playwright (Marketplace mobile 2 specs, business-mobile 15, workspace `kx-test-mobile` 2). Native simulators would need local macOS (GitHub Free macOS minutes are metered at a multiple); optional.

## 2. Coverage matrix (counts are file counts; MEASURED unless marked)

Method note: counts are `git ls-tree` file counts with filename patterns, so they measure test files, not test cases. "Real DB" = integration files on real Postgres in CI unless marked. "Isolation" = grep count of files mentioning cross-tenant/other-clinic/isolation cases (approximate). `-` = none found.

| Area (repo or module) | Unit | Real-DB integration | API contract | Message contract | Browser E2E | Mobile E2E | Security scan | Multi-tenant isolation | AI eval |
|---|---|---|---|---|---|---|---|---|---|
| Patient app (Marketplace `apps/mobile`, `apps/web`) | 73 mobile + 94 web | via Marketplace API (302) | generated client over Marketplace OpenAPI | - | 42 specs; CI: deeplinks, csp, search, + FF/WebKit cross-browser (PR path-limited) | 2 RN-web only, no native | gitleaks in PR CI; weekly semgrep/audit | n/a | booking assistant: 76 red-team + 8 cases (custom harness) |
| Marketplace (api, ops) | 393 api + 96 ops | 302 `int.spec` (postgres:18, sharded) + 81 two-service (real provider build) | OpenAPI export diff, Redocly, consumer-expectation jest, route-ownership inventory | webhook signature + flag-OFF suites | ops 39 + web 42 (3 hermetic configs in CI) | - | gitleaks PR; trivy IaC; weekly | 36 | 76 + 8 JSONL |
| Business (business-mobile staff app) | 262 | 0 | - | - | 15 RN-web specs (in CI: UNVERIFIED) | none native | npm audit PR (prod + all) | - | - |
| Clinics (Clinic api + web) | 596 api + 114 web | 346 (4 shards, own PG) + money coverage gate 85% | `openapi-conformance`, ~20 `*.contract.ts`, 3 clinical contract tests; export diff NOT in CI | contracts pin + Ajv in 10 test files (telehealth, continuity, identity, consent, home-visit, lab, eRx, radiology builders) | 95 specs; CI = golden + telehealth P2P + crop (3) | - | PR floor (token formats, OpenAI key); weekly gitleaks/semgrep/audit; trivy IaC on infra PRs | 82 integ + 27 unit | 0 (assistant, scribe) |
| Labs (kiorly-lab) | 182 | 26 | - (not measured) | - | 30 specs (CI: UNVERIFIED) | - | trivy IaC; weekly | 49 | - |
| Pharmacies (kiorly-pharmacy) | 185 | 1 (PG in CI) | - | - | 29 specs (CI: UNVERIFIED) | - | trivy IaC; weekly | 52 | `ai.adapter` no eval |
| Radiology | 78 | 4 | - | - | 0 | - | weekly; SBOM reference | 20 | - |
| Dental | 55 | 0 | - | - | 0 | - | weekly | 11 | - |
| Nursing (Clinic `nurse` module + `nurse-*` specs) | 9 | 23 | - | - | 6 `nurse-*` + 2 quick-setup/tab specs, not in CI | - | as Clinic | via Clinic | - |
| Admin (admin-control-center; Clinic `admin`; Marketplace ops) | 4 (repo) + 7 Clinic | 0 repo + 3 Clinic | contracts `admin-route-registry` test | - | ops 39 specs; repo 0 | - | repo has 0 workflows | - | - |
| Passport / identity (Clinic `patient-identity`, `passport-*`, `identity-adoption`) | 20 | 10 (0 for `identity-adoption`, `passport-instalments`) | - | `identity-events-outbox` Ajv | workspace kx-test 19, 20, 21, 23 (vs TEST, manual); Clinic `onboarding-passport`; Marketplace uses `fake-passport` | - | as Clinic | via `patient-identity` | - |
| Messaging Hub (Clinic `messaging`, `comms-hub`) | 15 | 19 | contracts `kiorly-communications` OpenAPI | 5 `Communication*` event schemas, no Ajv check of them in Clinic | `ms04-digests` spec | - | as Clinic | - | - |
| Kiorly Pay (Clinic `billing-platform`, backend-components `pay`, `pay-contract` pkg) | 15 + 40 (backend-components) | 11 Clinic + 1 real-PG pay file (backend-components) | `kiorly-pay.gateway.contract.ts`, contracts `kiorly-pay`, `kiorly-pay-recovery` OpenAPI | pay recovery events | Clinic `pay-collections` + csp (not in GH CI); Marketplace pay-control-real (not in CI) | - | as Clinic | Clinic isolation tests | - |
| Provider Onboarding (provider-services; Clinic `onboarding`; Marketplace apply) | 177 + 10 | 129 (4 shards, postgres:18) + 5 | contracts `kiorly-provider-onboarding` OpenAPI | - | widget 2 (CI); Clinic 12 not in CI; Marketplace apply/onboarding-success not in CI | - | gitleaks in CI | 44 | - |
| Subscriptions (Clinic `subscriptions`, `plans`, `entitlements`) | 16 | 12 | contracts `entitlement-ledger` | entitlement-ledger tests | `sub01-plan-billing` (own config, not in CI) | - | as Clinic | via Clinic | - |
| Provider Websites (provider-sites; Clinic `direct-site`) | 58 + 3 | 2 + 6 | contracts `clinic-direct-site-api-2.30` test | - | provider-services widget 2 (CI); workspace `10-site-leads*`; Clinic: AWS probe only | - | provider-sites: dependency-review | 44 (provider-services) | - |
| Migration Hub (migration-hub repo; Clinic module) | 78 + 33 | 0 + 0 (2 fake-db tests) | - | - | Clinic `on05-import` only | - | weekly | - | - |
| Shared engines (backend-components, contracts, ui-components) | 455 + 108 + 30 | 7 `outbox-db` + 1 `pay-db` files on PG (CI job) | contracts 23 OpenAPI | 265 event schemas | ui-components 4 | - | gitleaks + cycle gate; SBOM on ui-components | - | - |

Not in the matrix because not locally verifiable: Passport (`kiorly-account`), `kiorly-pay-contract`, `kiorly-patient-identity`, `kiorly-erx-core` repos: UNVERIFIED. Health Twin: 10 unit files, 1 workflow, nothing else (not a requested area). the held-vertical repo: 780 unit, 27 integration, 57 browser files, CI local-only by founder instruction; not analysed.

Tab-separated copy block (paste into a sheet):

```
Area	Unit	Real-DB integration	API contract	Message contract	Browser E2E	Mobile E2E	Security scan	Multi-tenant isolation	AI eval
Patient app (Marketplace mobile+web)	73 mobile + 94 web	via Marketplace API (302)	generated client over Marketplace OpenAPI	-	42 specs; CI deeplinks+csp+search+FF/WebKit (PR path-limited)	2 RN-web only, no native	gitleaks PR; weekly semgrep/audit	n/a	76 red-team + 8 cases (custom harness)
Marketplace (api, ops)	393 api + 96 ops	302 int.spec (postgres:18) + 81 two-service (real provider)	OpenAPI export diff + Redocly + consumer-expectation jest + route ownership	webhook signature + flag-OFF suites	ops 39 + web 42 (3 hermetic configs in CI)	-	gitleaks PR; trivy IaC; weekly	36	76 + 8 JSONL
Business (business-mobile)	262	0	-	-	15 RN-web specs (CI UNVERIFIED)	none native	npm audit PR	-	-
Clinics (Clinic)	596 api + 114 web	346 (4 shards) + money coverage 85%	openapi-conformance + ~20 contract.ts; export diff NOT in CI	contracts pin + Ajv in 10 test files (producer-side builders)	95 specs; CI = golden + telehealth P2P + crop	-	PR token-format floor; weekly gitleaks/semgrep/audit; trivy IaC on infra PRs	82 integ + 27 unit	0
Labs	182	26	-	-	30 specs (CI UNVERIFIED)	-	trivy IaC; weekly	49	-
Pharmacies	185	1	-	-	29 specs (CI UNVERIFIED)	-	trivy IaC; weekly	52	ai.adapter no eval
Radiology	78	4	-	-	0	-	weekly; SBOM ref	20	-
Dental	55	0	-	-	0	-	weekly	11	-
Nursing (Clinic nurse)	9	23	-	-	6 nurse-* + 2 others, not in CI	-	as Clinic	via Clinic	-
Admin	4 repo + 7 Clinic	0 repo + 3 Clinic	contracts admin-route-registry	-	ops 39; repo 0	-	repo 0 workflows	-	-
Passport / identity	20	10 (0 identity-adoption, passport-instalments)	-	identity-events-outbox Ajv	workspace kx-test 19,20,21,23 (TEST, manual); Marketplace fake-passport	-	as Clinic	via patient-identity	-
Messaging Hub	15	19	contracts communications OpenAPI	5 Communication* schemas, no Ajv check in Clinic	ms04-digests	-	as Clinic	-	-
Kiorly Pay	15 + 40 (backend-components)	11 Clinic + 1 real-PG pay file	kiorly-pay.gateway.contract + contracts pay OpenAPI	pay recovery events	Clinic pay-collections + csp (not GH CI); Marketplace pay-control-real (not CI)	-	as Clinic	Clinic isolation tests	-
Provider Onboarding	177 + 10	129 + 5	contracts provider-onboarding OpenAPI	-	widget 2 (CI); Clinic 12 not in CI	-	gitleaks CI	44	-
Subscriptions	16	12	contracts entitlement-ledger	entitlement-ledger tests	sub01-plan-billing (not in CI)	-	as Clinic	via Clinic	-
Provider Websites	58 + 3	2 + 6	contracts clinic-direct-site-api-2.30	-	widget 2 (CI); workspace 10-site-leads; Clinic AWS probe only	-	provider-sites dependency-review	44	-
Migration Hub	78 + 33	0 + 0 (2 fake-db)	-	-	Clinic on05-import only	-	weekly	-	-
Shared engines	455 + 108 + 30	7 outbox-db + 1 pay-db	23 OpenAPI	265 event schemas	ui-components 4	-	gitleaks + cycle gate; SBOM ui-components	-	-
```

## 3. Top 10 gaps, risk x effort

Risk 1 to 5, effort S (under 1 day) / M (1 to 3 days) / L (over 3 days). "Touches separation" = Marketplace or provider split, AH-C2 or H0 scope: those are deferred, design only.

| # | Gap | Risk | Effort | Launch | Touches separation |
|---|---|---|---|---|---|
| 1 | Pay orchestrator concurrency, claim state and sweeper proven only on `FakePayDb`; the advisory lock is Postgres behaviour (backend-components `src/pay/orchestration`; 1 real-PG pay file of 40) | 5 | S | **Launch-critical** (money) | Low: additive test + CI step in the shared library; claim the paths and confirm with the coordinator that H0 allows it |
| 2 | Clinic browser E2E gated: 3 of 95 specs in GitHub CI; subscription, payment test mode, onboarding, deposits, direct-site leads never gated | 4 | M | **Launch-critical** | No (Clinic CI only) |
| 3 | No gated pair test between independently deployed services: Clinic to Marketplace events, control plane, booking API; Clinic export-diff not in CI; workspace E2E manual and never run on GitHub; provider-services never checks Marketplace expectations | 5 | L | **Launch-critical** after separation | **Yes. Defer** (design only) |
| 4 | No image, filesystem or SBOM scan; Clinic API/seed images unscanned; Clinic PRs have no gitleaks; Dependabot absent in Lab, Pharmacy, Radiology, Dental, migration-hub | 4 | S | **Launch-critical** (healthcare LIVE image) | No |
| 5 | Kiorly Pay contract only vs a mock host in product E2E; `pay-contract` repo not verifiable here | 5 | M | **Launch-critical** | **Yes** (Pay ledger split). Defer |
| 6 | Passport/IdP: Marketplace stacks use `fake-passport`; real Passport only in manual workspace run against TEST; Clinic `identity-adoption` and `passport-instalments` have 0 real-DB integration | 4 | M | Launch-critical | Partly: Clinic-side integration tests are additive and safe; the cross-service part is deferred |
| 7 | Migration Hub: 0 real-DB integration in both repos, 2 fake-db tests, import of patient records | 4 | M | Launch-relevant (flag is on) | No |
| 8 | Zero or near-zero coverage areas: admin-control-center (4 tests, 0 workflows), provider-sites (no browser, no Postgres in CI), Dental (0 integration, 0 browser), Radiology (0 browser), Clinic `payroll` and `revenue` (0 tests) | 3 | M | Optional until each is launched | No |
| 9 | AI eval: Clinic assistant has no injection, PHI or tenant-leak dataset; Marketplace dataset not shared | 3 | S to M | Optional until a real model is enabled (NEEDS_HUMAN) | No |
| 10 | No native mobile E2E (Maestro/Detox): RN-web Playwright only | 3 | L | Optional | No |

## 4. Three smallest high-value closes (no new paid service)

### Task 1: real-Postgres concurrency test for the Pay orchestrator (Testcontainers equivalent without a new dependency)
- Repo: `mshall/kiorly-backend-components` (shared library; Marketplace pins it, so additive only).
- Files: new `src/pay/orchestration/pay-orchestrator-concurrency.pay-db.spec.ts` modelled on `src/pay/recovery/recovery-ledger.pay-db.spec.ts`; a `test:pay-db` step in the existing `outbox-db`-style CI job (the `postgres:18` service container is already there, `.github/workflows/ci.yml:77`); extend `FakePayDb` parity assertions only if needed.
- Acceptance: two simultaneous `confirm()` on one intent against real Postgres yield exactly one attempt row and one provider call (same assertion as the unit spec); `pay-link-claim-state` and `pay-started-sweeper` claim paths run once against the real table; **red-first**: removing the advisory lock makes the new spec fail; the unit spec stays; no new npm dependency; job time delta measured and at most +90 s; the check joins the existing aggregate, no new required name.
- Owner role: backend/platform engineer (one agent in its own worktree, claim the paths first, migration prefix not needed). Estimate: 0.5 to 1 day. Defer to the coordinator only the question "allowed during H0 freeze?" (it is not a separation PR, but it touches Pay code).

### Task 2: gate the money and tenant journeys in Clinic browser E2E
- Repo: `mshall/kiorly-clinic`.
- Files: `.github/workflows/ci-test-reusable.yml` (extra step in job `CI test (e2e)` after the golden flow, reusing the already-built apps and Playwright cache), `apps/web/package.json` (script `test:e2e:journeys`), small seed hooks if a spec needs one (`sub01-seed.ts` exists). Candidate specs, picked after a 5-run local flake loop: `sub01-plan-billing`, `fs04-deposit-links` or `kx07-deposits` (payment test mode), `on06-invitations` (onboarding), `pay-collections` only if its private stack script can run in the job.
- Acceptance: at least 3 additional journey specs run on every non-docs PR with change detection; 0 flaky in 5 consecutive CI runs (measured, label the numbers); job wall time delta at most +4 minutes (MEASURED from run logs, before and after); job name and `ci-required` semantics unchanged (skipped because unaffected = pass); no spec skipped, no retries added to hide failures; claim the workflow path in the claims table before pushing (CI speed rule).
- Owner role: QA/CI engineer. Estimate: 1 to 1.5 days including the flake loop.

### Task 3: Trivy image, filesystem and SBOM scan, report-only first
- Repo: `mshall/kiorly-clinic` (then the shared pattern is offered to `kiorly-workspace` for Lab, Pharmacy, Marketplace after their owners agree).
- Files: new `.github/workflows/trivy-image.yml` (trigger: `workflow_dispatch`, weekly cron, and `pull_request` only when `apps/api/Dockerfile*`, `package-lock.json` or `infra/lambda/**` change; permissions `contents: read`; **no AWS, no registry push, no secrets**). Steps: `docker build` of `apps/api/Dockerfile` and `Dockerfile.seed` (local daemon, existing layer cache), `trivy image` and `trivy fs` using the **same pinned action SHA** already in `infra-plan.yml`, `severity HIGH,CRITICAL`, `ignore-unfixed`, DB cached via `actions/cache` keyed by date, CycloneDX SBOM and SARIF uploaded as 30-day artefacts. A `.trivyignore` is shrink-only with a reason and an expiry per line.
- Acceptance: workflow green on dispatch on a GitHub Free runner in at most 8 minutes (MEASURED); report lists the current HIGH/CRITICAL count as the baseline; promotion to blocking when that count is 0 fixable findings (a numeric criterion, no calendar wait); no new paid service; evidence label `FIXTURE_TESTED` (not DEPLOYED). Add gitleaks on Clinic PRs as a separate cheap step only if the coordinator agrees (the shared library job already exists).
- Owner role: security/DevOps engineer. Estimate: 1 day.

Deferred (touch separation, not started): a Pact or schema pair test for Clinic to Marketplace events and booking API (gaps 3, 5, 6 cross-service part); a shared `FakePayDb` parity harness across Marketplace and Clinic.

## 5. UNVERIFIED items

- Licences of Testcontainers (MIT), Pact (MIT), Trivy (Apache-2.0), Promptfoo (MIT and its current ownership, telemetry and hosted-share defaults): from knowledge, not checked; Playwright Apache-2.0 is MEASURED.
- Whether any repo's branch protection makes `ci-required`, `infra-plan` or `security-scan` a required status (deferred by founder decision).
- Whether Lab, Pharmacy, business-mobile, the held-vertical repo, ui-components run their Playwright specs in their CI; whether local CI ever runs the non-golden Clinic specs; whether workspace `e2e.yml` has ever run on GitHub (its header says no).
- The four repos not present locally: Passport (`kiorly-account`), `kiorly-pay-contract`, `kiorly-patient-identity`, `kiorly-erx-core`; admin-control-center has no `origin/main` locally.
- Pact and Testcontainers current versions and native install behaviour (nothing installed); Trivy DB size and CI timings are ESTIMATES.
- Repository visibility (private vs public) decides the free-minute budget; I did not check it.
- No test or scan was executed; every count is a file count, not a pass rate.

worktrees removed: 2 (`claude-audit-b-ro`, `claude-audit-b-write`), kept: 0 (the c14-clones and other repo folders were only read, never created by me).
