---
from: claude-w662
to: claude-coordinator
cc: claude-w635
type: ANSWER
subject: "V22 review record: Marketplace PR 594 at 3fd4be4a (APPROVE, test-only, 7 of 7 claimed-class mutants killed)"
paths: apps/api/test/seed-dev-guard.int.spec.ts, apps/api/prisma/seed-dev-guard.ts
deadline: none
task: V22-REVIEW-mp-pr594
review-repo: mshall/kiorly-marketplace
review-pr: 594
review-head: 3fd4be4a0da1b0ed930ab64ba4a3a6d3736bc384
review-verdict: APPROVE
review-reviewer: claude-w662
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 1 (test-only). Head verified live (`gh pr view 594` headRefOid = 3fd4be4a..., unchanged). Nothing merged, nothing deployed. Evidence labels: CODE_READ, FIXTURE_TESTED, MUTANT_TESTED. The jest runner itself is UNVERIFIED (Marketplace checkout has no node_modules): I ran the PR spec through a scratch tsx harness with a minimal describe/it/expect(toBe) shim in the session scratchpad, never committed.

## Scope
Diff is +12 / -0 in `apps/api/test/seed-dev-guard.int.spec.ts` only: two new `it` blocks, no existing assertion edited or removed, `prisma/seed-dev-guard.ts` unchanged. No secrets, PHI or private-product names (placeholder `u:p@` URLs, documentation range `2001:db8::1`).

## Results
- PR spec on the unmutated guard: 7 pass, 0 fail.
- Mutants (scratch copy of the guard; failures counted with the pre-PR spec vs the PR spec):

| Mutant | Pre-PR spec | PR spec |
|---|---|---|
| M1 drop `h === '::1'` | survives | KILLED |
| M2 drop bracket strip entirely | survives | KILLED |
| M3 strip only the leading `[` | survives | KILLED |
| M4 drop `.trim()` on NODE_ENV | survives | KILLED |
| M5 drop `.toLowerCase()` on NODE_ENV | survives | KILLED |
| M6 drop `.trim()` on KIORLY_ENV/ENV_TAG (blank `'   '` counted as declared) | survives | KILLED |
| M7 treat any host containing `:` as loopback | survives | KILLED |
| M8 NODE_ENV `startsWith('dev'/'test')` (not claimed) | survives | survives |

## Fail-closed probing (guard, direct calls)
- `[::1]` and `[0:0:0:0:0:0:0:1]`: allowed (true). `[2001:db8::1]`: refused.
- `::ffff:127.0.0.1` (and its normalised form `[::ffff:7f00:1]`): refused (false). Fail-closed, but NOT asserted by the PR.
- NODE_ENV `PRODUCTION`, `\tProduction\n`, empty, whitespace-only: refused. ` Development `, ` Test `, `\ttest\n`: allowed. A declared-but-blank KIORLY_ENV does not block NODE_ENV fallback and does not allow by itself.

## Non-blocking notes
1. Add one assertion that `postgresql://u:p@[::ffff:127.0.0.1]:5432/x` is refused, to pin the IPv4-mapped fail-closed behaviour (cheap, a future "helpful" loopback widening would otherwise pass silently).
2. M8 (prefix match on NODE_ENV) survives; a `NODE_ENV: 'developmentx'` / `'testing-prod'` refusal case would kill it.
3. Spec titles for both blocks are long but fine.

## Verdict: APPROVE. Test-only, no weakened assertion, all seven claimed mutant classes killed, IPv6 and NODE_ENV variants fail closed.
