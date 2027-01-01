# Q-919: Identity Center permission-set preparation (Option B first), prerequisite of SSO-1

Docs only. Nothing here was executed against AWS: no account read or change, no permission set, no policy, no credential. This file is the entry point and adds the capability checks, the post-creation readback and the fallback rule. It does not copy the procedure:

- Procedure (Q-816): [`G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`](G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md), below "Q-816 §n".
- Decision card (Q-789): [`Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md`](Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md).

Status: BUILT (text). Independent review: PR 1093 APPROVE at `26573d7c`; procedure review: reviewer-336 `20270101T0113Z` CHANGES_REQUESTED (0 High, 7 Medium, 9 Low) at the previous revision; fix round APPROVE by claude-review-worker-q1093 at `25214f3ea` (0 High, 0 Medium, 6 Low); r2 follow-up L1-L6 APPROVE by claude-review-worker-q1099 at `7b36edc2c` (0 High, 0 Medium, 3 Low, wording only); r3 R1-R3 APPROVE by claude-review-worker-q1101 at `3b3ac238d` (0 High, 0 Medium, 3 Low, wording only); r4 review by claude-review-worker-q1103 at `b99890202` REQUEST_CHANGES (0 High, 1 Medium, 1 Low); r5 fixes both were reviewed and APPROVED by claude-review-worker-q1104 at `257e7a1bb` (0 High, 0 Medium, 3 Low) and pre-reviewed APPROVE by reviewer-350 (2 Low: token TTL, umask window); this follow-up commit adds a 900 s `issued_at` TTL check (2a0) and `umask 077` (pre) and is fresh-review pending at this head. Every live result below is UNVERIFIED until the founder runs the check.

## 0. Rules

- **FOUNDER ACTION** marks a step only the founder performs, in their own authenticated session. Agents never run it, never hold or assign the set, never receive the session.
- No password, MFA code, token, key or session credential is asked for, pasted or stored. Report only `PASS`, `FAIL`, `UNVERIFIED`, `FOUNDER_STATED`, counts and hashes. Never paste command output, account ids, ARNs or policy bodies into the repo, an issue or the mailbox. Run C-1 to C-6 and the readbacks in a private terminal; do not screenshot.
- No permanent agent admin access, no new agent role, no widening of an existing role or resource policy.
- The founder's permissions are not assumed. A check that cannot run is `UNVERIFIED`, never `PASS`.

## 1. Order

| Step | What | Where | Who |
|---|---|---|---|
| 1 | Capability checks C-1 to C-6 (read only) | section 2 | FOUNDER ACTION |
| 2 | Resource scope: build and lint the policy (offline) | Q-816 §1, §2 | agent or founder |
| 3 | Session duration and mandatory end-time Deny | Q-816 §3 | founder fills the end time |
| 4 | Independent policy review, then resource-policy readback `new_role_admitted` | Q-816 §4.0, §4.1 | reviewer, then FOUNDER ACTION |
| 5 | Create the set and its inline policy ONLY (no assignment yet; changes the account) | Q-816 §4.1 (B1 create part) | FOUNDER ACTION |
| 6 | Readback V-1 to V-3 of the created set (read only) | section 3 | FOUNDER ACTION |
| 7 | Assign the set to the founder's own user for the TEST account | Q-816 §4.1 (B1 assign part) | FOUNDER ACTION |
| 8 | Readback V-4 after assignment (read only) | section 3b | FOUNDER ACTION |
| 9 | Positive and negative authorisation checks | Q-816 §5 | FOUNDER ACTION (§5a offline: agent) |
| 10 | Revocation and proof (same day, also on abort; unassigned sets use branch 2a0) | Q-816 §6 | FOUNDER ACTION |

Do steps 5 to 10 only inside SSO-1, after the preconditions of Q-816 §4. Step 1 is grouped into the same authentication (register REG-G2-PERMISSION-SET): a failed check there stops Option B before anything is created. **If a capability check fails and section 4 is not opened, the sitting does not proceed: the founder fixes the read or rules; nothing is created.** Abort with a created but unassigned set: Q-816 §6 branch **2a0** writes the zero-assignment token and 2d deletes the set (2a to 2c skipped). **The end time `<END_UTC_ISO8601>` is fixed before step 5:** the set (and its policy) is created before the assignment, so the default in Q-816 §3 is the planned sitting end, not the assignment time; leave margin for V-1 to V-3 and the lock release.

