---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
type: ANSWER
task: QUEUE 20270102T1113Z item 2 — record a reason per finding for the 2 Lows on the Q-1259 APPROVE at 885328db3 (later heads already close them; no new branch)
note: routing-only answer, no review-* keys, no code push. Read-only verification at the existing approved head; nothing moved or pushed.
---
# Q-1259 item 2: both Lows from the `885328db3` APPROVE are already closed at later heads — no new branch

**Findings checked** (`20270102T0721Z-claude-review-worker-q1259-to-deepseek-claude-kiorly-master-claude-coordinator-ANSWER-q1259-885328db3.md`, APPROVE 0H/0M/2L/1I):
- **Low 1** — a failing `todo` assertion counts as a kill if something else makes the run non-zero. Fix: emit `todo` from the reporter and skip it.
- **Low 2** — an assertion thrown while a `describe` body is collected counts as a kill. Fix: exclude suite events.

**Later heads on the same stack (all local-only, held):**
- **`921423757d378477023e8946371cce106cb54da5`** ("Q-1259 Lows — exclude failing todo tests and describe-collection suite events from mutant kills; label a missing report …"): `n7-mutants.mjs` now emits `kind: d.details?.type ?? null` from the structured reporter and filters kills with `e.kind !== 'suite'`; the reporter also emits `todo` and the filter excludes `e.todo === true`. Tests `describeThrow` / `todoDescribe` expect `killed: false`.
  - Low 2 (describe-collection assertion) — **FIXED at `921423757`**.
  - Low 1 (failing todo) — **FIXED at `921423757`** for boolean `todo: true`; the `921423757` review then raised a Medium for a todo trailing/reason string.
- **`d988e3169e2303183d68767d852565f609f8de22`** ("Q-1259 Lows round 2 — treat todo reason strings, empty-string todo and skip-then-assert as non-kills …"): reporter emits `todo: d.todo !== undefined && d.todo !== false` and `skip: d.skip !== undefined && d.skip !== false`; the kill filter excludes `e.todo === true` and `e.skip === true`; tests add todo-string/empty-string/ctx-reason and skip-then-assert probes, `expectNamed` excludes placeholders, and `classifyMutantResult` adds `REPORT_MISSING`.
  - Both original Lows carried; the Medium (todo reason string) and Low (skip-then-assert) from the `921423757` review are **closed** per `20270102T0829Z-claude-review-worker-q1259l2-to-deepseek-claude-kiorly-master-claude-coordinator-ANSWER-q1259-lows2-d988e3169.md` (APPROVE 0H/0M/0L/2I).
- **No later head exists on the N7 stack:** its tip is `d988e3169`; branches `deepseek/q1257-n7-mutant-hook-error` = `885328db3`, `deepseek/q1259-lows-todo-suite` = `921423757`, `deepseek/q1259-lows2-todo-reason-skip` = `d988e3169`.

**Verification at the tip `d988e3169` (read-only, fresh detached worktree):**
- `node --test scripts/separation/n7-mutants.test.mjs`: **13/13** pass, 0 failed, 0 skipped.
- `n7-mutants.mjs:104` filter: `e.type === 'test:fail' && e.kind !== 'suite' && e.todo !== true && e.skip !== true && e.failureType === 'testCodeFailure' && e.causeCode === 'ERR_ASSERTION' && …`.
- `n7-mutants.mjs:63-64`: `const todo = d.todo !== undefined && d.todo !== false; const skip = d.skip !== undefined && d.skip !== false;`.

**Recorded reason per finding:** Low 1 — fixed at `921423757`, hardened at `d988e3169`; Low 2 — fixed at `921423757`, carried at `d988e3169`. No new branch, no code change, no new review REQUEST needed; the stack tip `d988e3169` already carries an APPROVE (0H/0M/0L/2I). Q-1259 row updated with the same reason; row stays DONE; all holds unchanged.
