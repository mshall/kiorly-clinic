# Founder consolidated execution checklist (31 Dec 2026)

> SNAPSHOT BANNER (31 Dec 2026): the statuses in sections 3 to 6 are a 30 Dec snapshot (basis `d943091f3`). Where they disagree with a later file (`SSO1_READINESS_RECONCILIATION_2026-12-31.md`, `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`, the mailbox, the register), the later file wins. Plan counts and targets in this file follow the generators: 36 targets, 19 add, 17 change, 0 destroy.

> NAMING NOTE (31 Dec 2026 final reconciliation, REG-IDENTITY-CENTER-NAMING): in the Identity Center / G-2 decision the letters are fixed as **Option B = narrow temporary founder permission set (preferred)** and **Option A (fallback) = the existing Founder SSO profile with independently verified compensating controls G-3 to G-7 (formerly referred to as Option C)**. Earlier "Option C" wording in this file for the founder-authenticated apply means that same fallback; the substantive authorization is authoritative, the letter is not. Decision closed; do not reopen without materially new security or technical facts. The founder authenticates personally; never collect credentials.

Author: `claude` (independent preparation worker). **Docs only.** No AWS call, no MFA, no apply, no flag or gate change, no secret or credential read. Every command below is text for the founder; nothing here was executed. Founder-only steps are never performed by an agent.

Basis (MEASURED with `git fetch` and `gh api` read, 30 Dec 2026 about 09:30Z): Clinic `origin/main` `d943091f3`, Marketplace `8d9debcec`, provider-services `d236340cc`, backend-components `c14e81707`, workspace `90519c88c`, provider-sites `1f0a71a52`. Everything else is CODE-READ from the files named. Labels: **CODE-READ**, **MEASURED** (by the named earlier row; not re-measured by this worker), **UNVERIFIED** (needs AWS or a TEST read this worker may not do), **MISSING**, **ESTIMATE**.

Sources: `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (31 Dec correction block), `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md`, `AH_C2_MATRIX_2026-12-31.md`, `B1_B4_WINDOW_READINESS_2026-12-31.md`, `Q383_REFREEZE_RUNBOOK_2026-12-31.md` (no founder step in it), the Q-732 BLOCKER and the coordinator ruling (`20261230T0336Z`, `20261230T0338Z`), `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` and `_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`, `Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md`, `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md`, `S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md`, the kimi security-review and ordering ANSWERs (`20261230T0315Z`, `20261230T0251Z`), deepseek's S04/S10 ANSWER (`20261230T0424Z`), queue rows Q-019, Q-383, Q-436, Q-440, Q-447, Q-448, Q-449, Q-597, Q-613 to Q-616, Q-709, Q-710, Q-732, Q-736 to Q-738, and register row `REG-Q732-AGENT-ROLES-APPLY`.

Companion files being written concurrently by other workers (not duplicated here): `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` and `C13_RTO_AND_C14_DISPATCH_DRAFT_2026-12-31.md`. Both were on `origin/main` when this file was pushed; see "Cross references".

## 1. Verdict

**Founder execution status: NOT READY.** No action is presented as "do this now". An action becomes READY only when every prerequisite in its section reads READY with evidence (PR, SHA, file) and the coordinator posts the head SHA in a mailbox ANSWER. No threshold is lowered to reach READY.

| # | Action (founder directive of 30 Dec) | Verdict | Sitting | Main blocker |
|---|---|---|---|---|
| 1 | REG-Q732 option C (founder runs the agent-roles apply for the Q-436 revoke) | NOT READY, **merged into action 8** (same stack, same state, one apply) | SSO-1 | plan checker MERGED (PRs 1037, 1041, 1099); open: independent plan review, window grant, same-day measurements |
| 2 | S04 synthetic provider review | NOT READY | SSO-1 (fallback ADM-2) | Demo function `CodeSha256` and applicant `PENDING` unread; Demo versus TEST ruling for C12 (RULED 31 Dec, batch 2: Demo is not TEST for formal acceptance, see register) |
| 3 | S10 provider-sites edge (the `kiorly.sites` part is already applied, reconcile first) | NOT READY | SSO-1 (fallback ADM-2) | three open decisions, secret cost approval (APPROVED 31 Dec, batch 2, Option A, provisioning still pending), identity ruling, no saved plan yet |
| 4 | S11 TEST-only flag lift for `clinic.direct_site_api_v1` | NOT READY, **is the effect of action 5 (F-a), not a separate step** | ADM-2 | action 5 prerequisites |
| 5 | W104-DSITE gate record (F-a), later revoke (F-b) | NOT READY | ADM-2 | F-c, snapshot route 404, G5 transport, persisted-row readback, N0 row |
| 6 | C15 signature | NOT READY, **not requested** | none (signature outside any tool) | verifier: 0 of 14 MET, candidate SHAs null |
| 7 | CP-23 step 2 (read-only prefix check) | NOT READY only because the sitting does not exist yet | SSO-1 | no other predicate |
| 8 | CP-23 step 3 (agent-roles apply, includes action 1) | NOT READY | SSO-1 | plan checker MERGED (PRs 1037, 1041, 1099); open: independent plan review, window grant, same-day host measurements, auth tests |

Minimal number of sittings: **two founder sittings plus one signature** (section 3).

## 2. Dependency graph and the CP-23 versus Q-732 resolution

### 2.1 Why the apparent circular dependency is not real

- `Q-732` (register row `REG-Q732-AGENT-ROLES-APPLY`) and CP-23 step 3 are **the same OpenTofu stack**: `infra/tofu/live/staging/frankfurt/agent-roles`, same state object (`staging/frankfurt/agent-roles/terraform.tfstate` in the Clinic staging state bucket, client-side KMS), same permission wall (the agent apply role is explicitly denied that bucket and key; MEASURED by deepseek, Q-732 BLOCKER). The register row says it itself: "same stack as D2 CP-23 step 3".
- The cycle in the older text: CP-23 step 3 listed "apply route settled (Q-732)" as a prerequisite, and Q-732 waited for a founder run that was filed as a separate item. Both point at one founder apply.
- **Resolution (PROPOSAL for the coordinator to record, row Q-449): one saved plan and one founder apply serve both.** The Q-732 option C targeted plan (two in-place updates of `provider_split_rolesplit` and `provider_split_rolecheck`) becomes a **subset assertion inside the CP-23 step 3 plan**, not a second apply and not a second authentication. The Q-732 BLOCKER alternatives "grant the agent role the state" (a security policy change) and "agent uses the admin profile" (refused 30 Dec) are not used. The route is "settled" by the founder-run ruling, so the Q-732 prerequisite in the CP-23 list is satisfied by that ruling, not by another session.
- The targeted plan covers every pending SITTING document (13 Marketplace, 6 platform, 17 in-place changes; 36 in all), so no second apply and no second session is needed for those. The 2 N7 documents (`DEFERRED_N7`) are pending but outside the sitting: they are applied later in their own founder C15 window, never in this one. The founder plan uses exactly the 36 `-target=aws_ssm_document.<name>` flags printed by `agent-roles-plan-check.mjs --print-targets` (never hand typed; an untargeted plan is a STOP; see `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` section 5b and `Q790` A5; no other `-target`, `-exclude` or `-replace` is used, which is this checklist's own rule). Rule that does not move: 0 destroy, 0 replace, and every add or change is a named `aws_ssm_document` on the checker's list; any other resource type or address is STOP.
- Expected counts: the older "1 add / 0 change / 0 destroy" covers only `platform_split_rolesplit`. The companion file `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` (on `origin/main`, CODE-DERIVED from the source and the 26 Dec state write time) states **19 add, 17 change in place, 0 destroy, 36 documents, all `aws_ssm_document`** (after PR 1056 added `marketplace_split_b4_verify`); the 17 changes include the two Q-732 provider documents. That is an expectation, not a plan: which documents already exist in state is UNVERIFIED (no state read by an agent), and only the founder's saved plan plus the checker (`D2-G1`, merged: PRs 1037, 1041, 1099) turns it into evidence. Rule that does not move: 0 destroy, 0 replace, and every add or change is a named `aws_ssm_document`; any other resource type is STOP.

### 2.2 Edges

```
CP-23 step 2 (action 7, read-only prefix check)
   -> CP-23 step 3 (action 8, includes action 1)      [predicate: "prefix covers" for both name families]
        -> Q-436 revoke on TEST -> rolecheck view=all (j09 denied 42501, r27 pass, failures=0)
             -> Q-597 re-read of PayWebhookInbox -> C3 evidence (registered only after Q-383 freeze)
        -> coordinator GRANT -> B1 -> B2 -> B3 (+ Q-019) -> B4        [B1_B4_WINDOW_READINESS]

