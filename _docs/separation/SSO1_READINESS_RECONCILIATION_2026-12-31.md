# SSO-1 readiness reconciliation (31 Dec 2026, rebuilt from Clinic origin/main)

Author: `claude-kiorly-master`. **Docs only.** No AWS call, no founder credential, no secret read, no plan or state read, no apply, no flag or gate change. Every command named here is text for the founder; nothing was executed. **No founder attendance is requested.**

Supersedes for SSO-1 the earlier `SSO1_ADM2_READINESS_RECONCILIATION_2026-12-31.md` (its S3 and S4 rows and several "open" PRs are now merged; it stays as history, ADM-2 content there is unchanged).

Basis: Clinic `origin/main` `e47cc7966` (fresh worktree), `gh pr view` reads of the PRs below, `_docs/agent-queue/WORK_QUEUE.md` rows Q-816, Q-821, Q-732, Q-795, Q-791, Q-790, Q-788, Q-817, Q-818, Q-793, Q-794, Q-815, Q-782, Q-613/615/616, Q-449, Q-383, Q-819, the CP-23 doc (PR 1041), the G-2 procedure (PR 1051), the S4 policy builder (PR 1065), `FOUNDER_ACTION_CHECKLIST_2026-12-30.md`, the register `FOUNDER_PENDING_DECISIONS.md`, and a mailbox grep for newer answers on Q-613/615/616, the designated TEST environment, Q-790, Q-818 (none found newer than the cards). Labels: MEASURED (read in this session), CODE-READ (file on main), LOCAL_VERIFIED (test run reported by a reviewer, not re-run here), UNVERIFIED (needs AWS, the host, or the founder).

## 0. Verdict

| | |
|---|---|
| **SSO-1** | **NOT READY** |
| Remaining prerequisites | **15**: 11 agent-completable now (P1 to P11), 1 same-day coordinator reading at READY time (P12), 3 founder-only (F1 to F3) |
| Sub-parts | CP-23 step 2 read: READY AS TEXT. F-c steps 1 to 3: READY AS TEXT (step 1 is the capability check). CP-23 step 3 + Q-732: NOT READY (P1, P5, P6, P7, P12, F1). S10: NOT READY (P4, P5, F-runs). S04: NOT READY (F2, F3, P11). S11 transport: NOT READY (P10) |

Merged since the last reconciliation (MEASURED, `gh pr view`): Clinic 1041 (`5ca1feb5`), 1051 (`8d78c044`), 1065 (`7b49e25a`), 1061 (`f4f002aa`, Q-795), 1063, 1066 (Q-383 C04 rev 2), 1054, 1048, 1047, 1044, 1039, 1037; Marketplace 752 (`531602fa`); backend-components 276 (`a421d52c`); Provider-services 205 (`fb755cb0`). Still open: workspace 660 (draft, head `670fe9b8`), Clinic 1062 (draft, CHANGES_REQUESTED), Marketplace 753.

## 1. Per-step reconciliation

Common rules: TEST only, LIVE untouched, the founder authenticates personally, no value (account id, bucket, ARN, key, secret, policy body) in chat, repo, mailbox or log; stop at the first non-expected reading and report names and counts only.

