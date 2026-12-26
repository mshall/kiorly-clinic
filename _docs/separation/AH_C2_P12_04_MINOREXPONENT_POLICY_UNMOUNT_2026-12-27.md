# AH-C2 P12-04: move `minorExponent`, unmount `PolicyModule` from the Marketplace (W779, 27 Dec 2026)

Task: `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` P12-04 (risk 3, 2 reviewers). Decision input: `_docs/separation/AH_C2_P12_03_POLICYSETTING_DECISION_2026-12-27.md` (S5, owner route). Step 1 = this note (docs only). Nothing deployed, no flag, no gate, no criterion marked MET.

Labels: STATIC (`git grep` on committed trees), CODE-READ, FIXTURE_TESTED (only where stated), ESTIMATE.

## 1. Summary

| Item | Answer |
|---|---|
| Code moved | `EXPONENT` table, `minorExponent`, `majorToMinor` (a constant table and two pure functions; no database, no Nest import) |
| Where to | NEW `src/common/minor-units.ts` in backend-components (the `core` group; `finance-documents` is in the `pay` group and already imports `core`) |
| Copies | 0. `policy/policy.calc.ts` re-exports the two names, so every existing import (`policy-public`, Provider `catalog.service.ts`) is unchanged |
| Marketplace change | remove `PolicyModule` and its import from `apps/api/src/app.module.ts`; regenerate ownership register, module zones, OpenAPI, route map; add one provider rule for `admin/policy` |
| Provider | keeps `PolicyModule` (it is the owner). Provider counts below |
| Version | backend-components `0.39.0` (next free minor after 0.38.0 = PR 186; main today is 0.37.2) |
| PRs | 1 backend-components (OPEN: backend-components PR 188, head `ff7dac25`, no skip-CI token, FIXTURE_TESTED locally; tsc, lint:tree, tools 84/84, build green; unit suite 3204 pass, 1 environment failure in `market/app-links` needing the sibling `kiorly-account` checkout), 1 Marketplace (after the BC merge and pin), 0 Provider code (optional test move, section 8) |

## 2. Import graph (STATIC)

Trees: backend-components `origin/main` `800d4e0` (0.37.2); Marketplace `origin/main` `0b860deb`; Provider `origin/main` `2d21d97` (pin `3d03d38f`, 0.32.1).

Before (backend-components):

```
finance-documents/finance-documents.ts  --> policy/policy-public (barrel)
                                              --> policy.service (PrismaService, AuditLog) , policy.module, policy.defaults, policy.calc
policy/policy.calc.ts                   defines minorExponent, majorToMinor, depositFromPolicy, computePartialSettlement
```

Only one non-`policy` file imports `policy` at all (`finance-documents.ts:8`, `minorExponent`; the other hit is the `core` entry re-export `entry/core.ts:10`). Importing the barrel drags `PolicyService` and `PolicyModule` into every pay consumer's module graph, which is the link that keeps `policy` mounted-by-import.

After:

```
finance-documents/finance-documents.ts  --> common/minor-units            (no imports at all)
policy/policy.calc.ts                   --> common/minor-units (import + re-export minorExponent, majorToMinor)
entry/core.ts                           unchanged (still exports the policy namespace; names identical)
```

Marketplace after the unmount: 0 files import `@kiorly/platform/policy/*` (today 1: `app.module.ts:21`). Marketplace files that name `PolicyService`: 0 before and after (W775 count, re-checked: the same `git grep` gives 0 on `0b860deb`).

Provider (the same `git grep -w` patterns on `2d21d97`):

| Question | Count | Where |
|---|---|---|
| Files that import `@kiorly/platform/policy/policy-public` | 3 | `app.module.ts:20` (mount), `catalog/catalog.service.ts:13`, `pharmacy/pharmacy.service.ts:12` |
| Files that inject `PolicyService` | 2 | `catalog.service.ts:90`, `pharmacy.service.ts:43` |
| Pure helpers used | 3 | `depositFromPolicy`, `majorToMinor` (catalog), `computePartialSettlement`, `PROPOSED_DEFAULT_NOTE` (pharmacy) |
| `admin/policy` routes declared | 2 paths (`/admin/policy`, `/admin/policy/{key}`) in `kiorly-provider.v1.openapi.json` | owner side |

