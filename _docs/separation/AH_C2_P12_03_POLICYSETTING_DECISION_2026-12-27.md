# AH-C2 P12-03: PolicySetting, read replica (S3) or owner route (S5)? (W775, 27 Dec 2026)

Task: `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` P12-03. Docs only. No code changed, nothing deployed, no criterion marked MET.

## 1. Decision

**S5 (owner route, module not mounted on the Marketplace process). No read replica (no `ReplicaPolicyService`) is needed.** The measured count of in-process readers of `PolicyService` outside the `policy` module is **0**. W661 (S3) assumed a Marketplace-internal reader; T3 (S5) was right on this evidence.

## 2. Measurement (STATIC, `git grep` on committed trees; not a runtime figure)

Trees: Marketplace `origin/main` `0b860deb`; `@kiorly/platform` at the Marketplace pin `e1b680de` (0.34.0, `libs.lock.json`) and backend-components `origin/main` `800d4e0` (same result). Spec and test files excluded unless stated.

| Question | Count | Where |
|---|---|---|
| Marketplace files that name `PolicyService` | **0** | none (`GrowthPolicyService`, `ActivityPolicyService`, `LifecyclePolicyService`, `RewardPolicyService`, `AssistantPolicyService` are different classes with their own stores) |
| Marketplace files that import `@kiorly/platform/policy/*` | **1** | `apps/api/src/app.module.ts:21` mounts `PolicyModule` (the only link) |
| Platform files outside `src/policy/` that name `PolicyService` or `PolicyModule` | **0** | only `src/entry/core.ts:10` re-exports the namespace |
| Marketplace readers of the 4 policy keys (`pay.deposit_default`, `pharmacy.partial_fulfilment`, `erx.validity_days`, `erx.min_trust`) in `apps/api/src` | **0** | UI-only strings in `apps/ops` (`PolicyPage.tsx`) |
| Platform readers of those keys outside `src/policy/` | **0** | `pay.service.ts:261` is a comment; `config.ts` env names are unrelated |
| Callers of `PolicyService.set/clear` | **1** | `PolicyController` (`admin/policy`, `@OpsOnly`) |
| HTTP callers of `admin/policy` | **3 hooks** | `apps/ops/src/api/policy.ts` (GET, PUT, DELETE) plus tests `apps/api/test/erx-policy.int.spec.ts` |
| Non-DB import from `policy` | **1** | `finance-documents/finance-documents.ts:8` imports pure `minorExponent` (constant table in `policy.calc.ts`, no database) |

Reproduce: `git grep -n -w -E "PolicyService|PolicyModule|minorExponent" <rev> -- <paths>` per row (script form for P12-04: wrap the same patterns).

## 3. Why S5 and what it needs (smallest additive step)

- The only thing that touches `PolicySetting` on the Marketplace process is `PolicyService.onModuleInit/refresh` (load) and the `admin/policy` controller (read and write). With no in-process reader, unmounting `PolicyModule` removes both. N3 (silent failed first load) disappears with the module; F7 readiness against a replica count is not needed.
- Owner side: `PolicyModule` stays in the process that owns `PolicySetting`; `admin/policy` (3 routes) is answered there (edge rule: P12-08 class A, TEST first).
- Additive, no schema or flag change, no new port: P12-04 (Marketplace wiring) = remove `PolicyModule` from `app.module.ts`, add `/admin/policy*` to the owner route list, and move `minorExponent` to a non-`policy` file with a re-export from `policy.calc.ts` (backend-components additive minor, merge rule from the task file: only the first backend-components task of a batch bumps the minor).

## 4. Caveats and what stays open

1. Provider also embeds `policy` (`ownership-registry.json`: runtime marketplace and provider). This note counts the Marketplace process only; the Provider count was not measured (UNVERIFIED).
2. Dynamic access (`ModuleRef`, string tokens) is not caught by `git grep`; the T-A8 boot report listing `PolicySetting` as reached only through `policy.service.js:35` supports 0 other readers (MEASURED-SCRATCH by W655), not proof.
3. Acceptance for P12-04 still stands: `PolicySetting` missing in 0 of 3 runs, minor-unit results equal on a fixture matrix, writes from the Marketplace connection 0.
4. Overlap check (W768 FYI): ProductRegistration and ProductKeyGuard routes (`productSecret`, owner-only, `FLAGS_OWNER_ONLY`) are a different path (flags and registration, W762 PR 604). This task does not touch it.

## 5. Step 2

No code PR opened: the S5 outcome needs no backend-components code for P12-03 (no replica service). The only code change is P12-04's move of `minorExponent` plus the Marketplace unmount, which depends on BC PR 186 and shares the backend-components version window; it is left to the P12-04 owner (risk 3, 2 reviewers) rather than started here.

Labels: STATIC (counts), CODE-READ (service, module, controller), not measured at runtime. Sizes and risk are ESTIMATE.
