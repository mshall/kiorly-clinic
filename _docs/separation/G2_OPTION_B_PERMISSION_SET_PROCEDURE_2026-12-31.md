# G-2 option B: narrow, time-boxed founder permission set for the one agent-roles apply (31 Dec 2026)

Docs only. Nothing here was executed: no AWS call, no permission set, no policy, no credential, no plan, no apply. Text for the founder. Names and placeholders only (`<ACCOUNT>`, `<state-bucket>`, `<state-kms-key-id>`, `<founder-g2-profile>`); no account id, no ARN with a secret part, no value.
Founder decision of 31 Dec 2026 (REG-G2-PERMISSION-SET): **Option B is the preferred path.** Option A (the existing founder SSO profile) is a conditional fallback only if B is impractical AND the compensating controls G-3 to G-7 are independently verified (section 7). No permanent agent permission expansion. The founder authenticates personally and creates any set through their own SSO. Agents never create, hold, request, assign or use the set.
Evidence labels: CODE-READ (Clinic `origin/main`, read with `git show origin/main:`), UNVERIFIED (needs AWS or the founder's SSO setup; every action and resource line below carries it unless a repo file proves the line), ESTIMATE.
Sources: `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md` (card G-2), `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` (procedure, N1 to N10, rollback table, review checklist), `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.2 (G-1 to G-7), stack `infra/tofu/live/staging/frankfurt/agent-roles/` (`versions.tf`, `main.tf` and the `*.tf` files that declare the 28 documents).
Revision note (30 Dec 2026, kimi, queue row Q-816 per coordinator ORDER 1045Z row 3, non-author owner revision after kimi review of `033343a7`): fixed section 2 explicit-Deny rows (now 8a/8b/8c) so a Deny of `s3:DeleteObject` can never apply to the lock object, separated bucket-ARN actions from `*` resources so IAM statement resource types match, specified `StringLike` for `s3:prefix`, and made fresh review mandatory if `ssm:CreateDocument` ever moves to `*`. Pending non-author procedure review (codex or deepseek) on this revision before any founder ask.

## 0. Status of the tools this procedure relies on (verified with `git fetch` and `gh pr view`)

| Tool | Where | State | Consequence |
|---|---|---|---|
| Agent-roles plan checker `scripts/separation/agent-roles-plan-check.mjs` (and its test) | Clinic PR 1037, branch `claude/cp23-plan-checker` | **OPEN, NOT merged**, not on `origin/main` | Steps that call the checker are text only until it is independently reviewed and merged (G-3, G-6, G-7 stay NOT READY) |
| Offline authorization probe `scripts/separation/agent-roles-authz-probe.mjs` (+ fixtures, test) | Clinic PR 1044, branch `claude/q788-authz` | **OPEN (draft, in review), NOT merged**, not on `origin/main` | Section 5 uses it from the PR branch checkout only after review; it is a model of exported policies, not proof of live behaviour |

Neither script is claimed to run in this file. A founder must not run an unmerged, unreviewed script against the sitting.

## 1. What the one sitting needs (derived from code, not from a guess)

CODE-READ from `versions.tf`: S3 backend, bucket `<state-bucket>` (the `bucket` value in `versions.tf`), key `staging/frankfurt/agent-roles/terraform.tfstate`, region `eu-central-1`, `use_lockfile = true` (lock object `terraform.tfstate.tflock` next to the key, no DynamoDB), `encrypt = true`, plus client-side `encryption {}` for BOTH state and plan with `aws_kms` key `alias/<state-kms-alias>` (alias value in `versions.tf`). Provider block in `main.tf`: `allowed_account_ids = [var.aws_account_id]`, `default_tags` with `ExpiresReview`. The saved plan applies 28 `aws_ssm_document` resources (14 create, 14 update in place, 0 destroy; code-derived expectation in the draft checker).

The 28 document names (each proven by its `resource "aws_ssm_document"` block in the stack, CODE-READ), all in `eu-central-1`:

| Group | Names (full document name) |
|---|---|
| 12 new, `marketplace-split` | `kiorly-test-marketplace-split-` + `b1-rollback`, `rolesplit`, `rolecheck`, `b2-install`, `b2-copy`, `b2-verify`, `switch-snapshot`, `switch-freeze`, `switch-write-env`, `switch-remove-env`, `switch-verify`, `restore-drill` |
| 2 new, `platform-split` | `kiorly-test-platform-split-migrate`, `kiorly-test-platform-split-rolesplit` |
| 13 changed, `provider-split` | `kiorly-test-provider-split-` + `rolesplit`, `rolecheck`, `parity`, `restart`, `logs-outbox`, `p5`, `mpenv`, `p5a`, `switch-preflight`, `switch-freeze`, `switch-write-env`, `switch-remove-env`, `switch-verify` |
| 1 changed, `db-split` | `kiorly-test-db-split-read` |

Tightening versus card G-2: the card used the wildcard `kiorly-test-*-split-*`, which also matches `kiorly-test-db-split-append-host-list` and `kiorly-test-db-split-create-db` (both in the stack, both NOT in the plan). This procedure lists the 28 names explicitly, so the IAM ceiling equals the checker's allowlist and cannot touch those two. If the founder prefers fewer lines, the wildcard form is a fallback and must be recorded as looser (UNVERIFIED that it is needed).

## 2. Action and resource boundaries (the inline policy content)

Placeholders: `<ACCOUNT>` is the TEST account id (founder fills it locally; it is not written in any repo file). `<state-kms-key-id>` is the id of the key behind the alias in `versions.tf` (the founder reads it in their own console; the policy needs the key ARN, not the alias ARN). Every row is UNVERIFIED until the saved plan and the positive test of section 5 prove it.

| # | Need | Actions | Resource boundary | Why (from code) | State |
|---|---|---|---|---|---|
| 1 | Identity | `sts:GetCallerIdentity` | none needed: AWS does not evaluate IAM for this call | provider `allowed_account_ids`, step 0 | UNVERIFIED (AWS behaviour, not repo-proven) |
| 2 | State object | `s3:GetObject`, `s3:PutObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate` | backend `key` | UNVERIFIED |
| 3 | Lock object | `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate.tflock` | `use_lockfile = true` | UNVERIFIED |
| 4a | Bucket listing | `s3:ListBucket` AND `s3:ListBucketVersions` (both support `s3:prefix`), ONE statement | `arn:aws:s3:::<state-bucket>` (bucket ARN) with condition `StringLike` `s3:prefix` = `staging/frankfurt/agent-roles/*` | `StringLike` with trailing `*` matches both the exact folder prefix and key-prefix listings; both actions are list operations supporting `s3:prefix` | UNVERIFIED (5b live `tofu init`/plan prove it; AccessDenied = STOP, never auto-widen) |
| 4b | Bucket versioning read | `s3:GetBucketVersioning` alone, its OWN statement with NO Condition (it does not take `s3:prefix`) | `arn:aws:s3:::<state-bucket>` (bucket ARN), NO Condition | backend/provider versioning check (`VersionId` used for rollback; versioning itself UNVERIFIED); separate from 4a so `GetBucketVersioning` never hits a `s3:prefix` condition | UNVERIFIED |
| 4c | Object version read | `s3:GetObjectVersion` alone, its OWN statement with NO Condition | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate` (state key ARN), NO Condition | rollback `VersionId` read on the state object only (not on other keys) | UNVERIFIED |
| 5 | State and plan encryption | `kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey` | `arn:aws:kms:eu-central-1:<ACCOUNT>:key/<state-kms-key-id>` only. Optional extra guard: condition `kms:ResourceAliases` contains the alias from `versions.tf` | `encryption {}` encrypts state AND plan; the saved plan file needs the key too | UNVERIFIED (alias resolution may also need `kms:ListAliases`, resource `*`) |
| 6 | Document write | `ssm:CreateDocument`, `ssm:UpdateDocument`, `ssm:UpdateDocumentDefaultVersion`, `ssm:AddTagsToResource`, `ssm:RemoveTagsFromResource` | `arn:aws:ssm:eu-central-1:<ACCOUNT>:document/<name>` for each of the 28 names of section 1 | 14 creates, 14 in-place updates; tags change (`ExpiresReview`) | UNVERIFIED. Known risk: AWS may not support resource-level scoping for `ssm:CreateDocument`; if a live plan/probe proves that (never assumed from a guess), only that one action may be proposed on `Resource: *` in its own statement, and the checker plus the saved plan carry the narrowing for creates. Such a change produces a NEW policy sha256 and is NOT pre-approved by the original review: it must be re-reviewed by the Q-790 reviewer and the Q-816 non-author reviewer BEFORE assignment/use, and the founder may instead rule B impractical under section 7 (recorded limitation, never hidden) |
| 7 | Document read | `ssm:DescribeDocument`, `ssm:GetDocument`, `ssm:ListTagsForResource`, `ssm:DescribeDocumentPermission`, `ssm:ListDocumentVersions` | same 28 ARNs | provider refresh of each targeted document | UNVERIFIED (the exact read set of provider `~> 6.0` per document is not proven by repo code) |
| 8a | Explicit deny belt — service/account actions (`Resource: "*"`) | `ssm:DeleteDocument`, `ssm:ModifyDocumentPermission`, `ssm:SendCommand`, `ssm:StartAutomationExecution`, `iam:*`, `kms:CreateGrant`, `kms:PutKeyPolicy`, `kms:ScheduleKeyDeletion`, `kms:DisableKey` | `*` | the set has no managed policy attached, so explicit Deny is defence in depth; plan has 0 destroy and no IAM, KMS or SSM-command changes; checker refuses non-document changes. NO `s3:DeleteObject` and NO `s3:*` in this statement | UNVERIFIED |
| 8b | Explicit deny belt — bucket-level S3 actions | `s3:PutBucketPolicy`, `s3:DeleteBucket` | `arn:aws:s3:::<state-bucket>` (the state bucket ARN only, NOT object ARNs and NOT `*`) | bucket-level resource types must be bucket ARNs so IAM statement validation is clean; no bucket policy or bucket deletion in this sitting | UNVERIFIED |
| 8c | Explicit deny belt — state object deletion ONLY (lock object deliberately excluded) | `s3:DeleteObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate` ONLY (never the `.tflock` key, never `*`) | defence in depth only (rows 2–4 grant no `s3:DeleteObject` on the state key anyway); lock release needs `s3:DeleteObject` on `.tflock` (row 3) to stay allowed, because explicit Deny overrides Allow | UNVERIFIED |
| 9 | Not granted at all | `ssm:ListDocuments`, any other bucket or key, any other KMS key, any `secretsmanager:*`, `ec2:*`, `rds:*`, `lambda:*` | n/a | not needed by a targeted plan | UNVERIFIED |

Rules for how the policy is used:
- **One row (4a, 4b, 4c, 8a, 8b, 8c included) = one IAM statement (never merge rows with different resources or different Condition keys into one statement).** Build each table row as its own statement with the exact Effect, Actions, Resource and Condition shown. Never attach a Condition that uses `s3:prefix` to an action that does not support it (e.g. `GetBucketVersioning`) — that is why rows 4a, 4b and 4c are separate statements. In particular NEVER put `s3:DeleteObject` into row 8a's `*` Deny or combine rows 8a–8c into one Deny: an explicit Deny overrides every Allow, so `s3:DeleteObject` on `*` would deny deleting `.tflock` and break OpenTofu lock release. Rows 8a, 8b and 8c carry NO Condition, so all three are pasted unchanged into the offline probe copy in section 5a (the probe then proves lock `DeleteObject` allowed and state-key `DeleteObject` denied).
- **Targeted plan only.** The plan is made with `-target=` for the 28 addresses from `agent-roles-plan-check.mjs --print-targets` (script on PR 1037, not merged: until then no target list exists in `origin/main`). An untargeted plan or `-refresh` over the whole stack would need IAM, SNS, EventBridge and association reads that this set does not grant; it would fail closed with AccessDenied. That failure is the correct behaviour, not a reason to widen.
- **Conditions on Allow statements.** Real IAM evaluates them; the offline probe of PR 1044 IGNORES an Allow that carries a Condition (rows 4a and 5 would be "not granted" offline because 4a carries the condition and row 5 may carry the optional alias condition). So the probe is run against a copy of the policy where those conditions are removed (looser) and the live positive test of section 5 covers the real one. Do not paste a Deny with a Condition into the probe input: it applies the Deny without evaluating the condition.
- **Account guard.** Optional condition `aws:PrincipalAccount` = `<ACCOUNT>` is redundant for a set assigned to one account; skip it unless the founder wants it (UNVERIFIED value).
- **Other sitting steps do NOT use this set.** F-c (host role bag write), S10 (`aws-kiorly-profile`, ACM/CloudFront/Route 53) and Q-019 need other permissions. They keep their own profile; the narrow set is used only for the agent-roles steps (consolidated checklist SSO-1 items 1 and 3 of the agent-roles block). Using this set for S10 or F-c would fail by design.

## 3. Duration, time-box and source constraints

| Item | Value | State |
|---|---|---|
| Session duration of the permission set | 1 hour (`PT1H`), as decided in card G-2; estimate for the agent-roles block is 20 to 40 minutes including the reviewer wait (checklist 4.2, ESTIMATE) | UNVERIFIED that Identity Center accepts exactly this for the chosen mechanism |
| Assignment window | assign on the sitting day only, after every readiness predicate of section 4 holds, remove the same day (section 6) | procedural |
| Overrun | if the session expires during the review gate, run `aws sso login` again (a fresh 1 h session while the assignment still exists) and re-plan if the saved plan went stale; do NOT lengthen the set. A stale saved plan is refused by tofu, the safe failure | UNVERIFIED |
| Hard stop | a Deny on `aws:CurrentTime` after the sitting end (`DateGreaterThan`) is an optional belt-and-braces; leave it out of any probe input (section 2). Live-test it | UNVERIFIED |
| Source constraints | MFA: the SSO sign-in itself is the control; an extra Deny with `BoolIfExists aws:MultiFactorAuthPresent=false` is optional. Source IP: a Deny with `NotIpAddress aws:SourceIp` for the founder's egress range is possible but fragile (changing networks, VPN); only if the founder wants it; the value is the founder's and never written in a repo | UNVERIFIED, optional |
| Region | `eu-central-1` only; a Deny with `StringNotEquals aws:RequestedRegion` = `eu-central-1` would also block global calls such as IAM or STS in other endpoints; add `NotAction` exemptions if used | UNVERIFIED, optional |

## 4. Who creates and removes it, and when (founder only)

Do NOT create the set before the sitting is otherwise READY: the coordinator's CP-03 grant is recorded, PR 1037 (checker) is reviewed and merged, the CP-23 step 2 answer is given, the independent plan reviewer is on standby (Q-790), and `<HEAD_SHA>` is named. Creating it earlier wastes it and leaves a dormant credential path.

Two mechanisms, founder's choice (both created through the founder's own SSO administration, in the founder's own session; no agent sees console, file or credentials):

- **B1, temporary Identity Center permission set.** In the IAM Identity Center console (management account, founder's admin access, UNVERIFIED that the founder has it): create a custom permission set, name `kiorly-g2-agent-roles-apply-<YYYYMMDD>`, session duration 1 hour, no managed policy, no customer-managed policy, no permissions boundary, inline policy = the JSON of section 2 (placeholders replaced locally). Assign it to the founder's own user for the TEST account only. Add a CLI profile `<founder-g2-profile>` (SSO role name = the permission set name) in the founder's local config; never share the config. Provisioning delay: wait until the account shows the assignment as provisioned (UNVERIFIED how long).
- **B2, session policy on an existing role.** Assume a founder role with an inline session policy carrying the same statements. A session policy only restricts (it cannot add), needs no standing policy, and nothing remains afterwards. UNVERIFIED: that a suitable assumable role exists for the profile, and that tofu's S3 backend and KMS provider honour the assumed session through `AWS_PROFILE`.
- **B1 is documented first** because the founder's decision text (Option B) describes a permission set. B2 is the lighter variant if the profile can assume the role.

Before assigning, the founder saves the policy JSON to a private temp file, records its sha256 (names only), and sends the sha256 and the placeholder-form JSON (no account id, no key id) to the coordinator for the independent reviewer (Q-790), as in card G-2 evidence item 1. Review of the policy text happens BEFORE assignment. Before any founder interaction is requested at all, queue row Q-816 also requires a non-author procedure review verdict from **codex or deepseek** on the procedure PR carrying this revision (coordinator ORDER 1045Z row 3); a review by kimi on a doc kimi edited for this revision does not count as that non-author verdict.

## 5. Positive and negative authorisation checks (use the probe, then live checks)

### 5a. Offline (agents may run, no AWS, no credentials), after PR 1044 is reviewed and merged
`node scripts/separation/agent-roles-authz-probe.mjs --policies <policies.json> --expectations <expectations.json> [--json]`. Exit 0 all met, 1 mismatch or indeterminate, 2 malformed input.
- `policies.json`: account `000000000000`, one principal `kiorly-g2-founder-set` with `identityPolicies` = the policy of section 2 WITHOUT conditions on Allow statements and without any Deny that has a Condition, `permissionBoundary: null`, plus `resourcePolicies` for the state KMS key only if the founder exports the key policy (otherwise KMS lines return "indeterminate", which never satisfies an expectation: that is the honest result, not a failure of the policy).
- Positive expectations (expect `allow`): `s3:GetObject` and `s3:PutObject` on the state key; `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on the lock key; `kms:Decrypt` and `kms:GenerateDataKey` on the key ARN (needs key policy, else indeterminate); `ssm:UpdateDocument` and `ssm:DescribeDocument` on `kiorly-test-provider-split-rolesplit` and `kiorly-test-provider-split-rolecheck` (the two Q-732 documents); `ssm:CreateDocument` on `kiorly-test-marketplace-split-rolecheck`.
- Negative expectations (expect `deny`): `ssm:DeleteDocument` on every one of the 28; `ssm:UpdateDocument` on `kiorly-test-db-split-append-host-list` and `kiorly-test-db-split-create-db`; `ssm:SendCommand` on any `kiorly-test-*` document; `ssm:ModifyDocumentPermission`; `s3:DeleteObject` on the state key; `s3:GetObject` on any other key of the bucket and on any other bucket; `kms:Decrypt` on a different key id; `iam:CreateRole`, `iam:PutRolePolicy`, `iam:PassRole`, `iam:AttachRolePolicy`; `secretsmanager:GetSecretValue` on `/kx/test/*`.
- The probe prints only expectation ids and verdicts. Record: probe merge SHA, policy sha256, counts met/total, exit code.

### 5b. Live, inside the sitting (founder), read-only or deliberately failing
Prerequisite: `AWS_PROFILE=<founder-g2-profile>`, `aws sso login`, `AWS_REGION=eu-central-1`.
1. G-4 positive (read only): `aws sts get-caller-identity --query Arn --output text` shows the permission-set role (name `AWSReservedSSO_<permission-set-name>_...`), NOT an agent role and NOT the broad SSO admin role; `aws s3api head-object --bucket <state-bucket> --key staging/frankfurt/agent-roles/terraform.tfstate` returns 200 (record `ContentLength`, `LastModified`, `VersionId` if present); then `tofu init -input=false -backend-config="bucket=<state-bucket>"` succeeds; then the targeted `tofu plan` (Q-732 step 3) completes: that plan IS the positive proof for rows 2 to 7 (every KMS and SSM read it performs).
2. Negative, non-destructive only: each command below must print an AccessDenied error. Record the error CODE line only, no ARN, no account id: `aws iam list-roles --max-items 1`; `aws ssm describe-document --name kiorly-test-db-split-append-host-list`; `aws s3api head-object --bucket <state-bucket> --key <any-other-key>`; `aws kms describe-key --key-id alias/<some-other-alias>`; `aws secretsmanager list-secrets --max-results 1`. **Never** run `aws ssm delete-document`, `send-command`, `s3 rm` or anything that would change state as a "negative test": if the policy were wrong it would succeed.
3. Any negative command that SUCCEEDS is an immediate STOP: do not plan or apply, end the session, remove the assignment (section 6), tell the coordinator.

### 5c. After the apply (agents, existing read-only agent routes)
Probe live list of PR 1044 / `Q732_...` section 3 N1 to N10: `kiorly-test-tofu-apply` still denied on the state object and `kms:GenerateDataKey` on the state key; T-11 cannot update documents; prefix confinement for T-08, T-09. Honest limit (card G-2): these prove that the agent roles were not widened; they do not prove how narrow the founder session was. Items of 5a, 5b and section 8 prove that.

## 6. Revocation and cleanup (founder only, same day)

1. Run the post-apply second plan (Q-732 step 6, "No changes") BEFORE revoking, then `aws sso logout --profile <founder-g2-profile>`.
2. B1: in the founder's SSO administration, remove the account assignment, wait for re-provisioning to finish, then delete the permission set. B2: nothing standing exists; just let the session end.
3. Remove the local CLI profile block `<founder-g2-profile>` from the founder's config; delete the private temp directory holding `agent-roles.tfplan`, the plan JSON and the policy JSON (the plan file carries encrypted state data and variable values; never leave it).
4. Confirm with a negative read: `aws sts get-caller-identity --profile <founder-g2-profile>` now fails (UNVERIFIED how fast the role disappears; an already issued credential may live until its expiry of at most 1 h, so do not leave the terminal unattended before it expires).
5. Leave NO standing change: no new agent role, no widened `kiorly-test-tofu-apply`, no edit of `kiorly-test-tofu-apply-guard`, no KMS key policy edit. If any of these appears in CloudTrail event NAMES for the session, it is an incident (mailbox BLOCKER).

## 7. Fallback Option A: only if B is impractical, and the G-3 to G-7 verification list

**Practical test of "B impractical"** (the founder decides, on the day, and records a one-line reason): (i) the founder cannot reach SSO administration or the permission set will not provision within the sitting; (ii) the set fails the same step twice for a missing action that is a code-proven need (not a guess); (iii) CreateDocument cannot be scoped and the founder judges the residual unacceptable. Any of these may justify A; "B is more work" does not. Switching is a recorded decision (register or mailbox line naming the reason and the evidence below). No agent switches it, and card G-2 does not pre-authorize A.

With A the IAM ceiling does not exist, so each of G-3 to G-7 must be independently verified (someone other than the author, not the same Claude session) BEFORE the founder types `apply`. Verification list:

| Gate | What must be true | Independent verifier and evidence | State today |
|---|---|---|---|
| G-3 State scope | Plan is made against `staging/frankfurt/agent-roles` only; the checker (PR 1037) rejects any address outside the 28 named `aws_ssm_document` resources; no state migration in the window | non-author reviewer reads the checker source at its merge SHA, re-runs its test, and confirms the print-targets list equals section 1 | NOT READY: checker not merged |
| G-4 Positive auth test | `sts get-caller-identity` shows the expected TEST identity class; head-object on the state key 200; `tofu init` succeeds | founder reports pass lines; reviewer compares with section 5b item 1 | text only (this file), UNVERIFIED |
| G-5 Negative auth test | After apply, an agent assumes `kiorly-test-tofu-apply`: state head-object still 403 and `kms:GenerateDataKey` on the state key still denied (no widening) | read-only agent (kimi or deepseek), 5c / N1, N2 | NOT READY (post-apply, needs probe PR 1044 or the live commands) |
| G-6 Saved plan | Saved plan in a private temp dir (mode 0700), sha256 recorded, only that file applied, directory removed afterwards | founder lines; reviewer binds the review to the sha256 and `<HEAD_SHA>` | NOT READY until the sitting text is final |
| G-7 Independent plan review | A non-author, non-Claude-author reviewer reads the redacted checker output (addresses, actions, counts, sha; no variable values) before apply and returns APPROVE for that exact sha | Q-790 reviewer, review file with the Q-321 front matter | NOT READY: reviewer not named as standby |

Under A the broader scope of the founder profile is written down as an accepted limitation in the evidence record, with the reason B was not used.

## 8. Evidence list (names, shas, counts, exit codes only)

1. Policy of section 2: sha256 of the placeholder-form JSON and the independent review verdict (before assignment), plus the Q-816 non-author procedure review verdict from codex or deepseek before founder ask.
2. Probe result: probe merge SHA, counts met/total, exit code (5a).
3. Section 5b lines: caller-identity class (role name only), head-object 200 with `VersionId` presence, `tofu init` success, the five AccessDenied code lines.
4. Q-732 sitting evidence: saved plan sha256, checker PASS line (14 add, 14 change, 0 destroy, only `aws_ssm_document`), apply summary, second plan "No changes", sorted list of the 14 new names.
5. CloudTrail event NAMES for the session (founder-run lookup, availability UNVERIFIED): only S3, KMS and SSM actions of section 2; no IAM event, no `DeleteDocument`.
6. Revocation proof: assignment removed, permission set deleted (or B2 session ended), local profile and temp directory removed, post-revocation `get-caller-identity` failure line.
7. Post-apply negatives N1 to N10 (section 5c).

## 9. Readiness (honest)

| Item | State |
|---|---|
| Founder decision B preferred, A conditional | READY (31 Dec decision) |
| Action and resource list derived from code | READY as a derivation; every line UNVERIFIED until a plan and the live checks prove it |
| Q-816 non-author procedure review verdict (codex or deepseek on this revision) | PENDING at revision PR open — REQUIRED before any founder ask (not READY until the verdict file is on `main` bound to the PR head) |
| Policy JSON itself | NOT WRITTEN here on purpose (the founder or coordinator writes it from section 2 after the review of this table, one statement per row; no account id or key id exists in any repo file) |
| Checker (PR 1037) merged | NOT READY |
| Probe (PR 1044) merged | NOT READY |
| Independent reviewer on standby (Q-790), CP-03 grant, CP-23 step 2 answer | NOT READY (per consolidated checklist) |
| Founder can create an Identity Center permission set / assume a role with a session policy | UNVERIFIED |

Non-claims: nothing was created, assigned, planned or applied; no permission-set content was tested; no criterion is marked MET.
Four statuses for this deliverable: implementation = docs BUILT (revision 2 after Q-816 review); TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
