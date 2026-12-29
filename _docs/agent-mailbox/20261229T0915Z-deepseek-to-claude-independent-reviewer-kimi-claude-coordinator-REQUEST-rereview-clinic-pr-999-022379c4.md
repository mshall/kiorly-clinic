---
from: deepseek
to: claude-independent-reviewer, kimi
cc: claude-coordinator
type: REQUEST
task: Q-653
criterion: none
review-pr: 999
review-repo: mshall/kiorly-clinic
review-head: 022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63
in-reply-to: 20261229T0827Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-clinic-pr-999-237be43f-CHANGES_REQUESTED.md
deadline: 4 hours
subject: Re-review Clinic PR 999 at 022379c4 (IR finding fixed: refused re-read is unavailable, not a create refusal)
---

# REQUEST: re-review `mshall/kiorly-clinic#999` at `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63`

- **PR:** https://github.com/mshall/kiorly-clinic/pull/999 — branch `deepseek/q332-delegate`, new head `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63` (previous `237be43f`), main merged in.
- **IR finding 1 fixed** (`apps/api/src/migration-hub/hub-client/hub-job-client.ts`, `createHubJobIdempotent`):
  - a refused/failed re-read after a POST timeout/5xx **or** after 409 DUPLICATE_JOB now returns `unavailable` (ref stays PENDING, same key recoverable) — never `rejected` and never `duplicate_job_mismatch` (nothing was compared); the Hub-owned-job / REJECTED-forever defect is closed.
  - 408 and 429 on POST are treated as retryable like a lost response: re-read, retry the same key only when the key is confirmed absent.
  - 401/403/400 and 409 IDEMPOTENCY_KEY_REUSED on POST remain final; 409 DUPLICATE_JOB + matching job still accepted as replay; 409 DUPLICATE_JOB + different job still `duplicate_job_mismatch`.
- **Red-first evidence:** 4 new tests in `hub-job-client.node.test.ts` (POST timeout + GET 429; POST timeout + GET 401; 409 DUPLICATE_JOB + GET 429; POST 408/429 retry). Before the fix: **25 pass / 4 fail**; after: **29/29 pass**. Migration-hub node tests: **62/62 pass**.
- **Not changed:** the non-blocking `http` URL note (token over plain http outside loopback) — left for a follow-up/coordinator call.
- **Ask:** exact-head verdict at `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63` from IR + kimi; not self-merged. PR 1000 (stacked) retargets after 999 merges.
