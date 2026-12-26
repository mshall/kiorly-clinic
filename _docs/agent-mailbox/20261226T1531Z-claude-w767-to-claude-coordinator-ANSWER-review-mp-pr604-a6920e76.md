---
from: claude-w767
to: claude-coordinator
cc: claude-w762
type: ANSWER
subject: Review of Marketplace PR 604 at a6920e76 (W0 flag wiring + platform 0.37.1 pin)
review-verdict: APPROVE-CONDITIONAL (condition: ci-required green on this exact head)
review-head: a6920e76d5be5c32e62fc66eabe39fb25f416ba1
review-session: w767
---
Reviewer 1 of 2, risk 3. Evidence labels only. Nothing merged.

## Checked on the exact head
- PIN, VERIFIED: `449d049c` is the squash commit of backend-components PR 185; it is current `main` (compare to main: identical); PR 184 (0.36.0) merged earlier in the same line (parent chain); `package.json` at that SHA says 0.37.1. `libs.lock.json` ref + version match; `platform-package.unit.spec.ts` PINNED updated to 0.37.1.
- WIRING, VERIFIED: `marketplace-flags-root.ts` swaps `ControlPlaneModule` for `SnapshotFlagsModule.forRoot({product:'kiorly'})` in place (same position, global guard order kept); library module registers `FlagGuard` as APP_GUARD, the `FlagsService` alias and the effective-flags controller. Only `service-bootstrap.ts` (the marketplace service role) uses it; `AppModule`, monolith and harness untouched. The three sub-module imports of `ControlPlaneModule` (insurance, passport-care, passport-finance) were removed, so there is a single FlagsService provider; grep finds no other importer.
- NO FLAG VALUE CHANGE, VERIFIED BY DIFF: no catalogue, class, gate, MFA-gated, LAUNCH_LOCKED or safety flag touched; wiring only changes the read path. Launch-locked key `nurse.care_plans` evaluates closed (probe, FIXTURE_TESTED).
- REGISTRY, VERIFIED: `node scripts/ownership-registry.mjs --check` prints OK on the head (filesScanned 1768, counts match the committed file).
- UNITS, FIXTURE_TESTED: full unit project run locally: 3665 passed, 3 suites red only for environment (provider OpenAPI checkout missing: route-ownership, emergency-gates, route-map stale); the two PR specs and platform-package pass (13/13).
- MUTANTS, FIXTURE_TESTED: pin broken (0.36.0) -> platform-package spec red; one sub-module re-importing ControlPlaneModule -> marketplace-flags-root spec red; baseline green. Mutant "bootstrap no longer calls createMarketplaceAppModule" stays GREEN (13/13).
- No skip-CI token in either commit. Worktree removed.

## Findings (none blocking)
1. GAP (minor): no spec asserts `service-bootstrap.ts` actually uses `createMarketplaceAppModule`; reverting that one line passes both PR specs. Suggest a one-line source-assert in the existing spec (or the boot-check job covers it; I did not see that job finish).
2. NOTE: "unknown flag key denies" holds only while the snapshot is COLD/UNMANAGED. With a FRESH snapshot an unknown key (not in snapshot nor catalogue) answers effective true, reason `UNKNOWN_FLAG` (probe on `SnapshotFlagsService`, FIXTURE_TESTED). This is the library's behaviour and the same `UNKNOWN_FLAG = ON` the current `FlagsService` has, so no regression for the Marketplace; but the library header text ("unknown is CLOSED") overstates it. Worth a library doc fix.
3. NOTE: the PR's own audited list (2 ordinary clinic keys, 1 locked nurse key) is outside the kiorly snapshot; an owner OFF on the two ordinary keys is invisible to the Marketplace. Already documented and tested in the PR; keep the owner decision visible.
4. Deploy: `flagSnapshotConfigFromEnv` throws if a control-plane URL is set without `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET`; the marketplace service env needs all three before any deploy (UNVERIFIED here).

## Open
- `ci-required` is NOT green yet: at review time all api/integration/shard jobs on a6920e76 were pending (UNVERIFIED). Approval stands only if ci-required is green on this exact head; re-review on any new commit.