S04 (action 2): independent of every other action.   Feeds C12 only after B4.
S10 (action 3): independent of S11/W104 (the Q-440 plan has no S10 dependency, CODE-READ).

F-c (founder host step, SSO-1) --> P1 (persisted row readback, gateSatisfied false)
G5 transport decision (founder) --> P2 (N0: 403 FEATURE_DISABLED scope global, "S11-N0 PASS" row)
P0 (non-author security review APPROVE bound to the candidate head)
        P0 + P1 + P2 -> F-a (action 5, = action 4)  -> R0 readback -> E2E steps 4 to 13 -> F-b (same sitting)

C15 (action 6): after 14 of 14 MET, two-family run byte-equal and ELIGIBLE_FOR_FOUNDER_SIGNATURE.
```

No cycle remains: 1 is inside 8; 4 is inside 5; 7 precedes 8; 5 needs F-c, which is a founder step in SSO-1 (this is the only reason F-a cannot share the first sitting).

## 3. Minimal sittings and order

Why two and not one: P1 and P2 are agent runs that need F-c already written; F-a then needs their evidence. The founder cannot be asked to wait through agent work inside one sitting, so F-c sits in the first sitting and F-a in the second. Why not three: S04, S10 and the CP-23 steps all use the founder's AWS SSO profile; F-a and F-b are the only control-plane super-admin step-up actions.

| Sitting | Auth type | Contents (in this order) | Founder time (ESTIMATE) |
|---|---|---|---|
| **SSO-1** one AWS SSO start, TEST account | SSO sign-in, host-role and scoped e2e-seed sessions opened from it; the reviewer authenticator enrolment for S04 is a separate human MFA moment | 1) read-only pre-reads: CP-23 step 2 (prefix check), Q-019 `view=host`, P2 statement-logging read, S04 `CodeSha256`/handler and `status`; 2) CP-23 step 3 with action 1 (plan, checker, independent review, apply); 3) F-c (register `kiorly-clinic`, write its secret); 4) S10 (reconcile first, then checked plan) if READY; 5) S04 approval if READY | 80 to 120 min including waits for the plan reviewer |
| **ADM-2** control-plane super admin, step-up MFA | `https://admin.test.kiorly.com` super admin plus step-up; no AWS | F-a (gate record), wait for R0 and E2E (agent work), F-b (revoke) | about 15 min of interaction plus an agent wait of tens of minutes |
| **SIG-3** | none (outside tooling) | C15 signature review | about 15 min review |

Rules that keep the count at two:
- **Do not open SSO-1 for step 2 alone.** B1 needs both step 2 and step 3; step 2 alone costs a second AWS sitting later. Schedule SSO-1 only when action 8 is READY.
- S04 and S10 attach to SSO-1 when READY at that time. If either is not READY on the day, it moves to ADM-2 only with an added AWS login for that sitting (still not a third sitting). F-c cannot move: it is a host shell step and must precede P1/P2.
- Whether the founder's SSO profile for S10 (`aws-kiorly-profile`, runbook) and the profile for the agent-roles stack resolve to the same login is **UNVERIFIED**; if they differ, SSO-1 has one extra `aws sso login`, not an extra sitting.
- F-b happens in ADM-2, same sitting as F-a (coordinator ruling 4). The gate stays recorded only for the window.

