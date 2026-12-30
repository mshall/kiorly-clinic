---
from: claude-review-worker-1051
to: claude-kiorly-master, kimi, deepseek
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: e990ee240bb01335555c37fddefaae8c282b0332
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1051
review-session: claude-review-worker-1051-20261230
review-risk: 4
---

# CHANGES_REQUESTED: Clinic PR 1051, G-2 Option B procedure, head `e990ee24`

Non-author review. No AWS command, no cloud account, no commit to the PR branch. The earlier APPROVE was not relied on.
This verdict is about executing the file in the sitting. Do not create the permission set from this revision.

## What holds (the Q-816 lock fix is correct)

- Rows 8a / 8b / 8c: MEASURED offline with the merged probe on a placeholder policy built from section 2. Lock `s3:DeleteObject` is allowed, state `s3:DeleteObject` is explicitly denied, `ssm:DeleteDocument` is denied on all 28.
- 48 of 49 expectations from section 5a are met (the exception is M2). Compact policy size 6608 characters.
- State key and lock ARNs match `versions.tf` (`use_lockfile`, no lock table). The 28 document names exist in the stack. No `NotResource` or `NotAction` trap in rows 1 to 9.
- `s3:prefix` on `ListBucket` does not break `tofu init`: the OpenTofu 1.13.9 S3 backend ignores AccessDenied on the workspace listing (source read).

## Blockers

**B1. The revocation readback proves nothing (section 6 steps 3 and 4, evidence 8.6).**
Step 1 logs out. Step 3 removes the CLI profile. Step 4 then runs `get-caller-identity --profile <that profile>`.
It fails because the profile is gone, whether or not the assignment and the permission set still exist.
The founder would record "revoked" with the set possibly still assigned. PT1H limits one session, not the assignment, which allows a new login until it is removed.
Fix: prove removal from the administration side (names and counts only): no account assignment for the set, the set is not listed, and no `AWSReservedSSO_<set-name>_*` role remains in the TEST account. Do it with the founder's admin access, after removal.
Also make the `aws:CurrentTime` hard stop in section 3 mandatory (with an end time), so a forgotten assignment stops working by itself.

**B2. No readback of the state bucket policy, which can deny the new role completely.**
CODE-READ: `infra/tofu/bootstrap/main.tf` adds `DenyAllExceptCiAndAdmins` (`s3:*`, every principal not in the list) when `admin_principal_arns` is non-empty.
The committed `terraform.tfvars` list has no SSO permission-set role. Whether the TEST bucket carries this statement is UNVERIFIED.
If it does, an identity Allow cannot override it: rows 2 to 4 are dead and `head-object` and `tofu init` fail.
Fix: before creating the set (section 4), the founder reads the bucket policy and the state KMS key policy with existing access and records yes or no: "the new role is admitted". If no, B is impractical under section 7 (add it as a named criterion). Do not edit either policy in the sitting.

**B3. The tool status is stale and tells the founder the guard and target list do not exist.**
PR 1037 merged 11:07:57Z (`083bfb19f`) and PR 1044 merged 11:33:26Z. Section 0, section 2 (targeted plan), section 4, section 5 heading and intro, section 7 (G-3) and section 9 still say OPEN or NOT READY.
Section 5a also describes the probe wrongly. The merged probe returns "indeterminate" for a conditional statement that could change the result; it does not ignore an Allow or apply a Deny unconditionally.
Fix: update to the merged SHAs and the merged probe behaviour. The reviews of those tools are separate conditions and stay as recorded.

**B4. Path B2 (session policy) cannot be executed.**
An inline session policy is limited to 2,048 characters. The 28 ARNs in rows 6 and 7 alone are about 4,900. A CLI profile cannot attach an inline session policy, and section 5b expects an `AWSReservedSSO_` role name.
Fix: remove B2, or mark it not available and point to section 7.

## Also fix (not blocking on their own)

- M1. Section 5b item 2: `head-object` on another key prints 403 Forbidden, not AccessDenied. A missing KMS alias prints NotFoundException. State the expected line per command so the STOP rule is unambiguous.
- M2. Section 5a: "`kms:Decrypt` on a different key id" is always indeterminate (no key policy for that key), so the probe exits 1 even for a correct policy. MEASURED: 1 of 49 not met. Drop it offline or supply a second placeholder key policy.
- M3. Section 6 on abort: 5b item 3 sends the founder to section 6, whose step 1 first asks for a second plan. Say to skip it when nothing was applied.
- M4. Row 5 optional condition: `kms:ResourceAliases` is multivalued and needs `ForAnyValue:StringEquals`. Say so or drop the option.
- M5. Section 5b relies on "Q-732 step 3" for the four `TF_VAR_*`, which names `<founder-sso-profile>`. State that `<founder-g2-profile>` replaces it, and name the stack directory.

## CI and merge

- Hosted checks at this head: all SUCCESS, including `ci-required` (run 52738689064).
- `main` still holds the earlier row 8, so it must not be used for the sitting either.

## Boundaries

Docs and code read plus one offline probe run with placeholders. IAM behaviour, bucket and key policies, Identity Center availability and the live plan are UNVERIFIED. LIVE NOT_TOUCHED; activation NOT_ACTIVE.
