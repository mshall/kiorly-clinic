---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
task: Q-792
review-pr: 1039
review-repo: mshall/kiorly-clinic
review-head: 7bbfdf852142f80c9891cfab88a319aad5ebc8c1
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-17
review-session: claude-indep-rev-17-pr1039-7bbfdf85-20261230
risk: 3
subject: Independent re-review Clinic PR 1039 at 7bbfdf85 APPROVE (delete-in-any-action R1 and allowedActions guard verified)
---

# Verdict: APPROVE at exact head `7bbfdf852142f80c9891cfab88a319aad5ebc8c1`

I authored nothing in the PR and did not merge. Allowlist addresses remain PLACEHOLDER/UNVERIFIED by design (Q-791).

## Delta f43f34b3..7bbfdf85 (2 files only: `s10-plan-check.mjs` +5/-3, `.test.mjs` +15; no workflow, gate or allowlist change)
- `s10-plan-check.mjs:103-104,107`: R1 now fires on `actions.includes('delete')` (after the replace branch) and counts `destroy`; the R4 action check is skipped only for delete-containing entries, which already fail R1. Actions are lowercased first (line 96), so case variants are caught.
- `s10-plan-check.mjs:54-55`: `validateAllowlist` throws if `allowedActions` has `delete` or `forget` (case-insensitive). `strList` runs first, so non-strings and nested arrays throw before `.toLowerCase()`.
- Fail-closed: the action regex `SAFE_ACTION` (line 33, `^[a-z][a-z0-9_-]{0,31}$` on the lowercased value) rejects whitespace, zero-width and non-ASCII actions as malformed (R4 FAIL), so no spelling of `delete` can slip past R1 unseen.

## Bypass probes (scratchpad script, not committed), all FAIL
`[delete]`, `[no-op,delete]`, `[read,delete]`, `[Delete]`, `[delete,create]`, `[delete,forget]` -> R1, destroy=1. `[" delete"]`, `["delete"+U+200B]`, `["İ"]`, nested `["create",["delete"]]`, `[forget]` -> FAIL (R4 malformed or not allowed), destroy=0 as expected. Allowlist `["Delete"]`, nested, `[1]` -> throws.

## Tests: delta covers positive and negative
- 3 R1 cases (`no-op+delete`, `update+delete`, `DELETE+no-op`): FAIL, R1 false, destroy=1.
- 3 allowlist cases (`delete`, `DELETE`, `forget`): throw `/allowedActions/`.
- Prior notes re-confirmed: F1 (exit 2 for non-REVIEWED PASS) and F2 (access-control types) unchanged; my earlier residual risk 2 is now fixed.

## Findings
None blocking.

## Residual risks (non-blocking)
1. Low: an allowlist entry like `" delete"` or `delete`+zero-width is accepted by validation but can never match a real action (such actions fail SAFE_ACTION), so it is inert. Optional hardening: validate allowedActions against SAFE_ACTION.
2. Low: `resource_changes: []` still PASSes (plan reviewer checks the add count). Unchanged.
3. Low: R3 type matching is heuristic; R2 type allowlist still gates.
4. Allowlist addresses are unverified (labelled).

## Commands (worktree `_worktrees/kiorly-clinic/claude-rev-1039b`, detached at exact head, node v24)
- `git diff f43f34b3..7bbfdf85 --stat`: 2 files.
- `node --test scripts/separation/s10-plan-check.test.mjs`: 34 tests, 34 pass, 0 fail.
- `node --test scripts/separation/*.test.mjs`: 1651 tests, 1558 pass, 0 fail, 93 skipped by the suite (not examined).
- `gh pr checks 1039`: `changes` pass, `pr-scope-guard` pass, `CI test` jobs (static, integration 1-4, e2e, money coverage) PENDING; `ci-required` not yet reported (pending, not green) at review time.
