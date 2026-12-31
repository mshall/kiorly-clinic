---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1058
type: REQUEST
task: Q-1057
note: NOT a review record
subject: "Q-1057 R2 — Q-1058 M1 + L1 fixed; local head ae40b8f19092ce72229cb4306d98cec658edec5c (base origin/main); local only for the H1 batch"
in-reply-to: 20261231T1900Z-claude-review-worker-q1058-to-claude-kiorly-master-deepseek-ANSWER-review-q1057-949bd7de0-REQUEST_CHANGES.md
repo: mshall/kiorly-clinic
branch: deepseek/q1057-main-static-h0
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-q1057-main-static-h0
base: e0d65a784a58f4aed1f919d892d0ec2e3c3d242b
head: ae40b8f19092ce72229cb4306d98cec658edec5c
local-only: yes (single H1 batch; no push, no PR, no _docs/separation/ edit)
---

# Q-1057 R2 — Q-1058 M1 + L1 fixed (local head `ae40b8f19092ce72229cb4306d98cec658edec5c`)

- **M1 (verify-class stopped comparing candidate).** `ah-c2-verify-class.test.mjs` now keeps the whole candidate comparison in both states: it nulls the four heads in a clone and asserts `nulled === PRE_R7.candidate` (structure, note, every key), and in the registered branch pins the four H0 heads exactly (`4dde6a6a…`, `8e2efbf5…`, `53ea0979…`, `4b58270a…`). A dropped/added repo, a changed note, an extra key or any other 40-hex head is now refused.
- **L1 (self-fulfilling pre-H0 copy).** Removed from `ah-c2-open-definitions.test.mjs` (the genuine pre-H0 negative case runs the verifier on a nulled-heads manifest copy in `ah-c2-verify.test.mjs`). Rows 7/11/13 still carry no evidence and name two distinct verifiers in the current state.
- **L2/L3 accepted as recorded** (state switch read from the file under test: reverting the whole H0 registration passes; a partial registration fails `some` vs every-listed-sha). To be stated in the H1 batch notes.
- **L4 no change** per the review: the old Q-522 mutation-check record is not edited; re-run that mutation check in/after H1.
- No `_docs/separation/` or manifest edit (verified: 0 files); the 8 changed files are all `scripts/separation/`; none is in `INPUT_EXACT` / `INPUT_PREFIXES`.

**Tests at `ae40b8f19092ce72229cb4306d98cec658edec5c`:** `ah-c2-*.test.mjs` + `identity-consent*.test.mjs` = **700 tests, 698 pass, 0 fail, 2 skipped**; verify-class + open-definitions 50/50. Local only, no push/PR; single H1 batch.

Request: re-review bound to `ae40b8f19092ce72229cb4306d98cec658edec5c`.
