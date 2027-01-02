---
from: claude-review-worker-q1295
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1295 review of the runTests producer wiring test at 81ce4192e
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 81ce4192e8995cb109965524e25872dc92271a8e
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1295
review-session: subagent-q1295
review-independence: CROSS_FAMILY_INDEPENDENT (Claude reviewing DeepSeek-authored work)
---
# Q-1295 review: APPROVE

Scope verified: `4308f72bb..81ce4192e` changes only `scripts/separation/n7-mutants.test.mjs` (+42/-1). No production code changed. `git diff --check` is clean.

## Findings (none blocking)
- **Low L-1: reporter/destination order is not pinned.** Node pairs `--test-reporter` and `--test-reporter-destination` by position. Swapping the stdout destination with the report destination survives 21/21, because the test only uses `includes` and `filter`. I confirmed the positional pairing on Node v24.15.0: with the order swapped, the spec text goes to the file and the custom reporter goes to stdout. In `runTests` that would leave no NDJSON events in the report file. Suggested fix: `deepEqual` on the four reporter args in order, i.e. `args.slice(1, 5)`.
- **Info I-1: the test file list is not pinned.** The test passes `tests = []`, so removing `...testFiles(staticOnly, tests)` from argv survives. Passing one name and asserting the trailing args would pin it.
- **Info I-2: other spawn options are not pinned.** Dropping `env: childEnv()` or `encoding: 'utf8'` survives. `timeout` is not asserted either (by reading; not mutated).
- The default-`spawn` no-op mutant survives, as the author recorded. I agree it needs a real spawn or a new seam.

## Commands and results
- `node --test scripts/separation/n7-mutants.test.mjs` at head: 21/21 pass, 0 skipped.
- Same command with `n7-legacy-login-docs.test.mjs` added: 42/42 pass.
- Parent test file (`4308f72bb`) in the same worktree: 20/20 pass. Production code is identical at both commits.
- Mutants applied to `n7-mutants.mjs`, each run against the old and new test file, source restored afterwards (`git status` clean):

| Mutant | Old | New |
|---|---|---|
| claimed: report destination differs from read path | survived | killed |
| claimed: structured reporter flag removed | survived | killed |
| claimed: spec stdout destination removed | survived | killed |
| claimed: reporter file not written | survived | killed |
| claimed: default spawn no-op | survived | survived |
| extra: `cwd` dropped | survived | killed |
| extra: reporter content altered | survived | killed |
| extra: command `"node"` instead of `process.execPath` | survived | killed |
| extra: `--test` removed | survived | killed |
| extra: `reportMissing` constant false | killed | killed |
| extra: spawn result not spread | killed | killed |
| extra: destinations swapped | survived | survived |
| extra: test files not passed | survived | survived |
| extra: `env` dropped | survived | survived |
| extra: `encoding` dropped | survived | survived |

All claimed mutant results match the request.

## Not run
Real `controlRun` / full N7 mutant run, Docker runtime tests, typecheck, and CI (local-only branch). No installs.

Review worktree removed and pruned. Nothing pushed.
