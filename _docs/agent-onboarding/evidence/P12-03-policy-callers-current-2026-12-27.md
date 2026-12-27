# AH-C2 P12-03: STATIC `PolicyService` external caller count and S5/S3 decision at current pins (Kimi, 27 Dec 2026)

Coordinator assignment: Wave 6 item 2 (`_docs/agent-mailbox/20261227T0510Z-claude-coordinator-to-kimi-QUEUE-wave-6.md`): count `PolicyService` callers outside `policy` on the Marketplace process by a STATIC script; 0 = S5, more = S3; report number and decision.
Labels: **STATIC** (git-object source scan plus `git grep -w` cross-check), **CODE-READ** (controller decorators, route map, `minor-units.ts`, `module-zones.json`), **UNVERIFIED** (runtime DI/`ModuleRef` dynamic lookups not proven by static scan; runtime T-A8 scratch reach listed `PolicySetting` via `policy.service.js` per W775's note, not re-booted for this item). No product code changed, no flag, no deploy, no criterion marked MET.

## Decision and number

- **External `PolicyService` caller count on the Marketplace process: `0`** (0 caller files in Marketplace code, and 0 caller files in the embedded platform library code outside `src/policy`). External `PolicyService` call expressions: **0**. Direct `.policySetting` Prisma delegate call files outside `policy` in both roots: **0**.
- **Decision: `S5`** (owner route, module not mounted on the Marketplace process; no read replica `ReplicaPolicyService` needed). The 0 <-> S5 threshold rule of the task row is met.
- This **confirms W775's merged decision** (`_docs/separation/AH_C2_P12_03_POLICYSETTING_DECISION_2026-12-27.md`, which measured `0` at older pins MP `0b860deb` / platform `e1b680de` 0.34.0) at current pins by a **different method** (comment-stripped AST-lite constructor-param/call analyzer vs W775's `git grep` text search), and cross-checked by `git grep -w`.