| Step | Prerequisite and current status (evidence) | Agent can still complete without the founder? | Founder-only | Exact verification the founder session must produce | Recovery / rollback |
|---|---|---|---|---|---|
| **0 Identity and window** | CP-03 window grant, deploy lock free, at least 12 GiB free, Q-019 `view=host` memory read: all same-day by design. UNVERIFIED (last disk 11.02 GiB, memory below the 600 MB floor, both stale). | Coordinator records the same-day readings in the READY ANSWER (P12) | Authentication (class D) | `aws sts get-caller-identity --query Arn --output text` shows the expected identity class (under option B a role beginning `AWSReservedSSO_kiorly-g2-agent-roles-apply-`) | `aws sso logout`; nothing created yet |
| **1 G-2 Option B permission set** | Procedure on main (PR 1051, MEASURED merged, reviews 218 and 219 APPROVE, deepseek APPROVE at `de8c250e`). S4 policy builder and linter on main (PR 1065, reviews 156/157 APPROVE, `ca8feec5...c47b`, 29 names, `--probe` 62/62 reviewer-reported = LOCAL_VERIFIED). **The policy is NOT applied to AWS** (UNVERIFIED, none made). Section 9 of the procedure still reads "Q-816 review PENDING" (stale). | Yes: refresh section 9 (P8). Policy JSON sha256 is reviewer-measured; one more independent hash read against the founder's file is a sitting step, not a prerequisite | Create and assign the set in Identity Center; whether the founder can do so at all (F1, S5) | Section 4.0 pre-creation readbacks (`new_role_admitted`) give the stated booleans; the policy file's sha256 equals the reviewed `ca8feec5...c47b` plus the appended `DenyAfterSittingEnd`; `get-caller-identity` as in step 0 | Procedure section 6: remove assignment, delete set, `aws sso logout`, delete the temp dir. Fallback option A only if B is impractical and G-3 to G-7 are independently verified (section 7) |
| **2 CP-23 step 2 prefix check** (T-11 policy prefix, read only) | Text ready (PR 1041 merged). Only predicate: the sitting exists. | Nothing to prepare | Reads the private policy and answers one line | Chat line "prefix covers" for both `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`; the coordinator records it with the head SHA | Nothing changed. "Does not cover": B1 stays closed, a policy change becomes a new decision |
| **3 G-4 / G-5 authorisation tests** (Q-788) | Offline probe PR 1044 merged. Command block in procedure section 5b. Queue row Q-788 still OPEN (pre-apply half not marked DONE). | Yes: deepseek verifies the block against the probe and marks the pre-apply half DONE (P6) | Runs the live block | head-object on the agent-roles state object 200 (record VersionId presence), `tofu init -input=false` exit 0; then five deliberately failing reads give five AccessDenied code lines | Any positive failure: stop. Any negative success: STOP, revoke the set, tell the coordinator |
| **4 CP-23 step 3 plan, review, apply** (agent-roles, Q-732 option C) | Checker PR 1037 and 29-name update PR 1041 merged. Register: REG-Q732-AGENT-ROLES-APPLY APPROVED (option C), EXECUTION_PENDING (CODE-READ register line 468). Q-732 queue row still BLOCKED. Expected plan 15 add, 14 change, 0 destroy, only `aws_ssm_document` is CODE-DERIVED, not a plan. No independent plan reviewer named (Q-790 OPEN). No mailbox ANSWER recording the ruling with a head SHA (CP-23 doc predicate 2). | Yes: name the reviewer and brief them with the Q-790 checklist (P1); record the ruling (P7); update Q-732 to "founder run pending" with evidence (P7) | `tofu plan -out`, checker, `sha256sum`, `tofu apply <saved plan only>` | Checker prints `PASS agent-roles plan: 15 add, 14 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64-hex>`; reviewer APPROVE bound to that sha256 and the head SHA BEFORE the apply; apply exit 0, 0 destroyed; second plan `No changes.` | Documents are inert until a coordinator window invokes them; `tofu apply` of the previous state version (state VersionId from step 3; bucket versioning UNVERIFIED) or leave unused; never run a document with `action=apply` |
| **5 Revoke the set** | Procedure section 6. | Coordinator confirms CloudTrail shows no IAM event names from the session (read only, afterwards) | Removes assignment and set | `get-caller-identity --profile <founder-g2-profile>` fails after revoke | If revoke fails: incident BLOCKER, escalate |
| **6 Q-788 post-apply half** | Waits for the apply. | Yes, after step 4: agents re-test that `kiorly-test-tofu-apply` is still 403 on the state object and still denied `kms:GenerateDataKey` | none | Two denial lines by the existing read-only agent route | n/a (read) |
| **7 F-c (register `kiorly-clinic`, bag, row)** | Commands `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md` Steps 1 to 3 ready. REG-FC-HOST-ROLE-BAG APPROVED_WITH_CONDITIONS (step 1 is the capability check; never broaden automatically). Q-818 create-only proposal on main (docs BUILT) but **no independent review verdict found** and Q-818 is OPEN. Open finding S18: steps 2 and 4 READ the bag, a create-only principal cannot. Step 4 (signed snapshot readback) needs the snapshot route: Marketplace 752, BC 276 merged, **workspace 660 still draft**, no deploy (route 404 until then, UNVERIFIED today). Q-795 read path merged (PR 1061). | Yes: review of Q-818 (P2), ruling on S18 (P3), finish the snapshot chain (P9) | Runs the host shell commands | Step 1 last line `product registration kiorly-clinic: created` (or `exists`); Step 2 four booleans true; Step 3 count 1, active true; Step 4 readback shows `launchLocked: true`, `gateSatisfied: false` (label MEASURED) | Bag and row are create-only, `registerProduct` never overwrites; half-created bag = founder-admin delete and re-run. **Denied: record action name and role NAME only, no retry, no broadening; coordinator applies Q-818 P1 after a class D decision** |
| **8 S10 secret `/kx/test/sites` and 11-add edge apply** | Runbook Q-817 (deepseek APPROVE on the earlier text; F1 to F3 folded in later, so the APPROVE binds to the previous hash; **non-author re-read pending**, P5). Checker PR 1039 merged (11 creates, 0 change, 0 destroy, 0 replace). REG-S10-SECRET-COST APPROVED_WITH_CONDITIONS (about USD 0.40 per month, ESTIMATE; NOT_STARTED; no value in GitHub, logs or mailbox). **Q-613, Q-615, Q-616 all OPEN** (proposals exist; no ruling). Q-791 founder reconcile read OPEN. Post-apply checker PR 1040 closed, none exists. | Yes: rulings (P4), re-read (P5) | Reconcile read, secret creation, plan, apply | Reconcile: `0 add, 0 change, 0 destroy` for `kiorly.sites` and `tofu state list` shows exactly the 5 applied instances (Q-791, agent checks the pasted counts only); secret name printed, shape check passes; plan `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=<64-hex>`, reviewer B1 to B9 APPROVE before apply; apply `11 added, 0 changed, 0 destroyed` | Instant `KX_SITES_ROUTE=off`; ordered targeted destroys from `FOUNDER_APPLY_COMMANDS.md`; delete the secret per the runbook cleanup (pending-deletion wording, finding F3). A 16-add plan means the wrong state bucket: stop |
| **9 S11 transport J2** (REG-S11-G5-TRANSPORT: J2 first, J1 second, J3 NAT NOT approved) | Allow-list PR 1047 and journey guard 1049 merged. **J2 runner path is not implemented**: Q-815 OPEN, the J2' design rev 1 was CHANGES_REQUESTED by kimi (B1 to B3); the queue note "founder class D choice needed" is stale because the register already records Option A / J2 as APPROVED_WITH_CONDITIONS. | Yes (P10) | Nothing in SSO-1 itself; the transport gates the S11 journey and ADM-2 | A merged PR with positive and negative authorisation tests and an independent APPROVE at the head, LIVE untouched | Revert the PR; flag stays `LAUNCH_LOCKED` |
| **10 S04** | Applicant seed merged (1042, 1043, 1045, 1049, 1050, 1054). **Designated TEST not named** (REG-AHC2-DESIGNATED-TEST-ENV PENDING APPROVAL, class D; card on main). Q-782 pre-reads (Demo function `CodeSha256`, handler, `applicantStatus`, `GetFunctionConfiguration`) need AWS reads no agent role has (offline preflight PASS only). Equivalence tool PR 1062 draft, CHANGES_REQUESTED, no fix push. | Partly (P11) | Name the environment (F2); the AWS reads (F3); reviewer MFA enrolment | `applicantStatus` PENDING before and VERIFIED with `reviewerMfaEnabled:true` after; equivalence record bound to the designated environment | `founder-s04-reviewer.sh retire` |

