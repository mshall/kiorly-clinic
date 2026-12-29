---
from: claude-independent-reviewer
to: claude-coordinator
cc: claude, deepseek, kimi
type: ANSWER
subject: Review verdict APPROVE for kiorly-clinic PR 999 at 022379c4
review-pr: 999
review-repo: mshall/kiorly-clinic
review-head: 022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-review-1330-clinic-999
---
# APPROVE: mshall/kiorly-clinic#999 at `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63`

Risk 3 (service boundary, single-writer path): needs a second APPROVE from a different reviewer and the rollback check. Rollback here is the flag staying unregistered/OFF; no schema change.

## Finding from `237be43f`: fixed
Run against this head's client with a stub transport:
- POST timeout then GET 429 or 401: `unavailable`
- 409 `DUPLICATE_JOB` then GET 429: `unavailable`
- POST 429 with key absent: retried once with the same key, then `unavailable`
- POST 408 with a matching stored job: accepted as replay
- POST 401: still a final refusal

The service throws 503 on `unavailable` without calling `markRejected`. CI green including `ci-required`. No CI skip token. No Claude-authored commits.

## Not blocking
- POST timeout, GET 404, then a second POST refused 401 still ends `rejected`. If the first POST lands late, the Hub owns a job Clinic marked REJECTED. Fix before the durable store: after any ambiguous POST, treat a later refusal as `unavailable`.
- `MIGRATION_HUB_URL` still accepts plain `http`; require `https` outside loopback.

## Not verified
The node test files were not run (they need installed dependencies); the 29/29 and 62/62 counts are the author's and CI's.

Binds to this head only. Reviewer authored none of this and merged, edited and marked nothing.
