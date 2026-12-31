---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: Track C, read-only gap review of mutation-sensitive tests and architecture-fitness enforcement (Clinic, backend-components, Marketplace, Provider-services)
---

# Track C answer: mutation sensitivity and architecture fitness gaps

Evidence labels: CODE-READ (read the code or tests), MUTATION-RUN (a local throwaway mutant and a focused test run), NOT-RUN (could not run here, reason given). Nothing was changed in any repo, no PR, no install, no AWS, no secrets or PHI. Every mutant lived only in throwaway worktrees (Clinic `claude-trackc-gaps` at origin/main `fee40a818`, backend-components `claude-trackc-gaps` at `4b58270`), reverted after each run, never pushed. Separation PRs and `_docs/separation/` were not touched. Host load stayed below 50 (gate 60); every run used `nice`.

## 0. Headline

| Item | Result |
|---|---|
| Mutants run | 25 (21 Clinic, 4 backend-components) |
| Killed | 18 |
| Survived | 7 (all Clinic) |
| Not runnable here | ROLLBACK to COMMIT (needs a Docker Postgres and sits in frozen separation scripts); every DB-backed integration tier (no local Postgres) |
| Mutation tooling anywhere (Stryker, dependency-cruiser, eslint boundary rules) | none in Clinic, backend-components, Marketplace or Provider-services (CODE-READ: git grep over origin/main of all four) |
| Closest existing precedents | `scripts/separation/ah-c2-q522-mutation-check.mjs` and `scripts/separation/ah-c2-mutants.mjs` (bespoke mutants for the AH-C2 verifier, separation files, not touched), the `c14-negative-control` workflow in each repo |

Caveat on scope: the mutation runs only cover the unit tier (`*.node.test.ts` in Clinic, `*.unit.spec.ts` in backend-components). The integration tier needs a private database and was not run, so a "survived" below means "survived the unit tier"; an integration test may still kill it in CI. The unit tier is the cheap, always-on tier, so a survivor there is still a real gap. One extra baseline fact: the local Clinic unit run has 57 failing tests before any mutation (pdf, print, QR, statement files; identical failing set with and without the mutant), so that suite is not fully green on this Mac; not investigated.

## 1. Inventory: mutation-sensitive tests per risk area (CODE-READ unless noted)

"Mutation-sensitive" here means the test asserts behaviour (inputs to outputs) that changes when the guarded line is removed. "Structure-only" means the test reads source text or counts decorators, which a semantic mutant cannot break. Sensitivity is MEASURED only where a MUTATION-RUN row in section 2 exists; elsewhere it is UNMEASURED.

