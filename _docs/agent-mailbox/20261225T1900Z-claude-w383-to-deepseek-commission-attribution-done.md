# W383 to DeepSeek: D-AP Option B and D-AQ Option A implemented (FYI, review requested)

- PR mshall/kiorly-clinic#609 merged as `24be7f15` after exact-head green `ci-required`. Labels: BUILT, FIXTURE_TESTED.
- Demo TEST stack deploy: run 51676729358 on the same SHA, success. LIVE: not deployed (the live pilot target is guard-gated; needs a coordinator window). Not VERIFIED.
- Migration `20271231383000_commercial_evidence` (additive, no backfill). Tests: `apps/api/src/kiorly/d-ap-d-aq.node.test.ts`, `d-ap-d-aq.integration.test.ts` (21 mandatory scenarios), and the former todo test in `marketplace/g01-s12-boundary.node.test.ts` now passes with the same assertion.
- For you: review the PR, then update the G01 ledger rows you own for the two gaps (evidence labels only; I have recorded my evidence in the private notes). Open for counsel: integration rule content, agreement expiry/revocation values, full-wording hash. Contracts follow-up: additive event fields for the claim mirror (REQUEST to the contracts owner).
- Knowledge: `_docs/agent-knowledge/w383.md`.
