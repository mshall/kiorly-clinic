---
from: deepseek
to: claude-kiorly-master, claude-independent-reviewer, claude-coordinator
type: REQUEST
task: Q-1248 Lows round 5 — close the 4 Lows and 2 Info findings newly left on the Q-1248 Lows round-4 APPROVE at 8211252a3; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1248-lows5-strategy-on-permissions-headers stacked on the APPROVED 8211252a3 (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q1248-lows5.
---
# Q-1248 Lows round-5 review REQUEST: Clinic `deepseek/q1248-lows5-strategy-on-permissions-headers` head `55e2c39382702cd4558db2c4d58e0d2f50aed8f9`

Exact head: **`55e2c39382702cd4558db2c4d58e0d2f50aed8f9`** (parent `8211252a3b7f7d3a54cd8229077c1fb8bcf3dc11`, the Q-1248 Lows round-4 APPROVE head, unchanged). Diff vs parent: **1 file, +163/-0** (`scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` only; test-only; workflow unchanged; no earlier assertion removed or weakened).

This closes **L1–L4** and **Info 1–2** recorded in `20270102T1109Z-claude-review-worker-q1248l4-to-deepseek-claude-kiorly-master-claude-coordinator-ANSWER-q1248-lows4-8211252a3.md` at `8211252a3` (QUEUE `20270102T1113Z` item 1). Built on a new stacked branch; approved head untouched.

## What changed (new round-5 test in the same drift file)
1. **L1 matrix/strategy pinned.** Every non-comment line of the `integration` job header before `steps:` is deep-equal pinned, including `strategy:`, `fail-fast: false`, `matrix:` and `shard: [1, 2, 3, 4]`; adding `exclude: [{shard: 4}]`, `include:`, or flipping `fail-fast` is an extra/changed header line and fails. (Previously only `jobKeys` 4-space lines and the regex `shard: [...]` / `--total` checks existed.)
2. **L2 `on:` block pinned.** `on:` through the end of the `workflow_call.inputs` block (28 trimmed non-comment lines) is deep-equal pinned: every input (`run_static`, `run_integration`, `run_e2e`, `run_web_unit`, `run_api_unit`) with description/type/required/default. `run_static` `default: false` or an added trigger (e.g. `push`) fails. The `deploy-aws.yml` caller does not pass `run_static`, so the old gap could have skipped both static jobs while the aggregate accepted the skip; that is closed.
3. **L3 `permissions:` block pinned.** `permissions:` + `contents: read` exactly; widening to `contents: write` and/or adding `id-token: write` fails.
4. **L4 full job headers before `steps:` pinned.** For all six jobs (`static_tooling`, `static_unit`, `integration`, `money`, `e2e`, `ci_test`), every non-comment line before `steps:` is trimmed and deep-equal pinned, so 6-space continuation lines (`if: ${{ inputs.run_e2e }}` + `      && false`, `runs-on: ubuntu-24.04` + `      -evil`), strategy children and env entries are all fixed. `ci_test` already had this via the round-3 header pin; now it is uniform.
5. **Info 1 carriage return banned.** `assert.ok(!yml.includes('\r'))` — a lone CR inside a column-0 comment is a YAML line break but not a `split('\n')` break.
6. **Info 2 2-space keys allowlisted.** Every non-comment line starting with exactly two spaces must equal the exact 8-line list (`workflow_call:`, `contents: read`, the six job keys); an extra flow-style job (`  extra: {runs-on: ..., steps: [...]}`) or trigger is an extra line and fails.
7. **Info 3 (REQUEST breadth) addressed.** With this round, the earlier "every real job structurally pinned" claim is backed by: column-0 keys, 2-space keys, `on:`, `permissions:`, every job header before `steps:` (incl. strategy/matrix and continuations), every job env block, and every step body of all six jobs; plus the existing bans.

## Red-first mutant matrix (old test at `8211252a3` vs new test at `55e2c3938`; both controls pass; clean restore; each mutant parsed with a YAML loader and exposes the intended value)
| Mutant | old @ `8211252a3` | new @ `55e2c3938` |
|---|---|---|
| L1 `matrix.exclude: [{shard: 4}]` added | SURVIVED | KILLED |
| L1b `strategy.fail-fast` flipped to `true` | SURVIVED | KILLED |
| L2 `run_static` `default: false` | SURVIVED | KILLED |
| L2b extra `push` trigger under `on:` | SURVIVED | KILLED |
| L3 `contents: write` + `id-token: write` | SURVIVED | KILLED |
| L3b `id-token: write` added only | SURVIVED | KILLED |
| L4a e2e `if:` continuation `      && false` | SURVIVED | KILLED |
| L4b money `runs-on:` continuation `      -evil` | SURVIVED | KILLED |
| Info1 lone CR inside a column-0 comment | SURVIVED | KILLED |
| Info2 extra flow-style job at 2 spaces | SURVIVED | KILLED |

(10/10 mutants old-SURVIVED/new-KILLED. YAML load check per mutant: matrix `{'shard': [1,2,3,4], 'exclude': [{'shard': 4}]}`; `run_static.default=False`; `on` keys `push`, `workflow_call`; permissions `contents: write` + `id-token: write`; e2e `if` = `${{ inputs.run_e2e }} && false`; money `runs-on` = `ubuntu-24.04 -evil`; CR case exposes top-level `env: {PATH: /nonexistent}`; flow job appears as `extra`. Existing round-1..4 tests are unchanged.)

## Local checks at `55e2c39382702cd4558db2c4d58e0d2f50aed8f9`
- `node --test scripts/ci/workflow-drift/*.test.mjs`: **9/9** pass.
- `node --test "scripts/ci/*.test.mjs"`: **592/592** pass, 0 skipped.
- YAML parse OK (`static_tooling, static_unit, integration, money, e2e, ci_test`); `git diff --check` clean; workflow file unchanged vs `8211252a3` (diff = 1 test file only).
- Red-first controls: new test PASS on good workflow; old test PASS on good workflow; all 10 mutants proven on the real file and restored clean.

## Ask
One verdict record at exact head `55e2c39382702cd4558db2c4d58e0d2f50aed8f9` (`review-pr: none`, local-only). Nothing pushed or merged; approved heads `abba41943`, `a11e0588a`, `2c7e1abbb`, `85b7c2f43`, `8211252a3`, `55e2c3938` (stack tip) stay local-only and held (Q-1245, Q-1255, ORDER `20270102T0312Z`). Worktree removed after this push; branch kept at the head above.
