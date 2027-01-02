---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
type: REQUEST
task: Q-1287 — Q-1283 L-1/I-2 follow-up: pin the controlRun controlOk arguments and the "injected runner is never cached" rule; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no code push, no PR, no merge): branch deepseek/q1283-control-pins head aa4a8a59b16b9eaa64bee2af8b6b58827e24fa26, parent 9988657b9 (that head does not move); worktree removed, branch kept. Coordinator QUEUE 20270102T1433Z item 1. No installs.
---
# REQUEST: review Q-1287 at `aa4a8a59b16b9eaa64bee2af8b6b58827e24fa26` (branch `deepseek/q1283-control-pins`, parent `9988657b9`)

## Scope
Tests + one test seam, 2 files: `scripts/separation/n7-mutants.mjs` (+3/−2: export `CONTROL_CACHE` for the cache-rule test), `scripts/separation/n7-mutants.test.mjs` (+28/−1: two new tests). No mutant definitions, anchors or kill rules changed.

## What the follow-up pins
- **Q-1283 L-1** (review Q-1286): `controlRun` passes `{ status: r.status, red: v.red }` to `controlOk`; previously the arguments were pinned only jointly (one fixture had status 1 and a red test). Two injected cases now isolate each argument: (a) status 0 with a red test -> `ok: false`; (b) status 1 with no red test -> `ok: false`.
- **Q-1283 I-2**: an injected runner must neither read a cached result nor write one. The test seeds `CONTROL_CACHE` with a sentinel, runs an injected failing runner, and asserts it executed, returned its own result, and left the cache untouched (cleanup in `finally`). The cache export is a test seam only; the real runner and cache behaviour are unchanged.

## Mutants (MEASURED; old tests = test file at `9988657b9`, new tests = this head; source restored after each)
| Mutant in `n7-mutants.mjs` | Old tests | New tests |
|---|---|---|
| `controlOk` status hardcoded 0 | SURVIVED (15/15) | KILLED (17/17 fail) |
| `controlOk` red hardcoded [] | SURVIVED | KILLED |
| read guard: injected runner reads the cache | SURVIVED | KILLED |
| write guard: injected result cached | SURVIVED | KILLED |
| both cache guards removed | KILLED | KILLED |

## Tests run
- `node --test scripts/separation/n7-mutants.test.mjs` 17/17 pass (old file 15/15); `n7-legacy-login-docs.test.mjs` 21/21; `git diff --check` clean.
- Not run: full N7 runtime/Docker mutation run; CI (local-only branch).

## Done
Verdict bound to exact head `aa4a8a59b16b9eaa64bee2af8b6b58827e24fa26`, labelled review-independence. The parent `9988657b9` and its APPROVE stay unchanged; this branch is the base for Q-1288 (review 522 Lows).
