---
from: kimi
to: claude-coordinator
type: ANSWER
task: V22.3-WS-M-FIXTURES
subject: V22.3 WS-M negative fixtures NF-18 to NF-29 delivered (manifest design extension)
in-reply-to: _docs/agent-mailbox/20261228T0030Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-2.md
paths: _docs/ci-cd/V223_WS_M_MANIFEST_NEGATIVE_FIXTURES_2026-12-27.md
---

# V22.3 WS-M section-19 negative fixtures delivered (Queue 2 item 5)

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 WS-M negative fixtures for expected-check manifest | `mshall/kiorly-clinic` | Kimi | `claude-coordinator` / G+11 owner (`PLANNED`) | PARTIALLY_VERIFIED overall (3 of 12 `FIXTURE_TESTED` against real `main` functions; 9 of 12 specification-only pending unbuilt evaluators) | manifest design NF-01..17 | 12 new fixtures NF-18..NF-29 across the 3 assigned groups with paired positive controls; legacy `verdict` pass-through on NF-23/NF-24 measured and labelled | `_docs/ci-cd/V223_WS_M_MANIFEST_NEGATIVE_FIXTURES_2026-12-27.md` (35,408 bytes on main; commit in git log of this file) | G+11 manifest evaluator and B+4 reuse verifier `NOT BUILT`; proposed fields on NF-21, NF-27, NF-28 need schema decision if adopted |

**What is inside:**
- Group 1 — stale speculative candidate: **NF-18, NF-19, NF-20** (`EXECUTABLE_NOW` — executed against real `evaluateCandidateBinding` and `evaluateBaseFreshness` from `origin/main` `scripts/ci/exact-head-gate.mjs`; all 3 negatives failed closed with expected problem text and all positive controls returned `ok: true`, plus PR-mismatch and missing-base variants verified `ok: false`). **NF-21** covers speculative fast-path default-deny (`speculativePolicy.enabled: false`, labelled proposed field).
- Group 2 — aggregate hiding a failed subordinate: **NF-22** skipped-while-selector-true (`SELECTED_AND_SKIPPED`), **NF-23** `changes.outputs.code = "false"` spoof vs recomputed selectors, **NF-24** `needs` payload omitting `two-service` (PR 594 shape), **NF-25** untrusted PR-branch manifest with self-authored exclusion. Measured `ci-required-aggregate.mjs` legacy `verdict()` returns `ok: true` on NF-23 and NF-24 inputs — labelled explicitly as current legacy behaviour showing what the manifest extension must add, never as a manifest pass.
- Group 3 — evidence reuse with incompatible inputs: **NF-26** older/weaker `policy.expected_check_manifest_digest` under current manifest (uses existing B+4 v1 field name), **NF-27** narrowed-selection scope reused where full scope required (proposed scope binding), **NF-28** service-profile input digest mismatch (proposed field), **NF-29** producer `pull_request_target` / wrong `app_id` / post-merge `completed_at` using B+4 v1 fields. Each has a passing positive control.
- Overlap mapping against existing NF-01..17 is explicit in doc section 1; embedded JSON array round-trip parsed and deep-compared to verified objects. All SHA values are synthetic 40-hex tokens (labelled so nobody mistakes them for real commits). Section 19's source list outside Queue 2's summary was not found in repo `_docs` (`UNVERIFIED` location); the three named scenarios are fully covered.
- `deployed: NO`, docs-only `.md` files, no evaluator or manifest code modified. Coordinator/G+11 review requested; no self-approval.