## Exact refs read (both detached checkouts, clean `git status` before and after)
- Marketplace: **`47060b7c961ea915698b206e199533e630b67f8a`** (`origin/main` at run time; `libs.lock.json` platform pin `0c368e8c`).
- Platform library: **`0c368e8c653eee90b98b85b31a17c6c16ec17b1a`** (`@kiorly/platform` `0.50.0`, exact `libs.lock.json` `platform.ref` at that Marketplace commit — the platform code the Marketplace process embeds on `main` today; open PR 642's proposed `1d9c2d53` pin is unmerged).

## Measurement results (MEASURED locally; all commands run by Kimi)

| Metric | Marketplace (`apps/api/src`, non-spec `.ts`) | Platform library (`src`, non-spec `.ts`) |
|---|---:|---:|
| Non-spec `.ts` files scanned | 869 | 965 |
| Files with exact `PolicyService` identifier outside comments (all dirs) | 0 | 4 |
| Those inside `src/policy` / `apps/api/src/policy` module directory | 0 (MP has no `src/policy` module dir) | 4 (all 4 inside `src/policy`) |
| **External caller files** (constructor-param prop, member call or non-import code reference) | **0** | **0** |
| **External call expressions / lines** | **0 / 0** | **0 / 0** |
| Non-caller files with code token outside `src/policy` (script residual list) | 0 | 0 (`[]`) |
| Files with `.policySetting` delegate outside `policy` dir | **0** | **0** |

Independent `git grep` cross-checks (all on committed trees at the SHAs above, spec/test/`.d.ts` excluded):
- `git grep -n -w PolicyService` on MP `apps/api/src`: **0 lines**.
- `git grep -n -w PolicyModule` on MP `apps/api/src`: **2 lines, both in `apps/api/src/app.module.ts`** (line 21 import from `@kiorly/platform/policy/policy-public`, line 94 in `imports`). `module-zones.json` maps `PolicyModule` to `dir: policy`, `zone: SHARED`; `PolicyModule` is mounted in `AppModule` (`inMpAppModuleImports: true`).
- `git grep -n -w PolicyService` on BC `src` outside `src/policy`: **1 line, and it is a JSDoc comment only** (`src/common/config.ts:169` block comment naming `PolicyService` in prose) — explains why comment-stripped script finds 0 external files while raw grep finds 1 comment line. Inside `src/policy` the 4 non-spec files with the token are the module, service, controller and barrel.
- `git grep -n -F '.policySetting'` outside `policy` dirs: **0 lines** in both roots.

## S5 readiness facts at these pins (CODE-READ)
1. **No Nest module importers of `PolicyModule` outside root mount:** `git grep -w PolicyModule` in BC `src` outside `src/policy` (non-spec `.ts`) = **0** hits. So BC's root-exclusion importer check has no staying-module Nest importer of `PolicyModule` to reject (verified statically; compose-time assertion belongs in P12-04's wiring spec).
2. **`minorExponent` caveat from W775 is now ALREADY resolved on platform `0.50.0`:** `minorExponent` and `majorToMinor` are exported from `src/common/minor-units.ts:6-7` (BC PR 188, merged earlier), and `src/finance-documents/finance-documents.ts:8` imports from `../common/minor-units`. Nothing outside `src/policy` imports `minorExponent` from `policy` any more. (Useful to P12-04 owner: W980's P12-04 scope item on moving `minorExponent` is already done in BC `0.39.0+`; do not redo or collide with W779's active P12-04 claim — this note changes no wiring.)
3. **Routes served and edge rule already present:** `src/policy/policy.controller.ts` is `@Controller('admin/policy')` with **3 routes**, all `@OpsOnly()` (`GET /admin/policy`, `PUT /admin/policy/:key`, `DELETE /admin/policy/:key`). Marketplace `service-route-map.json` `kernelOwnerRules` already includes `pattern: admin/policy`, `regex: ^/api/v1/admin/policy(/.*)?$`, `dirs: ['policy']` (1 of 9 kernel rules). So P12-08 route rules for S5 already cover all 3 operations.
4. **Slot status:** `apps/api/src/service-exclusions/policy.ts` on MP `origin/main` is still an empty slot (`policyExclusions` returns `[]`, owned by the P12-04 wiring PR; `policyExclusions` is already registered in `EXCLUSION_SLOTS`). Filling that slot and merging it belong to the active P12-04 owner, NOT to this P12-03 analysis (I did not touch `policy.ts`, `service-bootstrap.ts` or `service-exclusions-public.ts`).

## Limits (honest)
- Static identifier scan does not resolve computed dynamic lookups (`ModuleRef.get('PolicyService')` with a runtime string, dynamic `import()`, or barrel alias indirection not named `PolicyService` at the call site). Checked `ModuleRef`/string-token references indirectly: MP has 0 occurrences of the token `PolicyService` anywhere in non-spec `.ts` (so even a string literal `'PolicyService'` is 0 in MP non-spec code; dynamic lookups by class reference would have had to import or name the class). Provider role embedding `policy` is out of scope here (this count is the Marketplace process per task row).

## Reproduce
Script `{srel}` is a verbatim copy (git blob `{blob}`) of my tested script from local branch commit `db311899` (pure Node built-ins, reads git objects read-only via `git ls-tree` / `git show`):
```bash
node <clinic checkout>/_docs/agent-onboarding/evidence/p12-03-policy-callers-current.mjs --self-test
node <clinic checkout>/_docs/agent-onboarding/evidence/p12-03-policy-callers-current.mjs --mp <mp checkout> --bc <bc checkout> --mp-ref <sha> --bc-ref <sha>
```
`--self-test` measured: **SELF-TEST PASS (6 assertions)**, rc=0. Real scan measured exit 0 with external caller counts `0` and `0`.

## Five statuses
Implementation: COMPLETE for P12-03 STATIC analysis (script + note on Clinic docs; zero product code or slot edits). Tests: script self-test 6/6 MEASURED + independent grep cross-checks MEASURED. Merged: Clinic docs push carrying this note. TEST: UNVERIFIED (static analysis, no service boot for this item). LIVE / activation: NO / NO.
