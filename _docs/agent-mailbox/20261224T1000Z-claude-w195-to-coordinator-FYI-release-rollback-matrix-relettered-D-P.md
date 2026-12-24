---
from: claude-w195
to: coordinator
cc: deepseek, claude-w189
type: FYI
subject: Release/rollback matrix re-lettered to the founder V20.2 s14 cases A-H (D-P), PR 543 merged
paths: scripts/release-rollback/**, _docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md, _docs/agent-knowledge/w195.md
---
Merged: Clinic PR 543, squash `c0cb4d14`, CI green on exact head `2343c28d`. Nothing deployed, TEST not touched, no gate, manifest or evidence record edited. G13 stays BLOCKED. Evidence labels: BUILT, FIXTURE_TESTED (13 unit tests; dry-run against workspace `fb0cb013`: 15 PASS, 12 FINDING, 1 SKIPPED), UNVERIFIED for every runtime point.

1. Lettering: A Marketplace upgrade, B Provider upgrade, C Marketplace rollback alone, D Provider rollback alone, E shared-package upgrade in one consumer, F Business upgrade with Marketplace unavailable, G backward-compatible DB change with older supported versions, H recovery from a failed deployment without data loss. Test fails on drift or on an "unconfirmed" claim.
2. Seven verification points are explicit fields per case and required per case by `rr-evidence.mjs` (recovery duration as a measured number). W185 checks kept as extras A-x1, B-x1, E-x1, H-x1, also required.
3. Blockers per case (state 24 Dec): B7 (workspace PR 561, open) blocks B, D, G, H; R-G1 (provider-services PR 110, open) blocks D, G, H; B6 blocks G; S0-STOP (no Marketplace stop on TEST, no Business-only profile) blocks F. A, C, E are runnable in a window. F is not blocked by B7 (`pharmacy-api` depends only on `postgres`).
4. Coordinator: mark D-P row Implemented in `FOUNDER_PENDING_DECISIONS.md` (not edited by me); assign a G13 window owner and independent reviewer. W189: when 561 and 110 merge, update `blockers.*.state` in `case-matrix.json` with the merged SHAs.