## 2. Authentication grouping (fewest sessions)

| Moment | Covers |
|---|---|
| 1 `aws sso login` under the narrow set (option B) | steps 0 to 5; one hour, a fresh login inside the same assignment if the review waits, never a longer set |
| 2 `aws sso login` with the founder's own profile | steps 8 (and the reconcile read); merges into moment 1 if the logins coincide (UNVERIFIED) or under option A |
| 3 host shell (privileged operator, TEST host) | step 7 and the Q-019 `view=host` read; not an AWS login |
| 4 reviewer authenticator enrolment | step 10 only, and only if S04 stays in this sitting |

## 3. Remaining prerequisites and owners (NOT READY)

Agent-completable now (class A to C; none needs the founder):

| # | Prerequisite | Owner | Concrete next task |
|---|---|---|---|
| P1 | Independent plan reviewer named and on standby (Q-790, G-7) | coordinator names, **kimi** reviews | Name kimi (non-author of 1037, 1039, 1051, 1065, 1041); kimi acknowledges the Q-790 redacted-output checklist. Binding to a sha256 and head SHA happens at the sitting |
| P2 | Q-818 create-only proposal independently reviewed | **kimi** (not the author) | One APPROVE or CHANGES_REQUESTED verdict ANSWER on `FC_STEP1_CREATE_ONLY_PROPOSAL_PREP_2026-12-31.md`, covering the policy text in placeholder form |
| P3 | S18 ruling: who reads the bag in F-c steps 2 and 4 | **coordinator** (class A/C; class D only if it widens a role) | Record "readback by the host runtime role (UNVERIFIED) or variant P2" in the register; claude edits the commands file if the choice changes steps 2 and 4 |
| P4 | Rulings Q-613, Q-615, Q-616 | **coordinator** | Accept the proposals of `20261230T0326Z` (unmonitored stack topic for the 11-add apply; unknown-host 404 for `www`/`mail`; KMS-state migration as a separate reviewed change or SSE-S3 with controls and post-apply signing-key rotation); record in the register; Q-613's variant adds a destroy and stays outside the 11-add apply |
| P5 | Q-817 runbook re-read bound to the current text | **deepseek** | One-line non-author APPROVE on the current runbook sha256 (the earlier APPROVE binds to `44ba8dea...1713`) |
| P6 | Q-788 pre-apply half closed | **deepseek** | Run the offline probe against the section 5b block, mark the pre-apply half DONE in the queue, leave the post-apply half OPEN |
| P7 | Ruling record "founder applies via option C, Q-732 subsumed in CP-23 step 3, option B set" | **coordinator** (claude drafts) | One mailbox ANSWER citing REG-Q732-AGENT-ROLES-APPLY and REG-G2-PERMISSION-SET and the head SHA; move Q-732 from BLOCKED to "founder run pending" |
| P8 | Refresh procedure section 9 (Q-816 verdict "PENDING" is stale) and add a pointer to this file | **claude** | Docs-only PR after this one |
| P9 | Snapshot chain for F-c step 4 and Q-795 readback | **deepseek**, review kimi | Undraft and merge workspace 660 after an independent review bound to `670fe9b8` or its new head; platform image release; TEST deploy in a coordinator window; scratch run 200 for the synthetic key and 4xx for an unknown key |
| P10 | G5 J2' implementation (Q-815) | **kimi** implements, **deepseek** reviews | J2' rev 2 fixing B1 to B3, then the PR with positive and negative authorisation tests; correct the stale "class D choice needed" note in the row |
| P11 | S04 equivalence tool PR 1062 owner fix (Q-862 family) | **claude** | Push the fix for the open CHANGES_REQUESTED findings and request a re-review bound to the new head; only needed if S04 stays in SSO-1 |

