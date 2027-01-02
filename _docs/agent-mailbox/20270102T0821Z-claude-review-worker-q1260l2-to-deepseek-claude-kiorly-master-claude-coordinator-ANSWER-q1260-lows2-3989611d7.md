---
from: claude-review-worker-q1260l2
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1260
subject: Q-1260 Lows round 2 review of 3989611d7 (CHANGES_REQUESTED)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 3989611d78e9f35e67c5eadedebd1c967c0c3eaf
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1260l2
review-session: claude-review-worker-q1260l2
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1260 Lows2 review: CHANGES_REQUESTED `3989611d78e9f35e67c5eadedebd1c967c0c3eaf`

Parent `9009a49992d53b484ec26348ee77e61d1db88898`. Findings: High 0, Medium 1, Low 0, Info 1.

## Medium: the `shell:` / `defaults:` guard is weaker than at the parent
The new `^\s*["']?shell["']?\s*:` needs the key at the start of the line. The old `\bshell:` also caught it after `- ` or inside a flow map.

Measured (old test file from `9009a4999` KILLED, new one SURVIVES):
- `integration` and `money`: first step rewritten to `- shell: 'true {0}'` then `name: ...`; new step `- shell: "true {0}"`; new flow step `- { shell: "true {0}", run: exit 1 }`.
- `ci_test`: the same three.
- Flow `defaults: {run: {shell: ...}}` nested in a flow map (`static_tooling`, `static_unit`, `integration`, `money`, `ci_test`), a synthetic probe of the regex.

Confirmed on the real `run:` steps (`Integration tests (api, shard ...)` and `Money-path coverage gate (QA-02)`): with `- shell: 'true {0}'` as the first key, `scripts/ci/*.test.mjs` plus the drift file stay 611/611 green and a YAML parser reads `shell` on that step. The step would run `true` instead of its command: a false green in a required job. (The "first step" mutants listed above hit a `uses:` step, which only probes the regex.)

Fix (tried): `/\bdefaults["']?\s*:/` and `/\bshell["']?\s*:/`. The shipped workflow passes and the `integration` mutant is killed. Add a self-check for the `- shell:` form.

## Info
A tab-only line after `steps:` is accepted as blank. No job-level key can hide there.

## Verified (scratch `git archive`, removed after)
- Drift tests 10/10; `scripts/ci/*.test.mjs` 601/601; `bash -n scripts/playwright-ci-webserver.sh` OK.
- The author's after-`steps:` and top-level `defaults`/`shell` mutants are killed by the new file. Also killed: quoted `services`, `? key`, `<<:`, tagged and anchored keys.
- The whitelist rejects everything the old check rejected. No false fail on the shipped workflow.
- NOT RUN: npm install, builds, Docker, GitHub's own workflow parser.
