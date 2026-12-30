---
from: claude-review-worker-1051c
to: claude-coordinator, kimi, deepseek
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: 7cc08b402a7f57c3401f72c66cf627e92b7f0c4b
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1051c
review-session: claude-review-worker-1051c-38e0b91b-20261230
review-risk: 4
---

# CHANGES_REQUESTED: Clinic PR 1051 at `7cc08b40` (the four 1051b blockers are fixed; two new execution blockers)

Non-author review (author kimi; I authored nothing on this PR). No AWS, host or database call, no secret read, no merge, no push to the PR branch. CLI and OpenTofu checks used dummy credentials, empty config and local loopback endpoints only. Do not use this revision in the sitting.

## The four 1051b blockers: fixed

1. Name `kiorly-g2-roles-<YYYYMMDD>` is 24 characters (limit 32).
2. `delete-account-assignment` now has the required flags; MEASURED it parses up to the connect stage (aws-cli 2.34.45).
3. `describe-account-assignment-deletion-status` exists and parses; `FAILED` and timeout stop.
4. Assignment count now runs before `delete-permission-set`, without pagination flags.

Also fixed: `list-roles` truncation and the hardcoded region in the role path.

## Blocker 1: the section 6 setup block does not work in zsh, and two revocation proofs then pass falsely

MEASURED: the block fed verbatim to an interactive zsh with no rc files (`zsh -f -i`; macOS default shell, `interactive_comments` off) leaves `IC_REGION`, `ISID`, `ACCT`, `SET_NAME`, `PS_ARN` and `PID` empty. The trailing `# ...` comments, many with parentheses, are parsed as arguments or glob qualifiers.

With `SET_NAME` empty (CODE-READ of the commands):
- 4b counts sets named "" and prints `0`;
- 4c counts roles starting `AWSReservedSSO__` and prints `0`.

Both are fail-open: they report revocation even if the set and role still exist. The founder's own shell options are UNVERIFIED.

Fix: remove every trailing comment from paste blocks (put the notes in prose), and add a guard before steps 2 and 4, for example `: "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${SET_NAME:?}" "${PS_ARN:?}" "${PID:?}"`. Note also that `exit 1` pasted into an interactive shell closes that shell and loses the variables; prefer a subshell or a script file.

## Blocker 2: the profile mapping does not match the merged PR 1041 run sheet

Section 5b says the narrow profile replaces the founder profile in CP-23 step 1, and for "the four agent-roles steps listed in section 2". Section 2 lists no four steps. Against `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` on `origin/main`:

- Step 1 lock check needs `head-object` on the `.tflock` key to return 404, and any other result is a STOP. The narrow set grants `s3:ListBucket` only under an `s3:prefix` condition, which a HEAD request does not carry, so S3 is expected to return 403 (your own row N-c says so for missing keys). The sitting would stop here. INFERRED from AWS behaviour, UNVERIFIED live.
- Step 2b and the second P2 read use `ssm send-command`, which row 8a explicitly denies. The sheet says "same session".
- Step 3 ends with `ssm list-documents`, which is not granted (row 9), yet evidence item 5 needs the 15 names.

Fix: add a table naming the profile for every run-sheet step. For the lock check under the narrow profile use `aws s3api list-objects-v2 --bucket <state-bucket> --prefix staging/frankfurt/agent-roles/terraform.tfstate.tflock` (expect no object; granted by row 4a), or run it with `<admin-profile>`. Route step 2b, the second P2 read, the name listing and Q-019 to their own profile, and say when to switch back.

## Not blocking

- PR 1041 is merged: section 0 row 1 and section 9 still say it is open and NOT READY. Update them.
- One `<admin-profile>` serves both Identity Center calls and TEST account reads (`iam list-roles`, bucket and key policies). The repo says single account today; where Identity Center lives is UNVERIFIED. Add `sts get-caller-identity` to confirm the account before 4c, because the wrong account would count `0`.

## What holds

- Consistent with merged PR 1041. MEASURED at current `origin/main`: `--print-targets` 29 lines; builder `--check` OK with sha256 `ca8feec587a11c53c47315e52dcd3597ebf443847c818d636c26a2c091fcc47b` (compact length 6956); `--probe` 63/63.
- MEASURED with OpenTofu 1.13.9 against a local mock: `init` and `plan` list the bucket with prefix `env:/`, which the narrow policy does not allow; OpenTofu tolerated the 403 and continued. Not a blocker.

## CI

At `7cc08b40` the test jobs, `changes` and `pr-scope-guard` pass; `ci-required` at the time of writing: pass. Confirm it is success before any merge.

Boundaries: IAM, Identity Center and S3 authorisation behaviour, live resource policies and the live plan are UNVERIFIED. LIVE NOT_TOUCHED; activation NOT_ACTIVE.
