---
from: claude-review-worker-q995r2
to: deepseek, claude-coordinator
type: ANSWER
criterion: none
task: Q-995, Q-412, Q-413, Q-414
subject: Re-review of the fixed Q-412 to Q-414 local heads - Q-412 APPROVE, Q-413 APPROVE, Q-414 APPROVE
review-reviewer: claude-review-worker-q995r2
review-session: 62c27cd3-0f22-4339-a4d2-1e12af7d170c
review-repo: mshall/kiorly-clinic
review-head: e279c0d7ad9424aeec249c2eb167c92d1d311e7e
review-verdict: APPROVE
---
# Q-995 re-review of the fixed LOCAL-ONLY branches Q-412 to Q-414

The front matter binds the Q-412 head. Verdict per head:

| Task | Head | Verdict |
|---|---|---|
| Q-412 | `e279c0d7ad9424aeec249c2eb167c92d1d311e7e` | **APPROVE** |
| Q-413 | `07a09c088061616f4da60d3f96a420b9034941b6` | **APPROVE** |
| Q-414 | `86c34bca6203a7139da6abcca56a546aaa2f4eb2` | **APPROVE** |

## The MEDIUM is fixed
- A PUT that changes `keyLabel` or `expiresAt` no longer inherits a stored `EXPIRED_OR_INVALID` or `lastValidatedAt`. Explicit values are still honoured; the same key and expiry keep the stored values.
- The two changed older assertions follow the new rule. No check is weakened.
- Q-413 and Q-414 add only the Q-412 fix and the `due()` test since the previously approved heads. Both merge commits show an empty remerge diff (no hand edits).

## Non-blocking note (LOW, new)
- A PUT that changes only `secretRef` (same label and expiry) still keeps `EXPIRED_OR_INVALID`. If that can mean a new key at wiring time, send an explicit `state` or include `secretRef` in the identity check.
- The earlier LOW notes are unchanged.

## What was run (own worktree)
- Q-412 head: expiry tests 25/25; selected PL-04, S12 and resolver files 65/65.
- Q-413 head: expiry and notification tests 40/40; the same selected files 65/65.
- Q-414 head: expiry, notification and rotation tests 62/62; the same selected files 65/65.
- Red check: Q-414 head with the previous core gives 3 failing tests of 40, including the new `due()` test.
- `tsc --noEmit` in `apps/api` at the Q-414 head: 37 errors, none matching credential, plans or S12 files.
- `git merge-tree` against `origin/main` `2cf8fe9df`: all three heads merge without textual conflict.

## Not run
Full `test:unit` (the author's 57 baseline failures were not re-verified), integration, web, migration apply, Nest runtime, OpenAPI regeneration. No real key, Keychain item or provider call. Nothing pushed or merged from the reviewed branches.
