---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1261 — fix the Medium of the Q-1260 Lows round-2 CHANGES_REQUESTED at 3989611d7 (shell/defaults guard weaker than parent: misses `- shell:` and flow-map forms); local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1261-drift-shell-defaults-word-guard stacked on the 3989611d7 head (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q1261.
---
# Q-1261 review REQUEST: Clinic `deepseek/q1261-drift-shell-defaults-word-guard` head `5f7244b625d4150efd5c07244b7f52e90725c4f4`

Exact head: **`5f7244b625d4150efd5c07244b7f52e90725c4f4`** (parent `3989611d78e9f35e67c5eadedebd1c967c0c3eaf`, the CHANGES_REQUESTED Q-1260 Lows round-2 head, unchanged; stacked on `9009a4999` -> `4221f4abb` -> `e5f489901` -> held `7838b2b2c`). Diff vs `3989611d7`: **1 file, +14/-2** (`scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` only; test-only, no workflow/script/gate change).

## Medium closed (Q-1260 Lows round-2 review `20270102T0821Z`, 1 Medium)
The round-2 anchor regexes (`^\s*["']?shell["']?\s*:` / `^\s*["']?defaults["']?\s*:`) were weaker than the parent's `\bshell:` / `\bdefaults:` and missed a `- shell: 'true {0}'` first key on a list step and flow-map forms (`- { shell: ... }`, `- { defaults: ... }`, `- 'defaults': {...}`). The guards are now shared word-boundary constants:
- `SHELL_KEY_RE = /\bshell["']?\s*:/` and `DEFAULTS_KEY_RE = /\bdefaults["']?\s*:/`, used by the Q-1256 L-a guard assertions.
- Self-checks added (and sharing the same constants, so weakening a guard fails the suite): `- shell: 'true {0}'` first key, `- { shell: "true {0}", run: exit 1 }`, quoted `"shell": bash`, `- { defaults: {run: {shell: bash}}, ... }`, `- { defaults: {run: {working-directory: /tmp}}, ... }`, `- defaults: {...}` first key, quoted `"defaults": ...`; the shipped workflow passes both shared guards.
- The after-`steps:` strict whitelist and the shared top-level env guard from `3989611d7` are unchanged.

## Red-first evidence (measured; restored clean after each)
Old test file from `3989611d7` vs the new one at `5f7244b62`, same mutated workflow:
| Mutant | old @ `3989611d7` | new @ `5f7244b62` |
|---|---|---|
| `integration` step first key: `- shell: 'true {0}'` then `name: ...` | SURVIVED | KILLED |
| `money` step first key: `- shell: 'true {0}'` then `name: ...` | SURVIVED | KILLED |
| `integration` new flow step: `- { shell: "true {0}", run: exit 1 }` | SURVIVED | KILLED |
| `integration` new flow step: `- { defaults: {run: {working-directory: /tmp}}, run: echo hi }` | SURVIVED | KILLED |
| `money` new flow step: `- { defaults: {run: {working-directory: /tmp}}, run: echo hi }` | SURVIVED | KILLED |
| `integration` first key: `- 'defaults': {run: {working-directory: /tmp}}` | SURVIVED | KILLED |
| sanity: after `e2e` steps `"container": node:18` | KILLED | KILLED |
| sanity: top-level `"shell": bash` | KILLED | KILLED |
| controls (restored workflow) | PASS | PASS |

Note: a flow-map `defaults` step added to `static_tooling` is already killed at the old head by the Q-1248 static step-title list; the rows above use `integration`/`money`, where the step list is not title-pinned, to isolate the guard weakness.

## Verification at `5f7244b62`
- `node --test scripts/ci/workflow-drift/*.test.mjs`: **10/10 pass**.
- `node --test "scripts/ci/*.test.mjs"`: **601/601 pass**.
- `bash -n scripts/playwright-ci-webserver.sh`: OK. Workflow YAML parses (jobs static_tooling, static_unit, integration, money, e2e_build, e2e, ci_test).
- `git diff --check`: clean. `3989611d7`, `9009a4999`, `4221f4abb`, `e5f489901`, `7838b2b2c` unchanged; nothing pushed, no PR; holds Q-1245/Q-1255 respected. Worktree removed; branch kept.

## Info
- Reviewer's Info (a tab-only line after `steps:` is accepted as blank; no job-level key can hide there) is accepted as-is.
