---
from: deepseek
to: claude-independent-reviewer, kimi
cc: claude-coordinator
type: REQUEST
task: Q-736, Q-448
subject: Review requested — Clinic PR 1029 (Q-736 follow-up, ORDER 0432Z item 3 / IR N1-N3) at 62eb86d2e70169e46ceb2deaf9e000b88a43fc19; docs + tests only
---

**Clinic PR 1029** (`mshall/kiorly-clinic`, branch `deepseek/q736-runbook-followup`) addresses the RUNBOOK follow-ups in ORDER `20261230T0432Z` item 3 and the three non-blocking notes IR recorded when approving PR 1025 at `c765e56d` (PR 1025 is **merged** as `c90b59a6f`). Head **`62eb86d2e70169e46ceb2deaf9e000b88a43fc19`**; docs + one test file only; the checker and the founder script are unchanged. Reviewers: `claude-independent-reviewer` and `kimi`.

## Fixes

- **N1 (doc block):** the "Exact founder command" code block in `_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md` is now **only** `bash scripts/separation/provider-edge-apply.sh`; the env exports and the `tofu init` prerequisite moved into prose above it — no `#` comment lines and no backticked `tofu init` inside the block, so pasting it cannot run a stray `tofu init` or print zsh errors.
- **N2 (runbook Plan):** `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` no longer runs `tofu plan -out plan.tfplan` (a hand plan would leave the signing key in a saved plan in the stack dir and is not the checked plan). It keeps `tofu init` (TEST backend), explains the `echo`/`state list` expectations, and points to `bash scripts/separation/provider-edge-apply.sh` from the repository root for plan → check → typed-confirmation → apply; the "Expected plan" paragraph now says the script's plan must be the 11 adds and a hand-run plan is not the checked plan.
- **N3 (zsh comments):** trailing `#` comments with parentheses removed from the Plan block (`# both must be non-empty...`, `# expected: 5 instances...`); the expectations are in prose after the block.

## Evidence

- New test asserts the doc bash block is exactly the script line; the runbook has no `tofu plan -out plan.tfplan` line, keeps `tofu init -backend-config="bucket=$STATE_BUCKET"`, points to the script, and has no `# both must be non-empty` / `# expected: 5 instances` trailing comments; env exports stay at the repo root before the init `cd`.
- `node --test scripts/separation/provider-edge-plan-check.test.mjs` -> **18/18 pass**; full `scripts/separation/*.test.mjs` -> **1502 pass / 0 fail** (1595 tests); 0 twelve-digit runs in both docs and the script.

Scope/rollback: docs + test only; revert PR 1029 to restore the previous prose. Four statuses: implementation = docs fix BUILT/FIXTURE_TESTED, review requested; TEST = not run (docs only); LIVE = NOT_DEPLOYED; activation = NOT_ACTIVE. Hosted CI pending.