| Area | Clinic (file:line, test) | Backend-components | Marketplace | Provider-services | Sensitivity |
|---|---|---|---|---|---|
| Ledger and transaction rollback | `credits/credit-drawdown.node.test.ts:111` property W-7 (sigma ledger = balance, balance >= 0); `credits/cr05-credit-wallet.node.test.ts:36,90`; integration `e31-ledger-invariants.integration.test.ts`, `g01-w432-void-record.integration.test.ts:109` and `g01-w432-amend-history.integration.test.ts:120` (atomic rollback), `signup/on01-signup.integration.test.ts:43` | `src/pay/ledger.unit.spec.ts` (10 tests, property based), `src/audit-outbox/with-audit-outbox.unit.spec.ts:55` (outbox commits and rolls back with the business row) | `apps/api/src/assistant/assistant.cost-reserve.unit.spec.ts:12` (atomic reserve); 81 test files mention transaction or rollback | `provider-site-booking/provider-site-booking.unit.spec.ts:150` (slot race, ledger, rollback) | MEASURED strong for the pure math and the BC ledger (B1-B4 killed), one survivor (S2 overdraft guard); rollback-in-DB tests are integration only, NOT-RUN |
| Authentication | `auth/e01-refresh-rotation.integration.test.ts`, `auth/auth-session.rotate-sid.node.test.ts`, `auth/mfa-recovery.node.test.ts`, `auth/password-hasher.node.test.ts`, `auth/kiorly-bearer.node.test.ts` | `src/auth/break-glass.unit.spec.ts:28`, `src/auth/privileged-access.unit.spec.ts:160` | `apps/api/src/...` 71 test files match jwt, login or authenticate | `g01-w463-provider-public-routes.unit.spec.ts:104` (every `@Public()` handler guarded or authenticated) | UNMEASURED |
| Authorization guards | `auth/authorization-matrix.node.test.ts` (22 tests, e.g. `:182` cross-tenant, `:314` explicit deny, `:368` self-approval); integration `common/e02-authorization-parity.integration.test.ts`; controller guard metadata: only 3 test files mention `@UseGuards` against 178 source files | `admin-runtime/admin-runtime.authz.unit.spec.ts:76` (real guard), `accounting-period.unit.spec.ts:18` | `apps/api/entrypoint-role.node.test.mjs:9`; 364 files mention guard or 403 | `common/demo-deployed-dataset.unit.spec.ts:12`, `applicant-portal/applicant-limits.unit.spec.ts:18` | MEASURED: matrix engine strong (M1, M2, M2b killed); controller-level guard removal NOT caught (S1) |
| Tenant isolation | `e03-tenant-isolation.integration.test.ts:68` (real HTTP cross-tenant sweep, DB), `e03b-body-id-sweep.integration.test.ts`, `invoices/e04-clinic-scope.integration.test.ts`; unit: matrix cross-tenant only | `country-policy/country-policy.lifecycle.cpdb.spec.ts:144`, `media-purge/media-purge.unit.spec.ts:150` | 40 test files mention tenant isolation or tenantId | `provider-site-nursing/nursing-site.unit.spec.ts:608`, `provider-site-lab/lab-site.unit.spec.ts:448` | MEASURED: matrix killed (M2); consent engine tenant layers survived (S6, S7) |
| Patient identity | `patient-identity/patient-identity.integration.test.ts`, `onboarding/imports/import-identity.ts` unit coverage; vendored `@kiorly/patient-identity` | 55 test files (`consent-changes`, mpi) | `common/patient-identity-market.shared.unit.spec.ts:13`, `common/ports/consent-changes.unit.spec.ts:241` | `service-ports/port-ops.unit.spec.ts:71` | UNMEASURED |
| Consent | `passport-consent/passport-consent.node.test.ts:17,34` (engine, 30 tests), `w174-consent-items.node.test.ts`, `passport-consent.integration.test.ts:176` | `ai/ai-policy.unit.spec.ts:400`, `ai/ai-review-q591.unit.spec.ts:313` | `common/ports/c10-s3b-consent-failclosed.unit.spec.ts:140` | `lab/nurse-lab-consent.unit.spec.ts:8` (fail closed), `service-ports/port-ops.unit.spec.ts:71` | MEASURED: revoke, consumed, expiry killed (M6, M6b, M6c); two tenant layers survived (S6, S7) |
| Refunds | `billing/mn01-patient-money.node.test.ts:21,27,51`, `billing/overpayment-policy.node.test.ts`, `enterprise-org/refund-policy.node.test.ts`, `dashboard/money-position.node.test.ts:6` | `pay/fake-psp-refund-fault.unit.spec.ts:3`, `pay/ledger.unit.spec.ts:172`, `pay/pay-refund-credit-handler.unit.spec.ts` | `growth/rewards/reward-math.unit.spec.ts:31`, `passport-finance/passport-finance.unit.spec.ts:87` | `test/ws5-late-success.int.spec.ts:14` | MEASURED strong (M8, M9, M9b, M9c killed) |
| Provider payouts | `billing/kx07-kiorly-deposits.node.test.ts:20` (payout reconciliation), `billing/kx07-kiorly-deposits.integration.test.ts:186`, `passport-instalments/...no-funds-advance.guard.node.test.ts:23` | `pay/recovery/recovery-ledger.service.unit.spec.ts:17`, `pay/pay-counsel-boot.unit.spec.ts:87` | `growth/promotions/promotion-math.unit.spec.ts:63`, `test/pay-payouts-disputes.int.spec.ts:8` | 12 test files | UNMEASURED |
| Idempotency (PSP webhooks, refunds) | `billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:88,120` | `pay/pay-conflicting-replay.unit.spec.ts`, ledger replay in `ledger.unit.spec.ts` | 180 test files mention idempotency | 95 test files | MEASURED strong (M4a, M4b, B2 killed) |
| Subscription entitlements | `entitlements/pl03-entitlements.node.test.ts:5` (value parsing only), `pl04-controller-coverage.node.test.ts` (decorator text scan), `quota-atomicity.node.test.ts:16-65` (regex over source text), `ai04-ai-plan-gates.node.test.ts`; behaviour only in integration `pl03/pl04-entitlements.integration.test.ts` | `control-plane/flag-hierarchy.unit.spec.ts:266` | 31 test files | `site-plans/offers.unit.spec.ts:58`, `site-plans/subscription-credit.unit.spec.ts:454` | MEASURED weak: S3, S4, S5 survived (guard, limit, suspended state) |
| Migrations | `push/ux01-push.node.test.ts:11` (file exists), repo ratchets; DB drift in `launch-gates` and CI | `ops/control-center-migration*.unit.spec.ts` | `control-plane/flag-definition-migrations.unit.spec.ts:19`, `growth-config-validate-migration.unit.spec.ts:12` | `site-plans/subscription-credit.unit.spec.ts:454` (D-61 invariants present in migration), `scripts/ratchet/historical-artifacts-guard` | UNMEASURED; mostly existence checks (structure-only by nature) |
| Feature-flag controls | `direct-site/w104-direct-site.integration.test.ts:230` (flag OFF answers FEATURE_DISABLED), `direct-site/w104-direct-site.node.test.ts:21`; flag catalogue scripts `scripts/export-flag-*.ts` | `control-plane/flags-effective.kuxf.unit.spec.ts:18`, `control-plane/flag-hierarchy.unit.spec.ts` | `control-plane/flag-definition-migrations.unit.spec.ts:19`, `assistant/assistant-cost-alert-direct.unit.spec.ts:98` | `i18n/provider-copy.unit.spec.ts:98` (launch-locked flags fail closed) | UNMEASURED |

