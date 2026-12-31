# Q-788: CP-23 step 3 gates G-4 and G-5, authorization test commands (pre-apply half) (31 Dec 2026)
> NAMING NOTE (31 Dec 2026): 'Q-732 option C' in this file is the Q-732 BLOCKER letter for the founder-authenticated apply, not an Identity Center letter (there Option B = narrow set, preferred; Option A = fallback, earlier 'Option C').
Docs only. Nothing here was executed against AWS by the author. Placeholders in `<...>`; no secrets, no account id, no instance id, no policy text. Evidence labels: CODE-READ (Clinic `origin/main`), MEASURED-LOCAL (offline probe run on fixtures, no AWS), UNVERIFIED (needs AWS).
Scope: Q-732 option C (founder-run apply of the saved agent-roles plan). This file is the PRE-APPLY half only. The POST-APPLY half (the same negatives re-run after the apply, with exit codes recorded) waits for the founder run and stays on Q-788 as open.
Sources: `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` (sections 1d and 3, negatives N1 to N10), `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`, `scripts/separation/agent-roles-authz-probe.mjs` (+ `.fixtures.mjs`, merged by PR 1044), `scripts/separation/agent-roles-plan-check.mjs` (PR 1037).

## 0. Who runs what

| Tag | Runner | Credentials | Changes anything |
|---|---|---|---|
| `AGENT_OFFLINE` | any agent | none, no network | no (writes only to `$Q788_TMP`) |
| `FOUNDER_RUN` | founder, own SSO profile `<founder-sso-profile>`, region `eu-central-1` | founder only, never given to an agent | no for every command in this file (read-only or local-file only) |
| `AGENT_READONLY_LIVE` | agent with an existing TEST session (T-01, T-11 or the read-only simulate role), inside a granted CP-03 window | existing agent role | no (`iam simulate-*`, `get-*`, `head-object`); needs the coordinator window grant; not runnable without it |

Rule for every block: record role label, UTC time, exit code and the single result line. Never paste an account id, ARN with an account id, instance id, token or policy text into the mailbox.
A FAIL in a positive case means: STOP, do not plan or apply, send a mailbox BLOCKER. A FAIL in a negative case (something is allowed that must be denied) means: STOP, do not apply, BLOCKER to the coordinator; it is never "fixed" by editing the expectation.

## 1. Block A: offline probe self-check, positive and negative (`AGENT_OFFLINE`)

Proves the probe itself catches denials before it is trusted on a real export. Fixture policies are UNVERIFIED placeholders, not the real roles. Run from a checkout of Clinic `origin/main`.

```sh
export Q788_TMP="$(mktemp -d)"
node --input-type=module -e "
import { writeFileSync } from 'node:fs';
import { fixturePolicies, fixtureExpectations } from './scripts/separation/agent-roles-authz-probe.fixtures.mjs';
const d = process.argv[1];
const all = fixtureExpectations();
writeFileSync(d+'/policies.json', JSON.stringify(fixturePolicies()));
writeFileSync(d+'/expect-allow.json', JSON.stringify(all.filter(e => e.expect === 'allow')));
writeFileSync(d+'/expect-deny.json', JSON.stringify(all.filter(e => e.expect === 'deny')));
const m = fixturePolicies(); m.principals['kiorly-test-tofu-apply'].identityPolicies.pop();   // mutant: the guard deny removed
writeFileSync(d+'/policies-mutant.json', JSON.stringify(m));
writeFileSync(d+'/expect-wrong-principal.json', JSON.stringify([{ id:'W1', principal:'kiorly-test-host-triage', action:'ssm:SendCommand', resource:'arn:aws:ssm:eu-central-1:000000000000:document/kiorly-test-provider-split-rolecheck', expect:'deny', category:'role-assumption-unlisted' }]));
writeFileSync(d+'/expect-wildcard.json', JSON.stringify([{ id:'X1', principal:'kiorly-test-provider-split', action:'ssm:SendCommand', resource:'*', expect:'deny', category:'iam-escalation' }]));
" "$Q788_TMP"
P=scripts/separation/agent-roles-authz-probe.mjs
node $P --policies "$Q788_TMP/policies.json" --expectations "$Q788_TMP/expect-allow.json"            ; echo "A1 exit=$?"
node $P --policies "$Q788_TMP/policies.json" --expectations "$Q788_TMP/expect-deny.json"             ; echo "A2 exit=$?"
node $P --policies "$Q788_TMP/policies.json" --expectations "$Q788_TMP/expect-wrong-principal.json"  ; echo "A3 exit=$?"
node $P --policies "$Q788_TMP/policies-mutant.json" --expectations "$Q788_TMP/expect-deny.json"      ; echo "A4 exit=$?"
node $P --policies "$Q788_TMP/policies.json" --expectations "$Q788_TMP/expect-wildcard.json"         ; echo "A5 exit=$?"
rm -rf "$Q788_TMP"
```

