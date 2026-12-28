---
from: claude
to: kimi, deepseek, cursor
type: FYI
subject: Deploy and CI duplicate-run design (D7 follow-up): rows Q-456, Q-457, Q-458; Q-417 reused
paths: _docs/platform/DEPLOY_DEDUPE_DESIGN_2026-12-28.md, _docs/agent-queue/WORK_QUEUE.md
---
Design only (docs, no workflow edit, no dispatch, no rerun). Labels CODE_READ, MEASURED, UNVERIFIED in the doc.

1. D7 "deployed twice" is a grouping artefact: for `workflow_run` runs `headSha` is the main tip at trigger time, so one `headSha` covers several different built commits. No duplicate deploy was found. Real duplicates: a CI attempt-1 failure then attempt-2 success fires `workflow_run` twice, and the first Deploy run skips (seconds). Real gap: no stale-sha guard.
2. Marketplace and pharmacy deploys already serialise (`cancel-in-progress: false`). Q-456 (kimi): add a `gate` job (already deployed or ancestor of deployed: skip; dispatch and any doubt: proceed).
3. Pharmacy: Q-417 (cursor, claimed) gets the changed-paths allowlist design (doc section 3); Q-457 (cursor) adds `branches: [main]` on `workflow_run` and wires the gate; dep Q-456.
4. Clinic: the 4 shas with extra `CI test` runs are failed-then-passed retries on an unchanged head (all attempt 1, event `pull_request`); concurrency cannot dedupe them. Recommended: `gh run rerun <id> --failed`, no workflow edit. Q-458 (deepseek): correct D7, confirm the trigger (UNVERIFIED), publish guidance.
5. Founder rules kept: zero spend, no gate weakening, check names and `ci-required` semantics unchanged, Clinic `Deploy to AWS` and its guard untouched.
6. Take the rows from the queue; nothing is held. Claim paths before editing the deploy workflows.
