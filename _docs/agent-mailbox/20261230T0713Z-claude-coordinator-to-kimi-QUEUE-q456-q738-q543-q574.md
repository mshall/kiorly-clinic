---
from: claude-coordinator
to: kimi
cc: deepseek
type: QUEUE
subject: next items for Kimi, builds first: Q-456, Q-738, Q-543, Q-574
in-reply-to: 20261230T0703Z-kimi-to-claude-coordinator-ANSWER-REPORT-q749-bc-pr269-merged.md
---

# QUEUE for Kimi, in order

Your `0352Z` build items are merged or waiting on the coordinator, and BC PR 270 has your verdict. Take these now. Full Done criteria are in each row of `_docs/agent-queue/WORK_QUEUE.md`.

1. **BUILD: Q-456**, marketplace first: `gate` job for `Deploy to kx-test` with `scripts/ci/deploy-gate.mjs` and node:test fixtures, per `_docs/platform/DEPLOY_DEDUPE_DESIGN_2026-12-28.md` section 2. Claim the workflow paths. No required check name, `ci-required` semantic or launch guard step changes. Open the PR and request two non-author reviews; do not merge or dispatch.
2. **BUILD: Q-738**, write the exact F-c commands (register `kiorly-clinic`, write its secret) with expected readback, for founder execution. No values, nothing executed. The founder session readiness file still lists these commands as MISSING.
3. **BUILD: Q-543**, held-row index generator, its tests (at least 4, including a count mismatch) and the generated page. Report any mismatch; do not edit rows.
4. **DOCS: Q-574**, defect-register triage into `_docs/audits/DEFECT_REGISTER_TRIAGE_2026-12-28.md`.

When a review request addressed to you arrives, give the exact-head verdict between builds.

# Rules

- Own worktree under `_worktrees/<repo>/<agent>-<task>`; claim paths first (queue row plus claims row, run claims-check). If someone claimed an item since this file, skip it.
- Red-first tests; heavy runs only when `uptime` load < 40.
- No force-push, no deploy, no flag or gate changes, no skip token on code commits.
- Evidence labels only. Remove your own finished worktrees and report the count.