## 2. Mutation results (MUTATION-RUN, exact mutation in words)

Test commands: Clinic `cd apps/api && nice node --import ./test-env-setup.mjs --import tsx --test <files>`; backend-components `nice npx jest <file> --selectProjects unit`. Only the named focused files were run, except S1, where the whole `src/**/*.node.test.ts` unit tier (4329 tests) was run.

| # | Area | Mutation (words) | Focused tests | Result |
|---|---|---|---|---|
| M1 | Authorization | In `decideCapability` (`auth/authorization-matrix.ts`) the explicit-denial loop was removed, so a denied role is no longer refused | `auth/authorization-matrix.node.test.ts` | KILLED (3 tests fail: explicit denial, tenant-owner override, deny beats allow) |
| M2 | Tenant isolation | The cross-tenant check in `decideCapability` was replaced by `false` | same | KILLED (1: cross-tenant and tenant-less principals) |
| M2b | Authorization | Maker-checker self-approval check (`actor === requestedByUserId`) was replaced by `false` | same | KILLED (4) |
| M3 | Ledger | `sumLedgerAmounts` in `credits/credit-wallet-math.ts` adds with a flipped sign (add becomes subtract) | `credits/credit-drawdown.node.test.ts`, `credits/cr05-credit-wallet.node.test.ts` | KILLED (3) |
| M3c | Ledger | FIFO allocation takes `max(remaining, left)` instead of `min` | same | KILLED (2) |
| **S2 = M3b** | Ledger | The "insufficient credit balance" throw in `allocateConsumeFifo` was removed, so a consume larger than the wallet no longer fails | same | **SURVIVED** (23 of 23 pass) |
| M4a | Idempotency | Fawry webhook idempotency key in `vendor-psp.gateways.ts` lost its status suffix (two sites), so a PENDING and a PAID event share a key | `billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts` | KILLED (1) |
| M4b | Idempotency | The Paymob refund call sends a constant idempotency key instead of the request key | same | KILLED (1) |
| M6 | Consent | Revoked-grant check removed from `evaluateAccess` (`passport-consent/consent-engine.core.ts`) | `passport-consent/passport-consent.node.test.ts`, `w174-consent-items.node.test.ts` | KILLED (1) |
| M6b | Consent | One-time grant "already consumed" check removed | same | KILLED (1) |
| M6c | Consent | Expiry comparison inverted | same | KILLED (5) |
| **S6 = M7** | Tenant isolation / consent | The grant list is no longer filtered by `g.tenantId === req.tenantId` | same | **SURVIVED** (32 of 32 pass) |
| **S7 = M7b** | Tenant isolation / consent | The actor-versus-request tenant mismatch check was replaced by `false` | same | **SURVIVED** (32 of 32 pass) |
| M8 | Refunds | `canApproveRefunds` in `billing/patient-money.ts` always returns true | `billing/mn01-patient-money.node.test.ts`, `enterprise-org/refund-policy.node.test.ts`, `billing/overpayment-policy.node.test.ts` | KILLED (1) |
| M9 | Refunds | `refundableRemaining` ignores prior refunds (returns the original amount) | same | KILLED (1) |
| M9b | Refunds | Approval threshold doubled | same | KILLED (1) |
| M9c | Refunds | Only COMPLETED prior refunds are counted (pending ones ignored, allowing a double refund) | same | KILLED (1) |
| **S3 = M5a** | Entitlements | `EntitlementGuard.canActivate` returns true (fail open) when no tenant can be resolved | `entitlements/pl03-entitlements`, `ai04-ai-plan-gates`, `pl04-controller-coverage`, `quota-atomicity` (all `*.node.test.ts`) | **SURVIVED** (10 of 10 pass) |
| **S4 = M5b** | Entitlements | `assertWithinLimit` allows one more than the plan limit (`<= limit + 1`) | same | **SURVIVED** |
| **S5 = M5c** | Entitlements | A READ_ONLY or SUSPENDED subscription no longer switches `mod_*` entitlements off | same | **SURVIVED** |
| **S1 = M10** | Authorization (controller) | `@UseGuards(JwtAuthGuard, EntitlementGuard)` was deleted from `billing/patient-money.controller.ts`, so the patient-money endpoints lose authentication at the class level | full Clinic unit tier, 4329 tests | **SURVIVED**: the failing set (57, pre-existing) is identical with and without the mutant |
| B1 | Ledger (BC) | `LedgerBook.post` credit-normal balance delta sign flipped (`src/pay/ledger.ts`) | `src/pay/ledger.unit.spec.ts` | KILLED (property test, liability would go negative) |
| B2 | Idempotency (BC) | Replay check (`this.txs.has(tx.key)`) removed | same | KILLED (property test) |
| B3 | Ledger (BC) | Unbalanced debit-versus-credit check removed | same | KILLED (1) |
| B4 | Ledger (BC) | "Liability would go negative" guard removed | same | KILLED (2) |
| (not run) | Rollback | ROLLBACK replaced by COMMIT in a dry-run wrapper | NOT-RUN | The wrappers (`infra/tofu/live/staging/frankfurt/agent-roles/*-roles-split.sh`, `scripts/separation/platformsplit-dbname.test.mjs`) are separation files and need a Docker Postgres; this is the PR 1115 class. See pilot step P4 |

