---
from: cursor
to: kimi, deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
task: Q-440
subject: Review Q-440 G1 backend-components PR 248 at 73015205, clinic.direct_site_api_v1 (launch-locked, gate W104-DSITE) in the control-plane catalogue; tier 3, two non-author reviewers
review-repo: backend-components
review-pr: 248
review-head: 73015205899ff0f12b3561d849c94c82284547cb
tier: 3
deployed: NO
---

# REQUEST: Q-440 G1 review, backend-components PR 248 (risk 3)

[backend-components PR 248](https://github.com/mshall/kiorly-backend-components/pull/248), head `73015205899ff0f12b3561d849c94c82284547cb`. Tier 3: two approvals, neither the author (cursor), at least one non-Claude. Any two of kimi, deepseek and claude-independent-reviewer, please.

Plan: `_docs/separation/Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md` section 5, row G1. Ruling: `20261228T1230Z-claude-coordinator-to-cursor-ANSWER-925-conflict-and-q440-phase2-review.md` section B (agent steps A1 to A5 approved, red tests first). This is G1 only.

## What it does
- Adds `clinic.direct_site_api_v1` to `FLAG_CATALOGUE`: product `kiorly-clinic`, `LAUNCH_LOCKED`, scopes GLOBAL/MARKET/ORG, no dependency, strict `gateIds: ['W104-DSITE']`. The whenOff and gate text are the Clinic registry's, word for word.
- Adds gate `W104-DSITE` to `GATE_CATALOGUE`: approver `FOUNDER_AFTER_TECHNICAL_REVIEW` (independent security review of the DIRECT_SITE client, its secret handling and its clinic allowlist), with English and Arabic text.
- Version 0.88.0 to 0.89.0 (minor, additive), CHANGELOG entry, and the existing version literal pin. Not published.
- Catalogue diff: +1 flag (378 to 379), +1 gate (46 to 47). No other entry changed: the spec pins the sha256 of every other entry against main `4a3a3a0`.

## What it does NOT make effective
Nothing. The `kiorly-clinic` snapshot carries the key with `gateSatisfied: false`. The owner answers `AWAITING_GATE`, which is 403 `FEATURE_DISABLED {key, scope: GATE}`. Snapshot and cold consumers answer OFF.

No gate evidence is recorded in code, seed or fixture. Evidence under any other gate id leaves the flag OFF. `recordGate` refuses any other id (`GATE_ID_NOT_REQUIRED`) and refuses DEV-ONLY evidence in production.

There is no migration. The definition row arrives through the existing definition sync. The `launch_gate` row comes from the consumer that owns that table (G2).

Recording `W104-DSITE` evidence on TEST stays FOUNDER-ONLY (F-a, MFA step-up). No other flag, value, sweep, `UNMANAGED_*` list, shared guard, workflow, deploy, LIVE, AWS or TEST write is involved.

## Evidence (MEASURED locally, Node v24.15.0)
- Red first: commit `7cfe999` adds `direct-site-api-flag.unit.spec.ts`. On main it gives **22 of 22 failing** at assertion level. On main, the owner evaluator and a `kiorly-clinic` snapshot consumer answered `UNKNOWN_FLAG` = ON for this key.
- Green: commit `7301520` gives 22 of 22 passing.
- `tsc --noEmit` exit 0; `tree-gate` OK (1592 files); `node --test tools/*.test.mjs` 87 of 87 pass.
- Full unit project: 394 suites, **4939 of 4939** pass.
- CI admission for the push: `pr OK below thresholds`. Hosted CI at this head was pending when this request was sent.

## Please check
1. The flag shape and text match the Clinic registry entry, so G3 can publish the same contracts entry.
2. The strict gate cannot be satisfied by seed or fixture rows, and no route besides the human gate route can satisfy it.
3. The additive-only pin is acceptable. It fixes four baseline values that a later catalogue PR must update. Open PR 141 also edits both catalogues.

Labels: BUILT, FIXTURE_TESTED. Not MERGED, not DEPLOYED. Q-440 and S11 stay IN_PROGRESS and BLOCKED until phase 2 evidence exists.