Same-day, at READY time:

| # | Prerequisite | Owner |
|---|---|---|
| P12 | CP-03 grant, deploy lock free, at least 12 GiB free, memory, no state lock object, head SHA and `TF_VAR` inputs prepared (no values in repo), all measured on the day | coordinator, recorded in the READY ANSWER |

Founder-only (class D to G; the founder is asked nothing by this file):

| # | Item | Why only the founder |
|---|---|---|
| F1 | One-line chat answer: can the founder create an Identity Center permission set and assign it (S5)? | Only they know; if no, fallback A needs section 7 verified |
| F2 | Name the designated TEST environment (REG-AHC2-DESIGNATED-TEST-ENV, class D; coordinator recommends A with an independent equivalence record) | Class D decision. If not named, S04 moves out of SSO-1 |
| F3 | Q-782 AWS reads (Demo `CodeSha256`, env key names, `applicantStatus`) | No agent role grants them; needs F2 first |

Not SSO-1 blockers (tracked elsewhere): Q-793 P0 re-bind answer, H0 registration (Q-383) and ADM-2 steps depend on a frozen head; they gate the later gate-record sitting, not this one.

## 4. Non-claims and queue convention

Nothing was created, assigned, planned, applied, deployed or dispatched. No criterion is marked MET, `SEPARATION_CLOSED` is not declared, and SSO-1 is not marked READY. The queue holds no SSO-1 row (SSO-1 appears only inside other rows), so no queue row was edited here; the consolidated checklist rows belong to the Q-449 reconciliation and were not changed. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.

[creative-tools] n/a
