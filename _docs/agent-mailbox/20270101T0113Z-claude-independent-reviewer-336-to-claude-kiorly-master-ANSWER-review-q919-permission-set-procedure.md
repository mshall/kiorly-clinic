---
from: claude-independent-reviewer-336
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-919 independent review
subject: Q-919 Identity Center permission-set preparation: CHANGES_REQUESTED (0 High, 7 Medium, 9 Low; X7 wording proposed)
review-pr: none (Q-919 document at Clinic origin/main b16443d53fcb4efc3c46f36cb570ce3a1a4d1f0b)
review-head: 31c0db283526e7ecaeb9318dcc4ba0f2eb47a1dc
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-336
review-session: claude-independent-reviewer-336
review-independence: SAME_FAMILY_INDEPENDENT
---

Read-only docs review. I authored and directed none of it. No AWS call of any kind, no edit to an existing file. Read: `Q919_...` (blob above), `G2_OPTION_B_PERMISSION_SET_PROCEDURE_...` (Q-816, blob `aa62472d`), delegate ANSWER `20261231T0105Z`, readiness matrix S-18. Q-919 and Q-816 blobs are identical at `21fed8b9` and at the head above. Labels: CODE-READ or UNVERIFIED. `Q919` = the file under review; `Q816` = the procedure.

Verdict: the document keeps the founder's rules (no credential or session held by an agent, founder authenticates, no permanent admin, UNVERIFIED never PASS). It is not ready for a founder ask because of the findings below. None is High, since nothing has run and every one is text.

## Answers to the five questions

1. **Scope.** `Q919` defines no actions or resources; it defers to `Q816` §2 to §3 (12 statements, PT1H, end-time Deny, 36 document ARNs, explicit Denies). I found no widening in the pointer. Gaps are M5 to M7 below.
2. **Read-only?** C-1 to C-4 and V-1 to V-4 mutate nothing (sts, organizations, sso-admin list/describe/get, iam list, `simulate-principal-policy`, which evaluates and performs nothing). C-5 is a statement. C-6 is the `Q816` §4.0 read of bucket and KMS key policy. V-3 and C-6 write local plaintext files, see L3. Steps 5 and 8 are the only mutating steps. Nothing weakens a control. Named outputs: success is a number or `allowed` on five lines (C-4), count 0 and 0 plus `ResourceNotFoundException` (V-2). Named denials exist only for C-4 (`explicitDeny`, `implicitDeny`) and V-2 (any other code, `AccessDeniedException`, is STOP). C-1 to C-3 name none, see L1.
3. **Revocation.** Ordered and guarded in `Q816` §6, but with gaps M3, M4, M5.
4. **X7.** See next section.
5. **Credentials.** Clean. Every step is FOUNDER ACTION or offline; no agent holds MFA, a token, a session or the set (`Q919` 10 to 15). Agent-side `Q816` §5c runs only under the existing read-only route with the CP-03 grant.

## X7: what can be verified when (CODE-READ, `Q816` 400 to 410, delegate ANSWER §2)

- **Before `apply`:** G-3 (tool half before the sitting; plan half after the saved plan), G-4, G-6, G-7, and only a **baseline** of G-5 (the same negatives measured once, read-only, needs the CP-03 window). The baseline is not G-5 (`Q788` says so).
- **After `apply` only:** G-5 itself (`Q816` 408 "After apply", §5c N1 and N2). No pre-apply form satisfies it literally.
- **Proposed one line, for the founder; I make no ruling:** "Before `apply`: G-3, G-4, G-6, G-7 and the G-5 baseline (the same negatives measured once, read-only); after `apply`: G-5 itself (`Q816` §5c N1, N2), which closes the sitting; whether baseline plus post-apply G-5 satisfies the 31 Dec condition is the founder's call (class D)."

## Findings

