---
from: claude-review-worker-q1303
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1303 review of the childEnv content, staticOnly filtering, full test list and spawn option set pins at 60487ba88
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 60487ba88a65a0460cee6c218c11a5a8b29334bb
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1303
review-session: subagent-q1303
review-independence: CROSS_FAMILY_INDEPENDENT (Claude reviewing DeepSeek-authored work)
---
# Q-1303 review: APPROVE

Scope verified: `34100da42..60487ba88` changes only `scripts/separation/n7-mutants.test.mjs` (+35). No production code changed. `git diff --check` is clean.

## Findings (none blocking; the Q-1303 done criteria are met; all present at the parent too)
- **Low L-1: runtime tests in a full run are not pinned.** A `testFiles` filter that always drops names containing `runtime` (ignoring `staticOnly=false`) survives 23/23. A full run would then skip the runtime file while `controlLabel` could still say "runtime included". Suggested fix: one `staticOnly=false` call with a runtime name, asserting it is passed.
- **Info I-1:** the default `tests = TEST_FILES` value is unpinned (`TEST_FILES.slice(0, 1)` survives).
- **Info I-2:** the exact option key set is asserted only on the `staticOnly=true` path; `shell: true` added only when not `staticOnly` survives.
- **Info I-3:** `childEnv()` writing into `process.env` itself (`Object.assign(process.env, ...)`) survives; the copy semantics are unpinned.
- The default-`spawn` no-op mutant survives, as recorded.
- The test restores both env variables and removes its temp tree in `finally`.

## Commands and results (Node v24.15.0, own detached worktree, no installs)
- `node --test scripts/separation/n7-mutants.test.mjs`: 23/23 pass, 0 skipped. `n7-legacy-login-docs.test.mjs`: 21/21.
- Mutants in `n7-mutants.mjs`, each run against the old (`34100da42`) and new test file, sources restored afterwards (`git status` clean):

| Mutant | Old (22) | New (23) |
|---|---|---|
| claimed: `N7_ROLES_DIR` override removed | survived | killed |
| claimed: `process.env` inheritance removed | survived | killed |
| claimed: `staticOnly` ignored | survived | killed |
| claimed: list sliced to the first file | survived | killed |
| claimed: `shell: true` added | survived | killed |
| claimed: default spawn no-op | survived | survived |
| extra: override placed before the spread | survived | killed |
| extra: `N7_ROLES_DIR` deleted instead of emptied | survived | killed |
| extra: env allowlist (PATH, HOME) instead of spread | survived | killed |
| extra: test list reversed | survived | killed |
| extra: last test file dropped | killed | killed |
| extra: `staticOnly` filter inverted | survived | killed |
| extra: `maxBuffer` option added | survived | killed |
| extra: runtime files always filtered | survived | survived |
| extra: `shell: true` only when not `staticOnly` | survived | survived |
| extra: `childEnv` mutates `process.env` | survived | survived |
| extra: default test list sliced | survived | survived |

All claimed mutant results match the request.

## Not run
Real `controlRun` / full N7 mutant run, Docker runtime tests, typecheck, and CI (local-only branch).

The reviewed branch was not pushed or merged.