**Provider does NOT get the same unmount**: 2 in-process readers (deposit default on catalog, partial fulfilment on pharmacy) need `PolicyService` in process, and the Provider is the process that should own `PolicySetting` after the move. It keeps `PolicyModule` and needs no code change for P12-04: `majorToMinor` and `depositFromPolicy` keep resolving through the unchanged `policy-public` barrel. Its pin stays at 0.32.1 until its own next bump.

Dynamic access (`ModuleRef`, string tokens) is not caught by `git grep` (same caveat as P12-03); the boot test in section 5 is the runtime check.

## 3. Exact files

backend-components (branch `claude/w779-minor-units`, PR 1):

| File | Change |
|---|---|
| `src/common/minor-units.ts` | NEW: `EXPONENT`, `minorExponent`, `majorToMinor`, moved verbatim (same keys, same default 2, same `Math.round`) |
| `src/common/minor-units.unit.spec.ts` | NEW: fixture matrix (section 5) |
| `src/policy/policy.calc.ts` | the three moved lines become `import { majorToMinor } from '../common/minor-units'; export { minorExponent, majorToMinor } from '../common/minor-units';` (`depositFromPolicy` keeps using `majorToMinor`) |
| `src/finance-documents/finance-documents.ts` | line 8 import path to `../common/minor-units` |
| `own.json` | 2 additive lines (the new files are package-owned; `moved.json` is untouched) |
| `CHANGELOG.md`, `package.json`, `package-lock.json` | `0.39.0` entry and version only |

Not touched: PR 186 files (service-profile, its tests, its CHANGELOG block). The CHANGELOG and `package.json` are the only shared lines; the merge rule from the task file applies (merge `origin/main` after PR 186, union both entries, keep `0.39.0` above `0.38.0`). `libs.lock.json` in backend-components is not touched (it pins other libs, not itself).

Marketplace (PR 2, branch `claude/w779-policy-unmount`, opened after PR 1 merges):

| File | Change |
|---|---|
| `apps/api/src/app.module.ts` | remove line 21 import and `PolicyModule` from `imports` (line 93) |
| `libs.lock.json` | `platform.ref` to the PR 1 merge commit, `version` 0.39.0 (pin only; if PR 186 has merged first the pin carries both) |
| `apps/api/boundaries/ownership-registry.json`, `generated/module-zones.json` | regenerate with the repo script (never hand-merge): `PolicyModule` leaves the Marketplace roots, `runtime` becomes `["provider"]` for `policy` |
| `apps/api/openapi/kiorly-api.v1.openapi.json` | regenerate (`npm run openapi:export -w apps/api`): the 2 `/admin/policy` paths leave the Marketplace document |
| `apps/api/boundaries/service-route-map.json` | one provider rule `admin/policy` (`^/api/v1/admin/policy(/.*)?$`, dirs `["policy"]`). `providerRulesFrozen` is true, so this is a deliberate reviewed edit, not a regeneration; `counts.providerRules` 85 to 86 |
| `apps/api/test/erx-policy.int.spec.ts` | HTTP policy tests cannot run on a Marketplace app without the module: see section 8 |

## 4. Order and routing safety (the real risk)

Today the gateway sends `/api/v1/admin/policy*` to the Marketplace (no provider rule). After the unmount the Marketplace answers 404 for it, so the ops Policy page (`apps/ops/src/api/policy.ts`, GET, PUT, DELETE) breaks unless the owner route exists first. Required order:

1. PR 1 merged (pure refactor, no behaviour change, safe alone).
2. Route first: the provider rule in `service-route-map.json` and the edge rule (P12-08 class A, TEST first, no LIVE). The Provider already serves both paths today (OpenAPI), so adding the rule alone moves traffic with the Provider's own `PolicySetting` table; whether the Provider's table and the Marketplace's table are the same database is the open fact (section 9): if they are separate tables, ops edits made on the Marketplace side before the flip must be present in the Provider's table, or the edit history is lost on the flip.
3. PR 2 (unmount) only after the route answers from the Provider on TEST.

PR 2 is therefore NOT opened in step 2 of this task. Only PR 1 is clean now.

## 5. Tests (red first where it applies)