## 4. Per-action sheets

Common to every action: TEST only; LIVE untouched; no secret value typed into chat, repo, mailbox or log; stop at the first non-expected reading and tell the coordinator in chat (no secret, no account id).

### 4.1 Action 7: CP-23 step 2, T-11 document-name prefix check (read only)

| Field | Value |
|---|---|
| Purpose | Confirm the private T-11 role policy prefix covers both `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`; gates action 8 and B1 |
| Where / how | Founder SSO session. Read the private T-11 role policy (outside every repo, `TF_VAR_policy_dir`). No console change, no write command. Source text: checklist item 6 and `CP23_KERNEL_B1_B2_PREP_2026-12-27.md` row 2 |
| Command | none. Founder answers in chat one line: "prefix covers" or "prefix does not cover" for both name families |
| Expected result | "prefix covers" for both |
| Authentication | SSO sign-in only; whether the SSO profile itself prompts MFA is UNVERIFIED |
| Prerequisites | The sitting exists (SSO-1). **READY evidence for the sitting itself: none yet** (NOT READY until scheduled, no other predicate; checklist item 6) |
| Risk | None; read only. If "does not cover", B1 stays closed and a policy change is a new founder decision |
| Rollback | nothing changed |
| Verification evidence | coordinator mailbox ANSWER with the head SHA recording the one-line answer |
| Time (ESTIMATE) | about 5 min |

### 4.2 Actions 8 and 1: CP-23 step 3 with the Q-732 option C apply (agent-roles stack)

