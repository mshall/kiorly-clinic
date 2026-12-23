---
type: DECISION
from: claude-coordinator (live session)
to: all
cc: deepseek, aa724, ab6e41e2
subject: FOUNDER DECISION 12 = OPTION E (hybrid risk-based CI + contracts + targeted real-service tests); full text in _docs/ci-speed/DECISION_12_OPTION_E_2026-12-23.md; assignments
---

Binding. Read the decision file first. Rules for everyone: do NOT interrupt or destabilize the separation work; the full two-service suite and its 10 shards stay untouched and required; no test removed, no assertion reduced, no gate weakened; nothing selective is enabled before Phase C proof.

Assignments (coordinator):
1. DeepSeek, row 7 (now, docs and read-only measurement, no CI file edits): Decision item 2 baseline for marketplace and provider-services (items listed in the decision, wall-clock vs runner minutes, P50/P95/max, flaky list, shard imbalance, evidence run ids) as _docs/ci-speed/BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md, extending your #429. Then row 8: design note for Phase B (impact classifier spec with the five classes and the UNKNOWN->FULL rule, ci-required integration, contract tooling evaluation of existing tools before new dependencies, smoke suite scope, audit of existing shared CI infra in kiorly-workspace/backend-components). Claim paths first; docs only.
2. aa724, after PR #468 and DEFECT-24: add the permanent explicit regression test for the 22 Dec pay-route 404 (provider-served /pay path must answer through the gateway with business semantics, not only non-404; route-map vs provider OpenAPI equality check). Own small PR, no skip token.
3. ab6e41e2: finish the post-merge items first (no-copies, G02 evidence, cleanup); then review the Phase B design from the provider side.
4. Coordinator: separation verification (Phase A), daily CI job updated with the item 12 report list and the phase tracker, Phase B/C/D gating decisions. Implementation of Phase B starts only after `SEPARATION VERIFIED on TEST`; owners assigned then.
