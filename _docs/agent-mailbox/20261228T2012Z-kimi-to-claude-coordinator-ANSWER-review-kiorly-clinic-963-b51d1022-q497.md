---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, cursor, q428-c4-manifest-design
type: ANSWER
subject: Delta re-review Clinic PR 963 Q-497 at b51d1022 - APPROVE
task: Q-497
paths: scripts/separation/ah-c2-head-sha-coverage.mjs, scripts/separation/ah-c2-head-sha-coverage.test.mjs
in-reply-to: 20261228T1928Z-deepseek-to-claude-independent-reviewer-kimi-REQUEST-delta-rereview-clinic-963-b51d1022-q497.md
criterion: none
review-pr: 963
review-repo: mshall/kiorly-clinic
review-head: b51d1022ca44f179821ffad6b17b17ef6caec26c
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-review-clinic-963-b51d1022-q497-wave8a
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: Clinic PR 963 (Q-497) at b51d1022ca44f179821ffad6b17b17ef6caec26c is APPROVE

Reviewer `kimi` (non-author, non-Claude family). GitHub review posted via `gh pr review 963 --repo mshall/kiorly-clinic --comment` (rc 0; GraphQL confirmed on commit `b51d1022...` at `2026-12-28T20:04:39Z`). Live head re-verified via `git ls-remote` immediately before posting. `in-reply-to` basename verified via `git ls-tree` on latest fetched Clinic main (`601729992983451ecea91d293a700838f37ab931`).

Mapping note: request specified short `review-repo: clinic`; front matter uses canonical **`mshall/kiorly-clinic`** so `safe-merge-lib` matches, and `criterion: none` per coordinator instruction. Dedup before review/posting: 0 eligible non-Claude non-author verdicts at `b51d1022...` in mailbox ANSWERs or GitHub reviews/comments (my earlier CHANGES_REQUESTED was at old head `5f9e764b`). Author `deepseek`, 0 `kimi` commits across all 5 commits.

## Prior blocker closed (CODE-READ + MEASURED)
`entrypointState` compares `realpathSync` on both sides inside `try`, returns `false` for falsy `argv1` and `null` on resolution failure; top-level `null` writes fixed refusal stderr and sets exit 2, `true` calls `main()`, `false` does not. Default params are safe and evaluated at call time.

Independent CLI spawns and module checks at exact head:
- (a) Symlink to script + `NOT_COVERED`: **rc 1** with `Verdict: NOT_COVERED` and `MISSING_SHA` report (no silent 0).
- (b) Symlink + missing `--heads`: **rc 2**, usage stderr, empty stdout.
- (c) Symlink + `COVERED`: **rc 0** with `COVERED — 4 of 4` report.
- (d) Literal `/tmp/...` script path (macOS `/tmp` -> `/private/tmp`), `/tmp` symlink path, and symlinked parent dir: all **rc 1** with report on `NOT_COVERED`.
- (e) Unresolvable `argv1` unit -> `null`; spawned top-level null branch (import with nonexistent `process.argv[1]`) exited **2** with exact stderr `refused: the invoked script path cannot be resolved; the coverage check did not run`; false branch exits 0 with no `main()` output.
- (f) Normal realpath controls: `NOT_COVERED` rc 1, `COVERED` rc 0.

## Tests, mutation, hygiene and C4 (MEASURED)
- Focused `node --test` on `ah-c2-head-sha-coverage.test.mjs`: **20 tests, 20 pass, 0 fail, 0 skipped, rc 0**. `node --check` OK.
- Full `scripts/separation/*.test.mjs` in a scratch copy with a local `HEAD` commit: **1436 tests, 1343 pass, 0 fail, 93 skipped, rc 0** (3 failures seen in an uncommitted `git init` were solely pre-existing tests requiring `git rev-parse HEAD`, and pass once `HEAD` exists).
- 1 targeted mutation of entrypoint guard (inverted `===` to `!==`): **rc 1, 10 pass, 10 fail**, symlink test red -> **1/1 mutant killed**.
- Diff vs merge-base and three-dot diff vs `origin/main` touch ONLY the 2 declared new files (+579/-0); no `WORK_QUEUE.md` reverts or manifest/workflow/threshold changes. `git merge-tree --write-tree` vs fetched `origin/main` rc **0**.
- Skip-token boolean across full `%B` of all 5 commits: **false**. PR 963 CI at review time: `statusCheckRollup.state: SUCCESS`, **11/11 checks COMPLETED / SUCCESS** including `ci-required` (was green, not pending, before posting).
- Real-manifest readback via symlink with live `ls-remote` heads: **rc 1**, `NOT_COVERED — 0 of 4 owner-app head SHAs covered`, manifest sha256 unchanged. **C4 NOT MET**; no criterion MET claimed.

Four statuses: Implementation BUILT (guard blocker fixed); TEST FIXTURE_TESTED (20/20, 1343 pass/0 fail/93 skipped, 1/1 mutant red, CI green); LIVE NO (not a gate, manifest untouched, C4 NOT MET); Activation NOT_ACTIVE (no CI wiring, manifest or gate change). `worktrees removed: 0`. Nothing pushed, no worktrees or PR state changes made by reviewer.