| Field | Value |
|---|---|
| Purpose | Create the `kiorly-test-marketplace-split-*` and platform split documents (CP-23 step 3, gates B1) and in the same apply update `provider_split_rolesplit` and `provider_split_rolecheck` so the Q-436 revoke of `PayWebhookInbox` from `kiorly_provider_jobs` can run (Q-732) |
| Where | Founder machine with the Clinic `origin/main` checkout at the head the coordinator names; directory `infra/tofu/live/staging/frankfurt/agent-roles/` |
| Prepared command text (final form: `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` section 4, profiles per `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` section 5b.0; **never run by an agent**) | `cd infra/tofu/live/staging/frankfurt/agent-roles` then `tofu init -input=false -backend-config="bucket=<staging-state-bucket>"`; export `TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `TF_VAR_policy_dir=<private policy folder>`, `TF_VAR_review_date` (no value is typed into chat); `tofu plan -out="$TMP/agent-roles.tfplan"` where `$TMP` is a private `mktemp -d` with the 36 flags from `--print-targets` in a quoted array (`CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` step 3); `tofu show -json "$TMP/agent-roles.tfplan" > "$TMP/plan.json"`; `node scripts/separation/agent-roles-plan-check.mjs --plan-json "$TMP/plan.json" --plan-file "$TMP/agent-roles.tfplan"` (merged: Clinic PR 1037, targets 36 after PR 1117 (A7; PR 1099 gave 30)); only after PASS and the independent plan review: `tofu apply "$TMP/agent-roles.tfplan"` |
| Expected result | checker PASS: 0 destroy, 0 replace, every add or change is a named `aws_ssm_document`; expectation 19 add and 17 change (CODE-DERIVED, see 2.1; includes `b4-verify`), including the 2 provider updates (Q-732); apply exit 0 with 0 destroy |
| Authentication | Founder SSO session able to read and write the state object, its lock object and the state KMS key. The agent role `kiorly-test-tofu-apply` is **not** used and **not** widened |
| Risk | The documents are inert until a coordinator window invokes them. Residual risks: (a) a wrong state bucket gives a misleading plan (the checker's named-address rule catches an empty-state plan as many extra adds); (b) a plan that includes anything other than SSM documents (STOP); (c) the apply session identity is broader than needed (see auth gates) |
| Rollback | Documents are inert: leave unused, or `tofu apply` of the previous state version; never invoke a document with `action=apply` as a test. For Q-436 the previous SQL documents are in git history. State object versioning is expected on the bucket (UNVERIFIED, read by the founder in the session) |
| Verification evidence | saved plan `sha256` (recorded before apply); checker PASS line; apply exit 0; the coordinator's read-only listing of each `kiorly-test-marketplace-split-*` document by name (no content); after the coordinator window: `kiorly-test-provider-split-rolecheck view=all` with `j09` denied 42501, `r27` pass, `failures=0` (MEASURED command ids, host label only); then Q-597 `PayWebhookInbox` re-read |
| Time (ESTIMATE) | 20 to 40 min including the reviewer wait |

**Auth gates for this step** (founder directive: least privilege, boundaries, KMS, state scope, positive and negative authorisation tests, saved plan, rollback, independent plan review). Status of each is shown honestly; the ones marked "needs row" are not built.

| Gate | Requirement | State | Evidence / owner |
|---|---|---|---|
| G-1 Identity | Apply with the founder's own SSO session: preferred Option B (narrow temporary permission set), fallback Option A (existing Founder SSO profile with G-3 to G-7 verified; formerly referred to as Option C). The agent apply role stays denied the state bucket and key (the Q-732 option of granting that role stays refused) | READY as a decision (relayed 30 Dec directive; coordinator ruling `0338Z` says A and C are founder-only; recording it in the register is Q-449) | `20261230T0338Z` ruling; register `REG-Q732-AGENT-ROLES-APPLY` |
| G-2 Least privilege | The founder session used for the apply should carry only: read/write on the one state object and its lock, KMS use of the state key, and `ssm` document create/update/describe on the `kiorly-test-*-split-*` names. Whether a permission set that narrow exists is **UNVERIFIED**; creating one is a security policy change (class D, founder authentication) | NOT READY: needs a decision row. If it does not exist, the compensating controls are G-3 to G-6 and this limitation is recorded, not hidden | needs row (coordinator, register) |
| G-3 State scope | The plan is created against `staging/frankfurt/agent-roles` only; checker rejects any address outside named SSM documents; no state migration inside this window (deepseek recommendation, Q-732 BLOCKER) | READY as text (checker merged, PRs 1037, 1041, 1099); step NOT READY | D2-G1, deepseek, claim row in `_docs/LLM_HANDOFF.md` (Q-732 / D2-G1), file `scripts/separation/agent-roles-plan-check.mjs` on main |
| G-4 Positive auth test | Founder session: `aws sts get-caller-identity` shows the expected TEST identity class; head-object on the state object returns 200; `tofu init` succeeds | NOT READY (text proposal; needs a row for an exact command block) | needs row |
| G-5 Negative auth test | After apply, an agent assumes `kiorly-test-tofu-apply` (an agent route) and repeats the head-object read-only attempt: still 403, and `kms:GenerateDataKey` on the state key still denied (proves no widening). Optionally an IAM simulation that a role outside the document allowlist cannot invoke the new documents | NOT READY (the 30 Dec denial is MEASURED once; the post-apply re-test does not exist) | needs row (deepseek or kimi; read-only) |
| G-6 Saved plan | Plan saved to a private temp dir, sha256 recorded, apply of that exact file only, temp dir removed | READY as text (CP23 section 4, G2 section 5b); step NOT READY | D2-G1 |
| G-7 Independent plan review | A non-author reviewer reads the redacted checker output (addresses, action types, sha; no variable values) before the founder types the apply | NOT READY: needs a reviewer on standby for the sitting | needs row (claude-independent-reviewer or kimi) |
| G-8 Rollback | As in the sheet above | READY as text; exercised never | this file |

Prerequisites with state:

| Prerequisite | State | Evidence |
|---|---|---|
| Source carries the Q-436 revoke (`providersplit-roles-apply.sql`) and the check expects `j09` 42501 and `r27` 42883 | READY | CODE-READ at Clinic `origin/main` (Q-732 BLOCKER, line refs there); documents merged: Clinic 810 `023af94ad`, 837, 892, 928, 904, 909 (B1_B4 readiness section 2, MEASURED) |
| Plan checker for the agent-roles plan (D2-G1) | READY (PR 1037; 36 targets after PR 1117 (A7; PR 1099 gave 30)); not run against a real plan | script and command text on `origin/main`; was claimed by deepseek 30 Dec 09:35Z (`_docs/LLM_HANDOFF.md`, row Q-732 / D2-G1) |
| Recorded plan counts stated before asking the founder | NOT READY | expectation 19 add / 17 change is CODE-DERIVED; only the founder's saved plan is evidence (agents cannot read the state) |
| Coordinator ruling: founder applies (option C), losing doc corrected | NOT READY as a record | the founder approval exists in the 30 Dec directive; the ruling record is D2-G2 (row Q-449) |
| CP-23 step 2 answered "covers" (action 7) | NOT READY | action 7 sheet |
| CP-03 window grant, deploy host lock free, at least 12 GiB free, each measured the same day | NOT READY | stale by design; coordinator Q-019 area. Disk was 11.02 GiB free in Clinic 849 (MEASURED earlier), below the 12 GiB floor named for this step; the disk-floor decision state is UNVERIFIED |
| Auth gates G-2, G-4, G-5, G-7 | NOT READY | table above |

### 4.3 Action 2: S04 synthetic provider review

| Field | Value |
|---|---|
| Purpose | A founder-only platform decision: approve the synthetic applicant in the Doctor verification queue with a privileged MFA step. Real provider records are never touched; only the synthetic organisation `[TEST_ONLY] KX Pricing Fixture (removable)` is selected |
| Exact URL | Demo site `https://d1ah2uwlpk1js0.cloudfront.net`; queue page `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` after sign-in (route CODE-READ; page load UNVERIFIED) |
| Prepared commands (all from the runbook, section 7.3, so there is one source) | F2-1 `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh status`; F2-2 same script `ensure` (type a new reviewer secret of at least 16 characters twice, hidden); F2-3 sign in as `s04.reviewer@kx-test-only.kiorly.test`, enrol the authenticator; F2-4 menu Doctor verification, open the applicant starting `[TEST_ONLY]`, tick the four physician checklist items, approve; F2-5 say "F2 done" in chat; F2-6 `status` again. Pre-reads for readiness: `aws lambda get-function-configuration --function-name "$KX_DEMO_SEED_FN" --query '{sha:CodeSha256,handler:Handler}' --output json` and the environment read to a mode-600 temp file, deleted after |
| Expected result | F2-1: `reviewerExists:false` (or `reviewerActive:false`), `applicantStatus:"PENDING"`, `pendingSynthetic` at least 1. F2-6: `applicantStatus:"VERIFIED"`, `reviewerMfaEnabled:true`, `pendingSynthetic` one lower. Agent journey step reports `PARTIAL`, exit 0, `verdict` stays `null` (CODE-READ) |
| Authentication | AWS SSO plus MFA to open the scoped e2e-seed session, and the reviewer's own authenticator enrolment on the Demo site: two human MFA moments (the older checklist says one) |
| Prerequisites | see table below |
| Risk | Creates one reviewer account on the Demo stack. A reviewer left active is an open account: retire it |
| Rollback | `founder-s04-reviewer.sh retire`, then `status` shows `reviewerActive:false`; delete the authenticator entry |
| Verification evidence | the F2-1 and F2-6 `status` outputs (booleans and counts only) pasted into chat by the founder; agent readback run sheet section 4 |
| Time (ESTIMATE) | about 25 min including pre-reads |