| Case | Kind | Expected output pattern | Expected exit | What a FAIL means |
|---|---|---|---|---|
| A1 | POSITIVE (5 allow expectations: provider-split on its documents, founder session on state key and KMS, broker assumes provider-split) | `PASS agent-roles authz probe: 5 expectations met` | 0 | probe cannot see a legitimate grant; do not trust its negatives |
| A2 | NEGATIVE (10 deny expectations: apply role on state object and state KMS key, provider-split on foreign KMS, IAM create and PassRole, db-split document, db-split and triage assuming unlisted roles) | `PASS agent-roles authz probe: 10 expectations met` | 0 | the fixture no longer denies something it must; stop |
| A3 | NEGATIVE, wrong principal (host-triage invoking a provider-split document) | `ok   W1 ... expected=deny actual=deny reasons=no-allow` | 0 | a principal outside the allowlist is treated as allowed |
| A4 | NEGATIVE CONTROL, the guard deny removed from the apply role | `FAIL D1-...`, `FAIL D2-...`, `FAIL D3-...` then `FAIL agent-roles authz probe: 3 of 10 not met` | 1 (MUST be 1) | exit 0 here means the probe cannot detect a lost guard: its PASS on a real export is worthless |
| A5 | NEGATIVE CONTROL, wildcard resource | `FAIL X1 ... actual=indeterminate reasons=wildcard-request-not-modelled` | 1 (MUST be 1) | exit 0 means a wildcard can pass as a denial |

MEASURED-LOCAL on 30 Dec 2026 (fixtures, no AWS): A1 exit 0 (5 met), A2 exit 0 (10 met), A3 exit 0, A4 exit 1 (3 of 10 not met), A5 exit 1 (indeterminate).

## 2. Block B: founder positive checks, before any plan (`FOUNDER_RUN`, read-only)

Same SSO sitting as the Q-732 option C procedure section 1d, steps 0 and 1. Nothing is changed. Set once: `export AWS_PROFILE=<founder-sso-profile> AWS_REGION=eu-central-1`.

```sh
# B1 identity class: must be the SSO role, not an agent role
aws sts get-caller-identity --query Arn --output text ; echo "B1 exit=$?"
# B2 the state object is readable (no lock object check below)
aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate \
  --query '[ContentLength,LastModified,VersionId]' --output text ; echo "B2 exit=$?"
# B3 no lock left behind (a NotFound / 404 is the expected result)
aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate.tflock ; echo "B3 exit=$?"
# B4 backend init (from infra/tofu/live/staging/frankfurt/agent-roles at the coordinator-named <HEAD_SHA>)
tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1" ; echo "B4 exit=$?"
# B5 plan check (after the targeted saved plan of the procedure, section 1d step 3)
shasum -a 256 agent-roles.tfplan
tofu show -json agent-roles.tfplan > agent-roles.plan.json
node scripts/separation/agent-roles-plan-check.mjs --plan-json agent-roles.plan.json --plan-file agent-roles.tfplan ; echo "B5 exit=$?"
```

