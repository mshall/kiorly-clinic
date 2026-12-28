# P12-04 follow-up: who serves `/api/v1/admin/policy` after the split (Q-048, 28 Dec 2026)

Status: **PROPOSAL for the coordinator.** Docs only. No code, config, flag, edge or database change; nothing deployed; activation NOT_ACTIVE. Every fact below is CODE-READ at a pinned SHA unless labelled otherwise. Counts labelled MEASURED are static `git grep` / `rg` counts (the exact command is given); they are not runtime traces.

Inputs: Marketplace PR 655 (P12-04 S5 slot), `AH_C2_P12_03_POLICYSETTING_DECISION_2026-12-27.md` (S5 decision), `AH_C2_P12_04_MINOREXPONENT_POLICY_UNMOUNT_2026-12-27.md`, `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-2 accepted 2026-12-28), `ADMIN_A0_ROUTE_DISPOSITION_2026-12-29.md`.

## 1. Short answer

- Today **one process serves `/admin/policy`: `platform-api` (port 4000)**, and it is the Marketplace business composition (`KIORLY_SERVICE_ROLE=marketplace`) with the policy slot flag OFF. There is no separate kernel-owner container and no deployable role `all` composition.
- PR 655 already built the S5 shape: a default-OFF slot (`SERVICE_EXCLUSIONS_POLICY_OWNER`) removes `PolicyModule` from the Marketplace business composition, and the P12-08 kernel rule `admin/policy` sends the paths to `platform-api:4000`. That only works when the slot flag is set on a **different** container from `platform-api`. Under DR-2 (P-A, accepted), that container is the dormant `platform-marketplace` (port 4010).
- Proposed ruling: **Option A**, served by the owner through the S5 slot, with `platform-api` as the kernel owner. Section 6 has the details.

## 2. Pinned SHAs

| Repo | SHA | Note |
|---|---|---|
| kiorly-marketplace `main` | `403f57df5decb80f683419192f510c699ab90c5d` | read with `git show` / `git grep` at this SHA |
| `@kiorly/platform` vendored in the Marketplace worktree | 0.81.0 (`vendor/kiorly-platform/package.json`) | **untracked vendoring**: `.gitignore:41` ignores `/vendor/kiorly-platform/`, so paths below are not at a git SHA |
| kiorly-backend-components `main` | `8b463004f913adf9208d88029946c40c07f0da70` | 0.83.0; library only |
| kiorly-provider-services `main` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | |
| kiorly-workspace `main` | `823d24547d13c747a8b3509f35cd557caafb203b` | compose and Caddy |
| kiorly-clinic `main` | `99601aebd7961bb7ee0024e27aae02b74c40187d` | base of this branch |
| kiorly-pharmacy `main` | `5768eca03301a4082558d5cd72f663451153f102` | grep only |

Short forms below: MP = `403f57df`, BC = `8b463004`, PS = `c1063c65`, WS = `823d2454`, CL = `99601aeb`, VP = vendored platform 0.81.0 (untracked).

## 3. Facts (file:line@SHA)

| # | Fact | Where | Label |
|---|---|---|---|
| F1 | Marketplace `AppModule` imports the full `PolicyModule` (controller and service) from `@kiorly/platform/policy/policy-public` and lists it in `imports` | `apps/api/src/app.module.ts:22`, `:112` @MP | CODE-READ |
| F2 | `PolicyModule` = `controllers: [PolicyController], providers: [PolicyService]`, global | `src/policy/policy.module.ts:5-7` @VP (same file @BC) | CODE-READ |
| F3 | `PolicyReadersModule` provides `PolicyService` with no controller. Its comment says "Mount this OR `PolicyModule` in one process, never both" | `src/policy/policy-readers.module.ts:4-13` @VP | CODE-READ |
| F4 | `PolicyController` at `admin/policy` has 3 operations: `GET` (describe, `@OpsOnly`), `PUT :key` (set), `DELETE :key` (clear). Writes need super admin unless the key is `opsMayEdit` (the two eRx keys) | `src/policy/policy.controller.ts:46`, `:50`, `:56-59`, `:61-63`, `:65-68` @VP; `policy.defaults.ts:79`, `:92` @VP | CODE-READ |
| F5 | Writes upsert or delete `PolicySetting`, write an `AuditLog` row (`policy.set`/`policy.clear`) and refresh **this process's** cache only. Readers use an in-memory cache loaded on `onModuleInit` and re-read every `policyCacheSeconds` | `src/policy/policy.service.ts:26-28`, `:33-34`, `:90-92`, `:99-101` @VP | CODE-READ |
| F6 | Exclusion slot `policy`: flag `SERVICE_EXCLUSIONS_POLICY_OWNER`, default OFF, entry `{ module: 'PolicyModule', servedBy: 'platform', reason: 'P12-04 S5: ... served by the kernel owner process; the marketplace business role does not mount PolicyModule' }` | `apps/api/src/service-exclusions/policy.ts:5-7`, `:13`, `:15-19`, `:21-22` @MP | CODE-READ |
| F7 | The slot is registered in the frozen production set. `slotActive` is true when the slot's own flag is `true` or when `SERVICE_EXCLUSIONS_DECLARED=true` (declared view) | `apps/api/src/service-exclusions/service-exclusions-public.ts:22`, `:30-33` @MP | CODE-READ |
| F8 | Module list per role: `composeServiceModule('marketplace', env)` = `createServiceModule(role, serviceExtras, deps, serviceRootExclusions(role, env))`. `bootstrapService` always composes role `marketplace` | `apps/api/src/service-bootstrap.ts:156-159`, `:161-175` @MP | CODE-READ |
| F9 | Both entry points run the same composition: `main.ts` → `runService('marketplace')`, and `main-marketplace.ts` → `runService('marketplace')`. `entrypoint-role.mjs` maps `""`, `platform`, `all` → `main.js` and `marketplace` → `main-marketplace.js`. `admin` is pending and refused. **No deployable composition mounts role `all` or a `kernel` role** | `apps/api/src/main.ts:8`, `apps/api/src/main-marketplace.ts:4`, `apps/api/entrypoint-role.mjs:4`, `:6-10`, `:17` @MP | CODE-READ |
| F10 | The P12-08 kernel rule `admin/policy` (dirs `policy`) sits in `KERNEL_OWNER_RULES` (15 rules), generated into `kernelOwnerRules` with regex `^/api/v1/admin/policy(/.*)?$`. Generated snippet target: `platform-api:4000` | `apps/api/scripts/gen-service-route-map.mjs:47`, `:56`; `apps/api/boundaries/service-route-map.json:648-652`; `infra/kx-test-services/Caddyfile.services.snippet:6-8` @MP | CODE-READ |
| F11 | Live kx-test compose: `platform-api` (port 4000) runs `KIORLY_SERVICE_ROLE: marketplace` with `PRISMA_MIGRATE_ON_BOOT: "true"`. `platform-marketplace` (port 4010, profile `marketplace-split`) is also role `marketplace`. Neither sets `SERVICE_EXCLUSIONS_*` in compose | `infra/tofu/deploy/compose/docker-compose.yml:45`, `:53`, `:66`, `:73`, `:79` @WS | CODE-READ (the `/opt/kx/env/platform.env` contents are UNVERIFIED) |
| F12 | Edge: `@kernel_owner_route` (flag `KX_KERNEL_OWNER_ROUTE`, default off) sends `admin/policy` and 11 other prefixes to `platform-api:4000`. The default `@platform` handler also goes to `platform-api:4000`, so today the flag does not change the destination | `infra/tofu/deploy/compose/Caddyfile:103-109`, `:113-115` @WS | CODE-READ |
| F13 | The spec covers both cases. Flag OFF: the marketplace composition mounts 3 policy routes. Flag ON or declared view: it mounts 0. The spec also says that "the owner role (`all`) keeps 3", but this is proved only with `selectRoots('all')`, a library-level selection, not a deployable process (see F9) | `apps/api/src/service-profile/policy-s5.unit.spec.ts:12-14`, `:64-73`, `:93-101` @MP | CODE-READ |
| F14 | The Marketplace OpenAPI is the declared-view export (`composeServiceModule('marketplace', env, { declared: true })`), so it lists 0 `/admin/policy` paths. The compat break is accepted with a note saying the routes are served by the kernel owner | `apps/api/src/openapi-export.ts:18`; `.github/ci/openapi-compat-accepted.json:489-515` @MP; `grep -c /api/v1/admin/policy apps/api/openapi/kiorly-api.v1.openapi.json` = 0 | CODE-READ / MEASURED |
| F15 | `PolicySetting` is `PLATFORM` in the generated model map | `apps/api/boundaries/generated/model-databases.json:367` @MP | CODE-READ |
| F16 | The owned-only boot probe expects `admin-policy` → **404** on the business role when the slot is on | `scripts/ah-c2/boot-on-owned-only-db.mjs:154` @MP | CODE-READ |
| F17 | The Provider service mounts `PolicyReadersModule`, not `PolicyModule`, and serves no `/admin/policy` (its spec asserts this). It has **3 in-process readers** (deposit default and pharmacy partial-fulfilment refund mode) and its own `PolicySetting` table | `apps/api/src/app.module.ts:20`, `:87`; `apps/api/src/policy-readers-only.unit.spec.ts:2-3`, `:15-18`; `apps/api/src/catalog/catalog.service.ts:262`; `apps/api/src/pharmacy/pharmacy.service.ts:355`, `:380`; `apps/api/prisma/schema.prisma:3780` @PS | CODE-READ |
| F18 | backend-components is a library. It defines `PolicyModule` and `PolicyReadersModule` but has no app that mounts either | `git grep -n -E "PolicyModule\|PolicyReadersModule" 8b463004 -- ':(exclude)**/*.spec.ts' ':(exclude)*.md'` → only `src/policy/policy-public.ts:3-4`, `policy-readers.module.ts`, `policy.module.ts` | MEASURED |
| F19 | Clinic serves no `/admin/policy` and mounts neither module. Its own `erx.validity_days` is a separate tenant column (`Tenant.erxValidityDays`), not `PolicySetting` | `git grep -n -E "admin/policy\|PolicyModule\|PolicyReadersModule" 99601aeb -- ':(exclude)_docs/**'` = 0 lines; `apps/api/src/admin/admin.service.ts:930`, `apps/api/src/admin/platform-admin.service.ts:670` @CL | MEASURED / CODE-READ |
| F20 | The ops console client types are stale. `apps/ops/src/api/schema.d.ts:770`, `:787` still contain the 2 `/admin/policy` paths (last changed `f8d5368e`, 2026-12-21, before PR 655). `gen:api` regenerates from `../api/openapi/kiorly-api.v1.openapi.json`, which no longer has them | `apps/ops/scripts/gen-api.mjs:8`, `:13` @MP | CODE-READ (typecheck after regeneration not run: UNVERIFIED) |

## 4. Caller count (MEASURED, static)

**HTTP callers of `/api/v1/admin/policy*` in Marketplace production front-end code: 3 call sites in 1 file, one per operation, used by 1 page.**

Command (run in the Marketplace worktree after `git fetch origin main`; `packages/` does not exist at this SHA):

```
git grep -n -E 'admin/policy' 403f57df5decb80f683419192f510c699ab90c5d -- 'apps/*/src/**' ':(exclude)**/schema.d.ts' ':(exclude)**/__tests__/**' ':(exclude)**/*.test.*' ':(exclude)**/*.spec.*' ':(exclude)apps/api/**'
```

Result (3 lines):

| Call site | Operation |
|---|---|
| `apps/ops/src/api/policy.ts:10` (`usePolicies`) | `GET /api/v1/admin/policy?market=` |
| `apps/ops/src/api/policy.ts:14` (`useSetPolicy`) | `PUT /api/v1/admin/policy/{key}` |
| `apps/ops/src/api/policy.ts:21` (`useClearPolicy`) | `DELETE /api/v1/admin/policy/{key}` |

Consumers: one page, `apps/ops/src/pages/PolicyPage.tsx:10`, `:39`, `:88` (route `policy`, `apps/ops/src/App.tsx:28`, `:247`). `apps/web/src` and `apps/mobile/src` contain 0 call sites; their `schema.d.ts` files contain only generated types. A stale copy is in `apps/mobile/openapi/kiorly-api.v1.openapi.json:1718`.

Other counts (MEASURED, same SHAs):

| What | Count | Command |
|---|---|---|
| Marketplace in-process `PolicyService` users (non-spec) | 0 (1 file matches, a comment: `service-exclusions/policy.ts:6`) | `git grep -l -w PolicyService 403f57df -- apps/api/src ':(exclude)**/*.spec.ts'` |
| Marketplace references to the 4 policy keys (non-spec) | 0 | `git grep -n -F -e pay.deposit_default -e pharmacy.partial_fulfilment -e erx.validity_days -e erx.min_trust 403f57df -- apps/api/src ':(exclude)**/*.spec.ts'` |
| Vendored platform 0.81.0 outside `policy/`: `PolicyService` / key references / `get()` calls | 1 comment (`common/config.ts:169`) / 1 comment (`pay/pay.service.ts:266`) / 0 | `rg -n -w PolicyService vendor/kiorly-platform/src -g '!**/policy/**' -g '!*.spec.ts'` (and the same with `-F -e <4 keys>`, and `"policy\.get\("`) |
| Provider in-process readers (`get('<key>')`) | 3 (`pay.deposit_default` ×1, `pharmacy.partial_fulfilment` ×2); `erx.*` ×0 | `git grep -n -E "\.get\('(pay\.deposit_default\|pharmacy\.partial_fulfilment\|erx\.validity_days\|erx\.min_trust)'" c1063c65 -- 'apps/*/src/**' ':(exclude)**/*.spec.ts'` |
| Marketplace test files that reference `admin/policy` | 7 (`kernel-owner-rules.unit.spec.ts`, `policy-s5.unit.spec.ts`, `test/erx-policy.int.spec.ts`, `test/ops-role-matrix.int.spec.ts`, `test/recovery-authz/security-regression.int.spec.ts`, `test/recovery-authz/session-qualification.int.spec.ts`, `apps/ops/src/__tests__/console.test.tsx`) | `git grep -l -E 'admin/policy' 403f57df -- 'apps/**/*.spec.ts' 'apps/**/*.test.tsx' 'apps/**/e2e/**' 'apps/**/__tests__/**'` |
| Servers of `/admin/policy` (processes that mount `PolicyModule`) | 1 deployable composition: Marketplace role `marketplace` with the slot OFF, deployed as `platform-api` (and as `platform-marketplace`/`platform-jobs` when those profiles run). Provider 0, Clinic 0, backend-components 0 (library) | F11, F17-F19 |

## 5. Options

| | Option | What it means | For | Against |
|---|---|---|---|---|
| **A** | Owner-served S5 slot, with the kernel owner = `platform-api` (DR-2 P-A) | `platform-api` keeps `PolicyModule` (slot flag never set there). The slot flag is set only on the business container `platform-marketplace` (4010) when it takes default traffic. The kernel edge rule keeps `admin/policy` on `platform-api` | Already built and tested (F6, F7, F10, F13, F16). Matches DR-2 (`platform-api` stays owner on the kernel DB, where `PolicySetting` is `PLATFORM`, F15). Single writer. 0 Marketplace in-process readers, so the unmount removes nothing the business process needs. No code change to ship the route | The owner is still a full business composition on the kernel DB (DR-2 evidence #7). Correctness depends on env discipline: the flag must not be set on `platform-api` |
| B | Kernel route kept in Marketplace | Drop or never activate the slot. Every Marketplace container keeps mounting `PolicyModule` | No activation step | Breaks closure criterion "Marketplace role gets 0 privileges on `kiorly_platform`": once `platform-marketplace` is on `kiorly_marketplace`, its `PolicyModule` would read or write a frozen copy of `PolicySetting` and ops writes would split across two databases. Contradicts P12-03 (S5) and PR 655 |
| C1 | Move the routes to the Provider service | Provider mounts `PolicyModule` again | The money readers live there (F17) | Reverses the BC 0.64.0 / Provider readers-only change. The Provider would write a `PLATFORM` table. Rejected by DR-2 P-D reasoning (Provider holds no PLATFORM tables by design) |
| C2 | A dedicated `kernel` (or `admin`) role composition | New role hosts `PolicyModule` and the other kernel-owner modules | Removes the "owner = full business composition" smell | Does not exist (F9: `admin` pending, no `kernel` role). DR-2 P-C cost (several repos). Can follow A later without moving the edge rule: the target name `platform-api:4000` stays |

## 6. Proposed ruling (for the coordinator; class A, within the approved architecture)

**Ruling:** `/api/v1/admin/policy` (3 operations) is **kernel-owner served (Option A)**. `platform-api:4000` is the owner and always mounts `PolicyModule`. `SERVICE_EXCLUSIONS_POLICY_OWNER=true` (or `SERVICE_EXCLUSIONS_DECLARED=true`) may be set **only** on the separate business container `platform-marketplace`, and only after `KX_KERNEL_OWNER_ROUTE=on` has TEST evidence that `admin/policy` reaches `platform-api`. Never set it on `platform-api` while that container is the only owner.

Conditions attached to the ruling (none needs code today):

1. **Order.** Apply: edge kernel rule ON → probe `GET /api/v1/admin/policy` (ops token, synthetic) returns 200 from `platform-api` → set the slot on `platform-marketplace` → probe that `platform-marketplace` answers 404 (F16). Roll back in reverse. This is the same invariant as the P12-07 section 7 rollback rule.
2. **Wording fix (follow-up, Marketplace, docs or comment only).** `policy-s5.unit.spec.ts:13` says the owner is "role `all`". No deployable role `all` composition exists (F9). Restate it as "the kernel owner container `platform-api` (role `marketplace`, slot OFF)", so a reader does not set the flag fleet-wide. Owner: the P12-04 slot owner, by mailbox REQUEST (the slot file is owned by P12-04).
3. **Ops client types (follow-up, Marketplace).** Regenerating `apps/ops/src/api/schema.d.ts` from the declared-view OpenAPI will drop the 2 paths that `apps/ops/src/api/policy.ts` is typed against (F20). Before the next `gen:api`, decide whether the ops console takes types from an owner-side document or keeps a pinned type file for owner-served paths. Applies to every S5 group, not only policy.
4. **Not a flag, not weaker.** The ruling moves no guard: same controller class, `@OpsOnly`, super-admin-only writes except the two `opsMayEdit` eRx keys, and an `AuditLog` row per write (F4, F5). Any change to those is outside this ruling and needs its own review (privileged-access change, risk 4).

## 7. Risks (money and clinical controls)

These four policies are money and clinical controls: deposit default (`pay.deposit_default`), refund mode for partial pharmacy orders (`pharmacy.partial_fulfilment`), prescription validity (`erx.validity_days`), and minimum prescription signature trust (`erx.min_trust`). The route move is not a feature flag (ADR-023/ADR-025): it must not hide data, change who may edit, or change the resolved values.

| # | Risk | Severity | Mitigation / status |
|---|---|---|---|
| R1 | The slot flag is set on `platform-api` (for example through the shared `/opt/kx/env/platform.env`, which `platform-api`, `platform-jobs` and `platform-marketplace` all read). All 3 routes would then return 404 everywhere and the ops Market policy page would be dead. Defaults would still resolve, so values would not change, but overrides could not be changed or cleared | high (control loss) | Ruling 6: set the flag only in the `platform-marketplace` compose `environment`, never in `platform.env`. Suggest a workspace boot check that refuses `SERVICE_EXCLUSIONS_POLICY_OWNER=true` on the container named `platform-api` (UNVERIFIED that such a check exists) |
| R2 | **Split-brain between writer and readers.** Ops writes land in the kernel DB `PolicySetting` (owner). The Provider's 3 money readers (F17) read the **Provider's own `PolicySetting` table** in its own database ("already on its own database", Clinic `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md:80`). An override of the deposit default or the refund mode set in the ops console would not reach the Provider. This is independent of Option A versus B, but the route ruling does not fix it | high (money) | Open question Q1. Needs a measured row comparison on TEST, or a read port or replication from the owner, before any ops policy override counts as effective for the Provider. Until then: UNVERIFIED that the Provider sees ops overrides |
| R3 | **eRx keys have 0 measured runtime readers** in Marketplace, vendored platform, Provider and Clinic (`PolicySetting` path). Ops and super admin can edit `erx.validity_days` and `erx.min_trust`, but nothing in these repos enforces the stored value. Clinic enforces its own `Tenant.erxValidityDays` | medium (clinical control expectation gap) | Open question Q2. Not checked: kiorly-erx-core and other vertical repos (UNVERIFIED) |
| R4 | Per-process cache: a write refreshes only the owner's cache. Other readers wait for `policyCacheSeconds` (F5) | low | Same as today. Document the staleness bound wherever R2 is solved |
| R5 | Stale client types or contract drift (F20) | low-medium | Ruling 6.3 |
| R6 | The owner is a full business composition on the kernel DB (DR-2 evidence #7) | medium | Accepted under DR-2 for Phase B. Option C2 is the long-term cleanup |

## 8. Open questions for the coordinator

- **Q1 (money).** Which `PolicySetting` do the Provider readers (deposit default, pharmacy partial-fulfilment refund) read once the split is active, and how do ops overrides reach them? Choices: an owner read port, replication of the 4 keys, or keep overrides off until solved. Founder approval is needed only if the answer changes an effective money control. Proposed: class A design task, TEST measurement first.
- **Q2 (clinical).** `erx.validity_days` and `erx.min_trust` are editable but have no measured reader. Is enforcement expected in a repo not read here (erx-core, pharmacy vertical)? If not, should the ops page mark them "not enforced" rather than imply enforcement? Any change to clinical wording goes to `Docs/NEEDS_HUMAN.md`, not into code.
- **Q3.** Accept ruling 6.2 (spec wording) and 6.3 (ops types source for owner-served paths) as follow-up rows, and name their owners.
- **Q4.** Is a guard wanted that refuses any `SERVICE_EXCLUSIONS_*_OWNER=true` on `platform-api` (R1)? This would cover all S5 groups (policy, help-status, reference-catalogue, qualification, providers, webhooks).

## 9. Not verified (honest list)

- The contents of `/opt/kx/env/platform.env` on kx-test (whether any `SERVICE_EXCLUSIONS_*` is set there): UNVERIFIED. The repo files set none.
- Whether `platform-marketplace` or `platform-provider` are running on kx-test right now: UNVERIFIED (no host access used).
- Whether the Provider's `PolicySetting` rows equal the kernel DB rows today (R2): UNVERIFIED.
- Runtime readers through dynamic access (`ModuleRef`, string tokens) are not caught by `git grep`. The counts are static, as in P12-03.
- kiorly-erx-core and vertical repos other than pharmacy were not grepped for the eRx keys. kiorly-pharmacy `5768eca0`: 0 matches for `erx.min_trust`, `erx.validity_days`, `admin/policy`.
- The effect of `npm run gen:api -w apps/ops` followed by typecheck (F20) was not run.
