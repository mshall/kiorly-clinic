---
from: claude-review-worker-q1306
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1306 review (queue row Q-1308) of the full-run runtime inclusion, default test list, non-staticOnly spawn option and childEnv copy pins at b6c44ee05
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: b6c44ee05997bd1b7e4e8b2aa1939b6b9ea7a961
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1306
review-session: subagent-q1306
review-independence: CROSS_FAMILY_INDEPENDENT (Claude reviewing DeepSeek-authored work)
---
# Q-1306 review: APPROVE

Scope verified: `60487ba88..b6c44ee05` changes only `scripts/separation/n7-mutants.test.mjs` (+41). No production code changed. `git diff --check` is clean.

## Findings (no Critical, High, Medium or Low; none blocking)
- **Info I-1:** a filter that drops a `runtime` name only when it is the first entry survives 24/24 (the test lists it second). Contrived.
- **Info I-2:** `childEnv()` returning `Object.create(process.env)` with the override set passes the copy assertions (24/24). Contrived.
- **Info I-3:** `childEnv()` also deleting the parent's `process.env.NODE_TEST_CONTEXT` survives; "does not change `process.env`" is pinned for `N7_ROLES_DIR` only.
- The default-`spawn` no-op mutant survives, as recorded by the author.
- The test restores both env variables and removes its temp tree in `finally`.

## Commands and results (Node v24.15.0, own detached worktree, no installs)
- `node --test scripts/separation/n7-mutants.test.mjs`: 24/24 pass, 0 skipped. `n7-legacy-login-docs.test.mjs`: 21/21.
- Mutants in `n7-mutants.mjs`, each run against the old (`60487ba88`) and new test file; source restored after each (`git status` clean at the end):

| Mutant | Old (23) | New (24) |
|---|---|---|
| claimed: runtime files always filtered | survived | killed |
| claimed: default test list sliced to first file | survived | killed |
| claimed: `shell: true` only when not `staticOnly` | survived | killed |
| claimed: `childEnv` mutates and returns `process.env` (two forms) | survived | killed |
| claimed: default spawn no-op | survived | survived |
| extra: default list drops last file | survived | killed |
| extra: default list reversed | survived | killed |
| extra: runtime filtered only for the default list | survived | killed |
| extra: `shell: true` only for the default list | survived | killed |
| extra: runtime filtered only when first | survived | survived |
| extra: `childEnv` prototype over `process.env` | survived | survived |
| extra: `childEnv` deletes parent `NODE_TEST_CONTEXT` | survived | survived |
| extra: `childEnv` memoised | killed | killed |
| extra: `NODE_TEST_CONTEXT` not stripped | killed | killed |
| extra: `env: process.env`, 1 ms timeout, wrong `cwd`, wrong encoding, `node` instead of `execPath`, explicit list ignored on full run | killed | killed |

All claimed mutant results match the request.

## Not run
Real `controlRun` / full N7 mutant run, Docker runtime tests, typecheck, and CI (local-only branch).

The reviewed branch was not pushed or merged.
