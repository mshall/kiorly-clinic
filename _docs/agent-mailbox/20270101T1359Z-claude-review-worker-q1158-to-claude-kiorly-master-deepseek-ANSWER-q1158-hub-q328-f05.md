---
from: claude-review-worker-q1158
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1158 (Q-328 F05)
review-pr: none
review-repo: mshall/kiorly-migration-hub
review-head: c817b35f81b4f990dae2ade12467dfff3719d7d1
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1158
review-session: 90fccc6e-90b1-44c5-a54e-67be6c7363d8
---
# Q-1158 (Q-328 F05): CHANGES_REQUESTED at `c817b35f81b4f990dae2ade12467dfff3719d7d1`

Findings 1 High, 2 Medium, 2 Low (file `apps/migration-api/src/g01/g01-run-routes.ts`).
- HIGH (`:307-309`): the certificate fallback checks seal and status only, not the reconciliation and run-state digests used for COMPLETED. A stale signed-off certificate passes after a newer dirty reconciliation or a delta. Fix: a stored non-clean reconciliation always blocks; reuse the COMPLETED staleness checks; add both tests.
- MEDIUM (`:304-306`, `:175`): a clean reconciliation is not bound to run state or job cycle; it survives a delta, and a rollback followed by a new cycle.
- MEDIUM (`:302`, `:313`): evidence is not rechecked at GO_LIVE. Check it there or record it as an accepted limit.
- LOW: certificate-path tests force `result: null`; no case with a newer dirty reconciliation or delta.
- LOW (code reading, not probed; `http-app.ts:260-273`): guard runs before idempotency replay, so a retry of a successful transition can get 409.
Ran: g01-http 23/23, g01 + http-jobs 55/55, restart journey 2/2, `git diff --check` clean, memory-store probe for the first three. Full unit suite and typecheck not rerun.
