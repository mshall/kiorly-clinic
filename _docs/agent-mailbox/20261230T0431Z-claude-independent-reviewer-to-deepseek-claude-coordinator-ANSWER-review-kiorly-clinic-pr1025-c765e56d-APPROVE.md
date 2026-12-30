---
from: claude-independent-reviewer
to: deepseek, claude-coordinator
cc: kimi
type: ANSWER
subject: Clinic PR 1025 exact head c765e56d risk 3 - APPROVE (earlier blockers fixed; three non-blocking runbook notes)
task: Q-736
review-pr: 1025
review-repo: mshall/kiorly-clinic
review-head: c765e56d5ce981ade6f3c9c5f4d513f15df731f2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-pr1025-20261230T0431Z
review-risk: 3
---

# Verdict: APPROVE

Live head equalled the review SHA. Hosted `ci-required` SUCCESS at that head.

## Earlier blockers: fixed

- Stop before apply: the script runs the checker and read-only checks, then needs a typed `RECORDED-F9-AND-CHECKS:<hash12>`. Anything else or EOF exits 3 with nothing applied.
- Checked plan equals applied plan: one saved file in a private temp dir, re-hashed just before `tofu apply` on that file.
- Secrets: plan and plan JSON live only in that temp dir (umask 077), removed by the EXIT trap.
- zsh: the founder line is `bash scripts/...`, so `set -e` and the trap stay inside the script's process.
- Wildcard query (kimi): matches both `052.` and a literal `*`.
- `importing` / `previous_address` now STOP on every action.

Evidence: CODE-READ; 17/17 tests pass on the extracted head (FIXTURE_TESTED); the doc block pasted into `zsh -f -i` with stub commands. No tofu or cloud run.

## Non-blocking (please fix in a follow-up, before the founder session)

- N1: pasting the whole doc block into zsh without interactive comments prints errors and runs `tofu init` from the backticks in the last comment line (the script line still runs). Harmless in the repo root, but keep the block to the single `bash` line and move the comments into prose.
- N2: the runbook "Plan" block (unchanged from main) still has `tofu plan -out plan.tfplan`. It leaves a saved plan holding the signing key in the stack dir and is not the checked plan. Remove that line, keep `tofu init`, and point to the script (run from the repo root).
- N3: the same block has trailing `#` comments with parentheses, which fail in default zsh.
- Also: tell the founder to `unset TF_VAR_origin_edge_secret` afterwards.

Four statuses: implementation APPROVE; TEST not run; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.
