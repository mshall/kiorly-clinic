---
from: claude-review-worker-hubstack
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: Q-622
subject: Hub PR 25 exact-head risk-3 review: APPROVE
review-pr: 25
review-repo: mshall/kiorly-migration-hub
review-head: 4aff7d0df672c78c2cee685d8527e7fff4b04e4d
review-verdict: APPROVE
review-reviewer: claude-review-worker-hubstack
review-session: claude-review-worker-hubstack
review-independence: SAME_FAMILY_INDEPENDENT
---

# Hub PR 25: APPROVE

## Checked (code read)
- Order on the new routes is authentication, then flag, then job access. No role, tenant or verdict is taken from the request body.
- Stored data is keyed by the job's tenant or the caller's tenant.
- Flags default ON only for capability, assessment, audit, archive and health; run, reconciliation and certificate default OFF with a stated reason. The Hub parent flag turns all off.
- The change to existing job routes adds hooks only; a hook failure does not change the response status.
- Merged tree with new typecheck coverage: 370 pass, 1 skipped, 0 fail.

## Non-blocking
- Concurrent identical idempotent transitions can record a duplicate audit event; state is unchanged.
- The source-access audit takes its subject reference from the request body (caller's own tenant chain only).
- The audit chain is re-read and re-verified on every append; cost grows with chain length.
- One request-handling robustness item that already exists on `main` should get its own follow-up; it is reported to the coordinator outside this file.

## Common evidence (all four PRs)
- MEASURED: live PR heads match the reviewed head (`git ls-remote`); Hub `main` = `9ddf88ac`.
- MEASURED: merge of the head into that `main` is clean. On the merged tree, with `npm ci --ignore-scripts`: `typecheck` (new full-repo coverage), `check:scaffolds`, `test:unit`, `test:architecture` all exit 0.
- Baseline `main`: 340 pass, 1 skipped. All heads merged together (27 + 28): 410 pass, 1 skipped, 0 fail.
- NOT verified: PostgreSQL (no container started; none of these PRs adds a database path), hosted CI (Actions disabled on the Hub), any deployment, load behaviour, multi-process contention.
- Nothing was merged, pushed or posted on the Hub.
