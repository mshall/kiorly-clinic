# Q-919: Identity Center permission-set preparation (Option B first), prerequisite of SSO-1

Docs only. Nothing here was executed against AWS: no account read or change, no permission set, no policy, no credential. This file is the entry point and adds the capability checks, the post-creation readback and the fallback rule. It does not copy the procedure:

- Procedure (Q-816): [`G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`](G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md), below "Q-816 §n".
- Decision card (Q-789): [`Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md`](Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md).

Status: BUILT (text). Independent review: NOT_RUN. Every live result below is UNVERIFIED until the founder runs the check.

## 0. Rules

- **FOUNDER ACTION** marks a step only the founder performs, in their own authenticated session. Agents never run it, never hold or assign the set, never receive the session.
- No password, MFA code, token, key or session credential is asked for, pasted or stored. Report only `PASS`, `FAIL`, `UNVERIFIED`, counts and hashes. Never paste command output, account ids, ARNs or policy bodies into the repo, an issue or the mailbox.
- No permanent agent admin access, no new agent role, no widening of an existing role or resource policy.
- The founder's permissions are not assumed. A check that cannot run is `UNVERIFIED`, never `PASS`.

## 1. Order

| Step | What | Where | Who |
|---|---|---|---|
| 1 | Capability checks C-1 to C-6 (read only) | section 2 | FOUNDER ACTION |
| 2 | Resource scope: build and lint the policy (offline) | Q-816 §1, §2 | agent or founder |
| 3 | Session duration and mandatory end-time Deny | Q-816 §3 | founder fills the end time |
| 4 | Independent policy review, then resource-policy readback `new_role_admitted` | Q-816 §4.0, §4.1 | reviewer, then FOUNDER ACTION |
| 5 | Create and assign the set (changes the account) | Q-816 §4.1 (B1) | FOUNDER ACTION |
| 6 | Readback of what was created, V-1 to V-4 (read only) | section 3 | FOUNDER ACTION |
| 7 | Positive and negative authorisation checks | Q-816 §5 | FOUNDER ACTION (§5a offline: agent) |
| 8 | Revocation and proof (same day, also on abort) | Q-816 §6 | FOUNDER ACTION |

Do steps 5 to 8 only inside SSO-1, after the preconditions of Q-816 §4. Step 1 is grouped into the same authentication (register REG-G2-PERMISSION-SET): a failed check there stops Option B before anything is created.

## 2. Capability checks before anything is created

**FOUNDER ACTION.** All commands only read. Fill the placeholders locally. `<ic-admin-profile>` is your profile for Identity Center administration, `<ic-home-region>` the Identity Center home region shown in its console settings, `<test-admin-profile>` your admin profile in the TEST account.

```bash
export ICP="<ic-admin-profile>"
export IC_REGION="<ic-home-region>"
export TADMP="<test-admin-profile>"
```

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

C-4 the profile's IAM role, then an IAM simulation of the write actions (the simulator does not perform them):

```bash
aws sts get-caller-identity --profile "$ICP" --region "$IC_REGION" --query Arn --output text
aws iam list-roles --path-prefix /aws-reserved/sso.amazonaws.com/ --profile "$ICP" --query 'Roles[].Arn' --output text
```

Pick locally the role ARN whose role name equals the one in the first line, then:

```bash
export ICP_ROLE_ARN="<role-arn-of-ic-admin-profile>"
aws iam simulate-principal-policy --policy-source-arn "$ICP_ROLE_ARN" --action-names sso:CreatePermissionSet sso:PutInlinePolicyToPermissionSet sso:CreateAccountAssignment sso:DeleteAccountAssignment sso:DeletePermissionSet --profile "$ICP" --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text
```

| Check | Pass criterion | If not met |
|---|---|---|
| C-1 | Both commands exit 0; the second account is the TEST account | Fix the profile; no other step runs |
| C-2 | Exactly one instance, `Status` `ACTIVE`, and an organization instance: its `OwnerAccountId` equals the `MasterAccountId` printed by the organization call (a successful organization call alone proves nothing: an account instance can exist in a member account). If the TEST account is that account, `$ICP` must be in it: a delegated administrator cannot alter permission sets provisioned in the management account | Both values read and unequal: account instance, no pass, B is impractical (section 4). Either read fails or is denied: UNVERIFIED, confirm the instance type in the console; this does not open section 4 |
| C-3 | Exits 0 and prints a number | UNVERIFIED (expired token, wrong region or instance ARN, or a missing read permission give the same failure): fix and rerun. This does not open section 4 |
| C-4 | All five lines print `allowed` | Any `explicitDeny` or `implicitDeny`, or the simulation itself denied: `UNVERIFIED`. Confirm in the console that you may create and assign a permission set; do not grant yourself new permissions during the sitting |
| C-5 | Founder states yes or no: "I can create, assign and delete a permission set" (matrix row S-18). Required even if C-4 passes | No, confirmed in the console: Q-816 §7 (i), section 4 |
| C-6 | `new_role_admitted: yes` from Q-816 §4.0 | No: stop before creating the set; Q-816 §7 (iv) |

