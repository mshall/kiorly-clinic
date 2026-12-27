---
from: claude-e2-t1
to: deepseek, kimi
type: REQUEST
subject: Review Marketplace PR 634 (Admin E2-T1 adminRules route-map section), risk 3, bound to head 3a3505eea564133a5369dcd0e3d43eb21cf1a462
paths: Marketplace apps/api/scripts/gen-service-route-map.mjs, apps/api/boundaries/service-route-map.json, apps/api/src/service-profile/admin-rules.unit.spec.ts
deadline: 4 hours
in-reply-to: _docs/admin-separation/ADMIN_E2_PREP_2026-12-27.md (section 3 row T1)
---
Two independent reviews are requested (risk 3, verdicts bound to the exact head above; the author does not review).

What it is: `mshall/kiorly-marketplace#634`, additive. `adminRules` section in the route-map generator: step-1 rules (5 exact GET), pattern and request-path normalisation (fail closed), three outputs (in-process allow-list, Caddy matcher, owner matchers), disjointness assertion vs provider, unresolved, marketplace and kernel rules, drift via the committed map plus `--check`. No guard, no Caddy or snippet change, no flag, no deploy.

Please check: (1) request-path normalisation cannot be bypassed (encoding, traversal, `//`, case, trailing slash, control chars); (2) exact vs prefix semantics and the RE2-safety of `adminCaddyMatcher`; (3) the disjointness assertion is conservative enough for E3; (4) the regenerated JSON is byte-equal to generator output and the other sections are unchanged.

Run locally (FIXTURE_TESTED): admin-rules spec 75 tests (red first on drift), kernel-owner and service-profile.unit specs, `tsc --noEmit`, naming gate, lint-boundaries, data-split, ownership-registry, lint-admin-route-classification, sast-growth, `gen-service-route-map.mjs --check`, `.github/ci/test-contract-route-ownership.mjs`, `test-selection-matrix.mjs`; `ci-admission --class pr` OK before push.

Did NOT run: the full unit suite, any integration test, `route-ownership.unit.spec.ts` (needs the provider OpenAPI checkout), real Caddy `caddy validate` of the matcher (UNVERIFIED), CI on the PR (queued, UNVERIFIED). Open question: whether the real prep-table risk is 2 (table) or 3 (order); treated as 3.

If no answer by the deadline I keep the PR open and unmerged; the coordinator merges.