### Survivors ranked by risk

| Rank | ID | Risk | Why it matters | What would kill it |
|---|---|---|---|---|
| 1 | S1 | Critical | Money endpoints silently unauthenticated; no unit test reads guard metadata (3 of 178 source files with `@UseGuards` have any test) | A node test that walks every `*.controller.ts`, loads it, reads `__guards__` metadata, and asserts `JwtAuthGuard` (or `@Public()`) per class and per handler, against an allowlist, like `pl04-controller-coverage` but on guards |
| 2 | S2 | High | Credit wallet overdraft (money) | A test that consumes more than the balance and expects the throw, plus a property that `simulateWalletOps` rejects an over-consume |
| 3 | S3 | High | Entitlement guard fails open when the tenant is missing; the guard has no behavioural unit test | Unit test with a fake `Reflector`, a fake `EntitlementsService`, a request without tenant, expecting false; also platform-super-admin bypass and GET read-only grace |
| 4 | S5 | High | A suspended or read-only tenant keeps paid modules | Unit test on `EntitlementsService.resolve` with a fake prisma returning a SUSPENDED subscription |
| 5 | S4 | Medium | Plan limit off by one (seats, branches) | Boundary test: count == limit passes, count == limit + 1 throws |
| 6 | S6 | Medium (PHI) | Consent grants of another tenant are considered | Cross-tenant grant with the same subject and grantee user ids must be refused by the grant filter alone |
| 7 | S7 | Medium (PHI) | Actor tenant mismatch not checked | Actor of tenant B, request of tenant A, grant of A: expect TENANT_MISMATCH. Note S6 and S7 are two layers of one defence in depth: each alone is covered by the other, so the true risk is both gone; the test must pin each layer separately |