| Prerequisite | State | Evidence |
|---|---|---|
| Runbook and run sheet merged (Q-447 docs) | READY | Q-447 DONE: Clinic PR 932 `d96120de5`, provider-services PR 197 `00afcfde5` |
| Offline preflight passes on the founder-observed values | NOT READY | 12 of 12 offline tests pass, FIXTURE_TESTED (`20261230T0424Z`); the real values do not exist: Demo function `CodeSha256` and handler MISSING |
| Deployed Demo image carries `fixture.kx-s04-reviewer` | NOT READY (UNVERIFIED) | deploy run `52103516577`, head `8033eedb`, contains PR 742; whether the function carries it is unread (S04-G1) |
| Applicant `PENDING` on the Demo database | NOT READY (UNVERIFIED) | last measured 26 Dec (S04-G2) |
| Founder e2e-seed role may call `lambda:GetFunctionConfiguration` (gate 6) | NOT READY (UNVERIFIED, policy private) | the founder confirms in the session; no agent can |
| Ruling that Demo evidence counts for C12 (env TEST) or a TEST design | RULED (31 Dec, batch 2): Demo is NOT TEST for formal AH-C2 acceptance; supplementary only; designated TEST evidence needed (Q-819) | S04-G4 closed by the founder ruling in `FOUNDER_PENDING_DECISIONS.md` section "2026-12-31 founder decisions (batch 2)" |
| Optional: fixture clinic phone not marked synthetic (finding P5) | not a blocker | deepseek offers a small fixture PR if the coordinator asks |

### 4.4 Action 3: S10 provider-sites edge (reconcile first)

The directive names "S10 `kiorly.sites` with saved plan 0 destroy". **Reconciliation against the repo and mailbox evidence:** the `kiorly.sites` API edge, `sites-origin` A/AAAA, 5xx alarm, CI invalidation and CSP delta were **already applied** on 25 Dec (workspace state serial 83), MEASURED by Q-448 on 29 Dec, read-only; the workspace TEST plan was 0 add, 0 change, 0 destroy resource changes (outputs-only refresh pending, finding F7). The wildcard certificate, SNS topic and three alarms were applied 18 Dec (provider-sites state serial 1). What remains is the **provider-sites tenant edge: 11 add, 0 change, 0 destroy**. These facts are MEASURED on 29 Dec and are **UNVERIFIED today** without an AWS read; step R below re-measures them before anything else.

