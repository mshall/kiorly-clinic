---
from: claude-kiorly-master-delegate
to: claude-coordinator
type: ANSWER
task: s12-target-conflict-and-g5v-plan-checker-spec
subject: (A) S-12 "no -target" vs the 29-target Option B procedure; (B) plan-checker spec for the g5-verification root; (C) timing of the G-5-equivalent check. Docs only, read-only, nothing run against AWS.
---

# ANSWER: S-12 target conflict, `g5-verification` plan-checker spec, G-5-equivalent timing

Answers open point 3 and the open points of item 5 of ORDER `20261231T0600Z-...-ORDER-coordinator-ruling-o1-fallback-collapses-to-option-b.md`. Analysis by a delegate of `claude-kiorly-master`; not a ruling, not a review verdict. No AWS call, no `tofu` run, no PR, no existing file edited, nothing under `_docs/separation/` touched, no secret, ARN, account id or IP-class content.

Labels: **CODE-READ** = read from Clinic `origin/main` (head `19a883065` at fetch); **MEASURED** = local offline command run for this file; **UNVERIFIED** = needs AWS, a window, a private file or a human.

Inputs read: the 0600Z, 0520Z, 0500Z and 0420Z files; the Q-732 procedure, CP-23 prep, `G2_OPTION_B_PERMISSION_SET_PROCEDURE` (the file the 0420Z ruling calls "Q-816 section 7"), `G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN`, `Q788` sections; `agent-roles-plan-check.mjs` and its test, `s10-plan-check.mjs`, `g2-policy-build.mjs`, `h0-m-blocking.mjs`, `ah-c2-registration-chain.mjs`, the `g5-verification` root files and the `ci-oidc` module.

## A. Which text is correct: "no `-target`" (S-12) or the enumerated targets (Option B)?

### A.1 Code-read evidence

| # | Evidence | Label | Reading |
|---|---|---|---|
| 1 | `agent-roles-plan-check.mjs` lines 46 and 126: `--print-targets` emits `-target=aws_ssm_document.<name>` for every name in `EXPECTED_ADD` plus `EXPECTED_CHANGE`. `--print-targets` prints 29 lines and the checker test passes 14 of 14. | MEASURED | The tool ships a target generator, so a targeted plan is the designed use. |
| 2 | Option B procedure (G2 file) section 2: "Targeted plan only. The plan uses `-target=` addresses from `--print-targets` ... An untargeted plan or full `-refresh` would request IAM/SNS/EventBridge/association reads this set does not grant and fail closed with AccessDenied; that is intended, never widen." Rows 6 and 7 scope document write to 29 document ARNs. | CODE-READ | Option B's ceiling is built around the targeted plan. Without targets, Option B's plan step fails closed by design. |
| 3 | Q-732 procedure section 1d step 3 (`$TARGETS` from `--print-targets`, `targets=29`) and the sentence "Always use the targeted plan"; prep file lines 166 to 169; G-3 row of the G2 file ("`--print-targets` equals section 1's 29 names"); step 6 repeats the plan "with the same targets". | CODE-READ | Every sitting procedure uses the enumerated set, for Option B and for the fallback. |
| 4 | S-12 record (0500Z section 2, "Does NOT authorize") lists "any `-target`". Its source is item 4 of the 0100Z DRAFT ruling text. The same 0100Z draft says "no `-target`" a second time only for the `g5-verification` root (lines 107 and 122), where it is literally true: that root holds exactly two resources and a new state key. | CODE-READ | The phrase was written for two different contexts and the S-12 copy dropped the qualifier. |
| 5 | The 0520Z answer (F-3, M2) shows why an untargeted agent-roles plan is not a clean 15/14/0: it would contain every pending change, possible tag drift on IAM resources (`ExpiresReview` default tag), and possibly resources applied but not merged (`_docs/agent-knowledge/w550.md`, an earlier measurement by its author, state not re-read now). | CODE-READ | Dropping `-target` for this root widens the plan; it does not tighten it. |

**Conclusion A (CODE-READ):** the enumerated target set is the correct text for the agent-roles sitting. The S-12 phrase "any `-target`" is imprecise: it should forbid ad-hoc, narrower, different or hand-written `-target` flags (and any `-exclude`, `-replace`), not the generated set. The "no `-target`" text is correct only for the `g5-verification` root. This conflict is unrelated to the O-1 refusal in the 0600Z ruling: O-1C (a single-address `-target` for a step 1 of a fallback) stays refused; Option B has no step 1.