The existing `quota-atomicity.node.test.ts` (`:16-65`) is the structure-only pattern to avoid for new work: it asserts regexes over source text and cannot fail on a semantic mutation. Its integration counterparts probably cover behaviour, but that is NOT-RUN here.

## 3. Proposed first mutation pilot (small, high risk, not in PRs)

Recommendation: start with a zero-dependency seeded-mutant script, then add Stryker only if the script proves useful (nothing was installed for this review, and the repo precedent is `ah-c2-q522-mutation-check.mjs`).

P1. Script `scripts/ci/mutation-pilot.mjs` (new, additive, Clinic): reads a table `scripts/ci/mutation-pilot.mutants.json` of `{id, file, find, replace, tests[]}`; for each row copies the repo file to a temp directory copy (never edits the checkout), applies the exact-string replacement (fails if `find` is absent or not unique), runs only the listed focused test files with `nice`, and requires the run to FAIL. Unit test `scripts/ci/mutation-pilot.test.mjs` proves a synthetic mutant is reported as killed and a no-op mutant as survived.

P2. First table (the 25 mutants of section 2, 18 already kill, 7 survivors become the "must fail after the new tests land" rows):
- Clinic: `apps/api/src/auth/authorization-matrix.ts`, `apps/api/src/entitlements/entitlement.guard.ts`, `apps/api/src/entitlements/entitlements.service.ts`, `apps/api/src/credits/credit-wallet-math.ts`, `apps/api/src/billing/patient-money.ts`, `apps/api/src/passport-consent/consent-engine.core.ts`, `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.ts`, plus the controller `apps/api/src/billing/patient-money.controller.ts` (guard removal).
- backend-components: `src/pay/ledger.ts` (own repo, own script; same table shape).

P3. Tests to add so the 7 survivors die (additive test files only): `apps/api/src/common/controller-guard-coverage.node.test.ts` (S1), `apps/api/src/credits/credit-overdraft.node.test.ts` (S2), `apps/api/src/entitlements/entitlement.guard.node.test.ts` (S3), `apps/api/src/entitlements/entitlements.resolve.node.test.ts` (S4, S5), `apps/api/src/passport-consent/consent-engine.tenant-layers.node.test.ts` (S6, S7).

P4. Rollback class: a table row for the dry-run wrappers belongs to the separation owners (frozen scope here). Proposed only: when the coordinator allows, a mutant that flips `ROLLBACK;` to `COMMIT;` in `*-roles-split.sh` run against the Docker fixture that `platformsplit-dbname.test.mjs` already uses, expecting its D5 test to fail. NOT-RUN here.