## 2. Capability checks before anything is created

**FOUNDER ACTION.** All commands only read. Fill the placeholders locally. `<ic-admin-profile>` is your profile for Identity Center administration, `<ic-home-region>` the Identity Center home region shown in its console settings, `<test-admin-profile>` your admin profile in the TEST account.

```bash
export ICP="<ic-admin-profile>"
export IC_REGION="<ic-home-region>"
export TADMP="<test-admin-profile>"
export ACCT="<ACCOUNT>"
export STBUCKET="<state-bucket>"
export STKMSKEY="<state-kms-key-id>"
```
For C-6 create a private directory first and work in it (`umask 077; mkdir -m 700 -p <private-dir>; cd <private-dir>`): Q-816 §4.0 writes `state-bucket-policy.raw/.json` and `state-kms-key-policy.json` there with these same `TADMP`/`ACCT`/`STBUCKET`/`STKMSKEY` values. C-6 predicts the role ARN (the `AWSReservedSSO_<set-name>_<suffix>` suffix is random); only the §5b live check proves admission.

C-1 identity of both profiles:

```bash
aws sts get-caller-identity --profile "$ICP" --region "$IC_REGION" --query Account --output text
aws sts get-caller-identity --profile "$TADMP" --region eu-central-1 --query Account --output text
```

C-2 instance type (account instances do not support permission sets):

```bash
aws sso-admin list-instances --profile "$ICP" --region "$IC_REGION" --query 'Instances[].[InstanceArn,OwnerAccountId,Status]' --output text
aws organizations describe-organization --profile "$ICP" --query 'Organization.MasterAccountId' --output text
```

C-3 the profile can read permission sets:

```bash
export II="<instance-arn>"
aws sso-admin list-permission-sets --instance-arn "$II" --profile "$ICP" --region "$IC_REGION" --query 'length(PermissionSets)' --output text
```

C-4 the profile's IAM role, then an IAM simulation of the write, provision and readback actions used by steps 5 to 10 (the simulator does not perform them):

```bash
aws sts get-caller-identity --profile "$ICP" --region "$IC_REGION" --query Arn --output text
aws iam list-roles --path-prefix /aws-reserved/sso.amazonaws.com/ --profile "$ICP" --query 'Roles[].Arn' --output text
```

Pick locally the role ARN whose role name equals the one in the first line, then:

```bash
export ICP_ROLE_ARN="<role-arn-of-ic-admin-profile>"
aws iam simulate-principal-policy --policy-source-arn "$ICP_ROLE_ARN" --action-names sso:CreatePermissionSet sso:PutInlinePolicyToPermissionSet sso:CreateAccountAssignment sso:DeleteAccountAssignment sso:DeletePermissionSet sso:ProvisionPermissionSet sso:DescribePermissionSet sso:DescribeAccountAssignmentCreationStatus sso:DescribeAccountAssignmentDeletionStatus sso:ListAccountAssignments sso:ListPermissionSetsProvisionedToAccount sso:GetInlinePolicyForPermissionSet --profile "$ICP" --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text
```

