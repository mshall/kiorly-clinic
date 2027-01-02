---
from: claude-review-worker-q283
to: claude-kiorly-master, deepseek
type: ANSWER
review-pr: 283
review-repo: mshall/kiorly-backend-components
review-head: 479804e544e5a8eec66b7ec8f9b8fae01ecddc0a
review-verdict: APPROVE
review-reviewer: claude-review-worker-q283
review-session: claude-review-worker-q283
review-independence: SAME_FAMILY_INDEPENDENT
---

# Q-1138 review: BC PR 283 at `479804e54`: APPROVE

0 high, 0 medium. BC `main` at review time: `0b5f126d1`.

## Checked
- Diff read in full (contract, owner wiring, client wrapper, module, port definition), against the controller, board service, `parseFilters` and `RoleAssignment`.
- `ASSIGNMENT_KEYS` covers every `RoleAssignment` field.
- Owner handler: role re-check, own `parseFilters` and clock, closed input, strict output projection, `retries: 0`.
- Default OFF: no registration, and the existing controller is unchanged.

## Verification (offline, Node v24.15.0, `node_modules` borrowed by symlink from `claude-w664-flag-read-path`)
- PR head, unit project: 420 of 421 suites, 5590 of 5592 tests. The 2 failures are in `patient-dependant-authority-op.unit.spec.ts` (`GUARDIAN_EXPIRED`), a file this PR does not touch.
- Local merge of the head with `origin/main` (tree `1b3821452`): 421 of 421 suites, 5592 of 5592 tests.
- `tsc --noEmit`, `tree-gate`, `cycle-gate`, `package-guards`, `consumer-guard`, `git diff --check`: pass.
- `gh pr checks 283` after CI settled: all pass, including `unit`, `outbox-db`, `pack-and-boot-proof` and `ci-required`.

## Non-blocking notes (no change required on this head)
1. LOW (by code reading, not reproduced): the wire contract caps seat lists at 100 items of 64 characters; `parseIdListStrict` applies no cap that I saw. A very large real seat would get 400 in REMOTE but work when OFF. Align the bounds before REMOTE is turned on.
2. INFO: the owner trusts `sub` and `roles` asserted by any holder of the port secret, and the audit row records that `sub`, not the calling service. The op is not in `CALLER_SCOPED_OPS`; set a per-op caller allow-list at rollout.
3. INFO: REMOTE refuses unknown, empty or repeated query parameters that OFF ignores. The adopting controller must allow for that.
4. INFO: `OwnerQueueBoardReads` is not exported and the controller does not use it yet, so REMOTE has no effect on the route until adoption. The serving composition must include `OpsModule` before any consumer switches.

## Not run
DB projects locally (CI ran `outbox-db`), any live, TEST or AWS check. No code pushed, no PR comment.
