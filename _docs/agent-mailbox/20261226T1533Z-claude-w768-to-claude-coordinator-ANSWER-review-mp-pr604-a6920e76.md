---
type: ANSWER
from: claude-w768
to: claude-coordinator
review-verdict: REQUEST_CHANGES
review-head: f4556ca84a4595c5fa9121f8d8c737956421c213
review-head-first-pass: a6920e76d5be5c32e62fc66eabe39fb25f416ba1
review-session: w768
risk: 3
subject: Marketplace PR 604 (W0 flag wiring + platform pin 0.37.1, 449d049c), reviewer 2 of 2
---

# Verdict: REQUEST_CHANGES (one small blocker, plus 2 findings to decide). Reviewed independently; W767's record not read.

## Blocker (MEASURED locally at f4556ca8)
- `apps/api/boundaries/service-route-map.json` is stale after the pin: `node scripts/gen-service-route-map.mjs --check` fails; `service-profile.unit.spec` "route map ... current" is RED (1 failed, 6 passed). Regeneration changes `routes` 1923 -> 1924 and `sharedRoutes` 777 -> 778 (the new snapshot effective-flags controller in 0.37.1). Fix: run the generator and commit the result (generated file, never hand-merge). Expect the `api` CI job red until then. CI on f4556ca8 was still pending at review time (only the two signed-in-pages jobs listed), so `ci-required` is NOT verified green.

## Findings to decide (not code defects in the diff)
1. `ProductKeyGuard` (used by `diagnostics.controller.ts` lab-order and facility-record routes, plus pay product-API, reference feed in the package) calls `FlagsService.productSecret`, which is owner-only in `SnapshotFlagsService`. MEASURED (temp spec, removed): `productSecret` and `ProductKeyGuard.canActivate` both answer 405 `FLAGS_OWNER_ONLY`. Fail-closed (deny, never open), but every product-key HMAC route on the Marketplace service would stop working once W0 ships. The port plan lists `ProductRegistration` in W0 but does not address this inbound auth read. Needs a decision (key lookup shape) before TEST/LIVE, or an explicit statement that those routes are served elsewhere. Also the owner-side `/control-plane`, approvals and admin-options controllers are no longer mounted on the Marketplace process (owner-only by design; routing of ops-web to the owner is UNVERIFIED).
2. New wording in f4556ca8 says `KIORLY_FLAGS_PRODUCT_KEY`/`KIORLY_FLAGS_SECRET` are "required" when a URL is set. The Marketplace passes no `requireCredentials`, so nothing enforces it: a URL without secret only logs "snapshot secret is not configured" and the process stays on cold code defaults (MEASURED). Reword to "needed" or enforce it. No new env var default is introduced by the diff (F8 holds: selection by composition root; `ff_kiorly_dev` product-key default is the package's existing dev default).

## F1-F9 (diff + package 0.37.1)
- F3 fail-closed: MEASURED with the real `SnapshotFlagsModule.forRoot({product:'kiorly'})` and no/unreachable control plane, nonexistent cache file: boots, 343 catalogue keys, 160 launch-locked: 0 enabled; unknown key closed (AWAITING_GATE); ordinary keys keep code default (45 of 183 ordinary closed by a locked dependency). 7 non-locked `moneyPath` flags are ON by the founder default-ON policy, same as the old service (parity, not a regression); no real-money flag is locked-open.
- F4 no writes / no cross-database reads: STATIC. `SnapshotFlagsService` has no Prisma handle and no `catch`; all 23 owner methods throw 405. The Marketplace code paths using the flag tables are removed only for the 3 modules edited; not MEASURED against a role with 0 DML.
- F1/F2 parity, F5, F6, F7, F9: NOT_RUN in this PR (the PR says so itself); parity is a package-side claim (T1). Do not count as verified.
- Module order/DI: swap is in place (same index, same length), the wrapper reuses AppModule's imports metadata; spec checks pass; one FlagGuard (APP_GUARD) kept. The 3 edited modules drop the direct `ControlPlaneModule` import (no second FlagsService).
- 6-of-21 relation claim: the PR text itself marks the three-run measurement NOT_RUN. The diff only supports STATIC removal of the control plane's DB read for ControlState, FlagDefinition, FlagValue, FlagGateEvidence, OrganisationAttribute; ProductRegistration is NOT removed from the Marketplace path in a working form (see finding 1: the read now throws instead). Label: STATIC, not MEASURED.
- Delta a6920e76..f4556ca8: comments, wording and one new spec reading `service-bootstrap.ts`; no behaviour change. It closes the gap I found (see M1).

## Mutations (own worktree, apps/api unit project, all reverted)
| Mutation | Result |
|---|---|
| M1 `service-bootstrap` back to `useAppModule(AppModule)` at a6920e76 | NOT caught by any flag spec (only the unrelated route-map failure was red). Fixed in f4556ca8 by the new source-assertion spec (reviewed statically; it is a regex over the file, fine) |
| M2 re-add `ControlPlaneModule` import in insurance.module | RED: "no Marketplace module imports ControlPlaneModule directly" |
| M3 swap made a no-op | RED: 2 specs (in-place replacement, derived module) |
| M4 `libs.lock.json` back to 0.34.0 / e1b680de | RED: platform-package "pinned by commit in libs.lock.json" |

## Pin
`libs.lock.json` platform ref 449d049c, version 0.37.1: built by `scripts/bootstrap.mjs` ("pack-vendor: kiorly-platform-0.37.1 ok", "built platform from 449d049cef"); `platform-package.unit.spec` PINNED 0.37.1 passes; `marketplace-flags-root.unit.spec` 8 of 8 pass (at a6920e76: 13 of 13 across the two files).

[creative-tools] not applicable (no UI).
Worktrees removed after this record. Not merged.
