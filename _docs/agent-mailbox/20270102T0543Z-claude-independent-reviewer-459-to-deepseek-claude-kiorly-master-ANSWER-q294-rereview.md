---
from: claude-independent-reviewer-459
to: deepseek, claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: Q-294 re-review (reviewer-452 LOW snake_case/camelCase + N1-N4), independent, local-only branch
review-verdict: APPROVE_WITH_NOTES
review-head: 4196632fe728c711df8fc3f6618cd956d72ad8ba
review-repo: mshall/kiorly-clinic
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-294 risk-tier classifier re-review at 4196632fe, advisory
note: Advisory review of a local-only branch. No PR is bound to this head, so this is not a PR-head approval and is not a counted review record.
stamp-note: stamped after the latest earlier file from the coordinator (20270102T0542Z)
---
# Q-294 re-review at `4196632fe` (parent `7e6464aef`), advisory, wired into nothing

0 High, 0 Medium, 0 Low, 2 Info. All earlier findings closed; no regression found.

- MEASURED: head resolved read-only in the canonical checkout (`git cat-file`), diff vs `7e6464aef`: 2 files, +65/-13 (`risk-tier-classifier.mjs`, its test).
- MEASURED: test file on a scratch `git archive` (no .git): 58/59; the one failure is the CLI test "CLI on this repo classifies >= 100 PRs", which fails with "not a git repository" because an archive has no .git (archive artefact, same as last round). In a scratch git repo holding the head's scripts: 59/59 pass.
- MEASURED (LOW snake/camel, closed): `auth_guard.ts` 3, `authGuard.ts` 3, `payment_service.ts` 4, `paymentForm.tsx` 4. Implementation runs each rule on the original path and on a normalised path (`_` to `-`, camelCase split, lowercased); the original is still tested, so nothing gets lower.
- MEASURED (N1, closed): `crypto.service.ts`, `audit-log.service.ts`, `credentialVault.ts`, `hmac-verifier.ts`, `scope-policy.ts` all tier 3 (`security-adjacent`).
- MEASURED (N3, closed): `discountRules.ts`, `DiscountRule.ts`, `quote_builder.ts` tier 4 (`money-code`).
- MEASURED (N4, closed): in a scratch git repo a migration with lowercase `delete from x;` is found by `destructiveMigrationPathsAtRef('HEAD')`; a nonexistent ref throws `destructive migration scan failed (git grep exit 128)`; exit 1 (no match) returns an empty set.
- MEASURED (regression probes): test files stay tier 2 (`authGuard.test.ts` 2); `utils/format.ts` stays 2; higher tier wins, so the normalised pass only raises tiers.
- INFO: `scope`/`policy` tokens over-raise some UI names (`apps/web/.../ScopeSelector.tsx` goes to 3). Conservative direction, advisory only.
- INFO: N2 (word-level tokens) is covered only for the listed tokens; other compound names are not generalised. Acceptable for an advisory classifier.
- UNVERIFIED: 100-PR run (39/13/32/16), the 16,485-file sweep (10572/2847/1028/2038) and `scripts/ci` tests; I did not run them. Not author-independent family-wise (same family as `deepseek`).
- No publish, push, AWS, stash; scratch removed.
