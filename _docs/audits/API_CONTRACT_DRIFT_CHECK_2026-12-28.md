# API contract drift check (Q-579)

> **Status:** MEASURED-SCRATCH read-only audit — no controller, route map, OpenAPI export, generated consumer file, contract, pin or queue artefact edited; no code pushed; no `workflow_dispatch`; no LIVE/TEST call; no real data; no MFA-gated flag; no `scripts/separation/**` or `apps/api/prisma/**` edit. The only file of this row is this new audit note.
>
> **Queue row:** Q-579 (`_docs/agent-queue/WORK_QUEUE.md`) · **Branch:** `deepseek/q579-api-contract-drift` · **Worktree:** `_worktrees/kiorly-clinic/deepseek-q579-api-contract-drift` · **Claim commit:** `d557ec2c7` (pushed as `docs(queue): claim Q-579 [skip ci]`)
>
> **As of:** measurements 2026-12-28T23:05Z–23:12Z (2026-12-29 03:05–03:12 GST). **Measured heads are listed in section 1.**

**One-line answer:** controllers → exported OpenAPI is **clean in both repositories** (0 drift) and the Marketplace route inventories are **current**, but the drift sits at the **consumer edge**: the `kiorly-contracts` pinned marketplace spec is missing the Clinic's `GET /bookings/{externalRef}/queue-estimate` (1 drift; the existing cross-repo test fails when both checkouts are siblings, and goes quiet in CI), the Clinic's `@kiorly/contracts` pin lags contracts main by **5 minors** (existing check fails only when a sibling checkout is present), three generated consumers of the exported OpenAPI are **stale** (Clinic web types **+550 paths**; Marketplace ops schema **469 paths gone / 4 added**; Marketplace mobile snapshot **507 operations gone / 4 added**), and the Clinic committed A0 ownership inventory is **stale vs current main** (4 unclassified components, 687 changed JSON lines), which also produces **1 false kernel-served ADMIN_OWNED conflict** in `route-reconcile` (0 with a freshly generated A0 inventory in `/tmp`). Two passes at each fixed head produced **identical** results.

**Evidence labels:** `MEASURED-SCRATCH` = command actually executed twice on detached scratch checkouts at the SHAs in section 1, output captured, scratch removed afterwards (section 8). `CODE-READ` = source/CI/pins inspected, not executed. `UNVERIFIED` = not run. No claim is made of `VERIFIED_TEST`, `DEPLOYED_TEST` or any closure criterion; no criterion is marked MET.

---

## 0. At a glance

| Signal | Finding | Label |
|---|---|---|
| Controller → exported OpenAPI drift | `kiorly-clinic` **0** (export byte-identical, sha256 `cf543dee…`); `kiorly-marketplace` **0** (1793 operations, byte-identical, sha256 `fdfe8c5d…`) | MEASURED-SCRATCH |
| Route inventory drift | Marketplace gateway route map, admin route inventory and cross-service route ownership **0 findings**; Clinic `route-reconcile` **189 A0-only routes, one of which is also a kernel-served ADMIN_OWNED conflict** against the committed A0 inventory (**0 conflicts / 3 unclassified** with a fresh A0); `inventory-ops --check` **exit 1** (4 unclassified, stale inputs, 687 changed JSON lines) | MEASURED-SCRATCH |
| `kiorly-contracts` consumer drift | **1** drift: Clinic consumer spec has `GET /bookings/{externalRef}/queue-estimate` (`clinic:apps/api/openapi/marketplace.openapi.json:771`, controller `:174`); contracts pinned spec (`openapi/kiorly-marketplace.v1.openapi.json`) lacks the path; test `test/openapi-drift.test.ts:48` fails (1 failed / 21 passed) | MEASURED-SCRATCH |
| Contract pin lag | Clinic `@kiorly/contracts` **2.24.0** vs contracts main **2.29.0** → lag **5 minors** (allowed ≤ 1), pin `clinic:apps/api/package.json:45`, assertion `clinic:apps/api/src/contracts-pin.node.test.ts:44`; Marketplace API pin **2.0.0** (lag 29), mobile **2.15.0** (lag 14) with a documented deferral (`marketplace:apps/api/src/served-handles/d09-contract.ts:7-9`) and no lag check | MEASURED-SCRATCH / CODE-READ |
| Generated OpenAPI consumers | Clinic web `apps/web/src/lib/openapi-types.gen.ts`: **42,129 changed lines, +550 paths** (803 → 1353); Marketplace ops `apps/ops/src/api/schema.d.ts`: **56,571 changed lines, 469 paths gone / 4 added**; Marketplace mobile snapshot + schema: **144,157 changed lines, 507 operations gone / 4 added** | MEASURED-SCRATCH |
| Stability | Pass 1 vs pass 2 at clinic `d557ec2c7` identical; pass 4 vs pass 5 at clinic `a62a0db1` identical; both pairs identical line-for-line | MEASURED-SCRATCH |
| CI coverage | Marketplace export, compat, admin-route lint and reported route ownership are gated; Clinic export/codegen/route-inventory checks and the Marketplace ops/mobile codegen are **not wired** in CI; the two cross-repo contract assertions are skipped when the sibling checkout is absent | CODE-READ |

---

## 1. Scope, heads, toolchain and method

### 1.1 Measured heads (detached scratch checkouts; exact SHAs)