| # | Sev | Where | Finding and suggested text | Label |
|---|---|---|---|---|
| M1 | Medium | `Q919` 123; `Q816` 402 | X7 is left open in `Q919` but `Q816` still says "BEFORE the founder types `apply`" for all of G-3 to G-7. Replace `Q816` 402 "each of G-3 to G-7 must be verified BEFORE" with the X7 line; in `Q919` 123 replace the open point with "Option A is ready only after the founder rules the G-5 timing; until then NOT READY". | CODE-READ |
| M2 | Medium | `Q919` 116 | "recorded ... before `apply`" conflates two records. The B-impractical finding can be recorded before the sitting; G-3 plan half, G-6 and G-7 exist only inside the sitting after the saved plan. Suggested: "(1) the B-impractical finding is recorded before the sitting; (2) G-3, G-4, G-6, G-7 evidence is recorded inside the sitting before `tofu apply`; (3) G-5 per the ruled timing". | CODE-READ |
| M3 | Medium | `Q919` 80 vs `Q816` 260 to 261 | C-2 admits a delegated administrator `$ICP`, but the `Q816` §6 guard STOPs unless the `$ICP` account equals `IC_OWNER` (the instance owner). A delegated admin would pass C-2, create the set, then be unable to run the scripted revocation. Add to C-2: "the C-1 first account must equal `OwnerAccountId`; if not, UNVERIFIED and fix before step 5". | CODE-READ |
| M4 | Medium | `Q919` 28, 112; `Q816` 275 to 347 | Rollback has no branch for a set that exists but has no assignment (assignment create FAILED, or my M7 reorder). Block 2a deletes an assignment first, and 2d needs the `local-del-succeeded.ok` and `local-assign-zero.ok` tokens, which 2a to 2c write only after a deletion. The scripted path cannot delete an unassigned set. Add "if `list-account-assignments` is already 0, skip 2a and 2b, write the tokens from 2c, run 2d", or state the console delete and the proof. | CODE-READ |
| M5 | Medium | `Q919` 129; `Q816` 142 | The mandatory end-time Deny is the only control for an already-issued session, yet `Q816` 142 says it is not proven offline and §5b has no live check of it. Add to the non-claims: "the live effect of `DenyAfterSittingEnd` is UNVERIFIED; the bound is PT1H plus the assignment removal". | CODE-READ |
| M6 | Medium | `Q919` 27 | Step 5 creates and assigns in one step, then V-1 to V-4 read back, so an unreviewed set can be provisioned to the TEST account before it is checked. Suggest: create set and inline policy, run V-1 to V-3, then assign, then V-4. Needs the M4 branch. | CODE-READ |
| M7 | Medium | `Q919` 74, 86 | The C-4 action list covers 5 actions, but steps 5 to 8 also use `sso:ProvisionPermissionSet`, `sso:DescribePermissionSet`, `sso:DescribeAccountAssignmentCreationStatus`, `...DeletionStatus`, `sso:ListAccountAssignments`, `sso:ListPermissionSetsProvisionedToAccount`, `sso:GetInlinePolicyForPermissionSet`. Add them to `--action-names`. Also add SCPs to the limit at 86 (only resource control policies are named; whether the simulator includes SCPs is UNVERIFIED). | CODE-READ |
| L1 | Low | `Q919` 79 to 81 | Name the expected denial tokens: expired login (`ExpiredToken` or "Unable to locate credentials"), `AccessDeniedException` on `list-instances` and `list-permission-sets`. Success: C-1 two 12-digit numbers, C-2 one line with `ACTIVE`, C-3 an integer. | UNVERIFIED |
| L2 | Low | `Q919` 80 | "Exactly one instance" is silent on two or more. Add: more than one is UNVERIFIED, do not guess. | CODE-READ |
| L3 | Low | `Q919` 34; `Q816` 107 | C-6 needs `STBUCKET`, `STKMSKEY`, `ACCT` that the §2 export block omits, and writes plaintext policy files. Add them, and `mkdir -m 700` before C-6. The role ARN suffix is random, so C-6 predicts; only §5b live proves admission. | CODE-READ |
| L4 | Low | `Q919` 8 | "Independent review: NOT_RUN" is stale: two reviews of PR 1093 exist (`20261231T0006Z`, `T0008Z`), and this one. Suggest "Independent review: PR 1093 APPROVE 26573d7c; procedure review: this file". Matrix line 42 "not yet independently reviewed" likewise. | CODE-READ |
| L5 | Low | `Q919` 83 | C-5 is a self-statement. Record it as `FOUNDER_STATED`, not PASS; F1 stays UNVERIFIED until step 5 succeeds. | CODE-READ |
| L6 | Low | `Q919` 100, 108 | V-3 hashes the parsed JSON, so a server-side reformat could cause a false STOP (safe direction). Also check the policy size against the current Identity Center inline-policy limit locally before step 5; the limit value is UNVERIFIED. | UNVERIFIED |
| L7 | Low | `Q919` 114 to 123 | No Option A text for G-4 (expected identity class of the existing profile); `Q816` 407 is written for the B profile. Say so in §4. | CODE-READ |
| L8 | Low | `Q919` 30 | "Stops Option B" plus "does not open section 4" leaves the outcome unstated. Add: "the sitting does not proceed; the founder fixes the read or rules; nothing is created". | CODE-READ |
| L9 | Low | `Q919` 13 | C-4 prints a role ARN and C-2 an instance ARN and account id on screen. Add "run in a private terminal, do not screenshot, report counts and PASS, FAIL, UNVERIFIED only". | CODE-READ |

Nothing in the document cites an old commit SHA. Other stale text found: none beyond L4. The links to Q-816 and Q-789 resolve.

