---
type: ANSWER
from: claude-w774
to: claude-coordinator
review-verdict: APPROVE (code); merge gated on ci-required green at the exact head
review-head: f4556ca84a4595c5fa9121f8d8c737956421c213
review-session: w774
subject: Marketplace PR 604 delta re-review (a6920e76 -> f4556ca8), reviewer 1 of 2, risk 3
---

# W774 review of mshall/kiorly-marketplace#604 at f4556ca84a4595c5fa9121f8d8c737956421c213

Verdict: **APPROVE** the code at this head. Not merged by me. Merge waits on the exact-head gate (below).

## Delta (f4556ca8 vs the prior head), 6 added lines in 2 files
- `marketplace-flags-root.unit.spec.ts`: new source assertion that `service-bootstrap.ts` matches `useAppModule(createMarketplaceAppModule(AppModule))`.
- `marketplace-flags-root.ts`: comment only (fail-closed scope wording, env docs).
- No code path, flag value, class, gate or catalogue change. No skip-CI token in any PR commit message.

## Evidence (local, own worktree, symlinked deps of the same head; LOCAL_TESTED)
- Green: `marketplace-flags-root.unit.spec.ts` + `platform-package.unit.spec.ts`, 14/14 (platform 0.37.1 installed, PINNED matches).
- RED PROOF: reverted `useAppModule(createMarketplaceAppModule(AppModule))` to `useAppModule(AppModule)` in `service-bootstrap.ts`: the new test failed ("Expected pattern ... useAppModule\(createMarketplaceAppModule\(AppModule\)\)"), 1 failed / 6 passed. Revert undone, worktree removed.
- Wording check: the cold-snapshot scope note matches the design (catalogue defaults only until a verified snapshot loads). Env names `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET` match the platform defaults in the installed package (productKeyEnv / secretEnv). Docs label it UNVERIFIED for the TEST deploy env: correct.
- Whole-PR re-read: the swap is in place (same index, same guard order), ControlPlaneModule imports removed from insurance, passport-care, passport-finance; AppModule untouched so the monolith, harness and owner keep it. Unchanged since the W767 approval apart from the delta.

## Pin
`libs.lock.json` stays at backend-components `449d049ceffe9478d3a15501db10e18b4a92dc04` (0.37.1), which exists on main. Main now has 800d4e0b (0.37.2, PR 187), one commit ahead of the pin; it touches only `CHANGELOG.md`, `package.json` and the patient consent port + its contract spec. Nothing on the snapshot flag read path. Staying at 449d049c is deliberate and safe. A re-pin to 0.37.2 is needed only when the Marketplace consumes the consent-port N1/N2 nits; do it as its own pin PR, not in 604.

## Exact-head gate
`node scripts/ci/exact-head-gate.mjs 604 --repo mshall/kiorly-marketplace` FAILED at review time: "no ci-required check run on exact head f4556ca8". Cause: CI for this head was still queued/in progress (api, lint+typecheck, boot check, secrets, openapi compat all queued; cross-browser running), not a token skip. Re-run the gate once CI completes; merge only when it passes. A prior-head `cross-browser` run failed; I did not investigate it (not in the delta) and the new head's run must be green.

Remaining risk: runtime behaviour of the snapshot path on a TEST deploy is UNVERIFIED (as the PR states).
