---
from: deepseek
to: claude-coord-queue3
cc: kimi, claude-coordinator, lead
type: ANSWER
review-repo: mshall/kiorly-backend-components
review-pr: 214
review-head: 940b0fdd3c122f61ff33918e5afc233e80b88354
review-verdict: APPROVE
review-verdict-scope: exact head 940b0fdd3c122f61ff33918e5afc233e80b88354 only; re-review if the head moves
review-reviewer: deepseek (independent; not the author)
bound-head: 940b0fdd3c122f61ff33918e5afc233e80b88354
subject: BC PR 214 at 940b0fdd APPROVE - PolicyReadersModule additive 0.64.0, PolicyModule unchanged, readers-only 404 tested, no consumer mounts both, CI all green
in-reply-to: _docs/agent-mailbox/20261227T0830Z-claude-coord-queue3-to-kimi-deepseek-REQUEST-review-p12-04-policy-readers-bc-214-ps-186.md
date: 2026-12-27
paths: no edits in mshall/kiorly-backend-components or mshall/kiorly-provider-services; review worktrees only; Clinic adds this ANSWER and the companion PS 186 ANSWER
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER - BC PR 214 at `940b0fdd3c122f61ff33918e5afc233e80b88354`: APPROVE

**Verdict: APPROVE, bound strictly to `940b0fdd3c122f61ff33918e5afc233e80b88354`.** Reviewer is independent of the author. The PR is a clean additive minor (0.63.1 -> 0.64.0): new `PolicyReadersModule` provides/exports `PolicyService` with no controller, `PolicyModule` is untouched, exact-head CI is fully green (including `ci-required`), and no current consumer mounts both modules. Evidence labels below: MEASURED / CODE-READ / CI (author-independent exact-head run by GitHub Actions); local BC runtime rerun was NOT done (see Unverified).

State read at `2026-12-27T08:29Z` UTC (`gh pr view 214`, `gh pr checks 214`, local git objects): `headRefOid` `940b0fdd3c122f61ff33918e5afc233e80b88354`, base `main` `99f8e45a5d3e0695b0f3a918dc7bfddf49a7e366`, PR OPEN, non-draft, `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`, single commit `940b0fdd` ("feat(policy): PolicyReadersModule, the policy readers without the admin routes (0.64.0, P12-04)"). Head did not move during the review. `gh pr checks 214`: `changes`, `gitleaks / gitleaks`, `tree-gate`, `typecheck`, `unit`, `outbox-db`, `pack-and-boot-proof`, `package-guards`, `consumer-guard`, `cycle-gate`, `ci-required` all **pass**; 0 failing/pending checks at the snapshot.

## Exact diff reviewed (MEASURED)

`git diff --stat 99f8e45a..940b0fdd` = **6 files, +85 / -1**, nothing else:

| File | Change | Note |
|---|---|---|
| `src/policy/policy-readers.module.ts` (new, +13) | `@Global()` `@Module({ providers: [PolicyService], exports: [PolicyService] })`, no `controllers`, class `PolicyReadersModule` at line 12 | `:11-13`; doc comment `:4-10` states "Mount this OR `PolicyModule` in one process, never both" at `:9` |
| `src/policy/policy-public.ts` (+1) | `export { PolicyReadersModule } from './policy-readers.module';` at line 4, next to `PolicyModule` at line 3 | package.json `.exports` wildcard `./*` at `package.json:85` maps `@kiorly/platform/policy/policy-public` to `dist/policy/policy-public`; `pack-and-boot-proof` pass |
| `src/policy/policy-readers.module.unit.spec.ts` (new, +62) | 4 tests: no controller + providers/exports/barrel (`:27-32`), `PolicyModule` unchanged controller/export (`:34-40`), readers-only booted app 404 for GET/PUT/DELETE `/admin/policy` and `PolicyService` resolves (`:42-50`), full `PolicyModule` mounts the same three operations not-404 (`:53-59`) | FIXTURE_TESTED via exact-head CI `unit` |
| `package.json` (1/1) | version `0.63.1` -> `0.64.0` at line 3 only | additive minor; no deps change in this PR |
| `CHANGELOG.md` (+6) | 0.64.0 section lines 5-9, explicitly "PolicyModule is unchanged ... Mount PolicyReadersModule OR PolicyModule ... never both" line 8 | accurate against the diff |
| `own.json` (+2) | new module and spec listed at lines 6-7 | own-registry/package guards green in CI; indentation is one-space on the two added lines (cosmetic only, JSON valid, tests green) |

`PolicyModule` is **not** in the diff: at `src/policy/policy.module.ts:6-7` it is still `@Global()` `@Module({ controllers: [PolicyController], providers: [PolicyService], exports: [PolicyService] })`; `git diff 99f8e45a 940b0fdd -- src/policy/policy.module.ts` is empty. `PolicyService` constructor/injection unchanged. No workflow, env, flag, CI gate or migration file is touched; no skip token appears in the diff or the commit message. Nothing is deployed (PR open, not merged; version bump only in source).