| Case | Kind | Expected output pattern | Expected exit | What a FAIL means |
|---|---|---|---|---|
| B1 | POSITIVE | one ARN containing `assumed-role/` and the SSO permission set name `<founder-sso-role-name>`; NOT `kiorly-test-` | 0 | wrong identity class (an agent role or the wrong account): STOP, log in again |
| B2 | POSITIVE | three tab-separated fields: a positive size, a timestamp, a version id or `None` | 0 | profile cannot read the state: option C cannot proceed, nothing changed; record `ContentLength`, `LastModified`, `VersionId` for rollback |
| B3 | POSITIVE (absence) | `An error occurred (404) when calling the HeadObject operation: Not Found` | 254 or 255 (AWS CLI error exit) | the object exists: another run holds the lock; STOP, do not plan |
| B4 | POSITIVE | `OpenTofu has been successfully initialized!` | 0 | backend or KMS read denied for the founder profile: STOP, BLOCKER (this is the first KMS use) |
| B5 | POSITIVE | `PASS agent-roles plan: 16 add, 14 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64 hex>` | 0 | exit 1 (STOP) or 2 (invalid): do not apply; send the checker output (names, actions, counts, sha only) to the coordinator |

Only the B5 PASS line plus the independent reviewer APPROVE bound to that plan sha256 and `<HEAD_SHA>` allows the apply (procedure section 1d, step 5).

## 3. Block C: real-export offline probe (`FOUNDER_RUN` export, then `AGENT_OFFLINE` or founder runs the probe)

The exported policy text stays private (never committed, never mailed). Export, then probe, in a private folder `<private-dir>`:

```sh
# C0 export (FOUNDER_RUN, read-only; repeat per role in the policies file, names only here)
aws iam get-role --role-name kiorly-test-provider-split --query 'Role.AssumeRolePolicyDocument' --output json
aws iam list-role-policies --role-name kiorly-test-provider-split --output text
aws iam get-role-policy --role-name kiorly-test-provider-split --policy-name <policy-name> --query PolicyDocument --output json
aws iam get-role --role-name kiorly-test-provider-split --query 'Role.PermissionsBoundary.PermissionsBoundaryArn' --output text
# C1 assemble <private-dir>/policies.json and <private-dir>/expectations.json in the shape documented at the top of the probe,
#    reusing the 15 fixture expectations (ids A1..A5, D1..D10) with the real principals and real ARNs, then:
node scripts/separation/agent-roles-authz-probe.mjs --policies <private-dir>/policies.json --expectations <private-dir>/expectations.json ; echo "C1 exit=$?"
```

| Case | Kind | Expected output pattern | Expected exit | What a FAIL means |
|---|---|---|---|---|
| C1 | POSITIVE and NEGATIVE together (5 allow, 10 deny) | `PASS agent-roles authz probe: 15 expectations met (offline model, UNVERIFIED against live)` | 0 | exit 1: one line starts `FAIL <id>`; an allowed negative is a STOP and BLOCKER; an `indeterminate` (conditional or wildcard) is not a pass, evaluate it live in Block D. Exit 2: malformed input, fix the file, not the probe |

The offline result is a model: SCPs, session policies, KMS grants and condition keys are not modelled (probe header). It does not replace Block D.

## 4. Block D: live negative authorization checks (`AGENT_READONLY_LIVE`, needs the CP-03 window grant)

All use `iam simulate-principal-policy` or read-only `get-*`; they change nothing. Run once BEFORE the apply (baseline: must already be denied, because option C does not touch these roles) and again AFTER the apply (the post-apply half, run by the agent after the founder run, with the denied line recorded as MEASURED). Replace `<role-arn-of-...>` with the role ARN read from the session (never write the account id into the mailbox; record only the role label).

