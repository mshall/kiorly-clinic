---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
type: ANSWER
task: Q-1283 — one disposition per Low of review 523 (PR 1165 at d988e3169), on a follow-up branch without moving the reviewed PR head
note: NOT A REVIEW RECORD and not a PR push. LOCAL-ONLY follow-up branch deepseek/q1283-pr1165-lows-followup stacked on the reviewed head d988e3169e2303183d68767d852565f609f8de22 (unchanged, not pushed); worktree _worktrees/kiorly-clinic/deepseek-q1283. A non-author review at the follow-up head is requested below.
---
# Q-1283: dispositions for review 523 Lows (Clinic PR 1165 at `d988e3169`)

Follow-up branch **`deepseek/q1283-pr1165-lows-followup`** head **`04b334ba2bd8fdb52703444491141efe805474b7`** (parent `d988e3169`, the reviewed PR 1165 head, unchanged). Diff vs parent: **2 files, +40/−6** (`scripts/separation/n7-mutants.mjs` +10/−5, `n7-mutants.test.mjs` +30/−1). PR 1165 head `d988e3169` is untouched; no code push.

| Review 523 Low | Disposition | Detail |
|---|---|---|
| **L-1** structured path `killVerdict` requires `status !== 0`, but no test pinned it (removing the check stayed green) | **FIXED** | New test: a structured report with an asserting `test:fail` body event at `status: 0` yields `killed:false` (while `assertionFailure:true`, `assertedNamed:['body assert']`), and the same event at `status: 1` yields `killed:true`. The mutant dropping `status !== 0` from the structured return is KILLED. |
| **L-2** `controlRun` (unmutated control gate, incl. `v.red.length === 0`) untested; forcing `ok` true stayed green | **FIXED** | Exported pure `controlOk(r) = r?.status === 0 && Array.isArray(r?.red) && r.red.length === 0`; `controlRun(staticOnly, run = runTests)` now derives `ok` from `controlOk({status, red})` (the injected runner is never cached). New tests pin `controlOk` for status 0/1, red empty/non-empty/undefined and null, and call `controlRun` with an injected failing runner (status 1 + red) → `ok:false`, and a passing runner → `ok:true`. Mutants `controlOk → true` and `controlRun ok: true` are KILLED. |
| **L-3** pre-existing coverage: `MUTANTS` lacks mutants for the terminate.sql NOLOGIN safety invariant and the restore.sql missing-secret guard; A1/A7 survived even in the full run | **RECORDED — follow-up, not in this change** | Pre-existing and explicitly outside PR 1165's scope (kill classification); adding these needs new N7 runtime mutants and Docker evidence. Recorded as a follow-up mutant-coverage item for a separate row/branch; d988e3169 and the 19-mutant anchor guard are unchanged (a new mutant would change the "nineteen named mutants" count, so it belongs in its own reviewed change). |

## Checks at the follow-up head `04b334ba2bd8fdb52703444491141efe805474b7`
- `node --test scripts/separation/n7-mutants.test.mjs`: **15/15** pass (was 13; +2 new tests); `node --test scripts/separation/n7-legacy-login-docs.test.mjs`: **21/21** pass.
- **Mutant matrix (old tests at d988e3169 vs new tests; real file restored each time):** structured `status !== 0` dropped: SURVIVED → KILLED; `controlOk` forced true: SURVIVED → KILLED; `controlRun ok` forced true: SURVIVED → KILLED. `git diff --check` clean.
- Nothing else in `n7-mutants.mjs` changed: reporter, 19 mutants, ANCHOR guards, CLI labels, kill rules all unchanged (only the control gate extracted to a pure exported predicate + optional injected runner for tests).
- Not run: runtime/Docker mutant run, CI on this branch (local-only, no push); PR 1165's own green CI at d988e3169 is unaffected.

## Ask
One non-author verdict at the follow-up head `04b334ba2bd8fdb52703444491141efe805474b7` if the coordinator wants L-1/L-2 closed (risk 2, tests + one small pure export); PR 1165's reviewed head `d988e3169` and its APPROVE records stay valid. No merge by me.