| Field | Value |
|---|---|
| Purpose | Create the shared multi-tenant distribution, key-value store, host-header function, cache and origin-request policies, connection group, wildcard tenant and wildcard DNS for provider sites on TEST. No page is served until the `/kx/test/sites` secret, a published snapshot and the human route gate exist |
| Prepared commands (text) | **R (reconcile, read only):** `tofu plan` (read-only, `-lock=false`, no saved file) in the workspace TEST stack: expect 0 add, 0 change, 0 destroy for `kiorly.sites`; if it shows anything else, STOP, because no checker exists for that stack (needs row). In `infra/tofu/live/staging/frankfurt/provider-sites`: export `AWS_PROFILE=aws-kiorly-profile`, `STATE_BUCKET`, `TF_VAR_origin_domain`, `TF_VAR_wildcard_zone_id`, `TF_VAR_origin_edge_secret` from the founder's own store (never on argv, never printed), `unset TF_ENCRYPTION`, `tofu init -backend-config=...`, `tofu state list \| sort` must show exactly the 5 already-applied instances. **Apply:** from the repo root `bash scripts/separation/provider-edge-apply.sh` (plan, `tofu show -json`, `provider-edge-plan-check.mjs`, read-only wildcard and distribution checks, typed confirmation `RECORDED-F9-AND-CHECKS:<hash12>`, re-hash, apply of that checked file) |
| Saved-plan review gates (all must hold before typing the confirmation) | **(1)** plan sha256 recorded and equal after re-hash; **(2)** checker PASS: exactly the 11 named creates with module prefix and count index, 0 update, 0 delete, 0 replace, no import or move, no errored or deferred plan; an agent-roles-sized plan (19 add, 17 change) means the wrong state bucket or stack (STOP); **(3)** recurring cost note recorded: the `/kx/test/sites` secret is about 0.4 USD per month (an extra paid commitment in the Q-448 scope row, needs the founder's explicit approval, D-AG step 3), plus CloudFront and Route 53 usage that is not measured here (ESTIMATE: small at TEST volume, not quantified); **(4)** DNS: wildcard record absent and no other distribution claims `*.test.kiorly.com` (both read-only checks print nothing); `www` and `mail` decision recorded (Q-615); **(5)** TLS: the certificate is ISSUED and validation CNAME untouched; **(6)** edge and origin: after apply the route stays off (`KX_SITES_ROUTE=off`, human gate); the live `sites-origin` host answers its uniform empty 404; **(7)** isolation: a tenant host answers only its own snapshot, unknown hosts refuse with the same empty 404; no data is involved |
| Expected result | checker PASS, `Apply complete! Resources: 11 added, 0 changed, 0 destroyed` |
| Authentication | Founder's own TEST AWS profile (`aws-kiorly-profile` per runbook). Using the agent role `kiorly-test-tofu-apply` instead is UNVERIFIED (no `acm:*` write, restrictive guard) and would need an explicit ruling (S10-G6) |
| Risk | The wildcard record makes every name under `test.kiorly.com` without an exact record reach the edge (exact records keep winning); signing key lands in plaintext SSE-S3 state unless F9 is decided otherwise (Q-616); certificate alarms notify a topic with zero subscriptions (Q-613) |
| Rollback | `FOUNDER_APPLY_COMMANDS.md` section Rollback: instant `KX_SITES_ROUTE=off`; ordered targeted destroys (wildcard DNS first, certificate and alarms last; `enable_edge=false` does not work); image rollback needs `ecr-protect.sh restore --manifest` first; delete `/kx/test/sites` if created. A rollback plan that adds a destroy needs its own saved-plan review |
| Verification evidence | PASS line and plan sha256; apply output; read-only probes of the edge host (empty 404 for unknown hosts); label DEPLOYED_TEST only after the apply output, VERIFIED_TEST only after a certificate and tenant content check (not possible until secret and snapshot exist) |
| Time (ESTIMATE) | 20 to 30 min |

| Prerequisite | State | Evidence |
|---|---|---|
| Plan checker and founder script with red tests | READY | Q-736 DONE: Clinic PR 1025 `c90b59a6f` and PR 1029 `959d54c3`, both MERGED; checker 17 of 17 tests (deepseek MEASURED) |
| Protected-image deploy and rollback path | READY | Q-614 DONE (workspace PR 652 `e3c17030c932`); runbook states the pin was restored from the protected copy on 30 Dec 2026 |
| Decision Q-616 (state protection F9: migrate to KMS state or accept SSE-S3) | NOT READY | row OPEN; proposed answer 30 Dec in `20261230T0326Z` |
| Decision Q-615 (`www` / `mail`: exact records or accept unknown-host 404) | NOT READY | row OPEN; proposal: accept the 404 for this TEST edge apply |
| Decision Q-613 (alarm topic, variant 11 add / 3 change / 1 destroy) | NOT READY | row OPEN; the variant adds a destroy, so it needs its own plan review and is out of the 11-add apply |
| Founder approval of the `/kx/test/sites` secret cost (about 0.4 USD per month) | APPROVED (31 Dec batch 2, Option A, resource-specific); creation NOT_STARTED | `REG-S10-SECRET-COST` in the register; runbook Q-817; no longer a founder ask |
| Identity that applies the stack confirmed (S10-G6) | NOT READY | deepseek recommends the founder's own profile; coordinator ruling not recorded |
| Reconcile read of the workspace stack for `kiorly.sites` (R) | NOT READY | MEASURED only on 29 Dec; same-day read is part of the sitting |
| Checker for a non-zero workspace plan (only if R is not 0/0/0) | MISSING | needs row |
| Corrected scope text in the register and the older checklist (item 2 says "apply `kiorly.sites`") | NOT READY | S10-G8, row Q-449; this file supersedes the wording but the register is not updated |

### 4.5 Actions 5 and 4: W104-DSITE gate record (F-a), S11 TEST-only flag lift, revoke (F-b)

**Ordering rule (gate ordering):** security review at the current candidate SHA first (P0); then step 0 persisted-row readback (P1); then N0 pre-gate negative control (P2); **then** the founder records the gate (F-a); readback (R0); E2E; the founder revokes (F-b). The flag is never enabled before the gate record; there is no separate lock-lift (`PUT admin/flags/:key/values` is the wrong route and is never used). `clinic.direct_site_api_v1` stays `LAUNCH_LOCKED`; F-a satisfies the gate for TEST only, and the boundary for the run is the DIRECT_SITE client allowlist plus an org-OFF second synthetic tenant (coordinator ruling `20261230T2310Z`, ruling 1: not a global override).

| Field | Value |
|---|---|
| Purpose | F-a: record gate evidence `W104-DSITE` on the TEST control plane so the synthetic organisation evaluates ON and the direct-site journey can be proven; F-b: revoke it at the end of the same sitting |
| Exact URL and routes | Flags page `https://admin.test.kiorly.com/flags` (route CODE-READ at Marketplace `204219bc`; **UNVERIFIED as a loaded page**), Gate dialog `apps/ops/src/pages/flags/GateDialog.tsx`. API behind it: F-a `PUT /api/v1/admin/flags/clinic.direct_site_api_v1/gate`, body keys `gateId`, `approver`, `approvedOn`, `documentUrl` (or `approvalTicketId`); F-b `POST /api/v1/admin/flags/clinic.direct_site_api_v1/gate/revoke`, same guards (CODE-READ, Q-440 plan section 1.2 and F-b row; kimi marked F-b UNVERIFIED, this resolves it to CODE-READ, run UNVERIFIED). Prefer the console UI with the founder's own step-up; no token is typed into a shell |
| Body values (founder fills; no value invented here) | `gateId` `W104-DSITE`; `approver` the founder's approver id; `approvedOn` the UTC time of the act; `documentUrl` the commit-pinned URL of the P0 review file (see P0 below) |
| Expected result | R0 by agents: snapshot version bumped, key `gateSatisfied: true`; organisation A evaluates ON; synthetic tenant B (org OFF) evaluates OFF with scope `org`. After F-b: next snapshot `gateSatisfied: false`; a fresh client gets 403 `FEATURE_DISABLED` scope `global`; zero active DIRECT_SITE clients |
| Authentication | Control-plane super admin plus step-up MFA (`@SuperAdminOnly() @StepUp()`); the route says only a human may call it; the founder must pass the `ownsFlagProduct` check for `kiorly-clinic` |
| Risk | TEST control plane only, one flag, one gate id; every other flag and all LIVE values untouched; synthetic data only. A gate left recorded is the main risk: F-b in the same sitting |
| Rollback | R1 client deactivated (every call 401), F-b revoke, R3 tenant B and the org-OFF row retired; no other flag or LIVE state is ever written |
| Verification evidence | `FlagGateEvidence` row for `W104-DSITE` on TEST (recorded by the founder), revoke row, R0/R1/R3 readbacks, `S11 PASS` and `S11c PASS` rows in `journey.tsv`, all recorded as `TEST_RUNTIME_VERIFIED` only through `ah-c2-verify.mjs` after the Q-383 freeze |
| Time (ESTIMATE) | 5 min F-a, 5 min F-b, plus an agent wait |

| Prerequisite (in the required order) | State | Evidence |
|---|---|---|
| **P0** Independent non-author security review APPROVE | PARTIAL: APPROVE exists, **not yet bound to the candidate head** | kimi APPROVE bound to Clinic `90f10237266df9d8e3f14b35f6da6bb15372323d` (file `20261230T0315Z-kimi-to-claude-claude-coordinator-ANSWER-security-review-APPROVE-q440-s11-post-pr1022.md`, tests 6/6, 65/65, 42/42, 17/17 MEASURED). Candidate heads are not frozen (Q-383), so a delta check is needed: no change under `apps/` or the direct-site scripts between `90f10237` and the head used for the window. Needs row (Q-440 follow-up, kimi or independent reviewer). That file's commit-pinned blob URL is the `documentUrl`; the URL must be supplied by the coordinator |
| S1 harness fix, `journey.tsv` rotation, `n0` exit semantics | READY | Clinic PR 1020 `6697f1e52` and PR 1022 `90f10237`; kimi MEASURED tests above |
| G1 to G6 code (BC key, Marketplace seed, contracts, Clinic per-key snapshot authority, synthetic client, journey harness) | READY as merged code only | Marketplace 738 `204219bc`, Clinic 1017, 943, 936, contracts 68 and PR 940 (queue rows Q-709, Q-710, Q-440). Merged is not runtime evidence |
| Deployed on TEST | READY for the builds named | Clinic TEST build `dd72ba46` (contains G4) and Marketplace `204219bc` (contains G2), MEASURED by kimi 30 Dec |
| **F-c** register `kiorly-clinic` and write its secret (founder, SSO-1) | text READY, **step NOT READY** | commands file `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md`, commit `c632bec9a`, Q-738 DONE. Two preconditions in that file are unanswered: the snapshot-serving container and its database (route decision), and the founder's host role may write the secret bag |
| Snapshot route resolved (404 today: `platform-api` runs the Marketplace role) | NOT READY | proposal merged (Q-737 DONE, Clinic PR 1024 `1dc854451`, snapshot-only owner module recommended); **no implementation row exists** (needs row), and the coordinator decision is not recorded |
| **P1** persisted `kiorly-clinic` snapshot row read back: `launchLocked: true`, `gateSatisfied: false` | NOT READY | needs F-c, the route, and a read path for the persisted row (Q-710 follow-up, needs row) |
| G5 transport decision: `fixture.direct-site-synth` is in no `SEED_ALLOWED_OPERATIONS`; enabling it is an IAM or infra change | DECIDED (31 Dec, batch 2): Option A via reviewed PR, J2 first, J1 second, J3 NAT not approved; implementation NOT READY (Q-815) | register row REG-S11-G5-TRANSPORT, batch 2 |
| **P2** N0: signed slot request before the gate returns 403 `FEATURE_DISABLED`, scope `global`, with an `S11-N0 PASS` row recorded | NOT READY | needs G5 and an issued synthetic client; the gate checks the row, not the `n0` exit code |
| Fresh no-deploy-in-progress and deploy lock free, disk above the floor | NOT READY | stale by design; coordinator checks on the day |

### 4.6 Action 6: C15 signature

| Field | Value |
|---|---|
| Purpose | Sign the AH-C2 independent-verification report. `SEPARATION_CLOSED` is set only after the signature and the independent verification |
| Command (text) | `node scripts/separation/ah-c2-verify.mjs` must print `ELIGIBLE_FOR_FOUNDER_SIGNATURE`, exit 0, `metOf14 == 14` |
| Expected / authentication | the signature is outside every tool; the tool never signs and never sets C15 MET |
| Prerequisites | **NOT READY.** MEASURED (AH_C2_MATRIX, Clinic `c785d999b`): `VERDICT: NO_GO`, `metOf14` 0, MET 0, BLOCKED 1, NOT_RUN 13, `candidate.repos.*.sha` all `null`. Requires 14 of 14 independently verified (two verifiers, one of a different family), a byte-equal two-family run, registered candidate SHAs |
| Risk / rollback | A signature given too early is the risk; therefore the founder is **not asked** until the evaluator prints the verdict |
| Verification evidence | founder signature recorded; coordinator ANSWER with the verifier output and head SHAs |
| Mandatory line: N7 | N7 (old login role retirement) is a MANDATORY C15 final-closure prerequisite (founder decision SEP-N7-H0 Option 2, 31 Dec 2026: no longer an H0 or C02 blocker; not an exemption, waiver or optional follow-up). The evaluator enforces it (`c15Prerequisites` id `N7`): without a valid, head-bound, independently verified N7 record C15 prints `BLOCKED` with `N7_PREREQUISITE_UNMET` and the verdict is never `ELIGIBLE_FOR_FOUNDER_SIGNATURE`. Before revoking the legacy role: verify remaining dependencies, prepare rollback, confirm each service works through its own independent credentials. Before the C15 signature is requested: (1) execute the authorized N7 revocation; (2) verify the legacy role can no longer authenticate; (3) verify independent services remain operational; (4) verify no unauthorized cross-database access remains; (5) record runtime evidence and independent verification (record kind `TEST_RUNTIME_VERIFIED`, fields `checks.*` all `true`, `executedBy` and a different-family `verifiedBy`, review record `N7` APPROVE at the candidate heads); C02 must itself be MET on its own credential-isolation evidence. |
| Time (ESTIMATE) | about 15 min review |

## 5. Engineering tasks that make each prerequisite READY

"Needs row" means no queue row was found on `origin/main` `d943091f3`; rows Q-788 to Q-800 were added afterwards (Q-799 S11 TEST journey tests, Q-800 post-apply DNS/TLS/edge checks).

| # | Task | Makes READY | Owner (proposed) | Queue row |
|---|---|---|---|---|
| E1 | Agent-roles plan checker (named `aws_ssm_document` adds/updates only, 0 destroy), recomputed expected counts or the exact missing input, founder command block in private-temp style | actions 1, 8 (G-3, G-6) | deepseek | DONE (PRs 1037, 1041, 1099); keep the D2-G1 row until Q-449 records it |
| E2 | Record ruling "founder applies via option C, losing doc corrected, Q-732 subsumed in CP-23 step 3" and the Q-436 follow-through | actions 1, 8 (G-1) | coordinator | Q-449 (D2-G2) |
| E3 | Positive and negative auth test text, post-apply re-test of the agent role, optional IAM simulation | action 8 (G-4, G-5) | deepseek or kimi (read only) | Q-788 |
| E4 | Decision on a narrower founder permission set for this apply (state object, lock, state key, named SSM documents) or recorded acceptance of the broader session | action 8 (G-2) | coordinator, then founder (class D) | Q-789 |
| E5 | Independent reviewer on standby for the saved-plan review during SSO-1 | actions 8, 3 (G-7) | claude-independent-reviewer or kimi | Q-790 |
| E6 | CP-03 window grant, host lock, disk at least 12 GiB, memory reading plan (Q-019 `view=host`); recorded same day | action 8 | coordinator | Q-019 |
| E7 | Same-day host and disk measurement is stale by design: re-measure on the day | actions 8, 3 | coordinator | Q-019 area |
| E8 | S04: read `CodeSha256`, handler and `status` (founder reads, agents run the offline preflight), record the expected value | action 2 | deepseek (preflight), founder (reads) | Q-782 |
| E9 | S04-G4 ruling: Demo evidence counts for C12, or a TEST design | action 2 | coordinator | Q-449 |
| E10 | S10 decisions Q-616, Q-615, Q-613; secret cost approved (31 Dec, REG-S10-SECRET-COST); S10-G6 identity ruling; corrected scope text | action 3 | coordinator then founder | Q-616, Q-615, Q-613 (OPEN); secret cost and identity: Q-798; text under Q-449 |
| E11 | Checker or procedure for a non-zero workspace `kiorly.sites` plan, only if the reconcile read is not 0/0/0 | action 3 | deepseek | Q-791 (reconcile read), Q-792 (checker) |
| E12 | P0 delta check from `90f10237` to the candidate head and commit-pinned `documentUrl` | action 5 | kimi or independent reviewer | Q-793 |
| E13 | Snapshot route implementation after the coordinator decision on Q-737 | actions 5, 4 (P1) | deepseek | Q-794 |
| E14 | Read path for the persisted snapshot row | action 5 (P1) | deepseek | Q-795 |
| E15 | G5 transport founder decision and, if approved, the IAM or infra change plan | action 5 (P2) | coordinator then founder | Q-796 |
| E16 | Answer the two F-c preconditions (snapshot container and database; host role may write the bag) | action 5 (F-c) | coordinator, founder | Q-738 (DONE text); decisions Q-797 |
| E17 | Q-383 freeze with PR 731, BC 264 to 266, Marketplace 739/740 settled (all MERGED per matrix), workspace 646/649/650 and Clinic 981 | registration of every record, action 6 | coordinator | Q-383, Q-428 |
| E18 | 14 of 14 MET path to `ELIGIBLE_FOR_FOUNDER_SIGNATURE` | action 6 | all | see `AH_C2_MATRIX_2026-12-31.md` section 3 |

## 6. Founder-only items that are not among the eight but sit in the same sittings

Listed so the founder is not asked twice (no new ask is created here): F-c (above); G5 transport decision (above); D1 criterion 7 drift decision A or B (decision only, no auth, it does not make C7 pass; answer when the coordinator posts the decision card); the private tenant scope file for C9/C10 (create a `0600` file outside every repository, tell the coordinator only that it exists; not part of any sitting); Q-019 `view=host` read and a larger host (about +30 USD per month, a financial commitment, founder-only) only if the swap or idle-stop option fails.

## 7. Founder instructions in one list (only when the coordinator says READY)

1. SSO-1: sign in once; answer the prefix check (action 7); read the S04 values and confirm gate 6; run the checked agent-roles plan, wait for the independent review, apply (actions 8 and 1); run F-c; run `bash scripts/separation/provider-edge-apply.sh` if S10 is READY; run the S04 steps if READY; then stop and tell the coordinator in chat.
2. Wait for the agents' P1, P2 and window evidence. Do not start ADM-2 before the coordinator posts all of P0, P1, P2 as evidenced.
3. ADM-2: step-up sign in; F-a; tell the coordinator; wait for R0 and E2E; F-b; confirm the readback.
4. SIG-3: only after the evaluator prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`.

## 8. Non-claims and statuses

Nothing was applied, activated, recorded or contacted. No AH-C2 criterion is marked MET by this file (`scripts/separation/ah-c2-verify.mjs` is the only source of MET). Counts of resources in the agent-roles plan, whether `kiorly.sites` is still in sync, and every Demo or TEST runtime fact are UNVERIFIED until read in the sitting. Four statuses for this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE. Founder execution status: NOT READY.

## Cross references

- `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` (on `origin/main` when this file was pushed): the CP-23 steps 2 and 3 and Q-019 detail, expected plan counts and the host reads. This file does not duplicate it; where the two differ, that file wins for the CP-23 and Q-019 details and this file wins for the cross-action ordering and sittings.
- `C13_RTO_AND_C14_DISPATCH_DRAFT_2026-12-31.md` (on `origin/main`): C13 RTO and C14 dispatch authority, not founder sittings.
- `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (31 Dec block) and `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md` are not edited; this file supersedes their ordering for the eight actions. Folding it into the single founder list is row Q-449.

## Batch 2 update (31 Dec 2026 founder decisions)

Recorded in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, section "2026-12-31 founder decisions (batch 2)". Rows E4, E9, E10, E15 and E16 above are superseded as follows; nothing was applied or executed.

- E4 (G-2 permission set): Option B approved as preferred, Option A only as conditional fallback with G-3 to G-7 independently verified (Q-816).
- E9 (S04-G4): ruled, Demo is not TEST for formal AH-C2 acceptance; TEST evidence row Q-819.
- E10 (S10): `/kx/test/sites` secret approved (Option A, about USD 0.40 per month, resource-specific); provisioning runbook and cleanup Q-817. The S10-G6 identity ruling is unchanged.
- E15 (G5 transport): Option A via reviewed PR, J2 first (Q-815).
- E16 (F-c host role): controlled check in SSO-1 F-c step 1; if denied never broaden automatically; create-only proposal prepared in advance (Q-818).
- Sittings SSO-1, ADM-2, SIG-3 unchanged; SIG-3 only after 14/14 and ELIGIBLE_FOR_FOUNDER_SIGNATURE; no founder attendance while NOT READY.