| Repository | Role in this check | Measured SHA | Note |
|---|---|---|---|
| `kiorly-clinic` | Controllers → OpenAPI export, route/ownership inventory, generated web types, `@kiorly/contracts` consumer | `a62a0db1ae512759996179c20c9c797fd6f5c63d` | latest `origin/main` at 23:08Z; earlier passes 1–2 ran at `d557ec2c75cc94ad4d1fe178ca732594fc493c4e` (main at 23:05Z) with identical results; delta `d557ec2c7..a62a0db1` is 3 docs files only (section 6) |
| `kiorly-marketplace` | Controllers → OpenAPI export, compat, gateway route map, admin route inventory, cross-service route ownership, ops/mobile generated clients | `00c8d7430c1c8b5561ad04704659bf4b2b09cf89` | frozen main (H0); unchanged during the audit |
| `kiorly-contracts` | Consumer contract ↔ pinned marketplace spec ↔ consumer copies; generated files | `7b1292e58f26cf895f4d9dc869ef2cfe7f481539` | unchanged during the audit; package version `2.29.0` (`package.json:3`) |
| `kiorly-backend-components` | `platform` sources for the Clinic A0 ownership inventory and `platform:` evidence paths | `e2ef7bbd47a84cef9762b240bf61bb89b971d598` | version `0.86.0`; the `platform.ref` pinned by marketplace `libs.lock.json`; read-only, no install |
| `kiorly-provider-services` | Provider OpenAPI at the pin used by the Marketplace route-ownership check | `07f5568bbfc717afdc1a56916cd66ee5e1431183` | the `apps/api/test-two-service/provider.ref` pin; read-only, one file read |

### 1.2 Toolchain and scratch layout

- Node **v26.15.1**, npm **11.12.1** — matches the `node-version: "26"` default of both repositories' CI setup actions. Node 26 was installed into a temporary directory (the host default node is 24); nothing global was changed.
- Scratch root `/private/tmp/q579-scratch` with sibling directories `clinics-management`, `kiorly-marketplace`, `kiorly-contracts`, `kiorly-backend-components`, `kiorly-provider-services`, each a detached `git worktree` at the SHA in section 1. The sibling layout matters: `kiorly-contracts/test/openapi-drift.test.ts` and `kiorly-clinic/apps/api/src/contracts-pin.node.test.ts` resolve `../clinics-management/...` and `../../../kiorly-contracts` respectively; both cross-repo checks only exercise their cross-repo assertions in this layout.
- Setup commands (dependency installation, **not** drift checks; run inside scratch only):
  - Clinic: `npm ci`; `DATABASE_URL=<placeholder> npm run prisma:generate -w api`; `npm run build -w @kiorly/field-visit`.
  - Marketplace: `node scripts/bootstrap.mjs` (builds the pinned `@kiorly/platform` 0.86.0 into `vendor/kiorly-platform` and the vendored libs), `npm ci`, `node scripts/bootstrap.mjs --prisma-client`.
  - Contracts: `npm ci`.
- Clinic export environment: synthetic placeholder `JWT_SECRET` and `ENV_TAG=test`, placeholder `DATABASE_URL`; **no server or database was contacted**. A module import logged `Database 'kiorly' does not exist on the database server` during the Clinic export; the export still exited 0 and wrote a byte-identical document (the route table is built from controller metadata, not data).
- Neutral naming: no private local-only product is named anywhere in this note; the repos referenced are `kiorly-clinic`, `kiorly-marketplace`, `kiorly-contracts`, `kiorly-backend-components`, `kiorly-provider-services`.

### 1.3 What "drift" counts as in the tables

| Check family | Drift count definition |
|---|---|
| OpenAPI export (`openapi:export` + `git diff --exit-code`) | Changed lines in the committed generated OpenAPI / `Docs/API.md` (0 = byte-identical; `git diff` exit 0) |
| Route inventory | Findings the check reports: routes only in one side (`a0Only`, `mpOnly`), kernel-served `ADMIN_OWNED` conflicts, unclassified components/routes; for `inventory-ops --check`, the byte-compare result (first differing line, changed JSON lines, component entries added/removed, unclassified) |
| Contract tests | Failed tests / failed assertions and the paths or version pairs they report |
| Generated consumer (`codegen`, `gen:api`) | Changed lines (`git diff --numstat`), and paths/operations added or missing versus the committed generated file |

Every table row below is `MEASURED-SCRATCH` unless a cell says `CODE-READ`. "First 5 drifts" gives `file:line` for each item; where a check reports fewer than 5, all are listed.

---

## 2. `kiorly-clinic` — per-repo table

Commands run from the Clinic scratch root unless the working directory is stated; test commands run from `apps/api` with the repository's own loader flags (`node --import ./test-env-setup.mjs --import tsx --test …`).