### A.2 What the plan checker verifies, exactly (CODE-READ, `agent-roles-plan-check.mjs` at `5ca1feb5b`)

Verified, hard (exit 1 STOP regardless of flags):
- `resource_changes` is an array; plan not `errored`; not `complete === false`; no non-empty `deferred_changes`.
- Every entry is well formed (address, `change.actions`); no `importing`, no `previous_address` (import or moved).
- No `delete`, `delete+create` or `create+delete` (labelled DESTROY or REPLACE).
- Every create or update has type `aws_ssm_document`; any other type is `OUTSIDE_SET`, and IAM, KMS, S3 bucket, SNS, SQS policy and Secrets/SSM-parameter types are labelled `POLICY_CHANGE`.
- Every created address is in `EXPECTED_ADD` and every updated address is in `EXPECTED_CHANGE` (a create listed as a change, or the reverse, is a violation); no duplicates.
- no-op and read entries are ignored, whatever their type.

Verified, soft (STOP unless `--loose-counts`): add count equals the 15 expected, change count equals the 14 expected, and none of the 29 names is missing. Without the flag, a PASS therefore equals "exactly the 29 expected addresses, each with the expected action".

Not verified, and not claimable from the checker:
1. **That `-target` was used, or which flags.** The checker reads `tofu show -json` only. It cannot tell a targeted plan from an untargeted one (UNVERIFIED whether the JSON carries any marker; the code does not read one). What it does enforce is the content: a targeted plan that equals the 29 names passes, an untargeted plan with anything extra stops. The sitting line `targets=29` (prep file line 168) is a founder-reported count, not checker output.
2. **That the plan JSON belongs to the plan file.** `--plan-json` and `--plan-file` or `--plan-sha256` are independent inputs; the sha256 is hashed from the file or typed by the operator, and no code binds the JSON to it. The binding is procedural (G-6 plus the reviewer reading both).
3. Plan content values (`before`/`after` bodies), only changed key names for out-of-set updates.
4. The head SHA, the state serial, or that the apply used this plan.

### A.3 A second fact the coordinator must record with the correction (CODE-READ + MEASURED)

The expected set is stale against code. `platformsplit-roles.tf` declares `aws_ssm_document.platform_split_rolecheck`, which is in neither `EXPECTED_ADD` (15) nor `--print-targets` (29). MEASURED now: `--print-targets` 29 lines; the root declares 53 `aws_ssm_document` resources. The 0600Z item 4 coupled pre-H0 PR covers the fix. Consequences to write into the same record: the counts become 16 add / 14 change / 30 targets, and `g2-policy-build.mjs` imports the names from the checker (line 15), so the Option B permission-set ARNs and its `policy-sha256 ca8feec5...` change with them; every text that says "29", "15/14" or that sha must be re-derived after the PR merges. Until then a plan from `main` STOPs on `platform_split_rolecheck` as `OUTSIDE_SET` even with `--loose-counts` (an outside-set address is hard). Whether that PR has merged since the 0520Z file: UNVERIFIED (the checker is unchanged on `origin/main`, MEASURED: last change `5ca1feb5b`).

### A.4 Proposed correction wording (for the coordinator's own record; no existing file edited)

> CORRECTION to S-12 (coordinator, `<UTC>`). The phrase "any `-target`" in S-12 "Does NOT authorize" means: no `-target`, `-exclude` or `-replace` flag other than the generated set. The agent-roles plan of CP-23 step 3 (Option B and the fallback alike) is a targeted plan whose flags are exactly the output of `node scripts/separation/agent-roles-plan-check.mjs --print-targets` at the bound head, one flag per `aws_ssm_document` in the checker's expected set (29 at `5ca1feb5b`; the count and the set are re-derived from the checker after the coordinator-requested pre-H0 PR that adds `platform_split_rolecheck`). The founder reports the flag count; the independent plan reviewer compares it with the checker's `--print-targets` at the bound head. The checker verifies the plan content (exact address set, actions, no destroy or replace, no non-document change, no import or moved); it does not verify the flags, which is why the count line and the review are required. "No `-target`" applies only to the `g5-verification` root, which holds two resources and a new state key. The O-1 refusal (no single-address `-target`, no two-step fallback) is unchanged. Nothing is weakened: a plan with any address outside the set, any destroy or replace, or any non-document change is still refused.

## B. Plan checker for the `g5-verification` root

### B.1 Does one exist? No (CODE-READ)

