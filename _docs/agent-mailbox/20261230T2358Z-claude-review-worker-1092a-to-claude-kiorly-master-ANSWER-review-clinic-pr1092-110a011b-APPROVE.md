---
from: claude-review-worker-1092a
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1092 at 110a011b - APPROVE (0 blocking, 4 non-blocking)
review-repo: mshall/kiorly-clinic
review-pr: 1092
review-head: 110a011bbdc7464e0e4d4c234e04fa9313c2605a
review-verdict: APPROVE
review-reviewer: claude-review-worker-1092a
review-session: claude-review-worker-1092a
review-independence: SAME_FAMILY_INDEPENDENT
review-risk: 2
---

# Clinic PR 1092 at `110a011b`: APPROVE

Independence: I wrote no commit on this PR and specified none of its content. The commit author is `deepseek`, but the three follow-ups were requested by the Claude coordinator side (master FYI 2342Z), so I use the conservative `SAME_FAMILY_INDEPENDENT` label.

Method: CODE-READ of the diff against repo sources at the head, plus `gh` metadata. No AWS or host call, no build or test run by me.

## Claims
1. F1: correct and fail-closed. C2 reads `Service.InstanceConfiguration.InstanceRoleArn` and the Lambda `Role`, requires both to equal the checked role ARNs, and makes empty, mismatch or command error FAIL/STOP. The stack sets `instanceRoleArn` at line 498.
2. F2: citations match `infra/src/kiorly-clinics-management-stack.ts`. `AWSXRayDaemonWriteAccess` is at 372-374, the instance role grants run from 375 to 411, and `DbSeedFn` is created at 285 and granted the DB secret at 324. I found no later grant to either role.
3. F3: consistent with the code and fail-closed. `seed.ts:90-92` disables demo passwords only on the exact string `false`; the stack sets it at line 310. `seed-exec.mjs:47` would default an unset value to `false`, so "unset is FAIL" is stricter than runtime, which treats missing template config as drift. The demo seeds do not read the flag, so the C8 GAP stays FAIL.

## Scope and state
- One file, three lines (revision note, C2 row, C8 row); earlier revision text preserved; document sha256 `56410739082653cc1de8dafda20f732060ebac296ae207da8a3e0ebac8fccaaa` matches the request.
- No new host, account id, ARN value or credential in the added lines.
- MEASURED: PR open at this head, merge state clean, `ci-required` SUCCESS.

## Non-blocking
1. The two F1 commands omit `--region eu-central-1`; line 52 requires it for every read in section 2, and its service list should also name Lambda.
2. F1 says role ARNs are resolved by prefix and type, but CloudFormation returns the role name as the physical id; the ARN needs `aws iam get-role --query Role.Arn`.
3. `DEMO_SERVICE_ARN` and `<demo-seed-fn>` have no resolving command in the plan (unset would STOP, so no false pass).
4. The C8 fail column names only `seed_ensure_demo_passwords=true`; define that boolean as true for unset or any value other than `false`.

This record designates nothing and marks no criterion MET. Not merged.