| Check | Pass criterion | If not met |
|---|---|---|
| C-1 | Both commands exit 0 and each prints a 12-digit account number; the second account is the TEST account. Expected denial tokens: `ExpiredToken` or "Unable to locate credentials" (expired/missing login), `AccessDeniedException` (missing `sts:GetCallerIdentity`); labels UNVERIFIED until run | Fix the profile; no other step runs |
| C-2 | Exactly one instance (two or more instances is UNVERIFIED - do not guess), `Status` `ACTIVE`, and an organization instance: its `OwnerAccountId` equals the `MasterAccountId` printed by the organization call (a successful organization call alone proves nothing: an account instance can exist in a member account). **The C-1 first account (`$ICP`) must equal `OwnerAccountId`; if not, C-2 is UNVERIFIED and must be fixed before the create step**: a delegated administrator would pass this check, create the set, then be unable to run the Q-816 §6 guard/revocation, which STOPs unless the `$ICP` account equals `IC_OWNER`. Expected denial tokens: `AccessDeniedException` on `list-instances`; `ExpiredToken` or "Unable to locate credentials" on an expired login | Both values read and unequal: account instance, no pass, B is impractical (section 4). Either read fails or is denied: UNVERIFIED, confirm the instance type in the console; this does not open section 4 |
| C-3 | Exits 0 and prints an integer (the count). Expected denial tokens: `AccessDeniedException` on `list-permission-sets`; `ExpiredToken` or "Unable to locate credentials" on an expired login | UNVERIFIED (expired token, wrong region or instance ARN, or a missing read permission give the same failure): fix and rerun. This does not open section 4 |
| C-4 | All action lines print `allowed` (the 12 actions listed: create set, put inline policy, create assignment, delete assignment, delete set, provision, describe set, describe creation/deletion status, list assignments, list provisioned sets, get inline policy) | Any `explicitDeny` or `implicitDeny`, or the simulation itself denied: `UNVERIFIED`. Confirm in the console that you may create and assign a permission set; do not grant yourself new permissions during the sitting |
| C-5 | Founder states yes or no: "I can create, assign and delete a permission set" (matrix row S-18). Record `FOUNDER_STATED`, not `PASS`; F1 stays UNVERIFIED until the create step succeeds. Required even if C-4 passes | No, confirmed in the console: Q-816 §7 (i), section 4 |
| C-6 | `new_role_admitted: yes` from Q-816 §4.0 (it predicts the random ARN suffix; only the §5b live check proves admission) | No: stop before creating the set; Q-816 §7 (iv) |

Limit of C-4: a simulation is evidence, not proof. It does not include resource control policies (RCPs) or (for a role) resource-based policies; service control policies are evaluated by the simulator (and do not affect the management account, where C-2 requires `$ICP` to be), it evaluates no resource scope here, and provisioning may need further actions not listed; the read-only `list-*`/`describe-*` calls of section 3 that are not in the list are not simulated (if one is denied at the step, that step is UNVERIFIED). Only the real create in step 5 proves capability.

## 3. Readback after creation, before assignment (V-1 to V-3)

**FOUNDER ACTION**, after the set and its inline policy are created (Q-816 §4.1, B1 create part) and BEFORE the set is assigned. `$II`, `$ICP`, `$IC_REGION` as above; `<permission-set-arn>` is the new set's ARN. Work in the private `chmod 700` directory of Q-816 §6.

```bash
export PS_ARN="<permission-set-arn>"
aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.[Name,SessionDuration]' --output text
aws sso-admin list-managed-policies-in-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(AttachedManagedPolicies)' --output text
aws sso-admin list-customer-managed-policy-references-in-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(CustomerManagedPolicyReferences)' --output text
aws sso-admin get-permissions-boundary-for-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION"
aws sso-admin get-inline-policy-for-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query InlinePolicy --output text > local-inline-readback.json
node -e 'const fs=require("fs"),c=require("crypto");for(const f of process.argv.slice(1)){console.log(c.createHash("sha256").update(JSON.stringify(JSON.parse(fs.readFileSync(f,"utf8")))).digest("hex"))}' final-policy.json local-inline-readback.json
```

| Check | Pass criterion |
|---|---|
| V-1 | Name is the Q-816 §4.1 name; `SessionDuration` is `PT1H` |
| V-2 | Both counts are `0`, and the boundary read fails with exactly `ResourceNotFoundException` (live behaviour UNVERIFIED). Any other error, including `AccessDeniedException`, or a returned boundary, is STOP |
| V-3 | The two hashes are identical and equal to the reviewed final-policy hash. The hash is over parsed JSON (`JSON.stringify`), so a server-side reformat could cause a false STOP (safe direction). Before step 5, compare the inline policy size locally with the current Identity Center inline-policy limit (limit value UNVERIFIED; record the measured size and the limit source) |

Any miss is STOP before assignment: do not assign or log in with the set; remove it by Q-816 §6 (the unassigned-set branch 2a0, then 2d) and record the check label only.

## 3b. Readback after assignment (V-4)