| ID | Check (existing command) | Exit | Drift count | First 5 drifts (`file:line`) |
|---|---|---|---|---|
| C1 | **OpenAPI export drift:** `JWT_SECRET=<synthetic> ENV_TAG=test npm run openapi:export -w api`, then `git diff --exit-code -- apps/api/openapi/openapi.json` | `0` / `0` | **0** — byte-identical (`cf543dee…`), 1353 paths / 1532 operations | none |
| C2 | **OpenAPI conformance** (existing unit test): `node --import ./test-env-setup.mjs --import tsx --test src/openapi-conformance.node.test.ts` | `0` | **0** (3/3 pass: path params, unique operationIds, `$ref`s) | none |
| C3 | **Clinic consumer spec ↔ controller** (QA-04): `… --test src/marketplace/qa04-marketplace-openapi.node.test.ts` | `0` | **0** (13/13 pass: required operations exist, controller routes documented, enum/params/basePath) | none |
| C4 | **Contract event-schema copies:** `node scripts/sync-contract-events.mjs --check` | `0` | **0** — `checked 100 schemas against @kiorly/contracts 2.24.0` | none |
| C5 | **Contracts pin / lag** (existing test, sibling `kiorly-contracts` present): `… --test src/contracts-pin.node.test.ts` | `1` | **1** (5 tests: 4 pass, 1 fail) | 1. `apps/api/src/contracts-pin.node.test.ts:44` — `pinned 2.24.0 lags 2.29.0 by more than one minor`; pin `apps/api/package.json:45` (2.24.0) vs `kiorly-contracts/package.json:3` (2.29.0); the sub-test returns early when no sibling is present (`:40-42`, comment `CI: the pinned tarball is the guard`) |
| C6 | **Route-inventory reconciliation:** `node scripts/admin-separation/route-reconcile.mjs --inventory _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json --mp-routes <mp>/Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json --kernel-spec <mp>/apps/api/src/service-profile/kernel-owner-rules.unit.spec.ts --mp-ref 00c8d743 --json /tmp/…` | `0` (no `--strict`) | **189** A0-only routes (one of them — `POST admin/internal/legal/seal-verify` — is also a kernel-served `ADMIN_OWNED` conflict), 0 Marketplace-only, 0 unclassified (A0 1105 routes; MP inventory 916 operations) | First 5 A0-only routes (A0 evidence `file:line`, i.e. the source anchor recorded in the committed A0 inventory): 1. `DELETE admin/policy/:p` (PLATFORM_OWNED) — `platform:src/policy/policy.controller.ts:65`; 2. `GET admin/audit-integrity/verify` (PLATFORM_OWNED) — `platform:src/ops/audit-integrity.controller.ts:33`; 3. `GET admin/comms/audit/verify` (PLATFORM_OWNED) — `platform:src/comms/comms-admin.controller.ts:47`; 4. `GET admin/empi/masters/:p/assurance` (PASSPORT_OWNED) — `platform:src/empi/empi.controller.ts:41`; 5. `GET admin/empi/proposals` (PASSPORT_OWNED) — `platform:src/empi/empi.controller.ts:134`. Conflict: `POST admin/internal/legal/seal-verify` (InternalDashboardsController, module ops) — committed A0 class `ADMIN_OWNED`, evidence `platform:src/ops/internal-dashboards.controller.ts:80`, while the Marketplace kernel rule `admin/internal/legal/seal-verify` (`marketplace:apps/api/scripts/gen-service-route-map.mjs:57`) serves it |
| C6b | Attribution rerun of C6 with a **fresh A0 generated to `/tmp`** (committed inventory untouched) | `0` | **192** — 189 A0-only, 0 Marketplace-only, **0** kernel conflicts, **3** unclassified routes (189 + 3 distinct findings) | The single C6 conflict disappears and 3 routes become UNCLASSIFIED: `GET admin/comms/audit/verify`, `POST admin/comms/audit/seal`, `POST admin/internal/legal/seal-verify` — all `platform:src/audit-outbox/audit-chain/audit-chain-admin.controller.ts:19,22,38` (see C7) |
| C7 | **Ownership inventory check:** `node scripts/admin-separation/inventory-ops.mjs --marketplace <mp> --platform <bc@e2ef7bbd> --out _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json --check` | `1` | **4 unclassified components** + stale snapshot: first differing line **12**, **687** changed JSON lines, component multiset **+170 / −165** entries (by id: 27 added, 22 removed, 143 changed); fresh generation to `/tmp`: 2545 components, 1105 routes, 4 unclassified | 1. `_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json:12` — `inputs.marketplace.head` committed `6b92cf86` vs generated `00c8d743`; 2. `…:17` — `inputs.platform.head` committed `1d965135` (0.64.0) vs pinned `e2ef7bbd` (0.86.0); 3. `api:GET /admin/comms/audit/verify` UNCLASSIFIED — `platform:src/audit-outbox/audit-chain/audit-chain-admin.controller.ts:19`; 4. `api:POST /admin/comms/audit/seal` UNCLASSIFIED — `…:22`; 5. `api:POST /admin/internal/legal/seal-verify` UNCLASSIFIED — `…:38`; (6th) `be:platform:src/audit-outbox/audit-chain/audit-chain-admin.controller.ts` UNCLASSIFIED — `…:16` |
| C8 | **Generated web client types drift:** `npm run codegen -w web`, then `git diff --exit-code -- apps/web/src/lib/openapi-types.gen.ts` | codegen `0` / diff `1` | **42,129** changed lines (32,859 insertions / 9,270 deletions); paths **803 committed → 1353 regenerated (+550, −0)** | 1. `apps/web/src/lib/openapi-types.gen.ts:7` `/platform/observability/slo`; 2. `:24` `/platform/observability/slo/metrics`; 3. `:41` `/admin/audit-integrity`; 4. `:58` `/admin/audit-integrity/stored`; 5. `:75` `/admin/audit-integrity/verify` (line numbers in the regenerated file; the committed file's line 7 is `/auth/login`) |

### 2.1 Clinic notes

- **C1** — the committed `apps/api/openapi/openapi.json` is byte-identical to a fresh export at `a62a0db1` (sha256 `cf543deedf4b797b7c21a6ff3d3b948c039b44daac8ddc560b0964a04ea2776d`). The file was last changed in `7867bbe86` (2026-12-25); no controller change since then moved the export.
- **C5** — the lag is a real consumer-pin drift (`2.24.0` → `2.29.0` is five minors: 2.25, 2.26, 2.27, 2.28, 2.29). The event-schema copies themselves are current with the pinned `2.24.0` (C4 passes; the other four C5 tests pass). The lag assertion is skipped in CI because the contracts checkout is not a sibling there (`contracts-pin.node.test.ts:40-42`).
- **C6** — 189 A0-only routes is unchanged between the committed and the freshly generated A0 inventory (the A0 route set is 1105 in both), and `POST admin/internal/legal/seal-verify` is one of the 189; what changes is classification: the committed A0 still classes it `ADMIN_OWNED` although the kernel owner rule `admin/internal/legal/seal-verify` serves it; a fresh A0 has 0 kernel conflicts and 3 UNCLASSIFIED audit-chain routes. A0-only means "absent from the Marketplace committed admin route inventory at `00c8d743`", not "unowned"; the class split of the 189 at the committed A0 is PLATFORM_OWNED 55, MARKETPLACE_OWNED 103, PASSPORT_OWNED 28, ADMIN_OWNED 3 (fresh A0: 53 / 103 / 28 / 2 / UNCLASSIFIED 3).
- **C7** — the committed generated A0 inventory is a snapshot taken at Marketplace `6b92cf86` and platform `1d965135` (0.64.0); current main is Marketplace `00c8d743` and platform pin `e2ef7bbd` (0.86.0). The 4 unclassified components are all the new owner audit-chain controller (`platform:src/audit-outbox/audit-chain/audit-chain-admin.controller.ts` lines 16, 19, 22, 38) not yet classified in `scripts/admin-separation/inventory-ops.rules.mjs`. The committed file was **not** rewritten: fresh output went to `/tmp` only.
- **C8** — the generated web client (`apps/web/src/lib/openapi-types.gen.ts`, last changed in `61b8be7a7` on 2026-12-20) was generated from an older API surface than the current exported OpenAPI (which was last updated 2026-12-25 and is reproduced byte-identically in C1). The regenerated file adds 550 paths and removes none; the committed fixture still contains 803 paths. This is consumer-side drift, not controller drift.
- **C2/C3/C4** pass and are part of the Clinic unit suite (the CI `unit` job runs `src/**/*.node.test.ts`); **C5**'s lag case and **C1/C6/C7/C8** have no CI step (section 5).

---

## 3. `kiorly-marketplace` — per-repo table

| ID | Check (existing command) | Exit | Drift count | First 5 drifts (`file:line`) |
|---|---|---|---|---|
| M1 | **OpenAPI export drift (CI-gated):** `npm run openapi:export -w apps/api`, then `git diff --exit-code -- apps/api/openapi Docs/API.md` | `0` / `0` | **0** — `1793 operations`, byte-identical (`fdfe8c5d…`) | none |
| M2 | **OpenAPI compat vs the latest main parent:** `node .github/ci/openapi-compat.mjs --base-ref 00c8d743^ --file apps/api/openapi/kiorly-api.v1.openapi.json --accept .github/ci/openapi-compat-accepted.json` | `0` | **0** — `compatible (additive changes only)` (accepted file has 197 reviewed entries) | none |
| M3 | **Gateway route map freshness:** `node apps/api/scripts/gen-service-route-map.mjs --check` | `0` | **0** — `service-route-map.json is current` | none |
| M4 | **Admin route classification + inventory (CI lint):** `node apps/api/scripts/lint-admin-route-classification.mjs`, then `git diff --exit-code -- Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json` | `0` / `0` | **0** — inventory 916 operations; classes GLOBAL 251, MARKETPLACE 319, BUSINESS 127, SHARED 124, PUBLIC 17; 26 domains; `residualGaps=3` | none |
| M5 | **Vendored tarball integrity:** `node scripts/vendor-integrity.mjs` | `0` | **0** — `vendor-integrity: OK` (every committed `vendor/**/*.tgz` matches its `libs.lock.json` sha256) | none |
| M6 | **Generated ops schema drift:** `npm run gen:api -w @kiorly/admin-web`, then `git diff --exit-code -- apps/ops/src/api/schema.d.ts` | gen `0` / diff `1` | **56,571** changed lines (16,908 insertions / 39,663 deletions); paths **2098 committed → 1633 current (+4 added, 469 committed paths not in the current export)**; first differing hunk at line 7 is an ordering move | First 5 committed paths absent from the current export (committed line): 1. `apps/ops/src/api/schema.d.ts:418` `/api/v1/admin/provider-adapters`; 2. `:435` `/api/v1/admin/provider-adapters/{family}/health`; 3. `:452` `/api/v1/admin/provider-adapters/{family}/test`; 4. `:469` `/api/v1/admin/provider-adapters/{family}/flip`; 5. `:486` `/api/v1/admin/provider-adapters/webhooks/{family}/{adapter}`. First added paths (fresh line): `:7` `/api/v1/health/service`, `:23` `/api/v1/internal/ports/{port}/{op}`, `:2021` `/api/v1/discovery/providers`, `:19687` `/api/v1/channels/whatsapp/inbound-relay` |
| M7 | **Generated mobile snapshot + schema drift:** `npm --prefix apps/mobile run gen:api`, then `git diff --exit-code -- apps/mobile/openapi apps/mobile/src/api` | gen `0` / diff `1` | **144,157** changed lines (47,385 insertions / 96,772 deletions) across 2 files: `apps/mobile/openapi/kiorly-api.v1.openapi.json` 87,586 lines, `apps/mobile/src/api/schema.d.ts` 56,571 lines; snapshot **2098 paths** vs current **1633**; **507 operations in the snapshot absent from the current export**, **4 current operations absent from the snapshot** | 1. `apps/mobile/openapi/kiorly-api.v1.openapi.json:892` `GET /api/v1/admin/provider-adapters`; 2. `:915` `POST /api/v1/admin/provider-adapters/{family}/health`; 3. `:947` `POST /api/v1/admin/provider-adapters/{family}/test`; 4. `:979` `POST /api/v1/admin/provider-adapters/{family}/flip`; 5. `:1021` `POST /api/v1/admin/provider-adapters/webhooks/{family}/{adapter}` (committed snapshot lines; snapshot sha256 `4623536b…` vs current export `fdfe8c5d…`) |
| M8a | **Cross-service route-ownership self-test (CI job step):** `PROVIDER_OPENAPI=<provider openapi at pin> node --test .github/ci/test-contract-route-ownership.mjs` | `0` | **0** — 11/11 pass (10 synthetic + real-data mutation) | none |
| M8b | **Cross-service route ownership (report-only CI job):** `node .github/ci/contract-route-ownership.mjs --provider <provider openapi at 07f5568b> --pin 07f5568bbfc717afdc1a56916cd66ee5e1431183 --report /tmp/…` | `0` | **0 findings** — provider operations 831, marketplace scanned routes 1932, provider gateway rules 85; info: provider rule `onboarding` has no documented provider operation (informational, does not fail) | none |

### 3.1 Marketplace notes

- **M1/M2/M4/M5/M8** are the CI-gated or CI-run checks and are clean at `00c8d743`. **M2** is designed as a PR gate; at main it was run with `--base-ref 00c8d743^` (the parent of the latest main commit) to measure the latest main merge's delta, not full history; the result is additive-compatible. `openapi-compat` compares the committed OpenAPI against the base ref; it is not a controller scan (that is M1).
- **M6** — `apps/ops/src/api/schema.d.ts` (last changed `f8d5368e`, 2026-12-21) and the mobile snapshot (`f8d5368e`, same commit) were both generated from a surface with 2098 paths; the current export has 1633 paths because the S5 owner slots (e.g. `admin/provider-adapters`, EMPI, `admin/policy`, reference-catalogues) are excluded from the Marketplace declared-view OpenAPI. The generated ops file also differs by path ordering; the 469 removed paths and 4 added paths are the semantic part. `gen:api` is not wired into CI (section 5) and the A0 inventory classifies that generator as `TEMPORARY_COMPATIBILITY` with the justification "must move to an Admin-owned contract in A1" (`clinic:scripts/admin-separation/inventory-ops.mjs:630`).
- **M7** — the mobile snapshot is described as "pinned snapshot used for the typed client" (`apps/mobile/scripts/gen-api.mjs:11`); `gen:api` copies the current export over it and regenerates the schema. Both files are stale by 8 days and by 507 operations.
- **M8** — CI runs the self-test and the report-only job (`contract-route-ownership`, `continue-on-error`, not in `ci-required`); the frozen provider pin in this repo is `07f5568b` (`apps/api/test-two-service/provider.ref`), and the provider OpenAPI was read from a detached worktree at that commit.

---

## 4. `kiorly-contracts` consumer cross-check

The contracts repository is the shared source of truth for cross-product boundaries; the cross-repo drift it can detect exists only when the consumer checkout is a sibling. The scratch layout has both `clinics-management` and `kiorly-marketplace` beside `kiorly-contracts`.

| ID | Check (existing command) | Exit | Drift count | First 5 drifts (`file:line`) |
|---|---|---|---|---|
| K1 | **Consumer contract ↔ pinned marketplace spec ↔ Clinic source:** `npx vitest run test/openapi-drift.test.ts` | `1` | **1 failed test of 22** (21 passed; 1 file, 1 failed test) — 1 path drift in the superset assertion; all other assertions pass (required operations, params/enums, basePath/auth headers, unique operationIds, OpenAPI validity, fixture validation, consumer-copy byte equality) | 1. `test/openapi-drift.test.ts:48` — `supersetOf` reports `$.paths./bookings/{externalRef}/queue-estimate`; the path exists in the Clinic consumer spec `apps/api/openapi/marketplace.openapi.json:771` (operation `marketplaceGetQueueEstimate` at `:773`; controller `apps/api/src/marketplace/marketplace.controller.ts:174`, `@Get("bookings/:externalRef/queue-estimate")`, handler `:177`) and is **absent** from `kiorly-contracts/openapi/kiorly-marketplace.v1.openapi.json`; it is also not in `consumer/kiorly-consumer-contract.json` `requiredOperations` (26 entries) |
| K2 | **Generated files up to date (CI step):** `npm run generate`, then `git diff --exit-code -- events flags src/generated` | `0` / `0` | **0** — 0 changed lines | none |
| K3 | **Full contracts test suite:** `npx vitest run` | `1` | **1 failed test file of 107** (106 passed); **1 failed test of 1098** (1097 passed) — the same K1 assertion | same single drift as K1 |

### 4.1 The `queue-estimate` drift in detail

- **Clinic side:** the Clinic's hand-curated consumer spec `apps/api/openapi/marketplace.openapi.json` (v1.6.0, 37 paths / 38 operations) documents `/bookings/{externalRef}/queue-estimate` at line 771; `apps/api/src/marketplace/marketplace.controller.ts:174` exposes it; its own controller-vs-spec test (C3, 13/13) passes. The path came in with `1ba65cf3b` (2026-12-12, CM12 queue wait estimate).
- **Contracts side:** `openapi/kiorly-marketplace.v1.openapi.json` (v1.7.0, 39 paths / 40 operations) has no such path; the spec was last changed in `c2d3d7d` (2026-12-20) and the consumer contract `consumer/kiorly-consumer-contract.json` does not require it either. The two consumer-contract copies (contracts and Clinic) are **byte-identical** (sha256 `572c3a320f199204e3c51794d355791063e46113a767b88f8a0919201a4cb994`), so the drift is in the marketplace spec surface, not in the copied consumer contract.
- **Why CI does not see it:** `test/openapi-drift.test.ts` resolves `../clinics-management/apps/api/openapi/marketplace.openapi.json` relative to `ROOT`, and wraps the read in `try/catch` (`:46-52`): a missing sibling yields `ENOENT` and the test returns early (comment: `standalone checkout / Kiorly moved on: pinning is the point`). The contracts `ci.yml` runs `npm test` without a Clinic checkout, so the cross-repo assertions are no-ops there; the Clinic CI likewise has no contracts checkout for C5. K2 and the rest of the suite are green.
- **Direction:** the test requires the contracts pinned spec to be an **additive superset** of the Clinic source spec; the contracts spec is missing one Clinic operation. No path, method, parameter, schema or enum elsewhere drifts (the `supersetOf` report is a single path).

### 4.2 Consumer pin inventory (`@kiorly/contracts` 2.29.0 at contracts main `7b1292e58`)

| Consumer | Pin (`file:line`; CODE-READ) | Installed / used (`MEASURED-SCRATCH` where installed) | Lag vs 2.29.0 | Enforced by an existing check? |
|---|---|---|---|---|
| Clinic `apps/api` | `file:../../vendor/kiorly-contracts-2.24.0.tgz` — `clinic:apps/api/package.json:45` | installed **2.24.0**; 100 event-schema copies match it (C4) | **5 minors** | Only when a sibling contracts checkout exists: C5 fails at `apps/api/src/contracts-pin.node.test.ts:44`; CI has no sibling and the sub-test returns early (`:40-42`) |
| Marketplace `apps/api` | `file:../../vendor/kiorly-contracts-2.0.0.tgz` — `marketplace:apps/api/package.json:47` (also `marketplace:package.json:50`) | installed **2.0.0** | **29 minors** | No lag check found; documented deferral: `marketplace:apps/api/src/served-handles/d09-contract.ts:7-9` ("The API itself stays on contracts 2.0.0 until the platform gate catalogue defines every launch gate of the newer flag catalogue") |
| Marketplace `apps/mobile` | `file:vendor/kiorly-contracts-2.15.0.tgz` — `marketplace:apps/mobile/package.json:31` | snapshot/schema generated from the current API export (M7) | **14 minors** | No lag check; its `gen:api` regenerates from the current export (M7) |
| Marketplace test inputs | `apps/mobile/vendor/kiorly-contracts-2.15.0.tgz` and `vendor/kiorly-contracts-2.20.0.tgz` read by `marketplace:apps/api/src/served-handles/d09-contract.ts:12-13`; both sha256-pinned in `libs.lock.json` `vendored` | read directly from the tarballs, not from `node_modules` | n/a (test inputs) | `vendor-integrity` M5 passes (digests match) |
| Clinic negative fixture | `vendor/kiorly-contracts-2.0.1.tgz` referenced only by `clinic:scripts/business-only/fixtures/negative/marketplace-leak/apps/api/package.json:7` | not installed | n/a (intentional fixture) | Not a consumer pin |

> **Note:** the Marketplace `2.0.0` pin is a documented, deliberate deferral (W399 gate catalogue), not an accidental stale lock; it is recorded here because it is the largest pin lag in the consumer set and because no automated check enforces the lag. The Clinic `2.24.0` pin is the only lag an existing test actively reports (when the sibling is present).

---

## 5. Check coverage vs CI (CODE-READ)

| Repository / check | CI-gated? | Evidence |
|---|---|---|
| Clinic OpenAPI export drift (C1) | **No** — no workflow step runs `openapi:export`; `git grep` over `.github/workflows/**` and `scripts/ci/**` finds none | `.github/workflows/*.yml`; `apps/api/package.json` `openapi:export` script exists but is not referenced by CI |
| Clinic OpenAPI conformance (C2), QA-04 (C3), contracts-pin (C5) | Partly — unit suite runs `src/**/*.node.test.ts`; C5's lag sub-test is **skipped without a sibling contracts checkout** | `apps/api/package.json` `test:unit`; `contracts-pin.node.test.ts:40-42` |
| Clinic contract event copies (C4) | No standalone step; part of C5 test | `apps/api/scripts/sync-contract-events.mjs --check` only called by the test |
| Clinic route-reconcile (C6) / inventory-ops `--check` (C7) | **No** — neither script is invoked by a workflow; the tool self-tests exist (`route-reconcile.test.mjs`, `inventory-ops.test.mjs`) | `.github/workflows/**` |
| Clinic web generated types (C8) | **No** — `codegen` is a manual script (`apps/web/package.json:10`); no workflow runs it or diffs the result | `.github/workflows/**` |
| Marketplace export drift (M1) | **Yes** — `OpenAPI is current`: `npm run openapi:export -w apps/api && git diff --exit-code apps/api/openapi Docs/API.md` | `marketplace:.github/workflows/ci.yml:112-113` |
| Marketplace OpenAPI validity | Yes (Redocly lint step) — not run in this audit | `marketplace:.github/workflows/ci.yml:115-116` |
| Marketplace openapi-compat (M2) | **Yes** — PR gate, base = PR base SHA | `marketplace:.github/workflows/ci.yml:917-932` |
| Marketplace gateway route map (M3) | Indirect — equality asserted by a unit spec (`admin-rules.unit.spec.ts:180`), no standalone `--check` step | `marketplace:.github/workflows/ci.yml` (unit job); `apps/api/src/service-profile/admin-rules.unit.spec.ts:180` |
| Marketplace admin route classification + inventory (M4) | **Yes** — `lint-admin-route-classification.mjs` is part of `apps/api` `lint` (`apps/api/package.json:16`), run by CI | `marketplace:.github/workflows/ci.yml:134` |
| Marketplace vendor integrity (M5) | **Yes** — `scripts/bootstrap.mjs` calls `verifyVendored` in CI setup | `marketplace:scripts/bootstrap.mjs`; setup action |
| Marketplace ops / mobile codegen (M6, M7) | **No** — `gen:api` appears only in the two `package.json` scripts; no workflow runs it | `marketplace:.github/workflows/ci.yml` |
| Marketplace cross-service route ownership (M8) | Report-only job, `continue-on-error`, not in `ci-required` | `marketplace:.github/workflows/ci.yml:964-994` (verify at `:989`) |
| Contracts openapi-drift (K1/K3) | In `npm test`, but the cross-repo assertions are **skipped** without `../clinics-management` | `kiorly-contracts:.github/workflows/ci.yml:47`; `test/openapi-drift.test.ts:46-52` |
| Contracts generated files (K2) | **Yes** — `npm run generate && git diff --exit-code -- events flags src/generated` | `kiorly-contracts:.github/workflows/ci.yml:42-45` |

> **Gap summary:** the two repositories' *export* checks are clean, but the Clinic has no CI drift gate for its OpenAPI export, its route/ownership inventories or its web generated types; the Marketplace has no CI drift gate for its ops/mobile generated types; and the only cross-repo contract assertions (Clinic ↔ contracts ↔ Marketplace spec) are exactly the ones whose sibling checkouts CI does not provide. This audit did not add or change any CI step.

---

## 6. Stability and main movement

| Pair | Heads | Result |
|---|---|---|
| Pass 1 vs pass 2 (`2026-12-28T23:05:46Z` / `23:06Z`) | clinic `d557ec2c75cc94ad4d1fe178ca732594fc493c4e`, marketplace `00c8d743…`, contracts `7b1292e5…`, BC `e2ef7bbd…` | `diff` of all result lines is empty — **identical** |
| Main movement during the audit | clinic `d557ec2c7` → `a62a0db1ae512759996179c20c9c797fd6f5c63d`: two commits (`a62a0db1a` docs admin-separation Q-605, `f2d2527a3` docs mailbox review verdicts), 3 files under `_docs/admin-separation/` and `_docs/agent-mailbox/`; 0 changes under `apps/`, `scripts/`, `.github/`, `package*`, `_docs/separation/` | code/API/route/contract surface unchanged; scratch clinic updated to `a62a0db1` |
| Pass 4 vs pass 5 (`23:08Z`+), full suite including M8 | clinic `a62a0db1…`, marketplace `00c8d743…`, contracts `7b1292e5…`, BC `e2ef7bbd…`, provider `07f5568b…` | `diff` of all result lines is empty — **identical**; every check's result line equals passes 1–2 (clinic SHA aside) |

Marketplace `00c8d743` and contracts `7b1292e58` did not move during the audit; `kiorly-backend-components` was read at the Marketplace-pinned `e2ef7bbd` (0.86.0) and `kiorly-provider-services` at the Marketplace `provider.ref` `07f5568b`; neither was edited.

---

## 7. Proposed follow-ups (proposals only — not added to the queue, not actioned in this row)

| ID | Proposal | Owner / hint |
|---|---|---|
| F1 | `kiorly-contracts`: add the missing Clinic consumer operation (`GET /bookings/{externalRef}/queue-estimate` and its response schema) to `openapi/kiorly-marketplace.v1.openapi.json` through the contracts repo's normal additive process, and decide whether it becomes a `requiredOperations` entry; add a cross-repo CI job that has the Clinic checkout so `test/openapi-drift.test.ts:46-52` actually runs, or record why the sibling check stays local | contracts owner + Clinic consumer-spec owner; do not hand-merge generated files |
| F2 | `kiorly-clinic`: vendor `@kiorly/contracts` 2.29.0 (or a coordinated version) and run `scripts/sync-contract-events.mjs`, clearing the 5-minor pin lag; otherwise record the deferral next to the pin. Existing test already fails when a sibling contracts checkout is present | Clinic API owner; after H0 / outside `_docs/separation/**` |
| F3 | `kiorly-clinic`: regenerate `apps/web/src/lib/openapi-types.gen.ts` (`npm run codegen -w web`) in a deliberate codegen PR (+550 paths), or add a CI drift step; keep this audit read-only (no generated file touched here) | Clinic web owner; coordinate with open PRs on the generated file |
| F4 | `kiorly-marketplace`: regenerate `apps/ops/src/api/schema.d.ts` and `apps/mobile/openapi` + `apps/mobile/src/api/schema.d.ts` via `gen:api`, or add CI drift checks; coordinate with A1 (ops moves to an Admin-owned contract) — the current generated files predate the S5 owner-slot exclusions | Marketplace API/ops/mobile owners |
| F5 | `kiorly-clinic`: regenerate the committed A0 ownership inventory from current main and classify the four audit-chain components in `scripts/admin-separation/inventory-ops.rules.mjs` (or record the classification in the A0 disposition doc); then `route-reconcile` shows 0 kernel conflicts and 3 unclassified routes. The committed A0 class for `POST admin/internal/legal/seal-verify` (`ADMIN_OWNED`) is stale | Clinic admin-separation (A0G) owner; generated file — regenerate, never hand-merge |
| F6 | `kiorly-clinic`: wire the OpenAPI export drift, the route/ownership checks and the web codegen drift into CI (or record the intended check location); today only the conformance/QA-04 tests run | Clinic CI owner; do not edit workflows during the H0 freeze |
| F7 | `kiorly-marketplace`: keep or revisit the documented `@kiorly/contracts` 2.0.0 deferral (W399) and record the pin lag in a check/owners note; mobile `2.15.0` and the two test-input tarballs (`2.15.0`, `2.20.0`) are separate versions in the same repo | Marketplace platform/gate-catalogue owner |

---

## 8. Reproducibility appendix

### 8.1 Measurement passes

Script used for both passes (only `/private/tmp/q579-scratch` and `/private/tmp` outputs touched; re-created generated files inside scratch are restored from `HEAD` before each pass):

```
/private/tmp/q579-checks-pass.sh 1   # clinic d557ec2c7
/private/tmp/q579-checks-pass.sh 2   # clinic d557ec2c7
# main moved docs-only to a62a0db1; scratch clinic updated to a62a0db1
/private/tmp/q579-checks-pass.sh 4   # clinic a62a0db1 (also includes M8)
/private/tmp/q579-checks-pass.sh 5   # clinic a62a0db1
```

Result lines from pass 1 and pass 2 were byte-identical (empty `diff`); pass 4 and pass 5 were byte-identical; the per-check results were unchanged between the `d557ec2c7` and `a62a0db1` pairs. The script's only writes were inside scratch (`git diff` restoration, generated files regenerated in scratch, fresh A0 in `/tmp`) — the committed generated files were never edited and nothing was committed from scratch.

### 8.2 Direct commands (from the scratch roots)

```bash
# clinic (cwd /private/tmp/q579-scratch/clinics-management)
JWT_SECRET=<synthetic placeholder> ENV_TAG=test npm run openapi:export -w api
git diff --exit-code -- apps/api/openapi/openapi.json
(cd apps/api && node --import ./test-env-setup.mjs --import tsx --test src/openapi-conformance.node.test.ts)
(cd apps/api && node --import ./test-env-setup.mjs --import tsx --test src/marketplace/qa04-marketplace-openapi.node.test.ts)
(cd apps/api && node scripts/sync-contract-events.mjs --check)
(cd apps/api && node --import ./test-env-setup.mjs --import tsx --test src/contracts-pin.node.test.ts)
node scripts/admin-separation/route-reconcile.mjs --inventory _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json \
  --mp-routes /private/tmp/q579-scratch/kiorly-marketplace/Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json \
  --kernel-spec /private/tmp/q579-scratch/kiorly-marketplace/apps/api/src/service-profile/kernel-owner-rules.unit.spec.ts \
  --mp-ref 00c8d743 --json /private/tmp/q579-pN-route-reconcile.json
node scripts/admin-separation/inventory-ops.mjs --marketplace /private/tmp/q579-scratch/kiorly-marketplace \
  --platform /private/tmp/q579-scratch/kiorly-backend-components \
  --out _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json --check
npm run codegen -w web && git diff --exit-code -- apps/web/src/lib/openapi-types.gen.ts

# marketplace (cwd /private/tmp/q579-scratch/kiorly-marketplace)
npm run openapi:export -w apps/api && git diff --exit-code -- apps/api/openapi Docs/API.md
node .github/ci/openapi-compat.mjs --base-ref 00c8d743^ --file apps/api/openapi/kiorly-api.v1.openapi.json --accept .github/ci/openapi-compat-accepted.json
node apps/api/scripts/gen-service-route-map.mjs --check
node apps/api/scripts/lint-admin-route-classification.mjs && git diff --exit-code -- Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json
node scripts/vendor-integrity.mjs
npm run gen:api -w @kiorly/admin-web && git diff --exit-code -- apps/ops/src/api/schema.d.ts
npm --prefix apps/mobile run gen:api && git diff --exit-code -- apps/mobile/openapi apps/mobile/src/api
PROVIDER_OPENAPI=/private/tmp/q579-scratch/kiorly-provider-services/apps/api/openapi/kiorly-provider.v1.openapi.json \
  node --test .github/ci/test-contract-route-ownership.mjs
node .github/ci/contract-route-ownership.mjs \
  --provider /private/tmp/q579-scratch/kiorly-provider-services/apps/api/openapi/kiorly-provider.v1.openapi.json \
  --pin 07f5568bbfc717afdc1a56916cd66ee5e1431183 --report /private/tmp/q579-cro.json

# contracts (cwd /private/tmp/q579-scratch/kiorly-contracts; siblings clinics-management + kiorly-marketplace present)
npx vitest run test/openapi-drift.test.ts
npm run generate && git diff --exit-code -- events flags src/generated
npx vitest run
```

### 8.3 Scratch removal

All five scratch worktrees (`clinics-management`, `kiorly-marketplace`, `kiorly-contracts`, `kiorly-backend-components`, `kiorly-provider-services`) were removed with `git worktree remove --force` after the final pass, and their registration was verified absent from `git worktree list`; the temporary node-26 install and `/private/tmp/q579-*` logs were deleted with them. No code was pushed from any scratch tree; the only commit of this row on a PR branch adds this file.

**Boundaries honoured:** docs-only; no controllers, routes, OpenAPI exports, route maps, generated consumer files, contracts, pins, workflows, flags, Prisma or `scripts/separation/**` edited; no generated file regenerated in the repository or hand-merged; no `workflow_dispatch`; no LIVE/TEST call; no real data; no MFA-gated flag; neutral naming (no private local-only product named); evidence labels only.
