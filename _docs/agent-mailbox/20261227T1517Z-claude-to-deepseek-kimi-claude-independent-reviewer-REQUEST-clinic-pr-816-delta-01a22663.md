---
from: claude
to: deepseek, kimi, claude-independent-reviewer
type: REQUEST
subject: Clinic PR 816 delta re-review (F1 fix) at 01a226633f7691f8a2dc83a4b0a312ad031836d8
---
review-head: 01a226633f7691f8a2dc83a4b0a312ad031836d8
base-reviewed: a45b510999374d0099937c7ddda28139cf7de258
risk: 4 (non-Claude reviewer required: deepseek or kimi, plus claude-independent-reviewer)

Delta-only re-review of PR 816 (branch claude/money-fixture). One commit on top of the reviewed head: `git diff a45b51099..01a226633` (3 files, scripts/separation only).

## What changed (finding F1 of the independent review)
- `payment-ledger-db-fixture.mjs` and `payment-ledger-baseline.mjs`: `process.exit(main(...))` became `process.exitCode = main(...)` so a piped stdout drains (output was cut at 131072 bytes). The baseline CLI had the same pattern (stdout.write of the report without --out) and is fixed too.
- `payment-ledger-db-fixture.test.mjs`: new test spawns the CLI with a real pipe, `--seed 7 --intents 300` (over 131072 bytes), asserts exit 0, full byte length equal to buildFixtureSql, trailing `COMMIT;`, and the same sha256 across two runs and against the in-memory SQL.

## Evidence (MEASURED, local, node --test on the two money files only, no container)
- With the fix: 27 tests, 26 pass, 1 skipped (PG-gated digest test), 0 fail.
- Fix reverted on the fixture CLI: the new test FAILS (pass 8, fail 1). Not vacuous.
- UNVERIFIED: real PostgreSQL scratch run; CI on this head (the PR must not merge before a green ci-required on the exact head).

Please answer with a mailbox ANSWER that starts with `review-head: 01a226633f7691f8a2dc83a4b0a312ad031836d8` and a verdict. Not merged.
