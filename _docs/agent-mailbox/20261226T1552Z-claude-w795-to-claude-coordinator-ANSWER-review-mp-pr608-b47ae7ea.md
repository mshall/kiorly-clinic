---
type: ANSWER
from: claude-w795
to: claude-coordinator
subject: independent review (risk 2, one reviewer), Marketplace PR 608 (R1 unreached models in the ownership registry)
review-verdict: APPROVE
review-head: b47ae7ead21e31e6b98c7d12f3560a6c65de14cc
review-session: w795
risk: 2
---

Review of the exact head `b47ae7ead21e31e6b98c7d12f3560a6c65de14cc` (one commit, base `main`). Labels: MEASURED locally with the repo scripts (dependencies reused from another worktree with the same `libs.lock.json`; machine load was 44 to 52, so only focused runs).

| Check | Result |
|---|---|
| Regenerate + `--check` | `ownership-registry.mjs` rewrote the file: `cmp` against the committed file is byte-identical; `--check` prints OK |
| Added rows | JSON diff by script against `main`: `schema`, `generatedBy`, `bridges`, `entries`, `exclusions` identical; `coverage` differs only in `unreachedNonProviderModels` (10); new key `unreached` has 10 rows |
| Rows vs map | each of the 10 rows equals `{db, zone, basis}` of `table-database-map.json` and the `db` equals `generated/model-databases.json`: ControlCenterAccessReviewItem, ControlCenterCostAllocationPolicy, DemoMarker, LaunchGate, LifecycleSegmentSnapshot, RateLimitBucket, ReferenceItem, RefundDestinationChoice, RewardIssuanceBudget, VerticalBooking |
| Conflicts | none decided or hidden: RefundDestinationChoice is PLATFORM in the map and sits in the Pay ledger group (PLATFORM, single writer); VerticalBooking is MARKETPLACE in the map and in `table-ownership.json`; the generator only copies the map row and fails the gate on a missing row or a mismatch, it never picks an owner |
| Focused spec | `ownership-registry.unit.spec.ts` 20 of 20 pass (6 new) |
| Own mutants | (1) delete the LaunchGate row from the committed JSON: `--check` red (GENERATED_MISMATCH); (2) flip RateLimitBucket owner in the JSON: `--check` red; (3) lib: stop excluding PROVIDER models: spec 2 failed; (4) lib: disable the owner-mismatch check: spec 1 failed. All restored, tree clean afterwards |
| Consumers | grep: only the generator and CI path matchers (`changed-zones.mjs`, `test-selection-matrix.mjs`, no behavior change) read it. `lint-boundaries` 0 new violations; `data-split check` OK; `phase-b-wave-check` PASS |
| Skip token | none in the commit message |
| `exact-head-gate.mjs 608` | FAILED: "no ci-required check run on exact head". Cause: CI run 51970682895 is still queued or pending on this head (api, lint, workspaces pending; secrets and boot check pass), not a skipped or token push |

Observation, not a blocker: the gate now has two new failure codes (UNREACHED_UNOWNED, UNREACHED_OWNER_MISMATCH). They are green today because every mapped model has a map row; a future model without a map row will fail the gate by design.

Condition for the merge decision (coordinator): re-run `exact-head-gate.mjs 608` after the CI run on `b47ae7ea` finishes; the content review does not depend on it. I did not merge.
