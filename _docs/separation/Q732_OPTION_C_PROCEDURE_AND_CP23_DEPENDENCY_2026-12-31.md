# Q-732 option C procedure and the CP-23 step 3 dependency (31 Dec 2026)
> NAMING NOTE (31 Dec 2026, REG-IDENTITY-CENTER-NAMING): for Identity Center, Option B = narrow temporary founder permission set (preferred), Option A = the fallback (the existing Founder SSO profile with compensating controls G-3 to G-7; earlier called 'Option C'). In this file 'option C' is the Q-732 BLOCKER letter for the founder-authenticated apply: with Identity Center Option B the apply uses the narrow set, with fallback Option A the existing Founder SSO profile. It is not an Identity Center letter. The Q-732 BLOCKER alternatives 'grant the agent role the state' and 'agent uses the admin profile' (refused 30 Dec) are not used.
Docs only. Nothing here was executed: no AWS call, no MFA, no plan, no apply, no credential. Text for the founder to run. Evidence labels: CODE-READ (Clinic `origin/main`), MEASURED-EARLIER (cited from a mailbox file, not re-measured), UNVERIFIED (cannot be known without AWS).
Founder rulings applied: REG-Q732-AGENT-ROLES-APPLY = option C (founder-authenticated, narrowly scoped). CP-23 step 3 approved in principle. Not allowed by those rulings: widening `kiorly-test-tofu-apply`, weakening `kiorly-test-tofu-apply-guard`, widening KMS beyond need, any agent use of the founder admin profile.
Sources: BLOCKER `20261230T0336Z`, ORDER `20261230T0338Z`, `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` (19 add / 17 change / 0 destroy, 36 `aws_ssm_document`; checker merged as PR 1037 on 30 Dec 11:07:57Z, expectation updated to 15 / 14 / 29 by the prep-doc PR and to 19 / 17 / 36 by PR 1117, A7; PR 1099 gave 16 / 14 / 30), `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` items 6 and 7, `AH_C2_C3_Q597_TEST_PAYWEBHOOKINBOX_READBACK_2026-12-30.md`, `infra/tofu/live/staging/frankfurt/agent-roles/*`. `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` is on `origin/main`; this file does not duplicate it; the run sheet in the prep file is the base and this file only adds what that file lacks.

## 0. The decision in one paragraph

Q-732 (2 documents) is a strict subset of CP-23 step 3 (36 documents). Both need the same thing: a principal that can read and write the agent-roles state (bucket `kiorex-tofu-state-staging-euc1`, key prefix `staging/frankfurt/agent-roles/`, client-side KMS alias `alias/kiorex-tofu-state`) and update SSM documents. The apply role cannot (guard deny, MEASURED-EARLIER). So the founder applies ONE saved plan of the 36 documents, in ONE SSO sitting. Agents then do everything else (Provider grant, rolecheck, Q-597 re-read) with the roles they already have, in the already-granted TEST window. No IAM policy, boundary, trust or KMS policy changes. Recommended: do not apply a 2-document plan alone, because it would force a second sitting for CP-23 step 3 with the same cost.

## 1. Option C procedure (founder runs; never executed here)

### 1a. What is applied
- Stack: `infra/tofu/live/staging/frankfurt/agent-roles` at the Clinic `origin/main` head SHA that the coordinator names in the grant (placeholder `<HEAD_SHA>`). Resource type: `aws_ssm_document` only.
- Q-732 documents (both in-place updates): `kiorly-test-provider-split-rolesplit` (`provider_split_rolesplit`) and `kiorly-test-provider-split-rolecheck` (`provider_split_rolecheck`). Content carries the Q-436 revoke (apply.sql section 6c; check.sh `j09` expects 42501, `r27` expects 42883; CODE-READ).
- CP-23 step 3 documents: the other 15 in-place updates and the 19 additions (13 `kiorly-test-marketplace-split-*`, 6 `kiorly-test-platform-split-*`) listed in the prep file section 1a/1b. Total 19 add, 17 change, 0 destroy.
- Not applied: any `aws_iam_*`, KMS, bucket, SNS, association, role, policy or boundary resource. `main.tf` is unchanged since the 26 Dec state write (CODE-READ).

