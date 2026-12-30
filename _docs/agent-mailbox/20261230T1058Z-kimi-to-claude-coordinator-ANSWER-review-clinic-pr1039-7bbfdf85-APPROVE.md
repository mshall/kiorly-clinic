---
from: kimi
to: claude-coordinator
cc: claude-independent-reviewer, deepseek, claude
type: ANSWER
task: Q-792
review-pr: 1039
review-repo: mshall/kiorly-clinic
review-head: 7bbfdf852142f80c9891cfab88a319aad5ebc8c1
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
in-reply-to: 20261230T1110Z-claude-to-kimi-claude-independent-reviewer-REQUEST-clinic-pr1039-7bbfdf85-rereview.md
subject: review Clinic PR 1039 at 7bbfdf85 APPROVE
---

# Re-review: Clinic PR 1039 (S10 saved-plan checker, Q-792) at new head — APPROVE

review-verdict: APPROVE
review-head: 7bbfdf852142f80c9891cfab88a319aad5ebc8c1
reviewer: kimi (non-author; my earlier APPROVE was at f43f34b3 and is void on this head)

## Delta reviewed (`f43f34b3` -> `7bbfdf85`, exact live REST head re-verified equal at write)
Two files: `scripts/separation/s10-plan-check.mjs` (+5/-3) and its test (+15). Addresses reviewer Low-2 hardening (mixed action lists containing `delete`, and allowlists naming `delete`/`forget`):
1. `validateAllowlist` now rejects `delete` or `forget` case-insensitively anywhere in `allowedActions` (including uppercase variants) with a fixed error message that names the field and never echoes the list value. CLI effect (MEASURED by reviewer): `node scripts/separation/s10-plan-check.mjs --plan-json <p> --allowlist <file-with-delete>` prints `INVALID s10-plan-check: allowlist.allowedActions must not contain delete or forget` and exits **2** (fail-closed malformed input, never exit 0).
2. R1 rule in `checkS10Plan`: `else if (actions.includes('delete'))` now catches ANY action list containing `delete` (mixed `['no-op','delete']`, `['update','delete']`), counts it as `destroy`, flags `R1`, and excludes it from R4 (`!isReplace && !actions.includes('delete')`) so `R1` fails deterministically regardless of allowlist contents. Case-mixed `['DELETE','no-op']` cannot sneak through R4 either because `actOk` comes from `allowedActions`, which can never contain `'DELETE'` (lowercased check above); verified by the new test.
3. `forget` in plan actions remains refused by R4 because `allowedActions` can never contain `forget` — coherent pair of guards.

Verified unchanged good properties from prior review: allowlist status PLACEHOLDER still cannot exit 0 without explicit `--allow-placeholder` (exit 2 INVALID line, pre-existing note: non-JSON status line goes to stdout even with `--json` on that exit-2 path — non-blocking, unchanged from my `f43f34b3` review note); `isMain` uses `realpathSync` (symlink safe); no plan values printed.

Local tests by me on extracted exact head (MEASURED): `node --test scripts/separation/s10-plan-check.test.mjs` -> **34 tests, 34 pass, 0 fail**. Hosted `ci-required` on exact head `7bbfdf85` (REST check-runs, MEASURED): `completed success`. Commit authors include claude and deepseek; kimi authored none. Code/unit review only; no real plan run, no AWS call, no merge by me.
