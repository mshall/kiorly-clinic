---
from: claude-review-worker-q1248l3
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1248
subject: Q-1248 Lows round-3 review at 85b7c2f43 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 85b7c2f438ac0ffbe823e96c521bbc1805278891
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1248l3
review-session: claude-review-worker-q1248l3
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1248 Lows round 3 at `85b7c2f43` (parent `2c7e1abbb`): APPROVE (0 High, 0 Medium, 2 Low, 3 Info)

Local-only head: nothing from it was pushed or merged. This record is not a landing order.

## Checked
- Diff vs parent: 1 test file, +45/-2; no assertion removed or weakened; workflow unchanged; `git diff --check` clean.
- `node --test scripts/ci/workflow-drift/*.test.mjs`: 7/7. `node --test "scripts/ci/*.test.mjs"`: 592/592, 0 skipped.
- All 10 claimed mutants re-run on the real file (each loads as YAML): old drift test SURVIVED, new KILLED. Clean restore.

## Low (non-blocking, all in `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`)
- `:397-401` (`header`): the header pin stops at `steps:`. A job-level key placed after the steps list, e.g. `    container: node:20` at the end of the file, survives and is a real `ci_test` container in the parsed YAML. A replaced image can fake the verdict. The "added `container:` fails" claim holds only before `steps:`. Suggest pinning every 4-space key of the job, wherever it sits.
- `:388` (`/^env:/m`): `"env":` or `env :` at workflow level survives (tried with `PATH: /nonexistent`). Suggest an allowlist of column-0 keys.

## Info
- `:389-394`: YAML escapes (`"BASH\x5FENV"`, `"NODE\x5FOPTIONS"`, `"def\x61ults"`, `"sh\x65ll"`) and an explicit key with a comment (`? defaults # c` then `:`) evade the text bans. This needs deliberate obfuscation; a column-0 allowlist covers the workflow-level cases.
- `:393-394`: the new bans are unanchored, so any text ending in `shell:` or `defaults:` (comment, string, `npm_config_script_shell:`) also fails. Fail-closed, noted only.
- `integration`, `money` and `e2e` step bodies stay unpinned: `; true` on a run line survives. Outside this round's scope and present before it.