| Test | Where | Expected |
|---|---|---|
| Parity matrix: for every currency in the table plus 6 unknown or edge inputs (`''`, `undefined`, lowercase `kwd`, `ZZZ`, `null`) `minorExponent` and `majorToMinor(1.005, c)`, `(0, c)`, `(123.456, c)` equal a frozen expected list taken from the OLD implementation (copied as literals from the current table) | NEW `minor-units.unit.spec.ts` | 0 differences |
| Same-binding check: `policy.calc.minorExponent === common/minor-units.minorExponent` and the `policy-public` barrel still exports both names | same spec | equal |
| Existing `policy.unit.spec.ts`, `policy-edge.unit.spec.ts` and the finance-documents specs unchanged | unit project | green, 0 edits |
| No-database import: the new module imports nothing (assert `require.resolve` graph has 0 entries other than itself) | same spec | pass |
| `lint:tree`, `typecheck`, `test:tools` (entry closure, package guards) | repo scripts | green |
| PR 2: Marketplace boot test without `PolicyModule`: `PolicySetting` queried in 0 of 3 boots; `PolicyService` not resolvable; money documents (`formatMinor` for EGP, KWD, JPY) equal before and after | Marketplace unit and boot | 0 differences |
| PR 2: route ownership spec (`route-ownership.unit.spec.ts`) | Marketplace unit | each `/admin/policy*` path owned exactly once (Provider) |

Acceptance (task file): `PolicySetting` missing in 0 of 3 runs; minor-unit results equal on a fixture matrix (0 differences); writes to the table from the Marketplace connection: 0.

## 6. Version plan

backend-components main is 0.37.2; PR 186 (open, W716) is 0.38.0 by the coordinator's merge order. This PR is `0.39.0` (minor, additive: a new export path only). If PR 186 is not merged when this one is ready, the branch keeps `0.39.0` and merges `origin/main` after PR 186 (CHANGELOG union, package.json keep the higher). Only the first backend-components task of a batch bumps the minor, per the task file; P12-04 is the first of its batch for `policy`, so it takes the minor.

## 7. Rollback

| Step | Rollback |
|---|---|
| PR 1 | revert the PR. Because `policy.calc.ts` re-exports the same names, no consumer changed; a consumer pinned to 0.39.0 would need its pin moved back (no data, no schema) |
| PR 2 | revert the PR (re-adds the module and the registers) and restore the previous route-map and edge rule file (tested once on TEST per P12-08). No data to restore: the unmount writes and deletes nothing |
| Schema | none touched; `PolicySetting` stays in the Marketplace schema until the later owner-only schema change |

## 8. Open items and follow-ups (none blocks PR 1)

1. `erx-policy.int.spec.ts` (Marketplace) exercises `admin/policy` over HTTP; after the unmount the equivalent coverage must live where the module is mounted. Provider has `deposit-default.int.spec.ts` only. Option: PR 3 in provider-services adds the eRx key cases (ESTIMATE: S), or the Marketplace spec is reduced to the unit-level validation in `policy.unit.spec.ts`. Decision at PR 2; no behaviour risk.
2. Three currency-exponent tables exist: `policy.calc` (this move), `common/providers/vendors/money.ts` `CURRENCY_DECIMALS` (no JPY, KRW, GBP, TND), `pay/orchestration/types.ts` `CURRENCY_DIGITS` (adds QAR, no TND). They differ, so merging them changes results (JPY, TND). Out of scope here: P12-04 says "equal results"; listed as a shared-component follow-up, never a silent unification.
3. The `admin/policy` edge rule belongs to the P12-08 family but its row list names rows 11 to 15 only; P12-08 should add `admin/policy*` explicitly.

## 9. What stays UNVERIFIED

- Whether the Marketplace and Provider connect to the same `PolicySetting` rows today (the `ownership-registry` says database `PLATFORM` for the model). If one table: the route flip is lossless. If two: a copy step or a one-time export is needed before step 2 of section 4. To measure on TEST before PR 2.
- Runtime absence of any reader of `PolicyService` on the Marketplace (static count 0; the boot test is the measurement).

## 10. Reviewers and step 2

Risk 3 needs 2 reviewers. Slots needed: PR 1 two reviewers, one with backend-components package and entry-closure knowledge (tree gate, `own.json`) and one with money or finance-documents knowledge (the matrix). PR 2 (later): two reviewers, one with the gateway route map and ownership register. PR 188 carries no skip-CI token. CI result on PR 188 is not yet read here (UNVERIFIED until it finishes).