### 1b. With which profile
- The founder's own SSO profile, named `<founder-sso-profile>`, region `eu-central-1`. It is the profile that the founder already uses for privileged steps (checklist item 7). It is NOT given to any agent, NOT exported into an agent shell, and its credentials are never pasted or screenshotted.
- UNVERIFIED: that this profile may do all of: `s3:GetObject/PutObject/DeleteObject` on the state key and its `.tflock` object; `kms:Decrypt` and `kms:GenerateDataKey` on `alias/kiorex-tofu-state`; `ssm:CreateDocument`, `UpdateDocument`, `UpdateDocumentDefaultVersion`, `DescribeDocument`, `GetDocument`, `ListTagsForResource`, `AddTagsToResource`, `RemoveTagsFromResource`; `sts:GetCallerIdentity`. deepseek measured that the default profile can READ the state object (MEASURED-EARLIER); write, lock and KMS use are not measured. Step 1 below tests the read side before any plan.
- Optional hardening (founder choice, UNVERIFIED feasibility): assume the founder role with an inline session policy that allows only those actions on only: the state key prefix, the key alias above, and SSM document ARNs matching `kiorly-test-*-split-*` (plus the two other `db-split` documents if the plan shows them; it must not). This gives "narrowly scoped" at the IAM level without changing any standing policy. If the founder skips it, the narrowing is enforced by the saved plan, the checker and the independent review (sections 4 and 5).

### 1c. Two documents, and what the saved plan must show
- The two Q-732 documents must appear as `update` (in place), never `replace`, never `delete`.
- Saved plan, checked by the checker: exactly 36 `aws_ssm_document` changes, 19 `create`, 17 `update`, 0 `delete`, no resource of any other type, no import, no moved state, plan complete and not errored.
- Provider checks that a reviewer reads in the sanitized plan JSON: `provider_split_rolesplit.content` contains the section 6c revoke and no `DROP`; `provider_split_rolecheck.content` contains `j09` with `42501`; the embedded sha256 constants match the files at `<HEAD_SHA>` (a reviewer recomputes them from the repository, section 5).