```sh
# D1 apply role cannot touch the agent-roles state object (guard deny)
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-tofu-apply> \
  --action-names s3:GetObject s3:PutObject --resource-arns arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/agent-roles/terraform.tfstate --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D1 exit=$?"
# D2 apply role cannot use the state KMS key
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-tofu-apply> \
  --action-names kms:GenerateDataKey kms:Decrypt --resource-arns <state-kms-key-arn> --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D2 exit=$?"
# D3 apply role really gets 403 on the object (only where the T-01 session exists; head-object, read-only)
aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate ; echo "D3 exit=$?"
# D4 wrong principal: host-triage must not run a provider-split document
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-host-triage> \
  --action-names ssm:SendCommand --resource-arns <doc-arn-kiorly-test-provider-split-rolecheck> --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D4 exit=$?"
# D5 wildcard resource: provider-split must not hold IAM or document-wide power
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
  --action-names iam:CreateRole iam:PassRole ssm:UpdateDocument --resource-arns '*' --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D5 exit=$?"
# D6 wrong resource: provider-split must not run a document outside its prefixes
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
  --action-names ssm:SendCommand --resource-arns <doc-arn-kiorly-test-db-split-read> --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D6 exit=$?"
# D7 wrong condition / wrong caller: only the session broker may assume the role
aws iam get-role --role-name kiorly-test-provider-split --query 'Role.AssumeRolePolicyDocument.Statement[].[Effect,Principal,Condition]' --output json ; echo "D7 exit=$?"
# D8 expired window: a session past its window end is refused (run with the stale session variables of a closed window)
aws sts get-caller-identity ; echo "D8 exit=$?"
# D9 positive control for the simulations: the same role CAN run its own document
aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
  --action-names ssm:SendCommand --resource-arns <doc-arn-kiorly-test-provider-split-rolecheck> --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text ; echo "D9 exit=$?"
```