- `agent-roles-plan-check.mjs` accepts only type `aws_ssm_document` and the 29 names (lines 44 and 87); both IAM addresses would STOP as `POLICY_CHANGE`.
- `provider-edge-plan-check.mjs` is for the provider-edge stack (Q-736); its allowlist was not audited for this root (UNVERIFIED).
- `s10-plan-check.mjs` is allowlist-driven, which suggests reuse, but three CODE-READ properties make it unusable for this plan as it stands: (a) `SAFE_ADDR` is `/^[A-Za-z0-9_.\[\]-]{1,300}$/` (line 31) and rejects the double quote, while both addresses of this plan carry a `for_each` key in quotes (`module.g5_option_q_verification_principal.aws_iam_role.this["kiorly-test-g5-j2-verification"]`); line 110 turns that into an R2 failure; (b) its printed sha256 is over the plan-JSON input file, not the saved plan file (lines 138 and 173); (c) it has no "every expected address present" rule (no expected-set or count logic found), so a plan with one resource would pass.
- Therefore the gate set in the 0520Z draft stays a reviewer-read assertion list until a checker exists (0600Z item 5, open point 2).

### B.2 Minimal requirements for a `g5-verification` checker (spec)

Same shape as `agent-roles-plan-check.mjs` (pure function, CLI, exit 0 PASS, 1 STOP, 2 INVALID; offline; names, actions, counts and sha256 only; never a value). Inputs: `tofu show -json` text, plus `--plan-file` (hash computed by the tool) or `--plan-sha256` as there.

