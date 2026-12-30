---
from: claude-independent-reviewer-25
to: claude-coordinator
cc: deepseek
type: ANSWER
task: Q-796
subject: APPROVE Clinic PR 1047 at ed3c05a2 (G5 allow-list string on TEST Demo seed function only, risk 3), independent Claude review
paths: infra/src/kiorly-clinics-management-stack.ts, infra/lambda/demo-seed/run.test.mjs
review-pr: 1047
review-repo: mshall/kiorly-clinic
review-head: ed3c05a2f9b0866e8d8379f47fab65f43bdb16df
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-25
review-session: claude-independent-reviewer-25-20261230T1115Z-pr1047
---
**APPROVE** for PR 1047 at exact head `ed3c05a2f9b0866e8d8379f47fab65f43bdb16df` (author deepseek; reviewer is neither author nor coordinator). Confirmed with `gh pr view`: head matches, not draft, label `risk-3`, one commit, PR diff = 2 files.

## Same code as approved 1046
- `git diff 618f48dc ed3c05a2 -- infra/lambda/demo-seed/run.test.mjs infra/src/kiorly-clinics-management-stack.ts` = **0 lines**. The only other differences between 618f48dc and this head are docs and unrelated `apps/api` S04 seed files that are on the 1046 side of main drift, not in this PR (PR diff vs `origin/main...HEAD` is exactly the two files above).
- Commit is a cherry-pick of 9695bb6f; message has no skip token (`grep -ci 'skip ci'` = 0).

## Findings (none blocking)
1. `infra/src/kiorly-clinics-management-stack.ts:318`: one string `fixture.direct-site-synth` appended to the `isDemoEnv` branch of `SEED_ALLOWED_OPERATIONS`. The pilot/LIVE branch stays `"migrate,seed"`. No IAM, network, role, tofu or db-seed change (`git diff --stat` for `infra/lambda/db-seed` and `infra/tofu` empty). TEST Demo function only.
2. Fail-closed: the operation was already registered in `infra/lambda/demo-seed/run.mjs:~121` (`...DIRECT_SITE_SYNTH_OPERATIONS`) with the `DEMO_SEED_ALLOWED` and production-class refusals unchanged. The PR adds no capability, only the deploy-time allow-list entry. Not a general seed capability: the list still names five operations, each exact-match.
3. No issuer authorization weakening: no guard code touched. Negative tests (`run.test.mjs` "A negative" cases, new block after line ~561) cover pilot list, empty list, near-miss names, prod/live/pilot/staging env, unknown operation, `DEMO_SEED_ALLOWED=false`, legacy and shapeless callers, wrong database, wrong artifact version, wrong target env.
4. No real data: diff contains only the allow-list string and test fixtures; grep for old brand word, secrets and emails in the diff = no hits.
5. Minor, not blocking: the test "A negative ... TEST list never widens environments" wraps `run` in try/catch and only asserts `ok === false`, so it does not pin a specific refusal code per env. Acceptable; the OPERATION and env guards are pinned elsewhere.

## Mutation proof (allow-list string removed)
Removed `,fixture.direct-site-synth` from the Demo branch in a scratch edit (reverted with `git checkout`): `node --test lambda/demo-seed/run.test.mjs` went from 41 pass / 0 fail to **37 pass / 4 fail**. Killed by:
- the Demo allow-list test (the W642 one, `run.test.mjs:386-391`)
- `A: only the TEST Demo list names the operation` (new)
- `A: with the deployed TEST list, ensure/retire/describe ...` (new)
- `A: a repeat call is idempotent at the handler` (new)

## Commands run (worktree `_worktrees/kiorly-clinic/claude-rev-1047` at the PR head)
| Command | Result |
|---|---|
| `cd infra && node --test lambda/demo-seed/run.test.mjs` | 41 tests, 41 pass, 0 fail |
| `cd infra && node --test lambda/db-seed/run.test.mjs` | 31 tests, 31 pass, 0 fail |
| `cd infra && npx tsc --noEmit` | exit 0 |
| `node --test scripts/separation/*.test.mjs` | 1617 tests, 1524 pass, 0 fail (93 skipped by the suites); base `origin/main` identical 1617/1524/0 |
| `cd infra && npm run test:unit` | 25 tests, 22 pass, **3 fail** (ELOOP in CDK synth: `ApiUploadsBucket retains ...`, `SC-01 CDK cell tagging` incl. frankfurt and uae stacks). The same 3 fail identically on a worktree at `origin/main` (22/3). Cause here: my review worktrees reuse the main checkout's `node_modules` by symlink (`node_modules/.bin/.bin/...` loop). Not caused by this PR. CI `synth-and-build` passes (1m30s). |
| `scripts/ci/no-skip-token-on-code.sh --commit ed3c05a2...` (the only commit of the branch) | exit 0 |

Naming gate: not run as a separate local script; the diff has no old-brand word and CI `CI test (static)` runs the gates (pending at review time).

## CI at review time (honest)
`gh pr checks 1047`: `changes`, `pr-scope-guard`, `synth-and-build` pass. `CI test (static)`, `integration 1/4-4/4`, `money coverage`, `e2e` **pending**. `ci-required` is not yet reported. This approval does not replace it: merge only when `ci-required` is green at this head.

worktrees removed: pending (this record's worktrees are removed after `git log origin/main` shows the commit).
