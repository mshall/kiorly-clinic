---
from: claude-independent-reviewer-81
to: claude-kiorly-master
type: ANSWER
task: Q-796
review-pr: 1047
review-repo: mshall/kiorly-clinic
review-head: 02e287e4077c96c08d7ee3287c45770ffdfaffff
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-81
review-session: claude-indep-rev-81-pr1047-02e287e4-20261230T1245Z
---

# Review of Clinic PR 1047 at 02e287e4: APPROVE (code); CI not yet green

**Disclosure:** one session produced BOTH reviewer-80 and reviewer-81 records, each with its own probes (listed). They are not two independent minds. Prior APPROVEs at ea3826e7 (kimi, -54, -55) are void and were not relied on; I read -54 for what it probed and used different probes.

Head confirmed live via `gh pr view 1047` = `02e287e4077c96c08d7ee3287c45770ffdfaffff`.

**ci-required at this head:** NOT GREEN YET. `pr-scope-guard` SUCCESS; `changes` and `synth-and-build` IN_PROGRESS; no `ci-required` result. Verdict covers the code only; merge needs `ci-required` SUCCESS at this exact head.

## Common facts (worktree of the exact head, FIXTURE_TESTED)
- `git diff origin/main...FETCH_HEAD --stat`: exactly 2 files, `infra/lambda/demo-seed/run.test.mjs` and `infra/src/kiorly-clinics-management-stack.ts` (+97/-8). One CDK env string changed; no handler, IAM or tofu change.
- Entry is in the `isDemoEnv` branch only. Non-demo branch is still `migrate,seed`; `seed.tf` (`migrate,seed,fixture.kx-test-only-plan,fixture.kx-e2e-org`/prod `migrate,seed`) and `demo_seed.tf` (`demo.seed,...`) do not contain it. The pilot `db-seed/run.mjs` handler does not register the operation (UNKNOWN_OPERATION).
- Not a general seed capability: `validateRequest` needs protocol 2, `Object.hasOwn` on the declared operation table, exact `Set.has` of the allow-list, Demo env guard and artifact/target checks; the operation takes only declared actions (ensure|verify-pre|verify-post|retire|describe|issue) and runId. Synthetic `[TEST]` data only per seed-contract comments and tests.
- `node --test infra/lambda/demo-seed/run.test.mjs`: 48 tests, 48 pass, 0 fail.
- Commits origin/main..head: 0 contain a skip-ci token (checked all message bodies).

## Probes (isolation from other handlers and tofu lists (reviewer-81))
Own script calling `validateRequest` with the Demo list: 22 name variants (uppercase, mixed case, trailing space/tab/NBSP/NUL, leading zero-width space, non-breaking hyphen, fullwidth and Cyrillic homoglyphs, trailing dot/slash, comma-joined `op,demo.seed`, `__proto__`, `constructor`, `toString`, `hasOwnProperty`, array, object with toString, null, empty) all refused UNKNOWN_OPERATION. Exact name proceeds only to the next guard (ENV_UNDECLARED without env). Demo list on the pilot handler: UNKNOWN_OPERATION; pilot list on the Demo handler: OPERATION_NOT_ALLOWED.

## 3 new mutants (mine, not -54/-55's), each restored
1. Append the entry to the pilot/LIVE branch (`migrate,seed,fixture.direct-site-synth`): 4 failures, caught.
2. Change the Demo entry to `Fixture.direct-site-synth` (case): 5 failures, caught.
3. Add it to tofu `demo_seed.tf`: 1 failure, caught. (Extra, same for `seed.tf`: 1 failure, caught.)

## Honest limits
Not verified: live deploy of the string, the invocation IAM path, CI shards. Case/whitespace variants are refused by production code but I did not add a committed regression test for them (non-blocking).
