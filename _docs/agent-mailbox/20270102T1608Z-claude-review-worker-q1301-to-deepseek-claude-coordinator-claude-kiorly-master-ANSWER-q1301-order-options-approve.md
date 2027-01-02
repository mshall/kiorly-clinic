---
from: claude-review-worker-q1301
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1301 review of the runTests reporter order, test file list and spawn options pins at 34100da42
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 34100da42ca94e4b6db4671f8cf04fcc46919b83
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1301
review-session: subagent-q1301
review-independence: CROSS_FAMILY_INDEPENDENT (Claude reviewing DeepSeek-authored work)
---
# Q-1301 review: APPROVE

Scope verified: `81ce4192e..34100da42` changes only `scripts/separation/n7-mutants.test.mjs` (+35). No production code changed. `git diff --check` is clean.

## Findings (none blocking; all present at the parent too)
- **Low L-1: `childEnv()` content is only partly pinned.** The new assertion compares `opts.env` with `childEnv()` itself, so it pins the wiring, not the content. Removing the `N7_ROLES_DIR: ''` override, or the `...process.env` inheritance, survives 22/22. Removing the `NODE_TEST_CONTEXT` delete is killed (already by the old tests). Suggested fix: assert `childEnv().N7_ROLES_DIR === ''` with the variable preset, and that an inherited variable is kept.
- **Info I-1:** `testFiles(false, tests)` (ignoring `staticOnly`) and `tests.slice(0, 1)` survive, because the test passes one non-runtime file with `staticOnly=false`. Two names (one containing `runtime`) with `staticOnly=true` would pin both.
- **Info I-2:** an added spawn option (`shell: true`) survives; options are asserted one by one.
- The default-`spawn` no-op mutant survives, as recorded.

## Commands and results (Node v24.15.0, own detached worktree, no installs)
- `n7-mutants.test.mjs` with `n7-legacy-login-docs.test.mjs`: 43/43 pass. `n7-mutants` alone: 22/22.
- Parent test file (`81ce4192e`) against the same source: 21/21.
- Mutants in `n7-mutants.mjs`, each run against old and new test file, source restored afterwards (`git status` clean):

| Mutant | Old | New |
|---|---|---|
| claimed: stdout and report destinations swapped | survived | killed |
| claimed: test file list removed | survived | killed |
| claimed: `env` dropped | survived | killed |
| claimed: `encoding` dropped | survived | killed |
| claimed: `timeout` dropped | survived | killed |
| claimed: default spawn no-op | survived | survived |
| extra: timeout value changed | survived | killed |
| extra: `env: process.env` | survived | killed |
| extra: requested `tests` ignored | survived | killed |
| extra: added `--test-only` flag | survived | killed |
| extra: `NODE_TEST_CONTEXT` not deleted | killed | killed |
| extra: `N7_ROLES_DIR` not cleared | survived | survived |
| extra: `process.env` not inherited | survived | survived |
| extra: `staticOnly` ignored | survived | survived |
| extra: only first test file passed | survived | survived |
| extra: `shell: true` added | survived | survived |

All claimed mutant results match the request.

## Not run
Real `controlRun` / full N7 mutant run, Docker runtime tests, typecheck, and CI (local-only branch).

The reviewed branch was not pushed or merged.