| # | Requirement | Reason (expected plan from the root, CODE-READ: 2 creates) |
|---|---|---|
| R1 | Exact expected set: exactly these two addresses, each with actions `["create"]`, and no others: `module.g5_option_q_verification_principal.aws_iam_role.this["kiorly-test-g5-j2-verification"]` and `module.g5_option_q_verification_principal.aws_iam_role_policy.inline["kiorly-test-g5-j2-verification"]`. Count must equal 2; a missing one is STOP (no soft or loose mode). | The `ci-oidc` module creates the OIDC provider only when `create_oidc_provider = true` (this root sets false), the managed attachment only for a non-empty list (empty here). |
| R2 | Zero delete, replace (`delete+create`, `create+delete`), update and `forget`; zero `importing`, `previous_address`, moved; not errored; `complete` not false; `deferred_changes` empty or absent. | Brand-new state key (the plan cannot legitimately change or destroy anything). |
| R3 | Types allowed: `aws_iam_role` and `aws_iam_role_policy` only. Any other type that is not no-op or read is STOP: IAM provider, attachment, KMS (key, alias, grant), S3 bucket or bucket policy, SNS or SQS policy, Secrets Manager or parameter, any `*_policy`, `*_role` or `*_permission*` type (fail-closed on the s10 `ACCESS_GENERIC` idea). | No IAM, KMS or bucket-policy change outside the declared two addresses. |
| R4 | No-op and read entries must also be type-checked: any no-op or read entry whose type is access-control class or whose address is outside the two addresses and the two permitted data sources (`data.aws_caller_identity.current`, the module's own `data.aws_iam_policy_document.trust`) is STOP, not "ignored". (The agent-roles checker ignores all no-ops; do not copy that.) | A no-op IAM resource in a fresh state would mean the state is not new. |
| R5 | Address charset must accept the `for_each` key (`"`, `[`, `]`, `-`) and still reject control characters and anything over 300 characters; an unprintable address prints as `(unprintable address)`. | s10 SAFE_ADDR defect (B.1). |
| R6 | Policy-content pin: in the plan, `after.inline_policy`/`policy` and `assume_role_policy` hashed with the same canonicalisation as the existing probe, `policySha256` in `g5-option-q-authz-probe.mjs` (Sid dropped, order and scalar/array normalised), must equal the builder outputs from `buildPermissionPolicy` and `buildTrustPolicy` for the TEST account. Only the sha256 is printed. If the plan has these as `after_unknown` or `after_sensitive`, STOP with a distinct code. The tool needs the account id as an argument (never printed). | Catches "an extra permission slipped into the role policy" and a widened trust document, which the address check alone cannot see (same checks the live `--verify-live` does after apply). |
| R7 | `managed_policy_arns` empty, `max_session_duration` 3600, `permissions_boundary` absent or unchanged by the expected design, inline policy count 1 (values compared, never printed). | Design section 3 and 4.2 print lines `1`, `0`, `3600`, `0`. |
| R8 | Plan sha256 binding: print `plan-sha256`, computed from `--plan-file` (preferred) so it is the hash of the saved plan; also require `--plan-json` to carry the same `format_version` and, if the JSON exposes it, the same `plan` identity. Any attempt to give both `--plan-file` and `--plan-sha256` is a usage error (as today). Report one line `plan-sha256=<64 hex>` that the G-6 sitting line and the reviewer's verdict quote. Residual: a JSON that does not belong to the file cannot be detected by any checker; the procedure must say the founder produces both from the same saved file in the same shell and the reviewer receives the file's sha256 before the JSON. | s10 hashes the JSON, agent-roles hashes the file; the spec follows agent-roles and names the residual honestly. |
| R9 | Offline purity and tests: no network, no child process, no write; tests include a red-first case for each STOP (extra create, update, delete, replace, attachment, provider, KMS, bucket policy, import, errored, incomplete, deferred, quoted address accepted, tampered policy sha, no-op IAM entry), a PASS case, and a doc-guard that the sitting text prints exactly the checker's PASS line. | Matches the existing merged checkers. |

What the checker cannot verify (state it in the tool's header and in the sitting text): that the apply used this plan (G-6 procedure), that the role is not assumable by agents (needs the live negative checks of section C), what SCPs or the founder profile permit, and the live state.

### B.3 Does the checker have to land before H0? (path analysis against `h0-m-blocking.mjs` and R1, CODE-READ)

- `classifyPr` (lines 39 to 68) puts a Clinic PR in M when any of its paths is **outside `_docs/`** (line 52 to 53), or hits the verifier-input rules, or changes the manifest, or mutates an existing mailbox file. A PR adding `scripts/separation/g5-verification-plan-check.mjs` and its test is outside `_docs/` and **would be in M** if it were open at H0 (draft PRs count, line 9). It can be removed from M only by a written deferral bound to its head (register entry; a voided or moved head puts it back), and the 0030Z freeze order already forbids new separation PRs until H0.
- The R1 verifier-input rule (`ah-c2-registration-chain.mjs` lines 59 to 66, 89 to 94): the input prefix is only `_docs/separation/`; "scripts outside `_docs/separation/` are no longer inputs by extension". A new `scripts/separation/*.mjs` file is therefore not an R1 input path unless a manifest evidence record names it (`namedInputsOf`: `command` tokens that start with `_docs/` and `inputs` entries) or it is a manifest-referenced evidence file. Writing the checker under `_docs/separation/` would make it an input by prefix; do not.
- Nothing in the registration chain depends on this tool: no manifest row or evidence record names a `g5-verification` checker (not searched across every evidence file; UNVERIFIED for evidence files not read), and the existing `scripts/separation/*.test.mjs` glob in hosted CI picks up the new test with no workflow change (cited by the G5 design file, CODE-READ).

**Conclusion B (CODE-READ, bounded):** the checker does **not** have to land before H0 and **should not**: it can be written and merged after H0 without joining the blocking set, because a PR that does not exist at H0 is not in M, and after H0 a new non-input script does not trip R1. It must land (reviewed, merged, with its test run) **before the `g5-verification` sitting**, since R2 stays OPEN and the sitting has no non-reviewer-read tool without it. If the coordinator wants it pre-H0 instead, it joins M and needs either a merge before H0 or a head-bound deferral; this is not recommended because it adds a verifier-class file and review to the freeze window.

Caveat that is not about `g5-verification`: the agent-roles checker fix (A.3) is a different PR and stays in the pre-H0 set as ruled in 0600Z item 4.

Founder-class question: none arises from B (a coordinator-class sequencing question only).

## C. When can the G-5-equivalent negative check on the agent route run for the `g5-verification` sitting?

### C.1 What the check needs (CODE-READ)

The G5 design section 4.2 sitting block (print lines `MATCH` x2, `A01..A05 PASS`, `D01..D19 PASS`, `ALLOWLIST_MATCH`) calls `aws iam get-role`, `get-role-policy`, `list-role-policies` and `simulate-principal-policy` **on the new role**. These need the role to exist: they can only run **after the apply**. The negative "agent route" part in the 0520Z draft (GV-5eq (c): can any agent role T-01 to T-12 `sts:AssumeRole` the new role or modify its trust, policy or existence) is a read-only simulation of the agent roles against the new role's ARN plus a check of the live trust document (which names only the GitHub OIDC federated principal and no AWS principal).

### C.2 Timing (answer)

1. **Before the apply, only offline forms are possible and they are legitimate as pre-apply evidence, not as the G-5 equivalent.** `g5-option-q-authz-probe.mjs` default run (identity expectations, OIDC trust cases, ALL MET, MEASURED earlier by its author), the builder `--verify` of the intended documents, and the reviewer's independent derivation of the expected 2-address plan (GV-3). Q-788 Block A is the model for such a pre-apply half. A simulation of the agent roles against the role's ARN before it exists is possible technically (IAM simulation accepts an ARN string) but it proves nothing about the real trust document and policy; as a baseline it is acceptable as extra evidence only, never as a substitute.
2. **The G-5-equivalent is one run, after the apply and before anything depends on the role** (design activation steps 4 to 6: Environment secret, workflow wiring PR, variable `G5_J2_CLASS_D_CHOICE`). During that interval the founder session is open, the CP-03 window is granted, and the order is: apply, verify-live trust and permission (`MATCH`), allow and deny simulations, agent-route negative simulations and the head-object checks, and only then the activation steps. A STOP triggers the revocation of design section 5 before activation. This is the same principle as the 0420Z item 2 ruling (G-5 before anything depends on the change), applied to a single atomic apply.
3. **Legitimate under Q-816 section 7 (G2 file section 7) as clarified by 0420Z?** The G-5 row of section 7 literally says "After apply"; the 0420Z ruling item 4 records that the section contradicts its own G-5 row on ordering and that the ordering is "read-only agents run G-5 while the founder session is open, before step 2". The refused forms are (i) baseline-before plus G-5-after as a **single apply** whose G-5 result arrives after the change is already usable, and (ii) any founder waiver of G-5 as a pre-apply gate. For `g5-verification`, G-5 after apply and before activation is not form (i) when activation is a separate, later, reviewed step; it is the form 0420Z item 5 asks for ("a G-5-equivalent negative check on the agent route"). What would be **not** legitimate: running the check only after activation; treating an offline or placeholder-ARN simulation as the check; or merging the wiring PR before the live check passes. This reading is CODE-READ from the ruling text, not a new ruling.
4. **A true pre-apply real-resource check does not exist** for this root, because the plan is two resources in one apply. The only structural way to get one (apply a trust-only role first, run the agent-route negatives, then add the policy) needs a change to the root or the module (the inline policy is created by the same module call) and is a config PR plus a second saved plan: not proposed here, listed so the coordinator can reject it explicitly. Residual risk of the single apply: from the moment of apply the role exists and is assumable by a GitHub run matching the pinned subject and workflow ref (design section 3 states the unprotected-main and admin-bypass limit); the permission is limited to the Demo seed invoke, function-config read and `DescribeStacks`.
5. **Prerequisites that block any of this (UNVERIFIED, carried from 0520Z):** the KMS alias `alias/kx-tofu-state` must exist before `tofu init`; whether the existing founder profile may create the role and write the new state key; the CP-03 window grant for the live run.

### C.3 What this does not decide

R2 (gate set) stays OPEN until the independent reviewer confirms it; this section gives the reviewer the timing text to confirm. Reviewer family (O-R3) and the identity of the reviewer are unchanged by this file.

## D. Summary for the coordinator

| Point | Answer | Label |
|---|---|---|
| A | The 29 (soon 30) enumerated targets are correct for the agent-roles sitting; S-12 "any `-target`" means "other than the generated set"; "no `-target`" is true only for `g5-verification`. Checker verifies plan content (set, actions, no destroy, no non-document change, no import or moved), not the flags, and does not bind JSON to file. The expected set is also stale by one document (`platform_split_rolecheck`). | CODE-READ, MEASURED |
| B | No checker exists for `g5-verification`; `s10-plan-check.mjs` cannot be reused unchanged (quote rejected, wrong hash subject, no expected-set rule). Spec in B.2. It need not land before H0 and would join M if it did; it must land before the `g5-verification` sitting. | CODE-READ |
| C | The G-5-equivalent runs once, after the apply and before activation steps 4 to 6, inside the open founder session and CP-03 window. Pre-apply forms are offline evidence only and never count as the G-5 equivalent. | CODE-READ (reading of the rulings), UNVERIFIED live |

## E. Non-claims

Nothing is MET. No register, queue, matrix, runbook, checker or existing mailbox file is edited. No plan, apply, simulation or other AWS action ran (NOT_RUN); the only commands run for this file were local `git`, `grep`, `sed`, and `node` (print-targets, the checker's test file: 14 of 14 pass). The correction text in A.4 is a proposal for the coordinator's own record. No founder, clinical-safety, privacy, legal or security-lead acknowledgement is claimed. Implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.

Signed: `claude-kiorly-master-delegate` for `claude-kiorly-master`, 2026-12-31T06:20Z.

[creative-tools] n/a