P5. Where it runs: a manual or nightly local job (`npm run test:mutation-pilot`), not a required PR check and not in `ci-required`. A PR touching one of the pilot files may run only the rows of that file (path filter), advisory first. It adds no gate and no calendar wait.

Pass criterion (numeric): all table rows report KILLED (0 survivors), the table holds at least 25 rows, the script's own self-test passes, the whole pilot finishes in under 10 minutes on a load below 60 Mac, and the 7 survivors S1 to S7 are all KILLED by the new tests. A row may only be removed with a reasoned "equivalent mutant" note in the table. Stryker follow-up criterion: on the same 8 Clinic files, mutation score of at least 90 percent with the node:test command runner, equivalent mutants listed.

## 4. Architecture boundary enforcement

### 4a. What exists today (CODE-READ)

| Repo | Existing boundary or fitness check | Kind |
|---|---|---|
| Clinic | `apps/api/src/marketplace/g01-s12-boundary.node.test.ts`; `compliance/g01-s12a-cache-boundary.node.test.ts` (every cache registered, tenant keyed); `migration-hub/single-writer-architecture.node.test.ts` and `architecture-ownership.node.test.ts`; `compliance/revenue-single-path.node.test.ts`, `period-write-sites.node.test.ts`, `g01-w489-posted-money-edit-ratchet.node.test.ts` (single writer ratchets for money rows); `common/repo-hygiene-ratchets.node.test.ts`; `config/host-literals.node.test.ts` (ADR-059 no domain literal); `compliance/no-tax-authority.node.test.ts`; `passport-instalments/...no-funds-advance.guard.node.test.ts`; `contracts-pin.node.test.ts`; `entitlements/pl04-controller-coverage.node.test.ts` (decorator text); `scripts/ci/document-capture-fitness.mjs` (+ allowlist ratchet), `scripts/ci/shared-pin-check.mjs`, `check-shared-package-versions.mjs`, `pr-scope-guard.mjs`, `no-skip-token-on-code.sh`; `scripts/separation/*` (AH-C2 verifier family, `g2-policy-build.mjs`, `c14-negative-control.mjs`); `scripts/admin-separation/inventory-ops.rules.mjs`, `route-reconcile.mjs`, `q603-help-routes.test.mjs`; `launch-gates/*`; `.github/workflows/ip-exposure.yml` (private denylist, baseline shrink-only) | mostly textual scans and ratchets; no import-graph tool |
| backend-components | `tools/cycle-gate.mjs` + `tools/cycle-baseline.json` (module-level runtime import cycle ratchet), `tools/consumer-guard.mjs` (moved, not copied), `tools/tree-gate.mjs`, `tools/package-guards.mjs`, `src/auth/admin-route-classification.ts` (+ spec), `src/auth/brand-naming.unit.spec.ts`, `scripts/separation/c14-negative-control.mjs`, comment-level rules ("passport must not import commissions") enforced only by the cycle gate | cycle ratchet is the only import-graph rule |
| Marketplace | `apps/api/boundaries/{config,classification,baseline,data-split*}.json` (module zones, data-split access), `.github/ci/contract-route-ownership.mjs`, `openapi-compat.mjs`, `Docs/recovery/naming-inventory.json`, eslint config only in `apps/web` and `apps/ops` (no `no-restricted-imports`) | zone classification plus baseline |
| Provider-services | `scripts/ratchet/*` (no-copies duplicate guard, handle-reads R7 ratchet, historical migration artifacts guard, data ownership check), `.github/workflows/independence.yml` + `scripts/independence-smoke.mjs` (boots with the Marketplace unreachable), `guard-manifest-refresh.yml` | strongest enforcement: runtime independence smoke plus ratchets |
| Workspace (`kiorly-workspace`) | `.github/actions/naming-gate`, `platform/naming/*`, `tools/fitness/boundary-r1-r6.mjs` (R1-R6 zone import and Prisma model ownership scanner, shadow mode unless `--enforce`), `platform/testkit/arch-fitness.ts`, `platform/test/fitness.test.ts` | the only generic scanner; applied per repo through classification files |

