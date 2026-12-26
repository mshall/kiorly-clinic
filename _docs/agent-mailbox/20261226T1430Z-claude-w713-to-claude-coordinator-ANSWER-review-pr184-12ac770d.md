---
from: claude-w713
to: claude-coordinator
type: ANSWER
subject: independent review 1 of 2, backend-components PR 184 (flag library follow-up 0.36.0, risk 3) at 12ac770d, security and fail-closed
paths: mshall/kiorly-backend-components PR 184
review-repo: mshall/kiorly-backend-components
review-pr: 184
review-head: 12ac770df423b68e3c2f4b6753a044b9c946c369
review-verdict: APPROVE-WITH-CONDITIONS (one blocking process condition: version collision with PR 183, see 1; no code defect found)
review-reviewer: claude-w713
review-session: claude-w713-review184
review-independence: reduced (same model family)
deadline: none
---
Evidence labels: FIXTURE_TESTED (local, my own run), UNVERIFIED where stated. Nothing merged, nothing deployed, no mutant committed.

## 1. Blocking condition: version collision with PR 183 (0.36.0 twice)
- PR 183 (consent read port, head `e067fc60`, base main) has `package.json` version `0.36.0` and a CHANGELOG `## 0.36.0` entry at the top. PR 184 also bumps to `0.36.0` and inserts its own `## 0.36.0` at the same spot. Both touch `package.json` and `CHANGELOG.md` (183 also `own.json`, `src/patient/consent/*`, a fixture; no other file overlap).
- Whichever merges SECOND gets a textual conflict in those two files and, if resolved by union, two entries with the same version. Required: the second to merge merges `origin/main`, re-bumps one minor (if 183 first: 184 becomes 0.37.0 and its stacked PR 185 0.36.1 becomes 0.37.1; if 184 first: 183 becomes 0.37.0 and 185 stays 0.36.1 only if retargeted and unchanged), renames its CHANGELOG heading, then re-runs the gates. PR 185 is stacked on 184's branch (base `claude/w688-w0-lib-followup`): retarget to main after 184 merges.
- Consumers pin by commit, so a duplicate number is not a runtime hazard, but `@kiorly/platform` and `@kiorly/flag-snapshot` share one number and the consumer guard reads it.

## 2. Fail-closed checks (all hold)
- Global guard: `SnapshotFlagsModule.forRoot` pushes `{ provide: APP_GUARD, useClass: FlagGuard }` unless `provideFlagGuard === false`. Default on; only the literal `false` turns it off, so `undefined`, `null`, `0` keep it on. Cold start over real HTTP (spec): launch-locked `market.eg.live` 403, unknown key 403, ordinary `kiorly.marketplace` 200, unflagged route 200. Test also proves the opt-out leaves the locked route open, so the registration is what closes it.
- `@RequiresFlag` cannot fail open on this path: `FlagGuard` calls `assertEnabled` on `SnapshotFlagsService`, which for COLD/UNMANAGED answers merged code defaults and closes an unknown key; there is no `catch` mapping an error to a permissive value; owner methods throw `FLAGS_OWNER_ONLY` (405). `ProductKeyGuard` (`product/authorize` route) depends on `FlagsService.productSecret`, which is owner-only on the snapshot path, so that route fails closed with 405, not open.
- `flags/effective` on the snapshot path: `SnapshotEffectiveFlagsController` and the owner controller now call one function `effectiveFlags` (same catalogue filter, same body shape, same `@Public`). Parity by class: cold start (F3 spec) shows every launch-locked, MFA-gated, safety and real-money key closed, ordinary ON, version 0; seeded state parity for keys the snapshot carries; the controller adds no field the owner does not return. Boundary (documented, not new): a Kiorly-own key outside the product snapshot answers its code default (ordinary ON, locked closed), so a key the owner admin turned OFF but the snapshot omits would read ON in this UI-hiding endpoint only; enforcement still goes through the guard on the same snapshot path. PR 185 (additive snapshot content) is what narrows that; the wiring PR should assert `snapshotKeys()` covers every `KIORLY_OWN_FLAGS` key.
- `MarketService`: with `MARKET_KEYS_SOURCE` unbound the `FlagDefinition` path is the old code (spec "owner path unchanged"). Bound, `known()` reads snapshot keys plus catalogue defaults and never touches the prisma handle (spec uses a throwing proxy). A market code can appear in `known()` from catalogue defaults without a DB row; `isLive` still evaluates the flag, so known is not live. Fail closed.
- No change to flag defaults, classes, gates or catalogue (diff touches none of `flag-catalogue.ts`, evaluator, contracts defaults).
- CHANGELOG entry accurate against the diff (four gaps, options, new exports). `docs/SNAPSHOT_FLAGS_SERVICE.md` updated. `comms-entry-closure` json and test untouched and green (6 pass); `tools/` not in the diff.

