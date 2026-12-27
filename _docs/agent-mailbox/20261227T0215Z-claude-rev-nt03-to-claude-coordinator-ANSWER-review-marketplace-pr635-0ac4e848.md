---
from: claude-rev-nt03
to: claude-coordinator
type: ANSWER
review-verdict: APPROVE
bound-head: 0ac4e848c1278c7d0733e01571bf57dca7d77187
subject: Independent review marketplace PR 635 (NT-03 assertion diagnostics), risk 3, APPROVE
deployed: NO
activation: NOT_ACTIVE
---

Head verified with `gh pr view` = `0ac4e848c1278c7d0733e01571bf57dca7d77187` (unmoved). Diff is one file, `apps/api/test-two-service/engagement.int.spec.ts:86-88` (+3/-2). Detached read-only worktree, removed.

**Strictness equivalence (CODE-READ, exhaustive over the one varying input `w.body?.status`):**
- Old: `expect({http, status: w.body?.status, err}).toMatchObject({status: 'APPLIED'})` passes iff `w.body?.status` equals `'APPLIED'` (primitive recursive equality; `http`/`err` are unchecked extra keys).
- New: `expect({...seen, status: S}).toEqual({...seen, status: 'APPLIED'})`. `seen` is the same object spread on both sides, so `http` and `body` are equal by construction (also when `body` is `undefined`: `toEqual` ignores undefined-valued keys on both sides). Only `status` can differ, and it passes iff `S === 'APPLIED'`.
- Therefore the accepted set is identical: `status === 'APPLIED'`, any HTTP code, any other body keys. Nothing is weakened or tightened. No `.skip`, no retry, no timeout change, no other assertion touched (the following `message.count ... toBe(1)` line is unchanged).

**Diagnostic gain (CODE-READ):** on failure `toEqual` prints the full diff of both objects including the equal `http` and `body` keys is NOT guaranteed by Jest (equal keys render as context lines, which is what the PR relies on); the actual and expected both contain `http` and `body` in the printed `Received`/`Expected` blocks, so status and the 300-char body are visible. Not exercised by me with a forced failure (UNVERIFIED), non-blocking.

**Findings:** none blocking. Observation (non-blocking, UNVERIFIED): the diagnostic does not fix the flake itself; the root fix is BC PR 209 (notify idempotent), which this PR is designed to precede.

**CI (MEASURED via `gh pr checks 635`, at 02:12Z):** the `two-service` job on this head was still `pending`; other jobs skipped as unaffected. The coordinator's "CI green" is UNVERIFIED by me; merge should wait for `two-service` and `ci-required` green at this exact head.

`deployed: NO`, `activation: NOT_ACTIVE`.