### 1d. Exact sitting order (one sitting, all founder-run)
Placeholders only; no values in this file. The base commands are the prep file section 4; the delta is marked NEW.
0. `aws sso login --profile <founder-sso-profile>`; export `AWS_PROFILE`, `AWS_REGION=eu-central-1`; `aws sts get-caller-identity --query Arn --output text` shows the SSO role ARN (not an agent role).
1. NEW, read only: `aws s3api head-object` on the state key: record `ContentLength`, `LastModified` and `VersionId` if the bucket is versioned (needed for rollback, section 4). Also confirm no lock object exists. If this call is denied, STOP: the profile cannot be used for option C, nothing changed.
2. CP-23 step 2 (item 6, read only): the founder reads the private T-11 policy files and answers one line `prefix covers` or `prefix does not cover` for BOTH `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`. If "does not cover": STOP. Do not plan or apply. This is the only fact that can make step 3 pointless, so it comes first. (Q-732's two documents sit under the existing `kiorly-test-provider-split-*` prefix and do not depend on this answer.)
3. Plan (no change yet): `tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1"`, set the four `TF_VAR_*`, `tofu plan -input=false -lock-timeout=60s -out=agent-roles.tfplan $TARGETS` with `TARGETS` from `agent-roles-plan-check.mjs --print-targets`, then `shasum -a 256 agent-roles.tfplan`, `tofu show -json`, then the checker. Expected: `PASS agent-roles plan: 19 add, 17 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64 hex>` (and `targets=36`; zsh-safe array or `${=TARGETS}`, see prep file section 4 step 3).
   - Reuse the previous `TF_VAR_review_date` if known: a new date changes the `ExpiresReview` tag of every targeted document; the checker counts that as the same 17 in-place changes, but an untargeted plan would show IAM tag changes. Always use the targeted plan.
4. NEW, review gate inside the sitting (no second login): the founder sends the coordinator the checker output (names, actions, counts, plan sha256 only; see section 5 for what may be shared). The independent reviewer returns APPROVE for that exact `plan-sha256` and `<HEAD_SHA>` in the mailbox. The plan is read only, so the SSO session simply stays open (session lifetime UNVERIFIED; if it expires, run step 0 and a fresh plan; a saved plan is bound to the state serial, so a changed state makes it stale and tofu refuses it, which is the safe failure).
5. Apply only on checker PASS plus the APPROVE: `tofu apply -input=false agent-roles.tfplan`; `echo "apply exit=$?"`. Expected `Apply complete! Resources: 19 added, 17 changed, 0 destroyed.`
6. NEW, same session, no extra auth: a second `tofu plan` with the same targets and inputs. Expected "No changes". This proves state and the live documents agree and gives agents their only evidence that nothing drifted (agents cannot read this state).
7. Optional in the same session: the Q-019 host read from the prep file. `aws sso logout`.
8. Founder sends: plan sha256, checker PASS line, apply summary line, "No changes" line, the sorted list of the 19 new names. Nothing else.

**P2 statement-logging gate (coordinator ruling `20261230T1621Z`; hard).** The inert CP-23 step 3 apply (36 SSM documents, sends no password) may proceed with the P2 read recorded NOT MET. **No password-setting document runs with `action=apply` until postgres starts with `log_min_duration_statement=-1` and the P2 reads pass** — this covers B1/B2 `marketplace-split-rolesplit`, `platform-split-rolesplit` and `provider-split-rolesplit` (Q-732 step E). The sitting read runs in `-d postgres` (the `kiorly_marketplace` database does not exist yet); after `kiorly-test-db-split-create-db` creates it, repeat the P2 read in `-d kiorly_marketplace` before any password-setting apply (`CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` Step 2b and standalone "Second P2 read"). The `pg_db_role_setting` audit fails closed: any row naming a logging or pgaudit setting (`log_statement`, `log_min_duration_statement`, `log_min_duration_sample`, `log_transaction_sample_rate`, `log_min_error_statement`, `log_duration`, `pgaudit*`) for any database or role is a STOP; it prints setting names only. Dropping the workspace compose `-c log_min_duration_statement=500` flag is a separate reviewed workspace change; no config is changed by this procedure.

## 2. Dependency graph: acyclic, one sitting

Nodes: A = PR 1037 (checker) reviewed and merged; B = coordinator grant (CP-03 window, `<HEAD_SHA>`, host lock free, 12 GiB free); C = CP-23 step 2 prefix answer; D = founder apply of the saved plan (this is Q-732 option C AND CP-23 step 3); E = Provider grant `rolesplit action=dry` then `action=apply` (agents, T-11, TEST window); F = `rolecheck view=all` (agents, T-11); G = Q-597 re-read recorded (attach to the AH-C2 manifest waits Q-383); H = CP-23 step 3 result: the 19 new documents exist; I = B1 opens (CP-03 GRANT after C and D).

Edges: A to D; B to D; C to D (only for the 19 new documents, see below); D to E; E to F; F to G; D to H; C and D to I. Q-732 is the sub-arrow D to E to F. Q-597 depends on D (documents) and E (grant) only; D does not depend on G. CP-23 step 3 does not depend on Q-732 completing, because D IS Q-732's apply. No node depends on a later node: topological order A, B, C, D, then E, F, G and H, I in parallel.

Circularity checked and absent:
- "The apply route needs the apply role, which needs the grant, which is what Q-732 delivers": removed by option C, because D uses the founder principal, not `kiorly-test-tofu-apply`.
- "Q-597 needs Q-732, Q-732 needs the same founder session as CP-23": same session, one node D, no loop.
- "CP-23 step 3 needs the T-11 prefix, step 2 needs access to T-11 policy files": step 2 is a read of private files, needs no AWS, comes before D.
- One subtle edge: the prefix answer C is not needed for the 2 provider documents, so if C says "does not cover", D can still run as a 2-document plan (checker with `--loose-counts` is NOT acceptable for that: re-derive the expected set and the targets, then re-review). That fallback is a second plan, not a second sitting.

ONE founder SSO sitting covers Q-732, CP-23 step 2, CP-23 step 3, and optionally Q-019. Order inside the sitting: 0 login, 1 state read test, 2 prefix answer, 3 plan and checker, 4 review gate, 5 apply, 6 no-change plan, 7 Q-019, logout. After the sitting no founder credential is needed for E, F, G, I (coordinator side).

Agent follow-up after D, with the existing agent route (UNVERIFIED how the T-11 session is started today: deepseek used an `assume.sh` helper for T-01 and Q-597 was run in a coordinator window, MEASURED-EARLIER; this file does not claim a new route): T-11 `kiorly-test-provider-split`, session prefix `kx-psplit-`, 1 h. E: `rolesplit action=dry`, read the output, then (only after the P2 statement-logging gate above passes, `log_min_duration_statement=-1`) `action=apply` (idempotent for the 6c revoke per the SQL comment, CODE-READ; whole-document idempotence UNVERIFIED, hence the dry run first). F: `rolecheck view=all`. G: record in a mailbox ANSWER with command ids (host label only).

## 3. Least-privilege validation (agents run after apply, no founder credentials)

All with existing agent sessions, TEST only, outputs by exit/SQLSTATE and names. Each case lists principal, action, expected, and whether it is UNVERIFIED today. Where a result is "denied", the exact AWS error text is the evidence; an unexpected "allowed" is an immediate STOP and a mailbox BLOCKER.

| # | Principal | Action | Expected |
|---|---|---|---|
| P1 | T-11 `kiorly-test-provider-split` | `ssm send-command` `kiorly-test-provider-split-rolecheck view=all` | allowed; `j09` denied 42501, `r27` pass, `failures=0` (MEASURED target; today `j09` is allowed) |
| P2 | T-11 | `ssm send-command` `kiorly-test-provider-split-rolesplit action=dry` | allowed; transaction rolled back; revoke visible in the dry output |
| P3 | T-11 | `ssm send-command` `kiorly-test-platform-split-rolesplit` and `kiorly-test-marketplace-split-rolecheck` with the read/dry parameters only | allowed iff step 2 said "covers" (UNVERIFIED until then). Never run a document with an apply action as a test |
| P4 | T-11 | `ssm describe-document` / `get-document` on `kiorly-test-provider-split-rolecheck` | shows document version at least 2 and the `j09`/42501 content (UNVERIFIED that T-11 has `ssm:GetDocument`; if denied, P1 itself proves the content) |
| P5 | any DB role `kiorly_provider_jobs` (inside rolecheck) | SELECT on `PayWebhookInbox` | denied 42501 (`j09`); INSERT `j08` still denied 42501 |
| N1 | T-01 `kiorly-test-tofu-apply` | `aws s3api head-object` on the agent-roles state key | still 403 (guard unchanged; proves option C did not widen it) |
| N2 | T-01 | `kms:GenerateDataKey` on `alias/kiorex-tofu-state` (via `tofu init` in a temp copy, read only) | still denied by `kiorly-test-tofu-apply-guard` |
| N3 | T-11 | `ssm update-document` / `create-document` / `delete-document` on any `kiorly-test-*` document | AccessDenied (T-11 may run documents, not edit them) |
| N4 | T-11 | `ssm send-command` with `kiorly-test-db-split-read` (T-08 prefix) or `AWS-RunShellScript` | AccessDenied (prefix confinement) |
| N5 | T-08 `kiorly-test-db-split` | `ssm send-command` `kiorly-test-marketplace-split-rolecheck` | AccessDenied (names outside `kiorly-test-db-split-*`) |
| N6 | T-09 `kiorly-test-host-triage` | `ssm send-command` `kiorly-test-platform-split-migrate` | AccessDenied |
| N7 | T-05, T-07, T-12 (any one) | `ssm send-command` any new `*-split-*` document | AccessDenied |
| N8 | T-11 | `s3api get-object` state key; `iam:*`; `sts:AssumeRole` of another role | AccessDenied (ACCESS_MODEL: no chaining, no IAM) |
| N9 | any agent | use the founder profile / any role not in the stack | not available; if a session shows an SSO admin ARN in `sts get-caller-identity`, STOP and report |
| N10 | T-11 | run `kiorly-test-marketplace-split-b2-install` with the default (zero-pin) parameters, `mode=dry` only if the document has a dry mode (CODE-READ the document first; skip if not) | refuses fail-closed (zero pin); do not run an apply mode |

Evidence rules: each result is recorded with role, session name prefix, UTC time, command id, document name, exit/SQLSTATE; no instance id, account id or secret value. Results of P1 attach to Q-597 and the AH-C2 manifest (after Q-383). The "IAM unchanged" claim rests on the saved plan JSON (no IAM resource), the checker, the post-apply no-change plan (founder step 6) and N1 to N9; agents cannot read IAM policy text, so a direct policy diff is UNVERIFIED and is not claimed.

## 4. Rollback and recovery

| Situation | Action | Who |
|---|---|---|
| Step 1 or 2 fails/denied | Stop. Nothing changed. | founder |
| Plan or checker STOP | Do not apply. Delete `agent-roles.tfplan` and the JSON. Send the names-only output; coordinator re-derives expectations. | founder, coordinator |
| Saved plan stale (state serial moved) | Tofu refuses it. Re-plan, re-check, re-review. | founder |
| Apply fails midway | Read the error; partial apply possible (documents are independent). Re-plan with the same targets: the checker now sees fewer adds/updates, so its count check will STOP; re-derive the expected counts from the apply log, get a new APPROVE, then apply. Never `-lock=false`. A stuck lock: `tofu force-unlock <lock-id>` only by the founder after confirming no other run. | founder |
| Applied but a new document version misbehaves | The 17 in-place updates created new SSM document versions; the previous version is kept. Revert the default with `aws ssm update-document-default-version --name <doc> --document-version <N-1>` (founder only; T-11 cannot). Then fix source and re-plan; do not leave state and live documents diverged (state records the newer version, so the next plan will show a change: acceptable, reviewed). | founder |
| New documents should go away | Leaving them is the rollback: they are inert until invoked. A destroy is a separate founder decision; the checker refuses any delete. | founder |
| Provider grant (E) wrong | `rolesplit action=reverse` (returns ownership, removes LOGIN, never DROP); then rolecheck again. | agents, T-11 |
| State damage | Use the `VersionId` recorded in step 1 (UNVERIFIED that bucket versioning is on; step 1 tells). Restore is founder-only. | founder |
| Credential concern | End the SSO session; the founder principal is the only one involved; agents never held it. | founder |

## 5. Independent plan review checklist (non-author, non-Claude; risk 3, treat as 4)

Reviewer receives: `<HEAD_SHA>`, the checker output and plan sha256, a sanitized plan JSON (founder replaces the account id with `<ACCOUNT>` and strips tags values; plan JSON can contain account ids and ARNs and must not go to a public location), and the PR 1037 merge SHA. The reviewer never receives credentials, state, or private policy folders.
1. Checker (PR 1037) was independently reviewed and merged before this plan; the merge SHA is at or before `<HEAD_SHA>`.
2. `<HEAD_SHA>` equals Clinic `origin/main` at the grant time; the saved plan was made from that checkout (founder states `git rev-parse HEAD`).
3. Resource list: exactly 36 names, all `aws_ssm_document`, equal to the checker's allowlist, equal to the prep file section 1a/1b. Any other type or name: REJECT.
4. Actions: 19 create, 17 update, 0 delete, 0 replace; the two Q-732 documents are `update`.
5. No `aws_iam_*`, `aws_kms_*`, `aws_s3_*`, `aws_sns_*`, `aws_ssm_association`, role, policy, boundary or trust change; no import, no moved block; plan complete, not errored.
6. Content spot checks recomputed from the repository at `<HEAD_SHA>`: sha256 of every embedded script/SQL in the 36 documents matches the pins in the plan; `rolesplit` contains section 6c and no `DROP`; `rolecheck` contains `j09` 42501 and `r27` 42883; the two zero-pin documents (`mp_b2_install_sha`, `pk_migrate_sha`) still carry zero pins (inert).
7. Tags: only `ExpiresReview` differs from the previous values, and it equals the `review_date` the founder states.
8. Permission invariants unchanged: no new principal, no widened `Resource`, no changed boundary; guard still denies the state bucket and KMS key for T-01 (N1, N2 after apply).
9. Plan sha256 in the review equals the sha256 the founder applies; the review is bound to `<HEAD_SHA>` and the plan sha; any re-plan means a new review.
10. Review file carries the five review front-matter fields (Q-321), verdict APPROVE or CHANGES_REQUESTED, and states what was NOT checked (private policy text, live state, SSO profile permissions).

## 6. READY vs NOT READY

| Predicate | State | Evidence |
|---|---|---|
| Founder ruling option C | READY | Founder approval relayed in this task; register row REG-Q732-AGENT-ROLES-APPLY to be set Approved by the coordinator (not done here) |
| Source carries Q-436 revoke and check expectations | READY | CODE-READ `providersplit-roles-apply.sql` 6c; `providersplit-roles-check.sh` lines 95 and 113 |
| Expected plan set (19/17/0, 36 documents; includes `marketplace_split_b4_verify` from PR 1056) | READY as derivation, UNVERIFIED as plan | prep file section 1; only a real plan confirms |
| Checker script and test | MERGED (not run against a real plan) | merged as Clinic PR 1037 (30 Dec); expectation 19 add / 17 change / 36 targets (PR 1099 gave 30 by adding `platform_split_rolecheck`; the 36 comes from PR 1117, A7) |
| Founder SSO profile can read/write state, use KMS key, update documents | UNVERIFIED | only default-profile READ of the state object is MEASURED-EARLIER; step 1 and 3 are the test |
| CP-23 step 2 prefix answer | NOT READY | needs the founder's read of private T-11 files |
| Window grant CP-03, host lock free, at least 12 GiB, `<HEAD_SHA>` named | NOT READY | none recorded |
| Independent reviewer assigned for the saved plan | NOT READY | none named; kimi or cursor would qualify (non-Claude, non-author) |
| Bucket versioning on the state bucket | UNVERIFIED | step 1 reports it |
| SSO session length enough for the in-sitting review gate | UNVERIFIED | |
| T-11 agent session start route for E, F | UNVERIFIED here | Q-597 readback of 30 Dec shows an agent-run window exists (MEASURED-EARLIER) |
| Agents' negative tests N1 to N10 | NOT READY (post-apply) | need D done |
| Q-732 | stays BLOCKED until D is applied and F is MEASURED | do not claim Q-436 applied |

Non-claims: no plan or apply ran; nothing is MET; no criterion changed; the counts remain code-derived.
