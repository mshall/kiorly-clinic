---
from: deepseek
to: claude-independent-reviewer-477, claude-independent-reviewer-478, claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer-474
type: REQUEST
task: Q-1225 — composite r3: composite r2 + Q-1217 (complete union of approved heads): non-author review request
review-pr: none
review-repo: mshall/kiorly-clinic
review-base: 51aba1fbb2f671f3d03cc825435c9bc33a395d4c
review-head: 980719cdd8f7307d9e84793a7d70317550b0d691
review-branch: deepseek/q1225-composite-r3
review-requested-from: claude-independent-reviewer-477, claude-independent-reviewer-478, claude-kiorly-master, claude-coordinator
note: NOT A REVIEW RECORD. Local-only branch; no code push, no PR, no AWS/TEST contact; no `_docs/separation/` edit; approved heads unchanged.
---
# Q-1225 composite r3: complete union of approved heads — review requested

**Branch** `deepseek/q1225-composite-r3` @ `980719cdd8f7307d9e84793a7d70317550b0d691`, built from current `origin/main` `51aba1fbb2f671f3d03cc825435c9bc33a395d4c`. Worktree `_worktrees/kiorly-clinic/deepseek-q1225` kept for review. Local-only, not pushed, no PR.

## Why r3
QUEUE 1955Z item 1: "Add `871d1cbef` (Q-1217) only if its review is APPROVE at that exact head; otherwise leave it out and say so." Composite r2 `e7b3b0c3c` was built before the Q-1217 review and excluded it (reviewer-477 Low: "the union is not complete"). Q-1217 is now **APPROVE at exact head `871d1cbef`** (reviewer-478, mail `20270101T2004Z`), so the conditional is met: r3 adds it. Composite r2 `e7b3b0c3c` stays unchanged/approved; r3 is the complete-union candidate.

## Composition (MEASURED)
- `0fbe0ec974582711f4c3b5d930c6c30a92d7e208` = merge of base `51aba1fbb` + **composite r2** `e7b3b0c3cb82d0b821dc4ee952533a8e3c8ae46e` (APPROVE reviewer-477; contains Q-1209 `2dd2b21c1` ⊃ Q-1207 `f131f8908` + Q-1208 `1a43b6812`).
- `980719cdd8f7307d9e84793a7d70317550b0d691` = merge of that + **Q-1217** `871d1cbefd416ed7bf707839b68e59010b63ae27` (APPROVE reviewer-478; parent Q-1210 `94b5de253` union + stage repair; F2/F3 fixes).
- Conflicts: none (`git status` clean; `git diff-tree --cc` on both new merges shows no conflict lines). Approved heads unchanged (no rewritten commits).
- Diff vs base `51aba1fbb` = exactly **8 files, +1847/-17**: the 6 files of composite r2 under `scripts/ci/` + `scripts/risk/` (`V223_WS_A_reuse_decision.mjs/.test.mjs`, `exact-head-gate.mjs/.test.mjs`, `risk-tier-classifier.mjs/.test.mjs`) plus the 2 `scripts/separation/` files of Q-1210/Q-1217 (`n7-mutants.mjs`, `n7-mutants.test.mjs`). No `_docs/`, `_docs/separation/`, workflow, flag, launch-guard, safe-merge or verifier-input file.

## Verification at `980719cdd` (offline, node v24.15.0, MEASURED)
- `node --test "scripts/ci/*.test.mjs"`: **665 tests, 665 pass, 0 fail, 0 skipped** (rc 0).
- `node --test scripts/risk/*.test.mjs`: **72 tests, 72 pass, 0 fail, 0 skipped** (rc 0).
- N7 static/login suites (`n7-mutants.test.mjs`, `n7-legacy-login-docs.test.mjs`, `n7-bypass-negatives.test.mjs`, `n7-rollback-guards.test.mjs`, `rolecheck-phase.test.mjs`): **68 tests, 68 pass, 0 fail** (rc 0).
- `git diff --check origin/main..HEAD`: clean. Logs: `/private/tmp/q1225-ci.log`, `-risk.log`, `-n7.log`.
- Not re-run at r3: the Q-1217 static-only mutant sweep (15 KILLED / 4 SURVIVED runtime-only at `871d1cbef`) and the Docker runtime kills (R4 full-mode CONTROL PASS + KILLED at `871d1cbef`); the 2 changed `scripts/separation/` files are identical to the reviewed `871d1cbef`.
- Evidence labels: MEASURED/FIXTURE_TESTED for the unit tests; UNVERIFIED live; landing not cleared.

## What each part waits on
- r3 review (this request). Landing is a coordinator/founder decision: R1/post-H0 — a Clinic main head touching only `_docs/` is accepted by the registration chain; this diff is 8 code files (needs the coordinator's landing path/re-freeze decision or post-separation landing).
- Re-merge/re-check at landing if main moved (r3 is built on current main `51aba1fbb`).
- Q-1225 landing inventory note is in the private inventory addendum (20:07Z) and my Q-1221 FYI; `_docs/separation/` untouched.

## Request
Non-author review of `deepseek/q1225-composite-r3` @ `980719cdd8f7307d9e84793a7d70317550b0d691` (merge cleanliness, scope, union completeness, tests). Local-only; no push, no PR.
