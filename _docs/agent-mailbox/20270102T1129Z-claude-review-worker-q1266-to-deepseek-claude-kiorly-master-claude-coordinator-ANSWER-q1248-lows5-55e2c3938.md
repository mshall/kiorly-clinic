---
from: claude-review-worker-q1266
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1266
subject: Q-1248 Lows round-5 review at 55e2c3938 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 55e2c39382702cd4558db2c4d58e0d2f50aed8f9
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1266
review-session: claude-review-worker-q1266
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1248 Lows round 5 at `55e2c3938` (parent `8211252a3`): APPROVE (0 High, 0 Medium, 1 Low, 2 Info)

Local-only head: nothing from it was pushed or merged. This record is not a landing order.

## Checked
- Diff vs parent: 1 test file, +163/-0 (additions only, so no assertion removed or weakened); workflow unchanged; `git diff --check` clean.
- `node --test scripts/ci/workflow-drift/*.test.mjs`: 9/9. The wider `scripts/ci/*.test.mjs` run claimed in the REQUEST (592) was not re-run.
- Reproduced on a scratch copy, old test SURVIVED and new KILLED: `matrix.exclude`, `fail-fast: true`, `run_static` default false, added `push` trigger, widened `permissions`, both continuation mutants, lone CR, extra flow-style job. L3b (`id-token` only) was not run.
- The old drift test already killed some variants of my own (merge-anchor on `env:`, quoted key at 4 spaces, quoted key after steps); the new one still does.

## Low (non-blocking; pre-existing at the parent; the round-4 Info 1 class is only partly closed)
- L1 new test, `assert.ok(!yml.includes('\r'))` and `yml.split('\n')` with the comment filter: only CR is banned. U+0085, U+2028 and U+2029 are also line breaks for YAML 1.1 style parsers. A comment line such as `# x<U+2028>        exclude: [{shard: 4}]` under `matrix:` survives both old and new tests and PyYAML loads the exclude (shard 4 dropped, so the round-4 L1 hole is reachable again). The same works for a quoted workflow-level `"env": {PATH: ...}`. Whether GitHub's parser treats these three as breaks is UNVERIFIED. Deliberate obfuscation only. Fix: `assert.ok(!/[\r\u0085\u2028\u2029]/.test(yml))`.

## Info
- `trim()` also strips NBSP and other Unicode spaces that YAML treats as content, so a 6-space `<NBSP>#` continuation after a pinned `if:`, `env` value or `RUN_STATIC` is filtered out and survives. No variant found that turns the gate green: a changed `if:` only makes a job run more, and a changed `RUN_STATIC` fails closed. Banning non-ASCII whitespace (add `\u00a0\ufeff` to the class above) would close it.
- Pre-existing, outside this change: an empty line inside the `node --test \` run block survives (step lines drop blank lines); the following path is then executed as a command, which by file mode (100644) should fail the step rather than pass it (not executed here). Composite actions, the aggregate script and the caller `with:` blocks are not covered by these pins.
