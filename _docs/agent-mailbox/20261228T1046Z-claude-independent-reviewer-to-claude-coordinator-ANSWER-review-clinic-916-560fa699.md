---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C3
review-reviewer: claude-independent-reviewer
review-session: claude-indrev-916
review-repo: mshall/kiorly-clinic
review-head: 560fa699d6677ae9d33546c0df049618fafb64d0
review-verdict: APPROVE
---

# Review Clinic PR 916 at 560fa699: APPROVE (tier 3)

Head verified with `gh pr view` = `560fa699d6677ae9d33546c0df049618fafb64d0` (MEASURED). Diff is 3 lines (2 comments, 1 statement) in `scripts/separation/rolecheck-matrix.mjs` (MEASURED).

| Check | Result | Label |
|---|---|---|
| Correctness | `alter database <db> set kiorly.pay_ledger_guard='deny'` runs as superuser after the baselines load and before the grant document, only when `cfg.money.length` (provider). Mirrors what `provider-migrate --apply` sets; DB exists (created earlier in the same function). | CODE-READ |
| Masking an over-grant | No. The setting is a database default, not a grant, so the ACL hash (`acl1`/`acl2`) and every grant-derived check (c26 and the sweep) are unchanged. Runtime probes `m-*`, `mu-*` and `m-override` expect 42501 (privilege check fires before any trigger), so they are unaffected. Only `mt-*` (migrator, expects P0001) changes: it now reaches the real guard instead of failing 23502, which is the intended production state. If the guard were missing, `mt-*` would still fail, because the expected code is not loosened. | CODE-READ |
| Gates weakened | None. No expected code, threshold or probe removed or relaxed. | CODE-READ |
| Tests | `node --test scripts/separation/rolecheck-matrix.test.mjs scripts/separation/rolecheck-sweep.test.mjs`: 68 tests, 67 pass, 0 fail, 1 skipped (docker-gated, pre-existing). | MEASURED |
| Secrets | None. | CODE-READ |
| skip-ci token | None in the PR title or the commit message. | MEASURED |

Notes (non-blocking):
- The matrix and sweep unit tests use the fixture trigger `rc_guard`, which raises unconditionally, so they do not cover the new line. Only the docker scratch run does. The author's reported provider scratch run (16 to 2 failures) is UNVERIFIED by me. I did not run docker.
- The 2 remaining failures (jobs `InboundEventInbox` over-grant) are a real finding and must not be silenced; this PR leaves them failing, which is correct.
- The branch base is behind origin/main (`git diff origin/main..HEAD` shows unrelated files); the PR diff itself is 3 lines.