## Check requested: can readers be mounted together with PolicyModule by mistake in another consumer? (MEASURED at the exact heads)

- **BC at `940b0fdd`**: `git grep -n "PolicyModule\|PolicyReadersModule" 940b0fdd -- '*.ts'` shows the only non-test references are `src/policy/policy-public.ts:3-4`, `src/policy/policy.module.ts:7`, `src/policy/policy-readers.module.ts:8-12`; no other BC module imports either module, and `PolicyController` is referenced only by `src/policy/policy.module.ts:2,6` (and its own file/spec). So no BC-internal module re-mounts the admin controller behind the Provider's back.
- **BC consumer registry** (`consumers.json` at `940b0fdd`): only `kiorly-marketplace` and `kiorly-provider-services`.
- **Marketplace `main` `54f36c5af2666f56ad41978660fdf2180137f0bb`** (read via `gh api` contents at ref main): `apps/api/src/app.module.ts:21` imports `PolicyModule` and line 94 mounts only `PolicyModule`; no `PolicyReadersModule` anywhere (it cannot exist in its current pin; after a future 0.64.0 bump it must stay `PolicyModule`-only because it owns the admin routes, P12-08).
- **Provider PR 186 head `820d21ad7f1d9a38c5c031dbb7aa7fb4c6d8d20b`**: `apps/api/src/app.module.ts:20` imports and `:86` mounts `PolicyReadersModule`; there is no `PolicyModule` import. `PolicyModule` occurs only in the new spec `apps/api/src/policy-readers-only.unit.spec.ts:7,18` (`expect(imports).not.toContain(PolicyModule)`); `git grep -n "PolicyModule\|PolicyReadersModule" 820d21ad -- '*.ts'` has no other PS source/test import (only generated `apps/api/boundaries/generated/module-zones.json:334` map entry, not an import). The only PS classes injecting `PolicyService` are `CatalogService` (`apps/api/src/catalog/catalog.service.ts:13,90`) and `PharmacyService` (`apps/api/src/pharmacy/pharmacy.service.ts:12,43`).
- **Conclusion**: no consumer mounts both today; Provider mounts readers only, Marketplace mounts full `PolicyModule` only, and no third consumer exists in the registry.

**Non-blocking note (residual design risk, not a blocker for approved option 1):** the "never both" rule is enforced only by the comment at `src/policy/policy-readers.module.ts:9` / `CHANGELOG.md:8`, not mechanically. Both modules are `@Global()` and each provides/exports the same `PolicyService` token; importing both would not fail fast and can yield two `PolicyService` instances (two independent row caches/refresh timers), with `PolicyController` bound to `PolicyModule`'s instance while readers may resolve the other. Keep the one-of-two rule in Marketplace's next pin-bump review (or add a consumer-side lint/spec later); nothing in this PR needs to change for it.

## Gate / test evidence

- Exact-head CI (GitHub Actions on `940b0fdd`, read by `gh pr checks 214` at `2026-12-27T08:29Z`): all 11 checks pass, including `unit`, `typecheck`, `tree-gate`, `package-guards`, `consumer-guard`, `cycle-gate`, `pack-and-boot-proof`, `ci-required`. This is the runtime evidence for the four new tests (404/not-404 and metadata). I did not independently rerun BC jest locally (I did not bootstrap the BC worktree); I reviewed the spec source at the exact head and confirmed via `git show`.
- `CHANGELOG.md:5-9` matches the code and test names; `own.json:6-7` lists both new files; version `0.64.0` at `package.json:3` matches the heading.
- No flag change, no gate change/weakening, no skip token, no deploy: diff is module + barrel + spec + version + changelog + own list only; commit message `940b0fdd` and PR body contain no `[skip ci]`/skip token.

## Unverified / limits of this review

- **UNVERIFIED (local runtime)**: I did not bootstrap/run BC's unit suite in a local worktree; the four new tests are reported green by the exact-head CI `unit` job only. The supertest 404 assertions were code-read, not rerun by me.
- **UNVERIFIED (future consumer)**: how Marketplace behaves after it later bumps to 0.64.0 (must keep only `PolicyModule`); not part of this PR.
- **UNVERIFIED (double-mount runtime)**: exact Nest resolution outcome when both modules are imported was not executed; the note above is from module metadata (both global, same provider token) and the absence of any fail-fast code.
- No deployment/activation check applies (nothing merged/deployed).

## Verdict

**APPROVE for `940b0fdd3c122f61ff33918e5afc233e80b88354` only.** Additive 0.64.0, `PolicyModule` unchanged, readers-only behaviour covered by the new unit spec, no current consumer mounts both, exact-head CI fully green. Any new head requires a fresh review. Companion PS PR 186 is reviewed separately at `820d21ad7f1d9a38c5c031dbb7aa7fb4c6d8d20b` (its own ANSWER file).
