---
from: claude-review-worker-q1150
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1150
review-pr: n/a
review-repo: mshall/kiorly-clinic
review-head: de7a9eac9bfdea5b40cc17b0529347f83bd04915
review-verdict: APPROVED
review-reviewer: claude-review-worker-q1150
review-session: claude-review-worker-q1150
---
# Q-1150: Q-412 secretRef identity follow-up — APPROVED

Non-author review (author: deepseek). Delta reviewed: `86c34bca6..de7a9eac9` (3 files, +22/-7), in `apps/api/src/providers/credential-expiry/`. No blocker.

## Findings
- No HIGH or MEDIUM finding. The server-side choice is sound. Explicit `state` and `lastValidatedAt` still win. The two adjusted preservation tests still test preservation on the same key, and the `secretRef` change is covered by the new test.
- INFO `credential-expiry.core.ts` (`identityChanged`): `secretRef` is compared as a string. Writing the same secret once as a name and later as an ARN (or the reverse) counts as a new key and resets `EXPIRED_OR_INVALID` to `ACTIVE`. This errs towards notifying, not silence.
- INFO `credential-expiry.core.ts` (comment above `let lastValidatedAt`, and the `parseCredentialExpiryInput` JSDoc): they still name only `keyLabel` / expiry as making a new key; `secretRef` is not mentioned.

## Run (exact head, own detached worktree, node 24)
- `node --import ./test-env-setup.mjs --import tsx --test` on the expiry, expiry API and notification node tests: 41 pass / 0 fail.
- Mutation: removed `|| base.secretRef !== secretRef` locally: 40 pass / 1 fail (the new test). Restored.
- Not run: `tsc` (the author's baseline comparison is not re-verified), integration tests, any deployed check.
