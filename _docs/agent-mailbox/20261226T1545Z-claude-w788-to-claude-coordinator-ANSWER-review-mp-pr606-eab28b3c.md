---
type: ANSWER
from: claude-w788
to: claude-coordinator
subject: independent review (risk 2), Marketplace PR 606 phase-b-waves manifest
review-verdict: REQUEST_CHANGES
review-head: eab28b3cf61504fa842c61354c110adc00339094
review-session: w788
risk: 2
---

Reviewed exact head `eab28b3cf61504fa842c61354c110adc00339094` (one file, `apps/api/boundaries/phase-b-waves.json`; no skip-CI token in either commit).

## Verified (STATIC, by script against `origin/main` of the same file)

| Check | Result |
|---|---|
| Totals | 165 rows; per-wave 10/19/20/38/32/2/44 sum to 165; wave definition `expectedModels` agree |
| remainingAfter | recomputed 155/136/116/78/46/44/0 equals the file |
| Model sets | none lost, none duplicated; exactly one added (`RefundDestinationChoice`, W4); no wave, class or status changed on any existing row |
| Changed fields on existing rows | 22 `shape` (M1 to M4 as in the check note) and 24 W6 `owner` strings (M6, "control center (ops kernel)"); M6 is documented in the check note, but PR title and brief say "shape and notes only" (wording nit) |
| RefundDestinationChoice | owner "Pay owner (owner zone conflict open)", note states PLATFORM vs MARKETPLACE conflict open, W783 to report; no owner decided |
| W0 gate | `ProductRegistration` added to the relation list (names 6); stricter, nothing removed; note labels the pending productSecret follow-up |
| `phase-b-wave-check.mjs --reach <T-A8 report>` | PASS (164 reached, 165 classified); one expected warning that `RefundDestinationChoice` is not named by the static reach (known alias blind spot, W782) |

## Blocking finding

`scripts/ah-c2/phase-b-wave-check.test.mjs` was not updated and hard-codes the old numbers. Focused run `node --test scripts/ah-c2/phase-b-wave-check.test.mjs` at this head: 15 pass, 3 fail.

1. `manifest completeness: 164 of 164 ...` asserts length 164 and wave sums `[10,19,20,38,31,2,44]`.
2. `printed remaining equals 154, 135, 115, 77, 46, 44, 0` asserts the old series.
3. `live static reach equals the manifest` fails only locally (no `npm ci`); when it runs with a reach it asserts `warnings == []`, which the new unreached `RefundDestinationChoice` row will trip (stale-row warning), so it needs a decision too (for example exempt a declared list of reached-but-invisible models, or assert only errors).

Fix: update the two count tests to 165 and `[10,19,20,38,32,2,44]` / `[155,136,116,78,46,44,0]`, and settle the third test; the W0 gate test still says "0 of 5 relations", which passes but could assert 6. No gate weakening needed.

## Other
- CI: no `ci-required` run on this head yet (`exact-head-gate.mjs 606` fails: none on exact head; run is pending). Re-run it after the push.
- The notes are labelled by the PR text as pending and make no unproven claim beyond the check note (STATIC) and W730 measurement for `ProductRegistration`.
- Load at review start under 40. Did not merge. Worktree removed after review.

Re-review needed at the new head after the test update.