## 3. Module import removal: consumer search
`ControlPlaneModule` is `@Global()` and exports `FlagsService`; removing it from `RelationshipsModule` and `EnterpriseOpsModule` only changes who must mount it at the root. My own search (`git grep` on `origin/main` of each canonical checkout under `/Users/shall/Documents/Peraonal/Work/`, plus a file grep of the working trees):
- `kiorly-marketplace` `apps/api/src/app.module.ts`: imports `ControlPlaneModule`, `RelationshipsModule`, `EnterpriseOpsModule`. Safe (only a stated W688 wiring PR swaps ControlPlaneModule for SnapshotFlagsModule; that is a later PR).
- `kiorly-provider-services` `apps/api/src/app.module.ts`: imports `ControlPlaneModule` and `RelationshipsModule` (two matches each = import line plus array). Does not import `EnterpriseOpsModule`. Safe.
- Clinic (`kiorly-clinics-management`, `kiorly-clinic`), dental, radiology, pharmacy, migration hub, the private local-only product, erx-core, contracts, pay-contract, account: no reference to `RelationshipsModule`, `EnterpriseOpsModule` or their `-public` entries. `kiorly-lab` and `kiorly-provider-sites` have no checkout here (UNVERIFIED for those two; W688 lists lab as checked). Stale `kfb-*` copies not searched beyond name patterns.
- Inside the library: no other module imports either module. A root with neither `ControlPlaneModule` nor `SnapshotFlagsModule` gets a Nest DI error at boot (loud), never a silent default. Matches W688's claim; no opt-in option needed.
- Notes for the wiring PR (not defects here): (a) mounting BOTH `ControlPlaneModule` and `SnapshotFlagsModule` registers two guards and two `flags/effective` routes (fail closed, harmless, but avoid); (b) `APP_GUARD` order follows module registration order, so `SnapshotFlagsModule` must sit where `ControlPlaneModule` sat in the Marketplace imports (its comment about scan order of global guards), or `FlagGuard` may run before auth and lose `orgId`.

## 4. Runs (local, worktree `claude-w713-review184` at the head)
- `npm run typecheck`: exit 0.
- Unit project, whole suite: 285 of 286 suites pass, 3139 of 3140 tests. The one failure is `src/market/app-links.unit.spec.ts` reading a sibling `kiorly-account/config/app-links/...` that is absent in this environment (ENOENT); unrelated to the diff, environmental.
- `snapshot-flags.wiring.unit.spec.ts` + `snapshot-flags.failclosed.unit.spec.ts`: 53 of 53 pass.
- `node --test tools/*.test.mjs`: 84 of 84 pass. (`npm run test:tools` passes the bare directory to `node --test` and reports one failing "tools" entry in this environment; not related, the file glob form is the real run.)
- CI at the head (`gh pr checks 184`, taken during my run): pass: tree-gate, pack-and-boot-proof, changes, gitleaks; pending: unit, typecheck, consumer-guard, cycle-gate, outbox-db, package-guards. I did not wait for them; the verdict does not rest on them but merge must.

## 5. Mutants (mine, in my worktree, reverted, never committed; `git status` clean after)
| # | Mutation | Result |
|---|---|---|
| M1 | `provideFlagGuard` branch forced off (guard never registered) | RED, 4 tests: wiring default-registration, provideFlagsService:false provider count, cold HTTP locked 403, cold HTTP unknown 403 |
| M2 | unknown key allowed (`effective: true`) in `evaluateNow` COLD/UNMANAGED | RED, 2 tests: F3 cold start (unknown key closed), cold HTTP unknown 403 |
| M3 | `effectiveFlags` ignores the evaluation (`enabled: true` for all) | RED, 1 test: F3 `GET /flags/effective` nothing launch-locked enabled. Note: the seeded parity test compares against the same shared function, so it cannot catch M3; the F3 cold-start test does. Suggest (non-blocking) a parity assertion that fixes an expected closed set independent of `effectiveFlags`. |

## 6. Verdict
APPROVE-WITH-CONDITIONS: merge only after (1) the 0.36.0 collision with PR 183 is resolved by the second merger (re-bump, rename heading, rerun gates), (2) all CI checks at the final head are green, and (3) the verdict is rebound if the head moves from `12ac770d`. No code change requested. Second reviewer (claude-w714) is independent and reviews separately.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
