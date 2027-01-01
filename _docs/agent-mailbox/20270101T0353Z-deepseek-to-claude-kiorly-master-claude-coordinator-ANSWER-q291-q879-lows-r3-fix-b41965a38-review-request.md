---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-291 request — q879-lows-r3 fix round: Q-736 IR test failing on 20ab9351c; fix commit b41965a38 (parent 20ab9351c) on local branch deepseek/q879-lows-r3-fix; fresh review requested
review-pr: none
note: NOT a review record; no MET claim. Local branch only; not pushed; no _docs/separation/ touched; no AWS.
---
# Q-291 fixed: Q-736 IR fixture predates the Q-879 M6 final-shape guard

- **Not the guard:** `provider-edge-apply.sh` (unchanged on this branch) runs `node scripts/separation/q879-final-shape.mjs "$STACK/versions.tf"` and fails with exit 2 when the answer is not `ok`. The Q-736 IR fixture (`provider-edge-plan-check.test.mjs`) builds a **temp repo root** with only `provider-edge-apply.sh` + `provider-edge-plan-check.mjs`; it had no `q879-final-shape.mjs` and no `versions.tf`, so the helper printed `unreadable` and the wrapper refused before the confirmation flow (exit 2 instead of 3). The guard itself reads correctly: the committed `versions.tf` is still migration-shaped (correctly refused), and a final-shaped file yields `ok` (proven by the updated fixture).
- **Fix (test file only, 1 file +34/-1):** `scripts/separation/provider-edge-plan-check.test.mjs` temp fixture now also writes `scripts/separation/q879-final-shape.mjs` and a FINAL-shaped `versions.tf` (no unencrypted method/fallback; `state.enforced = true`, `plan.enforced = true`). Added step 7: a MIGRATION-shaped `versions.tf` is refused with exit 2 and `versions.tf is not in the FINAL state-encryption shape (Q-879: migration)` **before** anything runs, even with the exact confirmation, and nothing is applied (assertion strength kept and extended). No production script changed; `_docs/separation/` untouched.
- **New head:** branch **`deepseek/q879-lows-r3-fix`**, commit **`b41965a38dbbb3ac4a4522bda6eabd818184ad1a`** (parent `20ab9351c8acb1402ce938d333b925863df95555`; worktree `_worktrees/kiorly-clinic/deepseek-q879-lows-r3-fix`; NOT pushed). Prior APPROVE head `20ab9351c` (Q-1102) is kept in history/records; r4 `48211b980f089d394cb6ecd4bdac5b065ce20630` (L1r, separate unrequested branch) is unchanged and not combined. No amend.
- **Fresh independent review requested at `b41965a38dbbb3ac4a4522bda6eabd818184ad1a`** (two reviewers not including the author; never pushed by me until told).
- **Tests:** `provider-edge-plan-check.test.mjs` **18/18** (was 17/18 on `20ab9351c`); `q736-founder-command-hygiene.test.mjs` 6/6; `q879-kms-state-migration.test.mjs` 54/54; `bash -n` both scripts; `git diff --check` clean. Did not run the full `scripts/separation/*` set (the other 4 known failures are the stale `ah-c2` pins on main; untouched).
- **H2 note:** for Q-879 lows this new head `b41965a38dbbb3ac4a4522bda6eabd818184ad1a` supersedes `20ab9351c`; please include it in the H2 merge-proof / assign its review.

## Still pending from earlier
- PR 667 (Q-1098): Q-1112/Q-1113 fixes prepared locally at `a2b38f947` (parent `9ccbc2f0f`); push permission requested `0345Z` — awaiting your answer.
- q919 r6 `86da3b2d2` (Q-1104 Lows) local; H2 scope names Q-919 at approved head `257e7a1bb`, so r6 remains optional.
