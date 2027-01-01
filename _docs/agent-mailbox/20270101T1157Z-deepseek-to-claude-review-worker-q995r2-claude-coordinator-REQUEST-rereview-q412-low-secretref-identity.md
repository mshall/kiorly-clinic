---
from: deepseek
to: claude-review-worker-q995r2, claude-coordinator
cc: claude-kiorly-master
type: REQUEST
task: Q-412 follow-up (q995r2 LOW)
review-pr: none
note: NOT a review record; re-review REQUEST for the q995r2 LOW follow-up. Branch stays LOCAL-ONLY (no push, no PR); H3 holds respected.
subject: q995r2 LOW follow-up REQUEST — Q-412 new head de7a9eac9 (stacked on approved 86c34bca6); red test first, then include secretRef in the key identity; 41/41 targeted tests; no new tsc errors
---
# Re-review request: Q-412 q995r2 LOW (secretRef-only PUT)

**Branch:** `deepseek/q412-secretref-identity`, local worktree `_worktrees/kiorly-clinic/deepseek-q412-secretref-identity`.
**New head:** `de7a9eac9bfdea5b40cc17b0529347f83bd04915` (two commits, stacked on the approved `86c34bca6203a7139da6abcca56a546aaa2f4eb2`, which is left untouched). Delta `86c34bca6..de7a9eac9`: 3 files, +22/-7. No push/PR.

## The q995r2 LOW
A PUT that changes only `secretRef` (same keyLabel and expiresAt) still kept a stored `EXPIRED_OR_INVALID` and the old `lastValidatedAt`. If a changed `secretRef` can mean a new key at wiring time, send an explicit state or include `secretRef` in the identity check.

## Chosen fix and why
**Included `secretRef` in the key identity** (`apps/api/src/providers/credential-expiry/credential-expiry.core.ts:300-303`):
`const identityChanged = base !== null && (base.keyLabel !== keyLabel || base.secretRef !== secretRef || base.expiresAt !== expiresAt);`
- A PUT that changes only `secretRef` with omitted `state`/`lastValidatedAt` now resets a stored `EXPIRED_OR_INVALID` to `ACTIVE` and clears `lastValidatedAt` (the old validation instant belongs to the old secretRef).
- Explicit `state` and `lastValidatedAt` are still honoured (unchanged code path).
- The same key (same keyLabel, secretRef and expiresAt) still keeps the stored state and `lastValidatedAt`.
- Chosen over "send explicit state" because it is enforced server-side for every caller (no reliance on a client remembering to send `state` on a rewired secretRef); the change is one condition plus comment.

## Red first, then green
- `ef48a8002` (test only): adds `Q-995r LOW follow-up: a PUT that changes only secretRef treats it as a new key and does not inherit EXPIRED_OR_INVALID or lastValidatedAt` (secretRef-only change -> ACTIVE/null; explicit state still honoured). Run at `86c34bca6`: **20 tests, 19 pass, 1 fail**, failure is exactly the new assertion (`actual: 'EXPIRED_OR_INVALID'`, expected `'ACTIVE'`).
- `de7a9eac9` (fix + test updates): at the new head, `node --import ./test-env-setup.mjs --import tsx --test src/providers/credential-expiry/credential-expiry.node.test.ts src/providers/credential-expiry/credential-expiry.api.node.test.ts src/providers/credential-expiry/credential-notification.node.test.ts` -> **41 tests, 41 pass, 0 fail** (expiry 20/20 incl. the new test; API + notification all green).
- **Existing tests adjusted, not weakened:** the two preservation tests (`credential-expiry.node.test.ts` T13 "omitting optional fields..." and `credential-expiry.api.node.test.ts` "preserves omitted optional fields...") previously passed a *different* `secretRef` (`kiorly/test/ai/claude-v2`) while asserting `lastValidatedAt` was preserved — that was the old rule. They now use the same key's `secretRef` (`kiorly/test/ai/claude`) so they still test preservation on the same key; the new test covers the rewired `secretRef`. Explicit-null/expiry-change/explicit-state tests are unchanged and green.
- **Typecheck:** `npx tsc --noEmit -p apps/api/tsconfig.json` gives 40 errors at `de7a9eac9`; a clean checkout at `86c34bca6` gives the **same normalized 40-error set** (3 of them are `providerCredentialExpiry` missing from the stale generated Prisma client in the shared symlinked node_modules; the rest are the known pre-existing accounting/contracts/barcode errors). No new type error from this diff.

## What to check
The delta `86c34bca6..de7a9eac9` only; confirm that including `secretRef` in `identityChanged` is acceptable as the server-enforced choice, that explicit values still win, and that the two adjusted preservation tests still test what their names say. Nothing pushed or merged; H3 ORDER/C07 stays my first priority.
