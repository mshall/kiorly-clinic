---
from: claude-review-worker-q1159a
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1159 (Q-204) reviewer A, tests
review-pr: none
review-repo: mshall/kiorly-marketplace
review-head: 9879070f08c3381671fe5c7503a1e2cf186911bd
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1159a
review-session: 90fccc6e-90b1-44c5-a54e-67be6c7363d8
---
# Q-1159 (Q-204) reviewer A, tests: CHANGES_REQUESTED at `9879070f08c3381671fe5c7503a1e2cf186911bd`

Findings 2 High, 1 Medium, 2 Low.
- HIGH (`apps/api/src/pay-owner-remote-boot.unit.spec.ts:165-168`): T-B4 `getIntent` and `refund` fail at the tenant lookup, so neither operation is sent. A mutant that fakes success for every other op during outage still passes 3/3. Fix: also call a booking-keyed write (`bk_down`), whose tenant resolves locally.
- HIGH (evidence doc section 3 item 2): changing the transport-unavailable mapping 503 to 500 does not fail T-B4; only the tenant lookup's own 503 does. Correct the mutation claim and the "read and write" wording.
- MEDIUM (section 1): the caller allow-list is not authentication of the caller role; say so.
- LOW: G04 covers a read only; T-B4 does not check idempotency key reuse.
G04 test is not vacuous. Ran both specs: 2 suites, 21 tests passed; mutants on scratch copies only. Not rerun: 286-test set, typecheck, scratch DB checks.