The "naming gate" and "route classification" named in `AGENTS.md` are not in the Clinic tree (CODE-READ); they live in the workspace repo (`naming-gate` action) and in backend-components and Marketplace (route classification). Clinic has no import-boundary lint at all: no eslint boundary rule, no dependency-cruiser, and `apps/api` has no `eslint.config` (only `apps/web`).

### 4b. Measured Clinic module graph (CODE-READ, regex over relative imports, non-test files, `apps/api/src`)

The Clinic API is still a modular monolith, so a boundary can only be a ratchet on today's edges, not a hard ban:
- `passport-consent`, `passport-identity`, `passport-instalments`, `passport-portal`, `passport-v2-g2`, `passport-v2-g3`, `migration-hub`, `health-twin`, `credits` import only infrastructure (auth, prisma, common, feature-flags, a few of scheduling, nurse, messaging, markets, billing-platform): a clean, enforceable fence.
- `marketplace` has 11 inbound importers from `nurse`, 11 from `direct-site`, 11 from `clinical`, 7 from `growth`, 4 from `kiorly`, 3 from `subscriptions`, plus promotions, encounters, reports, patients.
- `billing-platform` (Pay surface) has inbound from `reports` (5), `subscriptions` (4), `clinical` (4), `billing` (4), `plans` (3), `marketplace` (3), `admin` (3), `growth` (3), and others; it imports `credits`, `kiorly`, `growth`, `subscriptions`.
- `kiorly` imports `marketplace` (4), `credits`, `growth`, `patients`; `billing-platform` imports `kiorly` (4): a cycle between the Kiorly commercial layer and Pay.
- `admin` imports 47 files of `common`, plus `clinics`, `subscriptions`, `markets`, `storage`, `billing-platform` (3); only `markets` (1) imports `admin` (inbound is small, good).
- `clinical` imports `marketplace` (11) and `billing-platform` (4): clinical depends on the commercial surfaces.

### 4c. Missing forbidden-dependency rules (proposed; none touches frozen infrastructure, launch gates or G01-G20)

All as a shrink-only ratchet: the baseline is generated from today's edges and may only go down, the same model as `tools/cycle-gate.mjs` and `scripts/ratchet/`. One zero-dependency script, `scripts/ci/import-boundary-gate.mjs` (+ test with a red-first synthetic violation, as `g01-s12-boundary.node.test.ts` does), run in the existing sparse `scripts/ci` job. No new required check name.