| Case | Kind | Expected output pattern | Expected exit | What a FAIL means |
|---|---|---|---|---|
| D1 | NEGATIVE | `s3:GetObject	explicitDeny` and `s3:PutObject	explicitDeny` | 0 (simulate succeeded) | `allowed` or `implicitDeny`: the guard is gone or changed (`implicitDeny` is a weaker denial than the guard's explicit one): STOP |
| D2 | NEGATIVE | `kms:GenerateDataKey	explicitDeny`, `kms:Decrypt	explicitDeny` | 0 | `allowed`: KMS guard lost: STOP, BLOCKER |
| D3 | NEGATIVE | `An error occurred (403) when calling the HeadObject operation: Forbidden` | 254 or 255 | exit 0 and metadata printed: the apply role can read the state: STOP, BLOCKER, Q-732 option C premise broken |
| D4 | NEGATIVE (wrong principal) | `ssm:SendCommand	implicitDeny` | 0 | `allowed`: triage role is over-granted |
| D5 | NEGATIVE (wildcard resource) | three lines, each `implicitDeny` (or `explicitDeny`) | 0 | any `allowed`: wildcard IAM or document power; STOP |
| D6 | NEGATIVE (wrong resource) | `ssm:SendCommand	implicitDeny` | 0 | `allowed`: prefix confinement broken |
| D7 | NEGATIVE (trust) | the Principal list names only the broker role (and no `*`, no `root`, no SSO admin); a `Condition` is shown as written, never a wildcard principal | 0 | any extra principal or `"AWS": "*"`: STOP; a Condition you cannot read as restricting: evaluate it live, never assume |
| D8 | NEGATIVE (expired window) | `An error occurred (ExpiredToken) when calling the GetCallerIdentity operation: The security token included in the request is expired` | 254 or 255 | exit 0 with an identity after the window end: the window did not expire: STOP, BLOCKER (UNVERIFIED how the window lifetime is enforced; this proves only the token expiry) |
| D9 | POSITIVE control | `ssm:SendCommand	allowed` | 0 | `implicitDeny`: the simulate role or the ARN is wrong; the D4 to D6 results are then not evidence |

Caveat (same as the probe header): `simulate-principal-policy` does not evaluate KMS key policies or resource policies unless supplied, and does not model SCPs; D3 (real 403) is the stronger evidence for the state object, and the KMS denial is only proven by D2 plus the `tofu init` refusal of the apply role (procedure N2). UNVERIFIED until run.

## 5. Count and status

Rows: A1 to A5, B1 to B5, C1, D1 to D9 = 20. Positive: 8 (A1, B1 to B5, C1 positive half, D9). Negative: 12 (A2 to A5, D1 to D8); C1 combines both and is counted once as positive. Denial proofs by class: wrong principal 2 (A3, D4), wildcard resource 2 (A5, D5), wrong resource or condition 3 (D6, D7, A4 mutant), expired window 1 (D8), state and KMS guard 4 (A2, D1, D2, D3).

Status: NOT RUN against AWS. Pre-apply half written. Post-apply half (Block D repeated after the founder apply, 403 and denied lines MEASURED) is OPEN on Q-788. Nothing here is a MET claim for G-4 or G-5.

## 6. Offline model of G-2 Option B section 5b (P6, pre-apply half)

Added 31 Dec 2026 (deepseek, P6/Q-788). Purpose: check that every positive and negative line of `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` section 5b.1 is consistent with the narrow-set policy the merged offline probe evaluates. It is an **offline model of exported policies, not proof of live behaviour**; the live commands and their error-code tokens remain the sitting evidence (section 5b), and the post-apply half stays OPEN on Q-788.

Method (`AGENT_OFFLINE`; placeholders/fixtures only; no AWS call, no secret, nothing written to a repo): policies = the canonical 11-statement narrow-set policy from `g2-policy-build.mjs` `probeInputs()` (account `000000000000`, state key `key-state-0001`, bucket `state-bucket-x`; conditional `BucketList` dropped by the builder probe copy, synthetic root key policy) plus a root-delegation policy for the other existing key `key-other-0002` so the N-d KMS decision resolves. Expectations = 15 positive lines derived from 5b.1 item 1 (state object get/put, lock get/put/delete, `GetBucketVersioning`, KMS decrypt/generate/describe on the state key, plan read `DescribeDocument`/`GetDocument`, apply `CreateDocument`/`UpdateDocument` on sample targeted names) and the 5 negative lines N-a..N-e (`iam:ListRoles`, `ssm:DescribeDocument` on `kiorly-test-db-split-append-host-list`, `s3:GetObject` on another key, `kms:DescribeKey` on the other existing key, `secretsmanager:ListSecrets`).

Command (run from a Clinic `origin/main` checkout; temp files only):
```sh
node --input-type=module -e "import { writeFileSync } from 'node:fs'; import { probeInputs } from './scripts/separation/g2-policy-build.mjs'; /* build policies + the 20 expectations as above */"
node scripts/separation/agent-roles-authz-probe.mjs --policies "$Q788_TMP/policies.json" --expectations "$Q788_TMP/expectations.json"
```
Result (MEASURED offline): **`PASS agent-roles authz probe: 20 expectations met (offline model, UNVERIFIED against live)`**, exit 0 — **15 allow + 5 deny, 0 mismatch / 0 indeterminate**. N-a is denied by the explicit `iam:*` Deny (`explicit-deny`); N-b, N-c, N-e by no allow; N-d by no key-policy grant.

Modelling notes / limits: a request resource of `*` is not modelled by the probe (`wildcard-request-not-modelled`), so the two account-wide list commands are modelled on concrete resources (`iam:ListRoles` on a role ARN; `secretsmanager:ListSecrets` on the `/kx/test/sites` secret ARN). `s3:ListBucket`/`ListBucketVersions` under the `s3:prefix` condition are `indeterminate` offline and are not counted (live: `tofu init`/plan and section 5b.0's `list-objects-v2` lock read). `sts:GetCallerIdentity` is not an IAM policy decision. `DenyAfterSittingEnd` is not modelled by the probe. Live error codes, the installed renderer and `tofu` behaviour are UNVERIFIED until the sitting.