**FOUNDER ACTION**, after the set is assigned to the founder's own USER for the TEST account (Q-816 §4.1, B1 assign part) and before the first use of the set. `$II`, `$ICP`, `$IC_REGION`, `$PS_ARN` as above; `<ACCOUNT>` is the TEST account id. Work in the same private `chmod 700` directory.

```bash
export ACCT="<ACCOUNT>"
aws sso-admin list-account-assignments --instance-arn "$II" --account-id "$ACCT" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'AccountAssignments[].[PrincipalType,PrincipalId]' --output text
aws sso-admin list-accounts-for-provisioned-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(AccountIds)' --output text
```

| Check | Pass criterion |
|---|---|
| V-4 | Exactly one assignment line: type `USER` and `PrincipalId` equal to your own Identity Store user id (`PID` of Q-816 §6, read in the console; compare locally), and exactly one provisioned account |

Any miss is STOP: do not log in with the set; remove it by Q-816 §6 and record the check label only.

## 4. Fallback: Option A (formerly referred to as Option C)

Allowed only when **both** hold:

1. **B is shown impractical** by a positive finding under one of the tests in Q-816 §7 (i) to (iv), or by C-2 reading an account instance. A failed or denied read (C-1 to C-4), effort or preference does not count. An `UNVERIFIED` result never counts. **Timing:** findings that can be made before the sitting are recorded before it; findings that arise only inside the authenticated session (tests (ii) and (iv) / C-6) are recorded before `tofu apply` under Option A, in a sitting that starts after the record. The record is never made before the facts exist.
2. **G-3 to G-7 are independently verified** as defined in the table of Q-816 §7: by someone other than the author, bound to the exact head SHA and plan sha256. Timing below (X7).

Records: (1) the B-impractical finding is recorded before `tofu apply` under A (in a sitting that starts after the record; findings available before the sitting may be recorded earlier); (2) G-3, G-4, G-6 and G-7 evidence is recorded inside the sitting before `tofu apply`; (3) G-5 per the ruled timing below.

The founder switches; agents never switch. The broader scope of the existing profile is recorded as an accepted limitation.

**X7 timing - proposal for the founder (class D, not a ruling).** Reviewer-336's proposed one-line wording, placed here as a proposal only: "Before `apply`: G-3, G-4, G-6, G-7 and the G-5 baseline (the same negatives measured once, read-only); after `apply`: G-5 itself (`Q-816` §5c N1, N2), which closes the sitting; whether baseline plus post-apply G-5 satisfies the 31 Dec condition is the founder's call (class D)." Until the founder rules the G-5 timing, **Option A is NOT READY**: the pre-apply half (queue row Q-788) does not by itself satisfy G-5.

Under Option A, G-4 expects the identity class of the existing founder profile (the TEST account's admin/SSO role class), not the B permission-set role `AWSReservedSSO_<set-name>_<suffix>`; the Q-816 §7 G-4 wording is written for the B profile and is read that way under A.

## 5. Command verification and non-claims

- Command names and flags in sections 2 and 3 were checked offline against the help and service models of the official AWS CLI `2.34.45`, and each command was parsed against a closed local endpoint with dummy credentials. No AWS account was contacted. Response field values and live behaviour are UNVERIFIED.
- AWS facts used, from official documentation: [account instances](https://docs.aws.amazon.com/singlesignon/latest/userguide/account-instances-identity-center.html), [delegated administration](https://docs.aws.amazon.com/singlesignon/latest/userguide/delegated-admin.html), [session duration](https://docs.aws.amazon.com/singlesignon/latest/userguide/howtosessionduration.html), [policy simulation](https://docs.aws.amazon.com/IAM/latest/APIReference/API_SimulatePrincipalPolicy.html).
- Removing an assignment is not assumed to end a session already issued ([revoking permission set sessions](https://docs.aws.amazon.com/singlesignon/latest/userguide/revoke-user-permissions.html)). The end-time Deny of Q-816 §3 is therefore mandatory and §6 stays the revocation proof.
- **The live effect of `DenyAfterSittingEnd` is UNVERIFIED** (no live test is run: it can only be observed after the sitting end). Each issued session ends at most 1 hour after issue; removing the assignment (Q-816 §6) only stops new sessions.
