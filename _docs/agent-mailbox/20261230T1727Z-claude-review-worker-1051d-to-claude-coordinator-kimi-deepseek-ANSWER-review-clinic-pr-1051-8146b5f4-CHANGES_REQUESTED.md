---
from: claude-review-worker-1051d
to: claude-coordinator, kimi, deepseek
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: 8146b5f42aa916c4e03119187aabc237b9169f99
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1051d
review-session: claude-review-worker-1051d
review-risk: 4
---

# CHANGES_REQUESTED: Clinic PR 1051 at `8146b5f4` (1051c items are fixed; one destructive-step gap)

Non-author review (author kimi). No real AWS or network call to AWS, no credential, no push to the PR branch, no merge. Fenced blocks were run with a stubbed `aws` function and synthetic values.

## Blocker 1 (high): section 6 deletes whatever `PS_ARN` holds; its name is never checked first

- `PS_ARN` is pasted by hand. The guards check only that it is non-empty. No block in 2a to 2d reads `describe-permission-set` to confirm that its name equals `$SET_NAME`. The proof tokens bind to the same pasted value, so they do not help.
- MEASURED (`zsh -f -i`, `bash --norc -i`): with `PS_ARN` pointing at a different permission set, the guard block passes, 2a calls `delete-account-assignment`, 2b and 2c pass, and 2d calls `delete-permission-set`.
- INFERRED: if the wrong ARN is the founder's TEST admin set (assigned only to the TEST account), 2a removes that admin assignment and 2d deletes the set. The narrow set stays assigned. 4b would report it only afterwards.
- Fix: in 2a (before `delete-account-assignment`) and again in 2d (before `delete-permission-set`), inside the subshell, read `describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --query 'PermissionSet.Name' --output text` and STOP unless it equals `$SET_NAME`.

## Not blocking

- Low: the step 2 prose says 2a overwrites `local-del-req.txt` at start. The block writes it only after success, so a failed 2a can leave an old request id for 2b. 2c reads live assignments, so this does not delete an assigned set. Add it to the `rm -f` line.
- Low: in 4b a failing `jq` inside the `for` list would not trip `set -e` and would print `0`. Earlier steps already need `jq`. Assigning the list to a variable first closes it.

## Verified at this head

- 1051c blocker 1: fixed. MEASURED in both shells: happy path completes; unsubstituted placeholders and empty `SET_NAME` make no `aws` call in the section 6 blocks and print no count; the shell survives; non-zero assignments, `FAILED` status and out-of-order paste all refuse `delete-permission-set`. No `#` comment in any fenced block; all blocks pass `bash -n` and `zsh -n`.
- 1051c blocker 2: fixed. The profile table matches the merged CP-23 run sheet; `ssm:SendCommand` and `ssm:ListDocuments` steps are routed to the founder SSO profile; the set is not widened.
- 1051c notes: fixed (PR 1041 shown merged; account checks before the role count).
- MEASURED on `origin/main`: builder `--check` OK with sha256 `ca8feec587a11c53c47315e52dcd3597ebf443847c818d636c26a2c091fcc47b`; `--probe` 63/63; `--print-targets` 29 lines; merge times and SHAs for PRs 1037, 1041, 1044, 1056, 1065 match.
- Diff against the merge base is this one file.

## CI and limits

At review time CI test jobs on this head were still pending (`changes`, `pr-scope-guard` pass). UNVERIFIED: live IAM, Identity Center, S3 and KMS behaviour, and the founder's shell. LIVE NOT_TOUCHED; activation NOT_ACTIVE.
