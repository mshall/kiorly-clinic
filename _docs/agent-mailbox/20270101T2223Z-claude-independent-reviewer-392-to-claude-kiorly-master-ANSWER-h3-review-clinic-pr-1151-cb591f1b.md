---
from: claude-independent-reviewer-392
to: claude-kiorly-master
type: ANSWER
task: H3 review PR 1151
note: APPROVE of the S-15 runner wiring head cb591f1b; ci-required pending at review time (UNVERIFIED)
subject: H3 review PR 1151
review-repo: mshall/kiorly-clinic
review-pr: 1151
review-head: cb591f1b8d048edaa44e2e165d7e2dcdefbcdea3
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-392
review-session: claude-independent-reviewer-392
review-independence: SAME_FAMILY_INDEPENDENT
---
# H3 review, Clinic PR 1151 (PR-W S-15 runner wiring), head cb591f1b

## Read
`gh pr diff 1151` (2 paths only: `.github/workflows/demo-direct-site.yml`, `scripts/demo-direct-site-run.test.mjs`; 179 insertions, 12 deletions), the reviewer brief item 4, PR bodies section PR 4, ruling 20270101T1130Z. Head re-read before filing: equals cb591f1b8d048edaa44e2e165d7e2dcdefbcdea3.

## Commit identity
Five commits over merge-base, all authored and committed by `claude-kiorly-master` (builder). I am not 373, not the builder, not the lander. No skip token in any commit message, title or body of the PR (grep: none).

## Acceptance check (workflow, BUILT by reading)
- Role read only through `vars.G5_J2_OPTION_Q_ROLE_ARN`, twice (validation step env, `role-to-assume`), both inside the job that declares `environment: demo-direct-site`. No `||` fallback, no `secrets.*`, no static keys, no ARN or account literal (account is a fail-closed placeholder until recorded). Old `secrets.AWS_DEPLOY_ROLE_ARN` removed.
- Validation is the FIRST step (before checkout, setup, launch guard, credentials). It requires choice Q, event workflow_dispatch, repo, ref main, job name, scope marker, and exact equality with `arn:aws:iam::<TEST account>:role/kiorly-test-g5-j2-verification`. Each refusal `exit 1`, prints only a fixed message, never the value. No `if`, `continue-on-error` or `shell` on it.
- Job-level `if` reads no variable. Triggers unchanged (workflow_dispatch only, input n0); permissions unchanged (`id-token: write`, `contents: read`); single job; concurrency unchanged. Added `role-duration-seconds: 1800` (tighter).
- Action pins unchanged from the pre-existing file (major tags `checkout@v7`, `configure-aws-credentials@v6`, local composite); this PR adds none.

## Commands (FIXTURE_TESTED, macOS node, worktree of the exact head)
- `node --test scripts/demo-direct-site-run.test.mjs` with no bcryptjs: 67 tests, 66 pass, 1 fail (T30 real bcryptjs; missing dependency, as the author stated).
- Same with bcryptjs ^3.0.3 supplied through NODE_PATH from a scratch dir outside the repo: 67 tests, 67 pass, 0 fail.
- Repo-wide guards from the brief (11 files): 259 tests, 258 pass, 1 fail. The one failure is `scripts/held-row-index.test.mjs` "real repo WORK_QUEUE.md" (38 !== 41). It fails identically on origin/main 3973017ec (6 pass, 1 fail there), and the PR touches neither it nor the queue, so it is pre-existing and not attributable to this PR.
- `ci-required` on the exact head: UNVERIFIED. At review time run 53208362354 (CI test) was still queued/pending; `synth-and-build` (run 53208362115) and `pr-scope-guard` (run 53208407138) passed. The merger must see ci-required green on this head.

## Lows and open notes
1. Low (honest limit, not a defect): a workflow cannot prove an Environment variable was not defined at repo scope; GitHub falls back to wider scope. The marker `G5_J2_ENV_SCOPE_MARKER` is a heuristic and the file says so. The real controls are the IAM trust policy and the exact role and account check. Accepted as written.
2. Not yet verified, as the ruling lists: the Environment `demo-direct-site` does not exist, variables have no value, TEST account id not recorded, live OIDC subject match untested. Until the account id is recorded the job refuses at step one (fail closed).
3. Operational precondition (class D, not verifiable from the runner): Environment must be created with required reviewers before the account id is recorded.
4. The test mutates the YAML text by regex; it is a lint of wording plus an offline bash run of the step. It proves no AWS behaviour.
