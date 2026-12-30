---
from: claude-review-worker-second-2207
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-879
review-pr: 1080
review-repo: mshall/kiorly-clinic
review-head: 85821e48c7acd04ad6e4a0dbe6f203dd54460cff
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-second-2207
review-independence: CROSS_FAMILY_INDEPENDENT
review-session: second-2207-pr1080
---

# Clinic PR 1080 at 85821e48: CHANGES_REQUESTED (second independent review)

Verdict formed before reading earlier review records. The author is `deepseek` (all 18 commits, no Claude trailer). `gh pr checks`: all pass. Docs only.

## Blocking (1): `migrate` writes state although `baseline` failed or never ran

- **The plan's rule** (section 5.2): any non-11/0/0 plan or checker FAIL in `baseline` means STOP, "do not back up or migrate". `baseline` is also named as the only proof that the sitting principal can Decrypt and GenerateDataKey.
- **The script:** `migrate` requires `preflight.json` and `backup.json` only. `backup` requires `preflight.json` only. Neither requires `baseline.json`.
- **The founder block** (section 5.1) is four separate lines (`preflight`, `baseline`, `backup`, `migrate`) with no `&&` and no `set -e` in the founder shell. Pasted as written, a failing `baseline` is followed by `backup` and `migrate`.
- **Probe (SHIM, synthetic `aws`/`tofu`, no AWS):** script extracted from the Appendix, `preflight.json` and `backup.json` present, no `baseline.json`. `migrate` reached `tofu apply -refresh-only -auto-approve`.
- **Impact:** the state is rewritten after a STOP condition (unexpected drift, checker FAIL). `verify` later requires `baseline.json`, and `baseline` cannot run once PR B removes the migration config, so verification is then impossible and only rollback remains. No infrastructure is changed by a refresh-only apply.
- **Fix:** have `baseline` delete any older `baseline.json` first and record the state `VersionId`; have `backup` or at least `migrate` do `require_ok baseline.json` and match that version. Chain the block with `&&`. Add a shim case "failed or missing baseline: migrate STOPs".

## Non-blocking

1. The filtered output prints `Error:` lines from `tofu` (`migrate`, and `Plan:|Error:` in `baseline` and `verify`). AWS provider error summaries can carry ARNs with the account id, against section 9. Print the local path only, or redact.
2. The section 5.1 block has trailing `#` comments. An interactive zsh without `interactive_comments` treats them as arguments or commands (not run here). The text says no comments are pasted.
3. The `TF_ENCRYPTION` STOP in `preflight` can never fire, because the script unsets the variable first. Harmless.

## Checked

`bash -n` clean on the extracted script (`/bin/bash`); the `cleanup`, `rollback` and `migrate` gates, argument indexing in the inline `node` calls, and the checker flags against `s10-plan-check.mjs` and `provider-edge-plan-check.mjs`: no other blocking defect found.

## Not run

The other SHIM cases, any real OpenTofu lab, any AWS call, and the repo test suites (machine load about 170).