Limit of C-4: a simulation is evidence, not proof. It does not include resource control policies or (for a role) resource-based policies, it evaluates no resource scope here, and provisioning may need further actions not listed. Only the real create in step 5 proves capability.

## 3. Readback after creation and assignment

**FOUNDER ACTION**, after Q-816 §4.1 and before the first use of the set. `$II`, `$ICP`, `$IC_REGION` as above; `<permission-set-arn>` is the new set's ARN, `<ACCOUNT>` the TEST account id. Work in the private `chmod 700` directory of Q-816 §6.

```bash
export PS_ARN="<permission-set-arn>"
export ACCT="<ACCOUNT>"
aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.[Name,SessionDuration]' --output text
aws sso-admin list-managed-policies-in-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(AttachedManagedPolicies)' --output text
aws sso-admin list-customer-managed-policy-references-in-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(CustomerManagedPolicyReferences)' --output text
aws sso-admin get-permissions-boundary-for-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION"
aws sso-admin get-inline-policy-for-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query InlinePolicy --output text > local-inline-readback.json
node -e 'const fs=require("fs"),c=require("crypto");for(const f of process.argv.slice(1)){console.log(c.createHash("sha256").update(JSON.stringify(JSON.parse(fs.readFileSync(f,"utf8")))).digest("hex"))}' final-policy.json local-inline-readback.json
aws sso-admin list-account-assignments --instance-arn "$II" --account-id "$ACCT" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'AccountAssignments[].[PrincipalType,PrincipalId]' --output text
aws sso-admin list-accounts-for-provisioned-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'length(AccountIds)' --output text
```

| Check | Pass criterion |
|---|---|
| V-1 | Name is the Q-816 §4.1 name; `SessionDuration` is `PT1H` |
| V-2 | Both counts are `0`, and the boundary read fails with exactly `ResourceNotFoundException` (live behaviour UNVERIFIED). Any other error, including `AccessDeniedException`, or a returned boundary, is STOP |
| V-3 | The two hashes are identical and equal to the reviewed final-policy hash |
| V-4 | Exactly one assignment line: type `USER` and `PrincipalId` equal to your own Identity Store user id (`PID` of Q-816 §6, read in the console; compare locally), and exactly one provisioned account |

Any miss is STOP: do not log in with the set; remove it by Q-816 §6 and record the check label only.

## 4. Fallback: Option A (formerly referred to as Option C)

Allowed only when **both** hold, recorded in the register or mailbox before `apply`:

1. **B is shown impractical** by a positive finding under one of the tests in Q-816 §7 (i) to (iv), or by C-2 reading an account instance. A failed or denied read (C-1 to C-4), effort or preference does not count. An `UNVERIFIED` result never counts.
2. **G-3 to G-7 are independently verified** as defined in the table of Q-816 §7: by someone other than the author, bound to the exact head SHA and plan sha256.

The founder switches; agents never switch. The broader scope of the existing profile is recorded as an accepted limitation.

Open point for the coordinator: Q-816 §7 asks for G-3 to G-7 before `apply`, but G-5 is by its own definition a post-apply negative test. This file does not resolve that. Until the founder rules, Option A is not ready: the pre-apply half (queue row Q-788) does not by itself satisfy G-5.

## 5. Command verification and non-claims

- Command names and flags in sections 2 and 3 were checked offline against the help and service models of the official AWS CLI `2.34.45`, and each command was parsed against a closed local endpoint with dummy credentials. No AWS account was contacted. Response field values and live behaviour are UNVERIFIED.
- AWS facts used, from official documentation: [account instances](https://docs.aws.amazon.com/singlesignon/latest/userguide/account-instances-identity-center.html), [delegated administration](https://docs.aws.amazon.com/singlesignon/latest/userguide/delegated-admin.html), [session duration](https://docs.aws.amazon.com/singlesignon/latest/userguide/howtosessionduration.html), [policy simulation](https://docs.aws.amazon.com/IAM/latest/APIReference/API_SimulatePrincipalPolicy.html).
- Removing an assignment is not assumed to end a session already issued ([revoking permission set sessions](https://docs.aws.amazon.com/singlesignon/latest/userguide/revoke-user-permissions.html)). The end-time Deny of Q-816 §3 is therefore mandatory and §6 stays the revocation proof.