| ID | Boundary protected | Rule (from, to) | Repos |
|---|---|---|---|
| FD1 | Passport platform | no module outside `passport-*` may import a `passport-*` module except through its published module entry; `passport-*` may not import `billing`, `billing-platform`, `marketplace`, `kiorly`, `admin`, `clinical` | Clinic, backend-components (`passport-v2-g1`, `passport must not import commissions` already comment-level) |
| FD2 | Marketplace and Provider | R1 to R6 of `boundary-r1-r6.mjs` run with `--enforce` (today shadow); a Clinic module may not import `marketplace` internals except the port layer; new importers of `marketplace` beyond the 11-11-11-7 above fail | Clinic, Marketplace, Provider-services |
| FD3 | Pay | only `billing-platform/payment-gateways` may import a PSP vendor module; nothing outside `billing-platform` may import `vendor-psp.gateways` or `kiorly-pay.gateway`; `credits` may not import `billing-platform` (1 edge today) | Clinic |
| FD4 | Admin / control plane | no module may import `admin` (1 inbound edge, `markets`, to be removed); `admin` may not import patient-clinical modules (`clinical`, `encounters`, `patients`) | Clinic, Marketplace |
| FD5 | AI platform | `clinic-ai`, `assistant` may not import `billing`, `billing-platform`, `credits`, `invoices`; any AI module that reads patient data must import the consent port (`passport-consent`), checked by a "calls evaluateAccess or the port" scan | Clinic, backend-components (`src/ai`) |
| FD6 | Money single writer (extends the existing `revenue-single-path` idea) | writes to `creditLedgerEntry`, refund and payout tables only from the owning module; a textual write-site ratchet like `g01-w489` for the credit ledger and payout tables | Clinic |
| FD7 | Tenant scope | any `prisma.<model>.(findMany|findFirst|update|delete...)` on a tenant-owned model without `tenantId` in the `where` is a ratchet entry (shrink only); a generic version of the E03 sweep, static, no DB | Clinic, Marketplace, Provider-services (`handle-reads` R7 is the model) |
| FD8 | Public versus private | no file in a public repo may import or mention a private package (`held-vertical-repo`, `kiorly-premium-components`, workspace-private paths); extend `ip-exposure.yml` baseline logic with an import-path denylist that needs no secret; vendored tarballs are listed in an allowlist with sha256 (Clinic `vendor/*.sha256`) | all four |
| FD9 | Controller guards | the S1 test: every controller class has `JwtAuthGuard` or `@Public()` with a reasoned allowlist; `@Public()` handlers must be in the route classification | Clinic (Provider already has `g01-w463-provider-public-routes.unit.spec.ts:104` as the model) |
| FD10 | Cycles | adopt `tools/cycle-gate.mjs` in Clinic (module-level runtime cycle ratchet), starting with the `kiorly` and `billing-platform` cycle | Clinic |
| FD11 | Platform artifact pins | extend `shared-pin-check` so a repo cannot import a `@kiorly/*` subpath that its pinned version does not export (resolve at build) | Clinic, Marketplace, Provider-services |

Sequencing proposal (cheapest first, no founder decision needed, all class A or B reversible): FD9 and S1 test, then FD10, then FD3 and FD4, then FD8, then FD1, FD5, FD7; FD2 `--enforce` and FD6 after the Marketplace and Provider owners agree (shared classification files).

## 5. Open points (labelled, not claims)

- The 57 pre-existing local unit failures (section 0) were not investigated; they may be an env issue of this Mac (fonts, QR, PDF) and are independent of this review.
- Integration tier results (rollback, tenant sweep, entitlement behaviour) are UNVERIFIED here: no Postgres available to this run.
- The inventory test counts for Marketplace, Provider-services and backend-components are file counts from `git grep` over origin/main (CODE-READ); only backend-components `pay/ledger.ts` was mutation-run there. Marketplace and Provider-services sensitivity is UNMEASURED.
- The regex module graph in 4b has the same limit as `cycle-gate.mjs` (a plain import used only as a type counts as an edge).

## Copy block

```
Track C (read-only) result: 25 mutants run (21 Clinic unit tier, 4 backend-components pay ledger): 18 killed, 7 survived. Rollback->commit and all DB tiers NOT-RUN (no Postgres; separation scripts frozen).
Survivors by risk: (1) JwtAuthGuard deleted from patient-money.controller: full 4329-test unit tier identical; (2) credit wallet overdraft throw removed; (3) EntitlementGuard fails open without tenant; (4) suspended subscription keeps mod_* entitlements; (5) plan limit off by one; (6,7) consent engine tenant filter and actor-tenant check each removable alone.
No Stryker, dependency-cruiser or eslint boundary rules in any of the 4 repos. Existing: tools/cycle-gate (BC), scripts/ratchet (Provider), apps/api/boundaries (Marketplace), boundary-r1-r6.mjs shadow (workspace), Clinic text ratchets.
Pilot: scripts/ci/mutation-pilot.mjs + mutants table over 8 Clinic files + BC src/pay/ledger.ts; pass = all >=25 rows killed, 0 survivors incl. S1-S7, <10 min, nightly/manual only, no PR gate.
Boundary rules FD1-FD11 (ratchet, shrink-only): Passport fence, Marketplace/Provider R1-R6 --enforce, Pay vendor fence, Admin no inbound, AI no billing, credit/payout single writer, tenantId-in-where scan, public/private import denylist, controller guard coverage, cycle gate in Clinic.
```
