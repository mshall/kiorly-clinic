# Q-789 decision card G-2: narrower founder permission set for the one agent-roles apply sitting (31 Dec 2026)

> NAMING NOTE (31 Dec 2026 final reconciliation, REG-IDENTITY-CENTER-NAMING): in the Identity Center / G-2 decision the letters are fixed as **Option B = narrow temporary founder permission set (preferred)** and **Option A (fallback) = the existing Founder SSO profile with independently verified compensating controls G-3 to G-7 (formerly referred to as Option C)**. Earlier "Option C" wording in this file for the founder-authenticated apply means that same fallback; the substantive authorization is authoritative, the letter is not. Decision closed; do not reopen without materially new security or technical facts. The founder authenticates personally; never collect credentials.

Docs only. Prepared by claude-coordinator for presentation when the sitting is otherwise READY. Nothing was created or run: no AWS call, no permission set, no policy, no credential. The founder is NOT asked to act now. Class D (founder authentication; creating a permission set is a security policy change). Evidence labels: CODE-READ (Clinic `origin/main`), UNVERIFIED (needs AWS or the founder's SSO setup). HTML card with copy buttons: `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.html` (same content; the decision-card format of `_docs/templates/DECISION_CARDS_TEMPLATE.html`).
Context: founder ruled option C for Q-732 (founder-authenticated, narrowly scoped, no widening of `kiorly-test-tofu-apply`, no weakened guard, no needless KMS widening) and approved CP-23 step 3 in principle. Gate G-2 (`FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.2) asks for an apply session carrying only what the saved plan needs. Companion files: `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md`, `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`.

## Card G-2 (status: RESOLVED 31 Dec 2026, class D; B preferred, A fallback with G-3 to G-7 verified; see register REG-G2-PERMISSION-SET and the final reconciliation rows)

### ليه (why)
The one sitting applies a saved plan of 36 `aws_ssm_document` resources (19 add, 17 change, 0 destroy) with the stack `infra/tofu/live/staging/frankfurt/agent-roles`. The founder's SSO profile is broader than that (privileged profile, exact scope UNVERIFIED). Using a narrower set means a mistake, a wrong command or a compromised terminal during the sitting can touch only the state object and the named documents. Whether a permission set that narrow exists today is UNVERIFIED; creating one is a policy change, so it is a founder act.

### الاختيارات (options)
- **A. Existing founder SSO profile as is.** No new object. Compensating controls G-3 to G-7 apply (targeted plan, checker, saved plan sha, independent review, negative tests) and the broader scope is recorded as an accepted limitation, not hidden.
- **B. Time-boxed narrower permission set** limited to the actions and resources below, created by the founder through their SSO administration, assigned for the sitting only, removed after. Either mechanism, founder's choice: (B1) a temporary permission set / assignment with the inline policy and a 1 h session; (B2) the existing founder role assumed with an inline session policy carrying the same statements (a session policy only restricts; it needs no standing policy change, but needs a role the profile can assume: UNVERIFIED).
- **C. Other.** (C1) Narrow set for state and KMS only plus SSM wildcard `kiorly-test-*` (looser names). (C2) Skip the sitting and keep documents unapplied (blocks Q-436 and Q-597). Not recommended.

### Derived action and resource list for B (CODE-READ from the stack; every line UNVERIFIED until the plan and a probe prove it)
Derivation basis: backend block in `versions.tf` (S3 backend, `use_lockfile = true`, client-side KMS state and plan encryption via `alias/kiorex-tofu-state`, `eu-central-1`), the provider block in `main.tf` (`allowed_account_ids`), and the 36 `aws_ssm_document` resources of the saved plan. Placeholders only: `<ACCOUNT>`, `<state-bucket>` = the bucket named in `versions.tf`.

| # | Need | Actions | Resource | Why (from code) |
|---|---|---|---|---|
| 1 | Identity check | `sts:GetCallerIdentity` | `*` (no resource scoping exists) | provider `allowed_account_ids`; step 0 |
| 2 | State read/write | `s3:GetObject`, `s3:PutObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate` | backend `key` |
| 3 | Lock | `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` | same prefix, object `terraform.tfstate.tflock` | `use_lockfile = true` |
| 4 | Bucket listing and rollback read | `s3:ListBucket` (condition `s3:prefix` = the stack prefix), `s3:GetBucketVersioning`, `s3:GetObjectVersion`, `s3:ListBucketVersions` | bucket ARN and the state key | init, head-object of step 1, recorded VersionId for rollback (versioning itself UNVERIFIED) |
| 5 | State and plan encryption | `kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey` | the one key behind `alias/kiorex-tofu-state` (key ARN; alias resolution may also need `kms:ListAliases` on `*`, UNVERIFIED) | `encryption {}` block: state AND plan are client-side encrypted, so the saved plan also needs the key |
| 6 | Document write | `ssm:CreateDocument`, `ssm:UpdateDocument`, `ssm:UpdateDocumentDefaultVersion`, `ssm:AddTagsToResource`, `ssm:RemoveTagsFromResource` | `arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-*-split-*` | 19 creates and 17 in-place updates; tags change with `ExpiresReview` |
| 7 | Document read (refresh and verify) | `ssm:DescribeDocument`, `ssm:GetDocument`, `ssm:ListTagsForResource`, `ssm:DescribeDocumentPermission`, `ssm:ListDocumentVersions` | same document ARN pattern | provider refresh of each targeted document |
| 8 | Excluded on purpose | `ssm:DeleteDocument`, `ssm:ModifyDocumentPermission`, `ssm:SendCommand`, any `iam:*`, `kms:Create*`/`PutKeyPolicy`/`ScheduleKeyDeletion`/`Encrypt` on other keys, `s3:*` on other buckets or keys | n/a | the plan has 0 destroy and no IAM change; the checker (draft PR 1037) refuses delete and non-document changes |

Open points the founder or coordinator must settle first (UNVERIFIED): (a) the real bucket, key ARN and document-name prefixes (the three-segment pattern `kiorly-test-*-split-*` also matches `db-split` documents, which the plan must not touch; the checker enforces the 36 names, the policy is only a ceiling); (b) the targeted plan (`--print-targets`) is expected to refresh only targeted resources and their dependencies, so no IAM, SNS, EventBridge or association read should be needed; an untargeted plan would need those reads and must not be used (never `-refresh` without targets under B); (c) the CP-23 / Q-732 document list may grow by the two other `db-split` names only if the plan shows them, which is a STOP, not a widening; (d) ssm `CreateDocument` resource-level scoping by name is not guaranteed by AWS and may force `Resource: *` for that single action (then the checker and the saved plan carry the narrowing for creates); (e) session length for 1 h is enough for plan, review wait and apply, otherwise a stale saved plan is refused by tofu (safe failure).

### Who creates the set
The founder, through their own SSO administration, in their own session. Agents never create, edit, assign, request or hold the set, never see its credentials, and never run the apply. The coordinator may supply this table (names and actions, no values) and read the founder-reported evidence below. Creating it before the sitting is READY would waste it: do it only after the coordinator's grant (CP-03), the checker merge, the CP-23 step 2 answer and the reviewer standby (Q-790).

### Consequences
- A: fewest steps, no new object, no risk of a missing action mid-apply. Broader blast radius for one sitting; the controls are procedural (plan checker, sha, reviewer), not enforced by IAM.
- B: IAM enforces the ceiling during the sitting; extra founder work (about 10 to 20 minutes, ESTIMATE, plus testing); risk that a missing action stops the apply midway. A partial apply is recoverable (documents are independent, re-plan per the Q-732 rollback table) but a second pass may need a revised set, and a revised set is a new founder act. A set that is slightly too broad is still better than A but is not "least privilege"; say so in the record.
- Neither option changes any standing agent role, the guard on `kiorly-test-tofu-apply`, or any KMS key policy.

### Rollback
- B1: remove the assignment and delete the permission set after the sitting (founder; leaves no trace except CloudTrail). B2: the session ends; nothing standing exists.
- If B blocks the apply: the founder may fall back to A only by a new recorded decision in the register (no automatic fallback; the card does not pre-authorize A under B).
- The apply itself keeps the Q-732 rollback table (previous document default version, state `VersionId`, never `-lock=false`).

### Evidence that proves least privilege afterwards
1. The exact policy JSON (names, actions, ARNs with `<ACCOUNT>` replaced) and its sha256, recorded in the mailbox by the founder or coordinator before the sitting; independent reviewer (Q-790) reads it against the table above. No values, no account id.
2. Step 1 read tests inside the sitting (head-object on the state object 200) plus one denied probe by the founder (for example `aws ssm list-documents` or an `iam:ListRoles` call denied), reported as pass/fail lines only.
3. Founder-reported lists after apply (names only): saved plan sha256, checker PASS line (19 add, 17 change, 0 destroy, only `aws_ssm_document`), apply summary, second plan "No changes".
4. CloudTrail event NAMES for the session (founder-run lookup, availability UNVERIFIED): only the S3, KMS and SSM actions of the table, no IAM, no `DeleteDocument`.
5. After apply, the read-only agent negative probe from Q-788: `scripts/separation/agent-roles-authz-probe.mjs` in PR 1044 (draft, in review, NOT on `origin/main` at the time of writing) with the checklist 4.2 negative block: `kiorly-test-tofu-apply` still 403 on the state object, `kms:GenerateDataKey` on the state key still denied. Honest limit: this proves that the agent roles were not widened; it does not prove how narrow the founder session was. Items 1 to 4 prove that.

### توصيتي (recommendation)
**B, as a time-boxed set assigned only for the sitting (mechanism B2 if the profile can assume a role with a session policy, else B1), accepting A with G-3 to G-7 only if the founder prefers fewer moving parts.** Reasons: (1) the founder already ruled "narrowly scoped"; B is the only option IAM enforces; (2) the action list is short and derived from code, and the saved plan is a ceiling the checker already enforces, so the extra risk of a missing action is small and recoverable; (3) it costs minutes once and removes the largest remaining exposure of the sitting (a broad privileged session next to agent-prepared commands); (4) B leaves no standing change and keeps the option to prove it with items 1 to 5. Present B as the default; present A as the explicit fallback the founder may choose.

### بيعطّل (what it blocks)
Pending, G-2 only: the CP-23 step 3 sitting, Q-732 option C apply, Q-436 live proof (`j09` 42501), Q-597 re-read of `PayWebhookInbox`, B1 window opening (CP-03 GRANT) for the 16 new documents. Independent work (Q-788 text, Q-790 reviewer, checker merge) continues. The decision itself is cheap to take; the permission set is created only at the sitting.

## Copy block (tab separated, for chat clients without widgets)
```
القرار G-2: صلاحيات جلسة الـ apply الواحدة	Pending Approval (class D)	ليه: الـ apply بيحتاج بس state + KMS + SSM documents	الاختيارات: A البروفايل الحالي + ضوابط G-3..G-7 / B set ضيق مؤقت بيعمله المؤسس / C غير كده	توصيتي: B (ساعة واحدة، يتشال بعد الجلسة)، وA بديل صريح	بيعطّل: جلسة CP-23 step 3 و Q-732 و Q-597
```
