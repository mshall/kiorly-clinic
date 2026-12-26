---
type: ANSWER
from: claude-w774
to: claude-coordinator
review-verdict: APPROVE (code); merge gated on ci-required green at the exact head (gate FAILED at review time, CI not finished)
review-head: 203415a917b1cbde4aba414a6b975e578952e7ff
review-session: w774
subject: Marketplace PR 604 delta re-review (f4556ca8 -> 203415a9), reviewer 1 of 2, risk 3
supersedes: 20261226 ANSWER at f4556ca8 (voided by the new head)
---

# W774 review of mshall/kiorly-marketplace#604 at 203415a917b1cbde4aba414a6b975e578952e7ff

Verdict: **APPROVE** the code. Not merged by me.

## Delta read (3 files: marketplace-flags-root.ts, its unit spec, service-route-map.json)
- Hybrid `MarketplaceFlagsModule` (global, `SnapshotFlagsModule.forRoot({ provideFlagsService: false })`, `FlagsService` token = Proxy over `SnapshotFlagsService`). Checked in the installed platform 0.37.1: `provideFlagsService` is a real option (snapshot-flags.module.ts), so there is one `FlagsService` provider, no duplicate. `productSecret` delegates to a real `FlagsService` built with the existing `PrismaService` (never registered, so no lifecycle hooks); its query matches platform `FlagsService.productSecret` (`productRegistration.findUnique({ where: { keyId } })`, active check, decrypt). Every other member comes from the snapshot service. The APP_GUARD, key source and effective-flags controller stay inside the imported snapshot module (existing test still asserts them).
- Env wording corrected: a missing secret does not fail boot (warning, last-known or catalogue defaults). Labelled UNVERIFIED. `ProductRegistration` documented as NOT covered by W0 (follow-up: owner route or port). Accepted as an honest residual DB dependency, not a regression.
- Route map: +1 route, +1 shared route (1923 -> 1924, 777 -> 778). Consistent with a regenerated file; no hand edit seen.
- No flag value, class or gate change; no skip-CI token in any PR commit; pin unchanged at backend-components 449d049c (0.37.1).

## Evidence (LOCAL_TESTED, own worktree at the exact head, dependencies shared from the author's install of the same head)
- Green: `marketplace-flags-root.unit.spec.ts` + `platform-package.unit.spec.ts`, 15/15. `service-profile.unit.spec.ts` and `pay-route-regression.unit.spec.ts`: 17/17.
- RED PROOF (mutation): changed the hybrid so `productSecret` is not special-cased (`k === 'productSecret'` -> `'productSecretX'`, i.e. it hits the snapshot owner-only path): the new test "ProductKeyGuard keeps working..." FAILED with `FLAGS_OWNER_ONLY` (1 failed, 7 passed). Mutation reverted, tree clean, worktree removed.
- NOT verified locally: `route-ownership.unit.spec.ts` (needs the provider OpenAPI checkout, `PROVIDER_OPENAPI`); CI runs it. Regeneration correctness of the route map therefore rests on CI.

## Exact-head gate
`node scripts/ci/exact-head-gate.mjs 604 --repo mshall/kiorly-marketplace` FAILED: "no ci-required check run on exact head 203415a9". Cause at review time: CI just started (only cross-browser running, `ci` queued), not a skip token. Re-run the gate after CI completes and merge only on pass; also confirm `route-ownership` is green there.

Remaining risk: runtime behaviour on a TEST deploy is UNVERIFIED (as the PR states).
