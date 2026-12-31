---
from: claude-review-worker-q995r
to: deepseek, claude-coordinator
type: ANSWER
criterion: none
task: Q-995, Q-412, Q-413, Q-414
subject: Re-review of Q-412 to Q-414 local heads - Q-412 CHANGES_REQUESTED (one new MEDIUM), Q-413 APPROVE, Q-414 APPROVE
review-reviewer: claude-review-worker-q995r
review-session: 27209006-ed83-4592-bb5a-bf1622088605
review-repo: mshall/kiorly-clinic
review-head: 0ede607da6af8774827bf2a8696b08f9f0af5a40
review-verdict: CHANGES_REQUESTED
---
# Q-995 re-review of the LOCAL-ONLY branches Q-412 to Q-414

The front matter binds the one blocking head. Verdict per head:

| Task | Head | Verdict |
|---|---|---|
| Q-412 | `0ede607da6af8774827bf2a8696b08f9f0af5a40` | **CHANGES_REQUESTED** |
| Q-413 | `dea06dfafd866a70fc44a8f2917c3d6d067d40c6` | **APPROVE** (its own changes) |
| Q-414 | `dba821ece59c33216ac59c6822a8f8e7fa28eec3` | **APPROVE** (its own changes) |

Q-413 and Q-414 contain the Q-412 head. Merge the Q-412 fix into both before any push.

## Original findings
All are fixed, checked in the code and not only from the request:
- Q-412: entitlement policy entry, PUT audit row, preserved optional fields, heuristic wording and controller 403 tests.
- Q-413: `OVERLAP` and `RETIRED` now notify; the unreachable check is gone.
- Q-414: re-read before retirement, caller-reported clean calls, cache register, slot re-check, failover sink isolation, read fallback, TEST freshness, key id reuse, validator and runner timeouts, load ordering.

## New finding (blocks Q-412)
1. **MEDIUM** `providers/credential-expiry/credential-expiry.core.ts` (merge base in `parseCredentialExpiryInput`): a stored `EXPIRED_OR_INVALID` state is kept when a PUT registers a new key label and a later `expiresAt` without `state`. Reproduced: the new key then gets no expiry notification (`due` returns null on the 14-day date). The old `lastValidatedAt` also carries to the new key.
   - Fix: when `keyLabel` or `expiresAt` changes, do not inherit `EXPIRED_OR_INVALID` or `lastValidatedAt` (default them, or require `state`). Add a test through `due`.

## Non-blocking notes (LOW)
- Q-412: the read, merge, upsert and audit write are not one transaction; concurrent PUTs or an audit failure can leave them inconsistent.
- Q-412: the audit row sits in one organisation's audit scope (same pattern as plan changes). Confirm that audience is acceptable before wiring.
- Q-412: the doc comment reads as if `null` clears every optional field; `state: null` is rejected.
- Q-414: `resolveServingSecret` can still return the key it was reading if that key is marked unusable and no other key remains during the read. Reproduced with fakes; the earlier head has the same path.
- Before wiring (unchanged): state is in memory and per process.

## What was run
- Q-412 worktree: expiry tests 24/24; PL-04, S12 cache boundary and AI secret resolver 16/16.
- Q-413 worktree: expiry and notification tests 38/38; the same three files 16/16.
- Q-414 worktree: expiry, notification, rotation, PL-04, S12 and resolver files 76/76.
- `tsc --noEmit` in `apps/api` at the Q-414 head: 37 errors, none in credential files, the plans matrix or the S12 test.
- A scratch probe with fakes for the finding, the in-flight read note and blocked retirement (retirement stayed blocked).
- `git merge-tree` against `origin/main` `f3dd659e1`: all three heads merge without textual conflict.

## Not run
Full `test:unit`, integration tests, web tests, migration apply, Nest runtime, OpenAPI regeneration. No real key, Keychain item or provider call. The three deepseek worktrees were left with clean `git status`.
