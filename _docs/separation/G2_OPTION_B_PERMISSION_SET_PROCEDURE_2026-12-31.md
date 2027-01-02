# G-2 option B: narrow, time-boxed founder permission set for the one agent-roles apply (31 Dec 2026)

> NAMING NOTE (31 Dec 2026 final reconciliation, REG-IDENTITY-CENTER-NAMING): in the Identity Center / G-2 decision the letters are fixed as **Option B = narrow temporary founder permission set (preferred)** and **Option A (fallback) = the existing Founder SSO profile with independently verified compensating controls G-3 to G-7 (formerly referred to as Option C)**. Earlier "Option C" wording in this file for the founder-authenticated apply means that same fallback; the substantive authorization is authoritative, the letter is not. Decision closed; do not reopen without materially new security or technical facts. The founder authenticates personally; never collect credentials.

> CORRECTION NOTE (2 Jan 2027, docs batch 2): earlier revisions of this file said PR 1117 (A7, the 36-name checker) is not yet merged. It is merged (2026-12-31T15:57:58Z, merge commit `a1fe3ce7c05e39bfcfaf28ee91e6bbe5a2d0aab6`, `gh pr view 1117`), so every such statement below was corrected in place to the merged state; the measured values (36 lines, `policy-sha256=94cf17fd…419aa2`, 76/76) are unchanged and were re-measured on `origin/main`. Nothing else in this procedure changed; the founder-run steps stay NOT executed and every live AWS behaviour stays UNVERIFIED.

Docs only. Nothing here was executed: no AWS call, no permission set, no policy, no credential, no plan, no apply. Text for the founder. Names and placeholders only (`<ACCOUNT>`, `<state-bucket>`, `<state-kms-key-id>`, `<founder-g2-profile>`); no account id, no real bucket or key id, no ARN with a secret part, no value.
Founder decision of 31 Dec 2026 (REG-G2-PERMISSION-SET): **Option B is the preferred path.** Option A (the existing founder SSO profile) is a conditional fallback only if B is impractical AND the compensating controls G-3 to G-7 are independently verified (section 7). No permanent agent permission expansion. The founder authenticates personally and creates any set through their own SSO. Agents never create, hold, request, assign or use the set.
Evidence labels: MEASURED (offline command run and observed, read-only), CODE-READ (Clinic `origin/main` or named PR head, read with `git show`), UNVERIFIED (needs AWS or the founder's SSO setup; every live action below carries it unless a repo file proves it), ESTIMATE.
Sources: `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md` (card G-2), `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` (procedure, N1 to N10, rollback table, review checklist), `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` (CP-23 steps), `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.2 (G-1 to G-7), stack `infra/tofu/live/staging/frankfurt/agent-roles/` (`versions.tf`, `main.tf` and the `*.tf` files declaring `aws_ssm_document`), bootstrap `infra/tofu/bootstrap/main.tf` (state bucket policy and state KMS key).
Revision history:
- Revision 2 (30 Dec 2026, kimi, queue row Q-816 per coordinator ORDER 1045Z row 3): lock-safe explicit-Deny rows 8a/8b/8c, bucket vs object ARN separation, `StringLike` `s3:prefix`.
- Revision 3 (30 Dec 2026, kimi, same claim row, responding to `claude-review-worker-1051` 1445Z CR, master 1446Z fix REQUEST, IR-192 and IR-193 CRs at `e990ee24`, and deepseek's 29-name b4-verify update): fixed B1 revocation proof (admin-side names/counts) and made `aws:CurrentTime` hard stop mandatory; added B2 bucket-policy and KMS-key-policy pre-creation readbacks (`new_role_admitted`); updated merged tool statuses (PRs 1037, 1044, 1065) and cited `g2-policy-build.mjs`; marked session-policy path B2 NOT AVAILABLE; fixed M1 expected error codes per command, M2 offline KMS cross-key note, M3 abort skips second plan, M4 dropped optional `kms:ResourceAliases` condition, M5 stack directory and profile scope; added recovery-path scope sentence; updated to 29 targeted documents (15 add / 14 change) and base policy sha256 `ca8feec587a11c53c47315e52dcd3597ebf443847c818d636c26a2c091fcc47b`. (historical, superseded: at revision 3/5 the checker had 30 targets, 16 add / 14 change, sha256 `5db513d7...1305`, probe 68/68; now 36 / 19 / 17 / `94cf17fd…419aa2` / 76)
- Revision 4 (30 Dec 2026, kimi, responding to `claude-review-worker-1051b` CR and master 1642Z fix REQUEST on `54dd876c`): permission set name shortened to `kiorly-g2-roles-<YYYYMMDD>` (24 chars, model max 32); `delete-account-assignment` given required `--target-id`/`--target-type`/`--principal-type`/`--principal-id` without invalid `--account-id`; non-existent `describe-account-assignment` replaced by `describe-account-assignment-deletion-status` with `RequestId` from delete output and `SUCCEEDED` gate (`FAILED`/timeout STOP); assignment count read moved BETWEEN deletion-status `SUCCEEDED` and `delete-permission-set`; all auto-paginated list calls drop `--max-results`/`--starting-token`/`--max-items` flags and save `--output json` (CLI auto-pagination merges pages) then count with `jq` from the saved file; provisioned-sets field corrected to model name `PermissionSets`; IAM role count uses `jq` over full `Roles` (no `IsTruncated` blind spot); role ARN SSO path region uses `<ic-home-region>` (Identity Center home region) instead of hardcoded `eu-central-1`. Every `aws` command in this file validated offline against installed aws-cli `2.34.45` service models (flags, required params, string min/max/enum) AND client-side binary parse against a closed loopback endpoint (all reached connection stage with zero `ParamValidation` / unknown-option / length errors).
- Revision 5 (30 Dec 2026, kimi, responding to `claude-review-worker-1051c` CR and master 1705Z fix REQUEST on `7cc08b40`): removed every trailing `#` comment from paste blocks and moved notes to prose; wrapped executable revocation/proof blocks in `( set -eu ... )` subshells with non-empty/pattern/account guards so `exit 1` exits only the subshell (never the interactive terminal) and an empty `SET_NAME` can never produce a false `0` count; split admin profiles into `$ICP` (Identity Center owner account, verified against `OwnerAccountId` `IC_OWNER`) and `$TADMP` (TEST workload account, verified via `sts get-caller-identity` against `ACCT` before reads and before IAM role counts); added explicit per-step profile table aligned with merged CP-23 run sheet (PR 1041 MERGED 2026-12-30T16:57:34Z, merge commit `5ca1feb5b97332da77d29826355cfe4fcc714809`): `list-objects-v2 --prefix` lock check for narrow profile, Step 2b/Second P2 read/Q-019 `ssm send-command` and `list-documents` explicitly routed to `<founder-sso-profile>` (narrow set Denys `ssm:SendCommand` and omits `ssm:ListDocuments`) with exact profile-switch blocks; updated sections 0/1/5a/7/9 to merged 29-name checker on `origin/main` (MEASURED 29 targets, `policy-sha256 ca8feec5…c47b`, `--probe` 63/63). Every AWS CLI command re-validated offline against aws-cli `2.34.45` models and binary parse; all blocks pass `bash -n`/`zsh -n` verbatim and interactive `zsh -f -i` execution tests. (historical, superseded: at revision 3/5 the checker had 30 targets, 16 add / 14 change, sha256 `5db513d7...1305`, probe 68/68; now 36 / 19 / 17 / `94cf17fd…419aa2` / 76)
- Revision 6 (30 Dec 2026, kimi, responding to `claude-review-worker-1051d` CR and master `1728Z` fix REQUEST on `8146b5f4`): `2a` and `2d` now read `describe-permission-set` for `$PS_ARN` inside their subshells and STOP unless the returned name equals `$SET_NAME` (plus `PS_ARN` prefix shape check) before any `delete-account-assignment` or `delete-permission-set` call — a hand-pasted wrong `PS_ARN` (for example a founder TEST admin set) can no longer be deleted; `2a` also removes stale `local-del-req.txt` at start; `4b` validates `.PermissionSets` is an array and assigns the `jq` list to a variable first so a failing `jq` trips `set -e` instead of printing a false `0` count. Proven in interactive zsh and bash with stubbed wrong-ARN cases.
- Revision 7 (30 Dec 2026, kimi, responding to `claude-review-worker-1051e` CR and master `1738Z` fix REQUEST on `233172ce`): `4b` now writes ARNs with `jq -r` to `local-ps-arns.txt` and iterates via `while IFS= read -r ARN; do ... done < local-ps-arns.txt` (no unquoted scalar word-splitting, which zsh does not perform — proven in zsh and bash with multi-ARN stubs both with and without a leftover matching set); noted `aws sso logout` SSO token cache clearing may require fresh `aws sso login` for admin profiles before later blocks; added a local pre-use check block on fully substituted `final-policy.json` requiring 12 statements and zero `<` characters left (rejects an unsubstituted `<END_UTC_ISO8601>` or any other placeholder); removed duplicated footer phrase.

## 0. Status of the tools this procedure relies on (merged on `origin/main`)

| Tool | Merge evidence (MEASURED via `gh pr view`) | State on `origin/main` | Consequence |
|---|---|---|---|
| Agent-roles plan checker `scripts/separation/agent-roles-plan-check.mjs` (+ test) | PR 1037 MERGED 2026-12-30T11:07:57Z (`083bfb19f1a8a074dbf9e5170c59b1b4a37d5176`); 29-name expectation merged via PR #1041 on 2026-12-30T16:57:34Z, extended to 30 names by PR 1099 (`platform_split_rolecheck`) and to 36 names by A7 (3 platform switch documents; the 3 A4 changes move 14 to 17) (`5ca1feb5b97332da77d29826355cfe4fcc714809`; b4-verify stack resource PR #1056 `79fe023b39be639659143c96383b523851a84337`) | MERGED on `origin/main` at 36 names (PR 1099 gave 30; the 36-name version is PR 1117 (A7), merged 2026-12-31T15:57:58Z, merge commit `a1fe3ce7c05e39bfcfaf28ee91e6bbe5a2d0aab6`) | `--print-targets` on `origin/main` prints **36** `-target=` lines (MEASURED 36 lines at the PR 1117 head on 31 Dec and again on `origin/main` on 2 Jan 2027; first measured at 29 at rev 5 head, 30 after PR 1099): 19 create (`EXPECTED_ADD`), 17 update (`EXPECTED_CHANGE`). Steps using checker and `--plan-json` run from `origin/main` at `<HEAD_SHA>` |
| Offline authorization probe `scripts/separation/agent-roles-authz-probe.mjs` (+ fixtures, test) | PR 1044 MERGED 2026-12-30T11:33:26Z, merge commit `0aeb9873ea9878786ba60d5b2b8a61db8ba2e2a9` | MERGED on `origin/main` | Section 5 uses it from `origin/main`. It is a model of exported policies, not proof of live behaviour |
| G-2 policy builder and linter `scripts/separation/g2-policy-build.mjs` (+ test) | PR 1065 MERGED 2026-12-30T15:34:04Z, merge commit `7b49e25aab635a2795ffae456a68e71313524113` | MERGED on `origin/main` (on `origin/main` the builder imports 36 names since PR 1117 merged) | Generates the canonical 11-statement placeholder policy (36 document ARNs), lints it (`--check`), runs its built-in 76-item probe (22 allow, 54 deny) (`--probe`). Never hand-assemble the policy from the table |

Independent reviews of those tools remain separate conditions as recorded elsewhere; merging a tool does not by itself prove IAM behaviour. MEASURED offline, refreshed at the head of PR 1117 (A7, since merged; PR 1099 gave 30 names; the rev 5 values were 29 lines, add=15, `ca8feec5…c47b`, 63/63) on a head that includes #1041 and PR 1099: `--print-targets` = **36 lines**, `add=19 change=17`, builder `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2` (11 statements, compact `JSON.stringify` length 8130 chars), `--probe` = `probe expectations 76/76 met`, exit 0. PR #1041 merged on 2026-12-30T16:57:34Z (merge commit `5ca1feb5b97332da77d29826355cfe4fcc714809`) — the 36-name checker (PR 1117, A7) is on `origin/main` (merge commit `a1fe3ce7c05e39bfcfaf28ee91e6bbe5a2d0aab6`, 2026-12-31T15:57:58Z); re-measured on `origin/main` 2 Jan 2027: `--print-targets` 36 lines, builder `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2`, `--probe` `probe expectations 76/76 met`.

## 1. What the one sitting needs (derived from code)

CODE-READ from `versions.tf`: S3 backend, bucket `<state-bucket>` (`bucket` value in `versions.tf`), key `staging/frankfurt/agent-roles/terraform.tfstate`, region `eu-central-1`, `use_lockfile = true` (lock object `terraform.tfstate.tflock` next to the key, no DynamoDB), `encrypt = true`, plus client-side `encryption {}` for BOTH state and plan with `aws_kms` key `alias/<state-kms-alias>` (alias value in `versions.tf`). Provider block in `main.tf`: `allowed_account_ids = [var.aws_account_id]`, `default_tags` with `ExpiresReview`. The targeted saved plan covers **36 `aws_ssm_document` resources (19 create, 17 update in place, 0 destroy)** per the merged plan checker on `origin/main` (`EXPECTED_ADD` 19 / `EXPECTED_CHANGE` 17, MEASURED `--print-targets` 36 lines). CODE-READ: the stack declares 53 `aws_ssm_document` resource blocks in total (`grep -c` over the stack `*.tf` files), so the allowlist below — not the stack total — is the boundary.

The **36 document names** (each proven by a `resource "aws_ssm_document"` block in the stack and present in the merged checker's `EXPECTED_ADD` / `EXPECTED_CHANGE` on `origin/main`, CODE-READ), all in `eu-central-1`:

| Group | Names (full document name) |
|---|---|
| 13 new, `marketplace-split` | `kiorly-test-marketplace-split-` + `b1-rollback`, `b2-copy`, `b2-install`, `b2-verify`, `b4-verify`, `restore-drill`, `rolecheck`, `rolesplit`, `switch-freeze`, `switch-remove-env`, `switch-snapshot`, `switch-verify`, `switch-write-env` |
| 6 new, `platform-split` | `kiorly-test-platform-split-` + `migrate`, `rolecheck`, `rolesplit`, `switch-remove-env`, `switch-verify`, `switch-write-env` |
| 16 changed, `provider-split` | `kiorly-test-provider-split-` + `delta`, `logs-outbox`, `mpenv`, `p5`, `p5a`, `parity`, `replay`, `restart`, `rolecheck`, `rolesplit`, `run`, `switch-freeze`, `switch-preflight`, `switch-remove-env`, `switch-verify`, `switch-write-env` |
| 1 changed, `db-split` | `kiorly-test-db-split-read` |

Tightening versus card G-2: the card used the wildcard `kiorly-test-*-split-*`, which also matches `kiorly-test-db-split-append-host-list` and `kiorly-test-db-split-create-db` (both in the stack, both NOT in the plan). This procedure allows the 36 names explicitly, so the IAM ceiling equals the checker's allowlist and cannot touch those two (or the other 20 stack documents outside the 36: the stack has 58, of which 36 are in the plan, 2 are the named append-host-list and create-db, and 20 more are the 2 deferred N7 documents plus 18 unchanged ones). Wildcard form is NOT used.

## 2. Action and resource boundaries (the inline policy content)

Placeholders: `<ACCOUNT>` is the TEST account id (founder fills locally; never written in any repo file). `<state-kms-key-id>` is the key id behind `alias/<state-kms-alias>` in `versions.tf` (founder resolves it locally; the policy needs the key ARN, not the alias ARN). Every row is UNVERIFIED until the saved plan and section 5 live checks prove it.

**Build from the tool, not by hand:** `node scripts/separation/g2-policy-build.mjs > base-policy.json` emits the canonical 11-statement policy below (11 statements because row 1 `sts:GetCallerIdentity` needs no IAM permission and row 9 grants nothing; rows 2–8c each map to exactly one statement with Sids `StateObject`, `LockObject`, `BucketList`, `BucketVersioning`, `StateObjectVersion`, `Kms`, `DocumentWrite`, `DocumentRead`, `DenyAccountActions`, `DenyBucketActions`, `DenyStateObjectDelete` in that exact order). Builder imports document names from the plan checker, never from a copied list.

| Row (builder Sid) | Need | Actions | Resource boundary | Why (from code) | State |
|---|---|---|---|---|---|
| 1 (none) | Identity | `sts:GetCallerIdentity` | AWS evaluates no IAM policy for this call; NOT a statement in the policy JSON | provider `allowed_account_ids`, step 0 | UNVERIFIED (AWS behaviour) |
| 2 (`StateObject`) | State object | `s3:GetObject`, `s3:PutObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate` | backend `key` | UNVERIFIED |
| 3 (`LockObject`) | Lock object | `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` | `arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate.tflock` | `use_lockfile = true` | UNVERIFIED |
| 4a (`BucketList`) | Bucket listing | `s3:ListBucket` AND `s3:ListBucketVersions` | `arn:aws:s3:::<state-bucket>` with condition `StringLike` `s3:prefix` = `staging/frankfurt/agent-roles/*` | `StringLike` trailing `*` matches folder prefix and key listings | UNVERIFIED (5b live proves it; AccessDenied = STOP) |
| 4b (`BucketVersioning`) | Bucket versioning read | `s3:GetBucketVersioning` | `arn:aws:s3:::<state-bucket>`, NO Condition | does not take `s3:prefix`; separate statement | UNVERIFIED |
| 4c (`StateObjectVersion`) | Object version read | `s3:GetObjectVersion` | state key ARN only, NO Condition | rollback `VersionId` read on state key | UNVERIFIED |
| 5 (`Kms`) | State and plan encryption | `kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey` | `arn:aws:kms:eu-central-1:<ACCOUNT>:key/<state-kms-key-id>` only, NO Condition in canonical builder | `encryption {}` encrypts state and plan | UNVERIFIED |
| 6 (`DocumentWrite`) | Document write | `ssm:CreateDocument`, `ssm:UpdateDocument`, `ssm:UpdateDocumentDefaultVersion`, `ssm:AddTagsToResource`, `ssm:RemoveTagsFromResource` | `arn:aws:ssm:eu-central-1:<ACCOUNT>:document/<name>` for each of the 36 names | 19 creates, 17 in-place updates; `ExpiresReview` tag change | UNVERIFIED. Known risk: AWS may not support resource-level scoping for `ssm:CreateDocument`. Only if live proof shows that (never guessed) may `ssm:CreateDocument` alone move to `Resource: "*"` in its own statement: that produces a NEW policy sha256 and is NOT pre-approved — it requires fresh Q-790 review and Q-816 non-author review BEFORE assignment/use, or the founder rules B impractical (section 7) |
| 7 (`DocumentRead`) | Document read | `ssm:DescribeDocument`, `ssm:GetDocument`, `ssm:ListTagsForResource`, `ssm:DescribeDocumentPermission`, `ssm:ListDocumentVersions` | same 36 ARNs | provider refresh of targeted documents | UNVERIFIED (provider `~> 6.0` exact read set) |
| 8a (`DenyAccountActions`) | Explicit deny belt — service/account actions | `ssm:DeleteDocument`, `ssm:ModifyDocumentPermission`, `ssm:SendCommand`, `ssm:StartAutomationExecution`, `iam:*`, `kms:CreateGrant`, `kms:PutKeyPolicy`, `kms:ScheduleKeyDeletion`, `kms:DisableKey` | `*` (NO Condition) | no managed policy attached; explicit Deny is defence in depth. NO `s3:DeleteObject` here | UNVERIFIED |
| 8b (`DenyBucketActions`) | Explicit deny belt — bucket S3 actions | `s3:PutBucketPolicy`, `s3:DeleteBucket` | bucket ARN only (`arn:aws:s3:::<state-bucket>`, NOT `*`, NOT object ARNs), NO Condition | bucket resource types; no bucket policy/deletion in sitting | UNVERIFIED |
| 8c (`DenyStateObjectDelete`) | Explicit deny belt — state key deletion ONLY | `s3:DeleteObject` | state key ARN ONLY (`.../terraform.tfstate`, never `.tflock`, never `*`), NO Condition | lock release needs `s3:DeleteObject` on `.tflock` (row 3); explicit Deny overrides Allow | UNVERIFIED |
| 9 (none) | Not granted at all | `ssm:ListDocuments`, other buckets/keys, other KMS keys, `secretsmanager:*`, `ec2:*`, `rds:*`, `lambda:*` | n/a — non-grant list, not a statement | not needed by targeted plan | UNVERIFIED |

Rules for how the policy is used:
- **Exact builder output + one mandatory expiry Deny.** Generate `base-policy.json` with `g2-policy-build.mjs`, verify it with `node scripts/separation/g2-policy-build.mjs --check base-policy.json` (exit 0; on 36-name checker `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2`). Do NOT merge statements, do NOT add `kms:ResourceAliases` or any other Condition to `Kms` (optional alias guard dropped in revision 3; if it were ever added it would require multivalued `ForAnyValue:StringEquals` and a fresh `--check`-exempt review — it is not used here). NEVER put `s3:DeleteObject` in `DenyAccountActions` (`*`): explicit Deny overrides Allow and would break `.tflock` deletion.
- **Targeted plan only.** The plan uses `-target=` addresses from `node scripts/separation/agent-roles-plan-check.mjs --print-targets` (36 lines on current `origin/main`, MEASURED; each line already starts with `-target=aws_ssm_document.`). An untargeted plan or full `-refresh` would request IAM/SNS/EventBridge/association reads this set does not grant and fail closed with AccessDenied; that is intended, never widen.
- **How the offline probe treats Conditions (exact merged model behaviour).** `agent-roles-authz-probe.mjs` NEVER evaluates conditions. A statement with a Condition is neither counted as a grant nor trusted as a block: if the result would be `deny` but a matching conditional Allow could grant it (`conditional-allow-may-grant`), or would be `allow` but a matching conditional Deny could block it (`conditional-deny-may-not-apply`), the decision is **`indeterminate`**, and `indeterminate` never satisfies an expectation in either direction. Builder's `--probe` (`probeInputs()`) handles this by dropping conditional Allow statements (`BucketList`) from the probe identity copy and supplying a placeholder root KMS key policy; never hand-probe a conditional Deny such as `DenyAfterSittingEnd` (section 3) expecting a `deny` verdict.
- **Account guard.** `aws:PrincipalAccount` = `<ACCOUNT>` optional condition is not added (keeps canonical builder output unchanged).
- **Other sitting steps do NOT use this set.** F-c (host role bag write), S10 and Q-019 need other permissions; they keep their own profile. The narrow set is used only for the agent-roles steps (consolidated checklist SSO-1 items 1 and 3 of the agent-roles block).
- **Blast radius of every Deny here.** Every Allow and Deny in this permission set (including `DenyAccountActions` `iam:*` and `DenyAfterSittingEnd` `*`) applies ONLY to the session principal assuming this permission set's role. They do NOT touch the founder's admin or break-glass principals and place NO Deny and NO permissions boundary on any other principal in the account. Row 8a `iam:*` Deny is safe for account recovery for exactly that reason.

## 3. Duration, time-box, mandatory hard stop and source constraints

| Item | Value | State |
|---|---|---|
| Session duration of the permission set | 1 hour (`PT1H`), per card G-2 (bounds ONE session, not the assignment — assignment removal is proven in section 6) | UNVERIFIED that Identity Center accepts exactly this |
| Assignment window | assign on sitting day only after section 4 preconditions hold, remove the same day (section 6) | procedural |
| Mandatory hard stop (`DenyAfterSittingEnd`) | **REQUIRED, not optional.** After `base-policy.json` passes `--check`, append ONE 12th statement in its own object: `{"Sid":"DenyAfterSittingEnd","Effect":"Deny","Action":"*","Resource":"*","Condition":{"DateGreaterThan":{"aws:CurrentTime":"<END_UTC_ISO8601>"}}}` where `<END_UTC_ISO8601>` is the stated sitting end time in UTC `YYYY-MM-DDTHH:MM:SSZ` (default: the planned sitting end, fixed BEFORE step 5 / set creation - not the assignment time, which is unknown when the policy is written; leave margin for V-1 to V-3 and the lock release). **Who adds it:** the founder adds it locally to the JSON text (or the coordinator prepares the file offline and the founder verifies the exact UTC end string); no agent AWS call is involved. **Re-hash rule:** `--check` accepts ONLY the 11-statement builder policy (`validatePolicy` enforces exact statement count and order and rejects a 12th statement), so run `--check` on `base-policy.json` BEFORE appending, then compute the final 12-statement sha256 with `node -e 'const fs=require("fs"),c=require("crypto");const p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));console.log(c.createHash("sha256").update(JSON.stringify(p)).digest("hex"))' final-policy.json`. Record BOTH base sha and final sha. **Probe exclusion:** NEVER add `DenyAfterSittingEnd` to offline probe input — as a conditional Deny it would make matched allow expectations `indeterminate` (`conditional-deny-may-not-apply`) and `aws:CurrentTime` is not modelled. Run `--probe` via builder (`g2-policy-build.mjs --probe`), which excludes it by construction | UNVERIFIED live until enforced by AWS at request time |
| Overrun | if `PT1H` session expires before the sitting end timestamp, run `aws sso login --profile <founder-g2-profile>` again and re-plan if the saved plan went stale; never move `<END_UTC_ISO8601>` later without a fresh recorded hash and review | UNVERIFIED |
| Source constraints | MFA via SSO sign-in; optional `BoolIfExists aws:MultiFactorAuthPresent=false` Deny NOT added (keeps reviewed hash exact). Source-IP `NotIpAddress` Deny NOT added (fragile across VPN/network change; any exception would be founder-only, value never in a repo) | not used |
| Region | `eu-central-1` for AWS calls; no `aws:RequestedRegion` Deny added (would also block global IAM/STS endpoints without careful exemptions) | not used |

Local pre-use check on the FULLY SUBSTITUTED `final-policy.json` (run AFTER replacing `<ACCOUNT>`, `<state-bucket>`, `<state-kms-key-id>` and `<END_UTC_ISO8601>` locally — never on `base-policy.json`, which intentionally keeps placeholders and 11 statements). Canonical builder `Kms`/ARN strings contain `<` ONLY in those three policy placeholders (MEASURED over `buildPolicy()` output), so after full substitution zero `<` may remain; the check requires valid JSON, exactly 12 statements and zero `<` characters (rejects a forgotten literal `<END_UTC_ISO8601>` which would make the expiry condition unmatchable or invalid; live IAM acceptance is UNVERIFIED and never assumed):
```bash
(
  set -eu
  [ -f final-policy.json ] || { echo "STOP: final-policy.json missing in current directory"; exit 1; }
  jq -e 'type == "object" and (.Statement | type == "array") and (.Statement | length == 12)' final-policy.json >/dev/null
  if grep -q '<' final-policy.json; then echo "STOP: unreplaced <...> placeholder remains in final-policy.json"; exit 1; fi
  echo "final-policy.json OK: valid JSON, 12 statements, zero < characters remaining"
)
```
Run this in the directory where `final-policy.json` was saved, then compute and record its final local compact sha256 as in section 3 before pasting into the permission set.

## 4. Who creates and removes it, and when (founder only) — with pre-creation policy readbacks

Do NOT create the set before ALL of these hold: coordinator CP-03 grant recorded; PR 1037, PR 1044, PR 1065 and PR #1041 are ALL MERGED on `origin/main` (section 0; the 36 names and the `94cf17fd…419aa2` sha come from PR 1117, A7, which is merged; `origin/main` emits 36 names); CP-23 step 2 answer given; independent plan reviewer on standby (Q-790); `<HEAD_SHA>` named.

### 4.0 Mandatory pre-creation readbacks of resource policies (`new_role_admitted`) — TEST-account profile verified first

An identity Allow cannot override a resource-policy explicit Deny. CODE-READ: `infra/tofu/bootstrap/main.tf` (line ~135) adds statement `DenyAllExceptCiAndAdmins` (`Effect: Deny`, `Action: s3:*` on state bucket ARN and `/*`, `Condition: ArnNotLike` on `aws:PrincipalArn` against `local.allowed_principals` = `ci_role_arns` + `var.admin_principal_arns`) whenever `admin_principal_arns` is non-empty. Committed `terraform.tfvars` does not list a G-2 SSO permission-set role. Whether the live TEST bucket carries that statement is UNVERIFIED until read. `aws_kms_key.state` in bootstrap `main.tf` sets no custom `policy` (AWS default key policy delegates to account root, subject to identity policies — live key policy UNVERIFIED until read).

**Two distinct admin profiles (never assume one profile covers both accounts):**
- `<test-admin-profile>` (shell variable `$TADMP`): founder's own admin/SSO profile authenticated to the **TEST workload account `<ACCOUNT>`** — used for state bucket policy, state KMS key policy and IAM role reads. Account match is verified with `sts get-caller-identity` before reads and before IAM role counting.
- `<ic-admin-profile>` (shell variable `$ICP`): founder's own profile with **IAM Identity Center administration** permissions in the **Identity Center owner/management account** (`OwnerAccountId` of the instance — may be a different account from `<ACCOUNT>`; single-account topology UNVERIFIED here). Used for `sso-admin` / `identitystore` calls with `--region "$IC_REGION"` (`<ic-home-region>` = Identity Center home region read from Identity Center console settings — may differ from `eu-central-1`).

Before creating the set, set locally `export TADMP="<test-admin-profile>"`, `export ACCT="<ACCOUNT>"`, `export STBUCKET="<state-bucket>"` and `export STKMSKEY="<state-kms-key-id>"` (bucket name and KMS alias value read locally from `versions.tf`; key id resolved locally; never written to repo or shared output). Run this read-only subshell block in a private local `chmod 700` temp directory (first: `umask 077; mkdir -m 700 -p <private-dir>; cd <private-dir>`; never paste the JSON files into repo or mailbox — report ONLY yes/no, statement SIDs and counts):
```bash
(
  set -eu
  : "${TADMP:?}" "${ACCT:?}" "${STBUCKET:?}" "${STKMSKEY:?}"
  [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT must be 12 characters"; exit 1; }
  STS_T=$(aws sts get-caller-identity --profile "$TADMP" --region eu-central-1 --query Account --output text)
  [ "$STS_T" = "$ACCT" ] || { echo "STOP: TADMP is not in the TEST account ACCT"; exit 1; }
  aws s3api get-bucket-policy --bucket "$STBUCKET" --region eu-central-1 --profile "$TADMP" --query Policy --output text > state-bucket-policy.raw
  python3 -c 'import sys,urllib.parse;open("state-bucket-policy.json","w").write(urllib.parse.unquote(open("state-bucket-policy.raw").read()))'
  aws kms get-key-policy --key-id "$STKMSKEY" --region eu-central-1 --profile "$TADMP" --policy-name default --output json > state-kms-key-policy.json
)
```
Notes (prose, outside code): AWS S3 `GetBucketPolicy` returns URL-encoded `Policy` text (UNVERIFIED live until read — the block URL-decodes it into `state-bucket-policy.json`). `get-key-policy` returns JSON containing a `Policy` string — parse `.Policy` as JSON locally when inspecting key-policy statements. `STS_T` is never echoed.

Checks on the two local files (founder inspects locally; report only yes/no and SIDs):
1. State bucket policy: for an assumed Identity Center role, S3 evaluates `aws:PrincipalArn` as the IAM role ARN `arn:aws:iam::<ACCOUNT>:role/aws-reserved/sso.amazonaws.com/<ic-home-region>/AWSReservedSSO_<set-name>_<suffix>` where `<ic-home-region>` is the **Identity Center home region** (do NOT hardcode `eu-central-1` in that path). Inspect `DenyAllExceptCiAndAdmins` (if present): record `bucket_policy_admits_new_role: yes` ONLY if the statement is absent OR at least one `ArnNotLike` value pattern matches that role ARN locally AND no other explicit Deny in the bucket policy matches it; otherwise `bucket_policy_admits_new_role: no`.
2. State KMS key policy: check `.Policy` JSON for any explicit `Deny` matching the new role ARN and whether it enables IAM identity-policy grants via account root (default policy grants `arn:aws:iam::<ACCOUNT>:root` `kms:*` enabling account IAM policies). Record `kms_key_policy_admits_new_role: yes|no` (and whether root-delegation Allow is present).
3. Combine: `new_role_admitted: yes` requires BOTH `yes` AND the TEST account match check above passed. If `new_role_admitted: no`, **STOP before creating the set**: an identity Allow cannot override a resource Deny and **neither the bucket policy nor the KMS key policy may be edited in the sitting**. Record reason and go to section 7 practical test (iv). Live behaviour remains UNVERIFIED until section 5b runs.

### 4.1 Mechanism

- **B1 — temporary Identity Center permission set (the ONLY Option B mechanism).** In IAM Identity Center console (management account, founder's own SSO admin session): create custom permission set named `kiorly-g2-roles-<YYYYMMDD>` (`<set-name>`; 16 fixed chars `kiorly-g2-roles-` + 8 date digits = **24 characters**, inside the `PermissionSetName` model length **min 1 / max 32** — the previous `kiorly-g2-agent-roles-apply-<YYYYMMDD>` was 36 chars and exceeded max 32; length CODE-READ from aws-cli `2.34.45` `sso-admin` model `PermissionSetName` shape and verified with local binary test), session duration `PT1H`, no managed policy, no customer-managed policy, no permissions boundary, inline policy = `final-policy.json` from section 3 (placeholders `<ACCOUNT>`, `<state-bucket>`, `<state-kms-key-id>` AND `<END_UTC_ISO8601>` replaced locally). **Do NOT assign yet:** run the Q-919 §3 readback V-1 to V-3 first; only after V-1 to V-3 pass, assign it to the founder's own user for the TEST account only (Q-919 §3b then reads V-4). Add local CLI profile `<founder-g2-profile>` (SSO role name = permission set name); never share the profile config. Wait until the assignment is provisioned (`UNVERIFIED` propagation time).
- **B2 — inline session policy on an existing role: NOT AVAILABLE for this sitting.** Inline session policies are capped at **2,048 characters** by AWS, while the compact canonical policy is **8,130 characters** (11 statements, 36 names; the document ARNs in rows 6 and 7 alone exceed 2,048 chars), a local CLI profile cannot attach an inline session policy onto an existing SSO role session, and section 5b expects an `AWSReservedSSO_` role name. Do NOT use B2. If B1 is impractical, use section 7 (Option A fallback), never an ad-hoc B2 variant.

Before assigning, the founder sends to the coordinator for Q-790 review (P6): the placeholder-form `base-policy.json` (`--check` OK, base `policy-sha256=94cf17fd…419aa2` when checker has 36 names), the placeholder-form 12-statement policy with literal `<END_UTC_ISO8601>` still unsubstituted plus its sha256, and — immediately before assignment — the final local policy sha256 (over compact `JSON.stringify`, with real `<ACCOUNT>`, key id, bucket name and end timestamp; hash ONLY is sent to the mailbox, never the substituted JSON if the bucket name is sensitive — the Q-790 reviewer checks hash continuity against the reviewed placeholder structure). Policy review happens BEFORE assignment. Queue row Q-816 also requires a non-author procedure review verdict on this revision's PR head BEFORE any founder ask (coordinator ORDER 1045Z row 3); kimi does not count as a non-author reviewer of its own revision.

## 5. Positive and negative authorisation checks (offline tool, then live checks)

### 5a. Offline (agents may run, no AWS, no credentials) — merged tools on `origin/main`
Run the builder's built-in probe (it constructs `policies.json` and expectations in memory via `probeInputs()`, substitutes fixed synthetic placeholders `000000000000` account and `key-state-0001`, drops conditional Allow `BucketList` from the probe copy, and attaches a synthetic root key policy so KMS decisions are modelled):
`node scripts/separation/g2-policy-build.mjs --probe` -> expected stdout `probe expectations 76/76 met`, exit 0 (MEASURED with the 36-name checker of PR 1117, A7, now merged, re-measured on `origin/main` 2 Jan 2027; PR 1099 gave 30).
What those 76 expectations cover:
- Positive `allow`: `s3:GetObject`/`PutObject`/`GetObjectVersion` on state key; `s3:GetObject`/`PutObject`/`DeleteObject` on lock key; `s3:GetBucketVersioning` on bucket; `kms:Decrypt`/`GenerateDataKey`/`DescribeKey` on state key; `ssm:UpdateDocument`/`CreateDocument`/`DescribeDocument` on four sample names (`provider-split-rolesplit`, `provider-split-rolecheck`, `marketplace-split-rolecheck`, `platform-split-rolecheck` with full `kiorly-test-` prefix) — 22 positive items total (7 S3 + 3 KMS + 12 SSM) and 54 negative items at 36 names (22 allow + 54 deny) = 76 total.
- Negative `deny`: `ssm:DeleteDocument` on EVERY one of the 36 names (36 items); `ssm:UpdateDocument` on `kiorly-test-db-split-append-host-list`, `kiorly-test-db-split-create-db` and the sibling `kiorly-test-platform-split-rolecheck-x`; `ssm:SendCommand` and `ssm:ModifyDocumentPermission` on a document; `s3:DeleteObject` on state key; `s3:GetObject` on another key of the bucket and on another bucket; `kms:Decrypt` on a DIFFERENT key id (`neg-other-kms-key` — included in builder `--probe` and met at `deny` because the synthetic key policy does not delegate cross-key access; M2 note: if anyone instead runs standalone `agent-roles-authz-probe.mjs` with their OWN `policies.json` lacking a key policy for the other key, omit that cross-key expectation or attach that key's policy, because missing KMS key policy always returns `indeterminate`); `iam:CreateRole`/`PutRolePolicy`/`PassRole`/`AttachRolePolicy`; `secretsmanager:GetSecretValue` on `/kx/test/*`; `s3:PutBucketPolicy` and `s3:DeleteBucket` on the bucket.
- `s3:ListBucket` under `s3:prefix` condition and `DenyAfterSittingEnd` are NOT proven offline by design (conditional statements are `indeterminate` in this model); section 5b covers `tofu init`/plan live and section 3 states the expiry mechanism. **The live effect of `DenyAfterSittingEnd` is UNVERIFIED** (no live test is run: it can only be observed after the sitting end); each issued session ends at most 1 hour after issue; removing the assignment (section 6) only stops new sessions.
- Standalone probe CLI (only if someone runs a custom file set): `node scripts/separation/agent-roles-authz-probe.mjs --policies <policies.json> --expectations <expectations.json> [--json]`; exit 0 all met, 1 mismatch or `indeterminate`, 2 malformed input. Never print policy bodies — probe prints ids and verdicts only.
- Record: checker/builder merge SHA, base `policy-sha256`, probe `met/total` counts and exit code.

### 5b. Live, inside the sitting (founder), read-only or deliberately failing

#### 5b.0 Exact profile for EVERY CP-23 run-sheet step (aligned with merged `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` and Option C 1d on `origin/main`)

Run-sheet profile `<founder-sso-profile>` is the profile named by CP-23 Step 0 (`aws sso login --profile <founder-sso-profile>`; Option C 1b). Narrow-set profile `<founder-g2-profile>` is the B1 permission set created in section 4. They are NEVER used interchangeably where permissions conflict:

| Run-sheet step | Commands (summary) | Profile to run it with | Why (row numbers from section 2) |
|---|---|---|---|
| Step 0 login / session start | `aws sso login`, `export AWS_PROFILE` | `<founder-g2-profile>` for the narrow-set `tofu` block; `<founder-sso-profile>` for the other run-sheet steps below (switch blocks below) | keeps narrow set isolated to agent-roles `tofu` steps |
| Step 1 state read | `s3api head-object` on state key | `<founder-g2-profile>` (or `<founder-sso-profile>`) | row 2 grants `s3:GetObject` on exact state key ARN (and `new_role_admitted` must be `yes` from 4.0). Per CP-23 `head-object` prints JSON metadata, not literal `HTTP 200` |
| Step 1 / Option C 1d.1 lock check (`.tflock` absent) | narrow-set lock read: `aws s3api list-objects-v2 --bucket "<state-bucket>" --prefix staging/frankfurt/agent-roles/terraform.tfstate.tflock --region eu-central-1` under `<founder-g2-profile>`; OR run-sheet `head-object` on `.tflock` under `<founder-sso-profile>` | `<founder-g2-profile>` for `list-objects-v2` (preferred under narrow set), else `<founder-sso-profile>` for `head-object` | row 4a grants `s3:ListBucket` with `s3:prefix` (`list-objects-v2` `prefix` parameter maps to `s3:prefix`). Run-sheet `head-object` expects NotFound/404 and treats any other result as STOP; S3 `head-object` status code on an absent `.tflock` under narrow-set prefix permissions (404 vs 403) is UNVERIFIED live, so use `list-objects-v2` under the narrow profile. Expected: NO exact `.tflock` key in `Contents` (`Contents` absent/empty or containing only other `Name` values; ANY exact `.tflock` key entry = lock present = STOP, report to coordinator, never clear by hand) |
| Step 2 T-11 prefix check | read private T-11 policy files in `$TF_VAR_policy_dir` | none (local files only; no AWS call) | local file read |
| Step 2b P2 read AND "Second P2 read" | `aws ssm send-command --document-name AWS-RunShellScript` + `wait` + `get-command-invocation` | **`<founder-sso-profile>`** (run sheet's founder SSO identity with `ssm:SendCommand`) — NEVER `<founder-g2-profile>` | narrow set row 8a explicitly DENIES `ssm:SendCommand` (and grants no `ssm:GetCommandInvocation`). Switch to `<founder-sso-profile>` before running them and back afterwards only if more narrow-set `tofu` steps remain |
| Step 3 `tofu init`, targeted `tofu plan` + checker, plan review gate | `tofu init`, 36 targets, checker `--plan-json` | `<founder-g2-profile>` | rows 2–7 grant state, lock, list, version, KMS and document ARNs; live `init`/plan proven below |
| Step 3 `tofu apply` of reviewed saved plan | `tofu apply -input=false agent-roles.tfplan` | `<founder-g2-profile>` (ONLY after checker PASS 19/17/0, exact-plan-sha reviewer APPROVE and coordinator go — unchanged) | same ceiling; coordinator P2 ruling `1621Z` governs inert SSM document apply |
| Step 3 post-apply second plan | targeted `tofu plan` (`No changes`) | `<founder-g2-profile>` | same as plan |
| Step 3 final created-name listing | `list-documents` name listing (full validated command in block below) | **`<founder-sso-profile>`** (or `<test-admin-profile>` with `ssm:ListDocuments`) — switch profile first | narrow set row 9 deliberately does NOT grant `ssm:ListDocuments`; never add it to narrow set. Evidence item 5's ~~16~~ 19 names (corrected 2 Jan 2027: the sorted list of the 19 new documents, section on sitting evidence item 5) come from this read under the named profile |
| Step Q-019 host read (optional item 7) | Q-019 `send-command` / `wait` / `get-command-invocation` (full send command in block below) | **`<founder-sso-profile>`** | needs `ssm:SendCommand` / `GetCommandInvocation` denied to narrow set (row 8a) |
| Q-732 step E / B1 / B2 password-setting `rolesplit` `action=apply` | `rolesplit` applies that set role passwords | NOT this narrow set and NOT `<founder-g2-profile>` — their designated executor/profile in Option C (section 2 graph node E: agents via T-11 in TEST window) and ONLY after P2 `-1` gate passes | hard P2 rule unchanged; narrow set row 8a Denys `ssm:SendCommand` |

Full commands run under `<founder-sso-profile>` for those two steps (exact merged run-sheet commands; `list-documents` `--query` and `--filters` shorthand validated offline below):
```bash
aws ssm list-documents --filters Key=Owner,Values=Self --query "DocumentIdentifiers[?starts_with(Name,'kiorly-test-marketplace-split-') || starts_with(Name,'kiorly-test-platform-split-')].Name" --output text
aws ssm send-command --document-name kiorly-test-provider-split-read --parameters view=host --instance-ids "<TEST-HOST-INSTANCE-ID>" --query Command.CommandId --output text
```
(Each command above runs under `<founder-sso-profile>` after switching profile with the switch block below; for Q-019, substitute `<TEST-HOST-INSTANCE-ID>` locally and run the `wait` and `get-command-invocation` follow-ups exactly as written in merged CP-23 Step Q-019.)

Profile switch blocks (no comments inside code; paste whole block):
Switch to narrow set:
```bash
export AWS_PROFILE="<founder-g2-profile>"
export AWS_REGION="eu-central-1"
```
Switch to run-sheet founder SSO profile (for Step 2b, Second P2 read, `list-documents` and Q-019):
```bash
export AWS_PROFILE="<founder-sso-profile>"
export AWS_REGION="eu-central-1"
```
Note on `tofu init` workspace listing: review-worker-1051c measured with OpenTofu 1.13.9 against a local mock that `init`/`plan` also list bucket prefix `env:/`, which row 4a's `s3:prefix` (`staging/frankfurt/agent-roles/*`) does not cover, and OpenTofu tolerated the 403 and continued; live `tofu init` exit 0 is still required proof and any live failure is STOP (never widen `s3:prefix`).

#### 5b.1 Positive and negative live checks under `<founder-g2-profile>`

Prerequisite (stack directory exact): `cd` into `<clinic-checkout>/infra/tofu/live/staging/frankfurt/agent-roles` (relative path `infra/tofu/live/staging/frankfurt/agent-roles`), then run:
```bash
aws sso login --profile "<founder-g2-profile>"
export AWS_PROFILE="<founder-g2-profile>"
export AWS_REGION="eu-central-1"
```
Where CP-23 Step 3 exports the four `TF_VAR_*` variables (`TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `TF_VAR_policy_dir`, `TF_VAR_review_date`), keep the exact variable names and reviewed values from that plan: `TF_VAR_principal_arn` is the stack's target-principal input, NOT `<founder-g2-profile>`'s role ARN — do not substitute profile values into `TF_VAR_*`.

1. G-4 positive (read only, `<founder-g2-profile>`): `aws sts get-caller-identity --query Arn --output text` shows `arn:aws:sts::<ACCOUNT>:assumed-role/AWSReservedSSO_<permission-set-name>_<suffix>/...` (permission-set role, NOT an agent role and NOT broad SSO admin role); `aws s3api head-object --bucket <state-bucket> --key staging/frankfurt/agent-roles/terraform.tfstate` succeeds (record `ContentLength`, `LastModified`, `VersionId` presence — per CP-23 it does not print literal `HTTP 200`); `tofu init -input=false -backend-config="bucket=<state-bucket>"` succeeds (exit 0); targeted `tofu plan` using `TARGETS` built from the merged checker's `--print-targets` (run CP-23 Step 3 commands with checker invoked by absolute path or relative path from stack directory — CP-23 Step 3 uses `node ../../../../../../scripts/separation/agent-roles-plan-check.mjs --print-targets` from the stack directory, zsh array `TARGETS=("${(@f)$(...)}")` or bash `mapfile -t TARGETS < <(...)` — verify `targets=36` and array element count 36 before plan; never rely on unquoted scalar word splitting in zsh) completes and checker prints `PASS agent-roles plan: 19 add, 17 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64 hex>`. That plan is the positive proof for rows 2–7. Any AccessDenied = STOP, never widen.
2. Negative, non-destructive only — expected stderr error code per command (AWS CLI v2 prints `An error occurred (<CODE>) when calling the <Op> operation: ...`; `head-object` has no response body so its code token is HTTP status `403`). Match the `<CODE>` token EXACTLY against the accepted set per row (case-sensitive) and record exit code (non-zero expected). **Never** run `ssm delete-document`, `send-command`, `s3 rm` or any state-changing command as a negative test.
   | # | Command (with `AWS_PROFILE=<founder-g2-profile>`) | Exact accepted error code token(s) | Why |
   |---|---|---|---|
   | N-a | `aws iam list-roles --max-items 1` | `AccessDenied` (if IAM endpoint returns `AccessDeniedException`, STOP/report exact token rather than assuming) | `iam:*` explicit Deny row 8a |
   | N-b | `aws ssm describe-document --name kiorly-test-db-split-append-host-list` | `AccessDeniedException` | not among the 36 ARNs (row 7 not granted) |
   | N-c | `aws s3api head-object --bucket <state-bucket> --key <any-other-existing-or-nonexistent-key>` | `403` (CLI prints `403` and `Forbidden`, NOT `AccessDenied`) | S3 HEAD returns HTTP 403 for denied keys without `s3:ListBucket` on that prefix |
   | N-d | `aws kms describe-key --key-id <key-arn-or-id-of-an-EXISTING-other-key>` | `AccessDeniedException` | row 5 grants only `<state-kms-key-id>`; `NotFoundException` on a nonexistent alias only proves alias absent — RE-RUN against an existing other key id, NOT a valid pass |
   | N-e | `aws secretsmanager list-secrets --max-results 1` | `AccessDeniedException` | `secretsmanager:*` never granted |
3. **STOP rule (unambiguous):** any negative command that exits 0 (succeeds) OR prints an error code token NOT in its exact row above (including `NotFoundException` on N-d) is an immediate STOP: do NOT plan or apply, `aws sso logout --profile <founder-g2-profile>`, remove the assignment via section 6 step 2 (skip section 6 step 1 second plan if nothing was applied), and tell the coordinator. Record ONLY command label `N-a`..`N-e`, error code token, exit code and UTC time (no ARN, no account id, no full stderr body). **End-time Deny:** the live effect of `DenyAfterSittingEnd` is UNVERIFIED (no live test is run: it can only be observed after the sitting end); each issued session ends at most 1 hour after issue; removing the assignment (section 6) only stops new sessions.

### 5c. After the apply (agents, existing read-only agent routes)
Probe live checks of merged PR 1044 header / `Q732_...` section 3 N1 to N10: `kiorly-test-tofu-apply` still denied on the state object and `kms:GenerateDataKey` on state key; T-11 cannot update documents; prefix confinement for T-08, T-09. These prove the agent roles were not widened; sections 5a, 5b and 8 prove the narrow founder set's own scope.

## 6. Revocation and cleanup (founder only, same day)

Run all section 6 blocks from ONE dedicated private local directory (`mkdir -m 700`, `cd` into it) so every `local-*` scratch file and proof token shares that private cwd and is removed together. All `sso-admin` and `identitystore` management calls pass `--profile "$ICP" --region "$IC_REGION"` (`$ICP` = `<ic-admin-profile>` in Identity Center owner account `IC_OWNER`, `IC_REGION` = Identity Center home region); IAM role checks and state policy reads pass `--profile "$TADMP"` (`<test-admin-profile>` in TEST account `ACCT`). **Every executable block is wrapped in `( ... )` with `set -eu` and non-empty/pattern guards**: an `exit 1` or parameter-expansion error stops ONLY that subshell (the founder's interactive zsh/bash session and its variables stay alive), and empty variables can never produce a false `0` count. No block below contains a `#` comment (`${#VAR}` is parameter length, not a comment); all notes are in prose. Verified offline by executing these exact blocks in `zsh -f -i` (zsh 5.9) and `bash -i` (bash 3.2) with a stubbed `aws` (results in section 9 / mailbox record). All AWS CLI flags/params validated offline against aws-cli `2.34.45` service models and binary parse at a closed loopback endpoint.

**Step 0 (section 6) — read Identity Center instance metadata locally first.** Set `ICP` and `IC_REGION` in their own two-line export block (no comments):
```bash
export ICP="<ic-admin-profile>"
export IC_REGION="<ic-home-region>"
```
Then run this subshell to save instance metadata to local scratch JSON (read-only; `--output json`, no manual pagination flags — bundled paginator `result_key: Instances` merges pages):
```bash
(
  set -eu
  : "${ICP:?}" "${IC_REGION:?}"
  case "$IC_REGION" in [a-z]*-[a-z]*-[0-9]) ;; *) echo "STOP: IC_REGION does not look like an AWS region"; exit 1 ;; esac
  aws sso-admin list-instances --profile "$ICP" --region "$IC_REGION" --output json > local-instances.json
)
```
From `local-instances.json` locally (jq on local file, never shared) find the TEST Identity Center instance entry in `.Instances[]` and read its `.InstanceArn` (`II`), `.IdentityStoreId` (`ISID`) and `.OwnerAccountId` (`IC_OWNER` — model-verified member of `InstanceMetadata`). Also confirm via local `sts` check below that `ICP` caller account equals `IC_OWNER`.

**Main setup block (no comments inside code — read prose definitions BEFORE pasting).** Definitions:
- `ACCT`: 12-digit TEST workload account id (`<ACCOUNT>`, model `TargetId`/`AccountId` min=max=12; local only).
- `SET_NAME`: exact permission set name created in section 4.1 (`kiorly-g2-roles-<YYYYMMDD>`, 24 chars <= model max 32).
- `PS_ARN`: ARN of `$SET_NAME` (found by `list-permission-sets` + `describe-permission-set` matching `.PermissionSet.Name == "$SET_NAME"` locally, before assignment removal or re-read before removal).
- `PID`: Identity Store `UserId` of the assigned founder USER (read from Identity Center console Users page or validated `identitystore list-users` `.Users[].UserId` locally; NOT account id, NOT IAM role id; model `PrincipalId` min 1 max 47).
- `TADMP`: `<test-admin-profile>` (admin profile in TEST account `ACCT`).

Paste the whole block (no trailing comments; values quoted):
```bash
export IC_REGION="<ic-home-region>"
export II="<instance-arn>"
export ISID="<identity-store-id>"
export IC_OWNER="<ic-owner-account-id>"
export ACCT="<ACCOUNT>"
export SET_NAME="<set-name>"
export PS_ARN="<permission-set-arn>"
export PID="<founder-identity-store-user-id>"
export ICP="<ic-admin-profile>"
export TADMP="<test-admin-profile>"
```

Then run this guard block (and note each subshell below repeats its own guards, so running a later block alone still fails closed if any variable is empty or unset):
```bash
(
  set -eu
  : "${IC_REGION:?}" "${II:?}" "${IC_OWNER:?}" "${ACCT:?}" "${SET_NAME:?}" "${PS_ARN:?}" "${PID:?}" "${ICP:?}" "${TADMP:?}"
  [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT must be 12 characters"; exit 1; }
  [ "${#IC_OWNER}" = "12" ] || { echo "STOP: IC_OWNER must be 12 characters"; exit 1; }
  [ "${#PID}" -ge 1 ] && [ "${#PID}" -le 47 ] || { echo "STOP: PID length outside 1..47"; exit 1; }
  case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME does not match kiorly-g2-roles- plus 8 chars"; exit 1 ;; esac
  IC_ACC=$(aws sts get-caller-identity --profile "$ICP" --region "$IC_REGION" --query Account --output text)
  [ "$IC_ACC" = "$IC_OWNER" ] || { echo "STOP: ICP caller account differs from IC_OWNER"; exit 1; }
  T_ACC=$(aws sts get-caller-identity --profile "$TADMP" --region eu-central-1 --query Account --output text)
  [ "$T_ACC" = "$ACCT" ] || { echo "STOP: TADMP caller account differs from ACCT"; exit 1; }
  echo "guard checks passed (profiles and account bindings verified; no account ids printed)"
)
```
Optional local helper for `PID` when using CLI instead of console (after `ISID` and `ICP` are set): `aws identitystore list-users --identity-store-id "$ISID" --profile "$ICP" --region "$IC_REGION" --output json > local-idstore-users.json` (auto-paginated merged key `Users`, model required `IdentityStoreId`; `.Users[].UserId` verified from model — match own user locally and set `PID`; never paste the file).

1. **Before logout / plan rule:** run the post-apply second plan (Q-732 step 6, `No changes` expected) BEFORE revoking **only if the apply ran** (under `<founder-g2-profile>` per section 5b.0 table). **If revoking on ABORT and nothing was applied: SKIP the second plan and skip `tofu plan` entirely.** Then run:
   ```bash
   aws sso logout --profile "<founder-g2-profile>"
   ```
   `sso logout` does NOT remove the Identity Center assignment and does NOT invalidate an already-issued 1-hour credential (which is why `DenyAfterSittingEnd` and the steps below are mandatory). **Cached-token side effect:** `aws sso logout` clears cached SSO login tokens used by that profile's SSO session (exact cache key scope by SSO session vs profile depends on local CLI config — UNVERIFIED on founder's config). If `$ICP` (`<ic-admin-profile>`) or `$TADMP` (`<test-admin-profile>`) use the same SSO session, subsequent blocks may fail with an expired/missing SSO token error: if that happens, the founder runs `aws sso login` for those admin profiles locally before continuing (never bypass, never widen; each subshell fails closed via `set -e` without printing a count).
2. **Remove assignment, wait `SUCCEEDED`, prove assignment count `0` — all BEFORE deleting the permission set.** Each block is a subshell with its own guards; `aws` failure aborts its subshell via `set -e` before any count runs. Subshells are linked by fresh local proof tokens so pasting a later block out of order or after an upstream failure STILL refuses: `pre` writes `local-no-inprogress.ok` (mode 0600 from creation under `umask 077`; the same bound line plus `issued_at=<epoch>`) ONLY after the `IN_PROGRESS` list is empty and its response shape is exactly the expected array without `NextToken` (deleting a stale token first), and `2a0` requires that token with an exact binding match and accepts it only within 900 s of `issued_at` before it writes the zero/unassigned tokens (run `pre)` and `2a0` back to back); `2b` writes `local-del-succeeded.ok` (mode 0600, content bound to `II|ACCT|PS_ARN` line, matched exactly by `grep -qxF`) ONLY after `SUCCEEDED` (deleting stale tokens first); `2c` requires `local-del-succeeded.ok`, deletes any stale `local-assign-zero.ok`, and writes `local-assign-zero.ok` (mode 0600, same bound line) ONLY when `N_ASSIGN=0`; `2d` requires the zero-assignment token plus exactly one of the deletion-SUCCEEDED token (assigned case) or the unassigned-set token (2a0), with exact line binding match, before calling `delete-permission-set`. `2a` deletes stale proof/request files (`local-del-succeeded.ok`, `local-assign-zero.ok`, `local-unassigned-zero.ok`, `local-del-req.txt`) at start and verifies via `describe-permission-set` that `$PS_ARN` exists and its `.PermissionSet.Name` equals `$SET_NAME` before `delete-account-assignment`; `2d` re-verifies that same name equality immediately before `delete-permission-set` (so a hand-pasted wrong `PS_ARN` for another set can never be deleted). Proof tokens live in the private working directory and are deleted with `local-*` scratch files in step 3. All counts print integers computed from merged `--output json` files saved locally (no `--max-results`, no `--starting-token` flags — auto-pagination merges all pages, verified in bundled `paginators-1.json`). **Unassigned set (assignment creation failed, or abort before assignment):** run branch **2a0** below first; when `list-account-assignments` returns 0 it writes `local-unassigned-zero.ok`, 2a to 2c are skipped, and 2d accepts the unassigned token in place of the deletion-SUCCEEDED token. Before 2a0, confirm no assignment creation is still `IN_PROGRESS` with the guarded read-only creation-status check **pre)** below (bounded poll: at most 12 tries 5 s apart; auto-paginated; `list-account-assignment-creation-status` takes `--instance-arn`, `--filter` and the paging arguments — no account or set filter — verified against AWS CLI 2.34.45 help and the bundled sso-admin model): it saves `local-creation-status.json`, requires `.AccountAssignmentsCreationStatus | length` = 0, and stops with exit 1 if any creation is still `IN_PROGRESS` after the last try; never treat an in-flight creation as unassigned.
   - **pre) Creation-status check (guarded, read-only), run before 2a0.** The call is instance-wide (no account or set filter exists), so any non-empty result stops conservatively. On success it writes `local-no-inprogress.ok` under `umask 077` (mode 0600 from creation; line 1 bound to `II|ACCT|PS_ARN`, line 2 `issued_at=<epoch>`); **2a0 refuses without that token or if it is older than 900 s**, so a STOP here cannot be bypassed by pasting 2a0 next. Documented check (the procedure has no automated test): compare `sed -n 's/^issued_at=//p' local-no-inprogress.ok` with `date -u +%s`; run `pre)` and `2a0` back to back and re-run `pre)` if more than a few minutes pass.
     ```bash
     (
       set -eu
       umask 077  # L2 (reviewer-350): the token and the response file are created 0600 from the start (no write-then-chmod window)
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${PS_ARN:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT length"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern"; exit 1 ;; esac
       case "$PS_ARN" in arn:aws:sso:::permissionSet/*) ;; *) echo "STOP: PS_ARN is not a permission-set ARN"; exit 1 ;; esac
       case "$II" in arn:aws:sso:::instance/*) ;; *) echo "STOP: II is not an instance ARN"; exit 1 ;; esac
       rm -f local-no-inprogress.ok local-creation-status.json
       N_IP=""; TRY=0
       while [ "$TRY" -lt 12 ]; do
         aws sso-admin list-account-assignment-creation-status --instance-arn "$II" --profile "$ICP" --region "$IC_REGION" --filter '{"Status":"IN_PROGRESS"}' --output json > local-creation-status.json
         jq -e 'type == "object" and ((keys | sort) == ["AccountAssignmentsCreationStatus"]) and ((.AccountAssignmentsCreationStatus | type) == "array") and (has("NextToken") | not)' local-creation-status.json >/dev/null 2>&1 || { echo "STOP: creation-status response is not exactly the AccountAssignmentsCreationStatus array without NextToken — refusing to treat the set as unassigned"; exit 1; }
         N_IP=$(jq -r '.AccountAssignmentsCreationStatus | length' local-creation-status.json)
         case "$N_IP" in ''|*[!0-9]*) echo "STOP: cannot read the in-progress creation count"; exit 1 ;; esac
         [ "$N_IP" = "0" ] && break
         TRY=$((TRY + 1))
         [ "$TRY" -lt 12 ] && sleep 5
       done
       echo "in-progress assignment creations: ${N_IP:-unknown} (tries $TRY)"
       [ "$N_IP" = "0" ] || { echo "STOP: ${N_IP:-unknown} assignment creation(s) still IN_PROGRESS after 12 tries — do not run 2a0"; exit 1; }
       { printf '%s|%s|%s\n' "$II" "$ACCT" "$PS_ARN"; printf 'issued_at=%s\n' "$(date -u +%s)"; } > local-no-inprogress.ok
       chmod 600 local-no-inprogress.ok
       echo "no in-progress assignment creation: local-no-inprogress.ok written (II|ACCT|PS_ARN line + issued_at; 0600 via umask 077); 2a0 accepts it for 900 s"
     )
     ```
   - **a0) Unassigned-set branch (read only), run before 2a.** Requires `local-no-inprogress.ok` from **pre)** (exact `II|ACCT|PS_ARN` binding, `issued_at` no older than 900 s; a stale token stops and `pre)` must be re-run immediately before 2a0) and refuses without it. If `list-account-assignments` is already empty for `$PS_ARN` (assignment creation failed, or the abort came before assignment), write the zero-assignment token, skip 2a to 2c and run 2d, which then deletes the set.
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${PS_ARN:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT length"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern"; exit 1 ;; esac
       case "$PS_ARN" in arn:aws:sso:::permissionSet/*) ;; *) echo "STOP: PS_ARN is not a permission-set ARN"; exit 1 ;; esac
       [ -f local-no-inprogress.ok ] || { echo "STOP: local-no-inprogress.ok missing — run block pre) first; refusing to treat the set as unassigned"; exit 1; }
       grep -qxF "$II|$ACCT|$PS_ARN" local-no-inprogress.ok || { echo "STOP: local-no-inprogress.ok binding does not match current set/account"; exit 1; }
       ISS="$(sed -n 's/^issued_at=//p' local-no-inprogress.ok | head -1)"; NOW="$(date -u +%s)"  # L1 (reviewer-350): token TTL 900 s
       case "$ISS" in ''|*[!0-9]*) echo "STOP: local-no-inprogress.ok has no valid issued_at timestamp — re-run pre)"; exit 1 ;; esac
       [ "$ISS" -le "$NOW" ] && [ $((NOW - ISS)) -le 900 ] || { echo "STOP: local-no-inprogress.ok is older than 900 s (or issued in the future) — run pre) immediately before 2a0"; exit 1; }
       NM0=$(aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.Name' --output text)
       [ "$NM0" = "$SET_NAME" ] || { echo "STOP: PS_ARN describes a different permission set than SET_NAME"; exit 1; }
       rm -f local-unassigned-zero.ok local-assign-zero.ok local-del-succeeded.ok local-del-req.txt
       aws sso-admin list-account-assignments --instance-arn "$II" --account-id "$ACCT" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --output json > local-assignments-before.json
       N0=$(jq '.AccountAssignments | length' local-assignments-before.json)
       echo "assignments before revocation: $N0"
       if [ "$N0" = "0" ]; then
         printf '%s|%s|%s\n' "$II" "$ACCT" "$PS_ARN" > local-assign-zero.ok
         chmod 600 local-assign-zero.ok
         printf '%s|%s|%s\n' "$II" "$ACCT" "$PS_ARN" > local-unassigned-zero.ok
         chmod 600 local-unassigned-zero.ok
         echo "set is unassigned: zero-assignment token written; skip 2a to 2c and run 2d"
       else
         echo "set has assignments: continue with 2a"
       fi
     )
     ```
   - a) Delete the exact USER assignment (`DeleteAccountAssignment` model required: `InstanceArn`, `TargetId`, `TargetType`, `PermissionSetArn`, `PrincipalType`, `PrincipalId` — NO `--account-id` flag on this op, `--target-id` is the account id; `--principal-type` enum `USER`; `--principal-id` model length 1..47):
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${PS_ARN:?}" "${PID:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT length"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern"; exit 1 ;; esac
       rm -f local-del-succeeded.ok local-assign-zero.ok local-unassigned-zero.ok local-del-req.txt
       case "$PS_ARN" in arn:aws:sso:::permissionSet/*) ;; *) echo "STOP: PS_ARN is not a permission-set ARN"; exit 1 ;; esac
       NM_CHK=$(aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.Name' --output text)
       [ "$NM_CHK" = "$SET_NAME" ] || { echo "STOP: PS_ARN describes a different permission set than SET_NAME — refusing to delete assignment"; exit 1; }
       aws sso-admin delete-account-assignment --instance-arn "$II" --target-id "$ACCT" --target-type AWS_ACCOUNT --permission-set-arn "$PS_ARN" --principal-type USER --principal-id "$PID" --profile "$ICP" --region "$IC_REGION" --output json > local-delete-assignment.json
       DEL_REQ=$(jq -r '.AccountAssignmentDeletionStatus.RequestId' local-delete-assignment.json)
       [ "${#DEL_REQ}" = "36" ] || { echo "STOP: deletion RequestId missing or not 36 chars"; exit 1; }
       echo "$DEL_REQ" > local-del-req.txt
       chmod 600 local-del-req.txt
       echo "delete-account-assignment accepted (request id saved locally, not printed)"
     )
     ```
     Output member path `.AccountAssignmentDeletionStatus.RequestId` and `UUId` length 36 verified in model. `DEL_REQ` saved to `chmod 600` local file (and available as shell var only inside subshell, hence the file handoff to next subshell).
   - b) Poll deletion status until `SUCCEEDED` (bounded 12 tries, 5 s apart; `describe-account-assignment-deletion-status` is NON-paginated per bundled paginators list so `--query` runs on a single response; `Status` enum `IN_PROGRESS`/`FAILED`/`SUCCEEDED`):
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}"
       [ -s local-del-req.txt ] || { echo "STOP: local-del-req.txt missing"; exit 1; }
       DEL_REQ=$(cat local-del-req.txt)
       [ "${#DEL_REQ}" = "36" ] || { echo "STOP: DEL_REQ length"; exit 1; }
       rm -f local-del-succeeded.ok local-assign-zero.ok
       ST="UNKNOWN"
       for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
         if ST=$(aws sso-admin describe-account-assignment-deletion-status --instance-arn "$II" --account-assignment-deletion-request-id "$DEL_REQ" --profile "$ICP" --region "$IC_REGION" --query 'AccountAssignmentDeletionStatus.Status' --output text); then
           echo "deletion status check: $ST"
         else
           echo "STOP: describe-account-assignment-deletion-status CLI failed"
           exit 1
         fi
         [ "$ST" = "SUCCEEDED" ] && break
         [ "$ST" = "FAILED" ] && break
         sleep 5
       done
       [ "$ST" = "SUCCEEDED" ] || { echo "STOP: final deletion status was not SUCCEEDED"; exit 1; }
       printf '%s|%s|%s\n' "$II" "$ACCT" "$PS_ARN" > local-del-succeeded.ok
       chmod 600 local-del-succeeded.ok
     )
     ```
   - c) Assignment count `0` on TEST account (uses `--account-id` which IS valid on `list-account-assignments`; model required `InstanceArn`, `AccountId`, `PermissionSetArn`; auto-paginated merged key `AccountAssignments` — no pagination flags; `jq` counts from saved merged JSON):
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${PS_ARN:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT length"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern"; exit 1 ;; esac
       rm -f local-assign-zero.ok
       [ -f local-del-succeeded.ok ] || { echo "STOP: deletion SUCCEEDED token missing — run 2b first"; exit 1; }
       grep -qxF "$II|$ACCT|$PS_ARN" local-del-succeeded.ok || { echo "STOP: SUCCEEDED token belongs to another set or account — rerun 2b for current set"; exit 1; }
       aws sso-admin list-account-assignments --instance-arn "$II" --account-id "$ACCT" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --output json > local-assignments-after-delete.json
       N_ASSIGN=$(jq '.AccountAssignments | length' local-assignments-after-delete.json)
       echo "assignments remaining for set: $N_ASSIGN"
       [ "$N_ASSIGN" = "0" ] || { echo "STOP: assignments still non-zero; do NOT delete permission set"; exit 1; }
       printf '%s|%s|%s\n' "$II" "$ACCT" "$PS_ARN" > local-assign-zero.ok
       chmod 600 local-assign-zero.ok
     )
     ```
   - d) **Only after `SUCCEEDED` AND `N_ASSIGN=0`** (or, for an unassigned set, after 2a0 wrote the zero-assignment and unassigned tokens; all above blocks succeeded in this shell directory), delete permission set and verify provisioned ARN list (`list-permission-sets-provisioned-to-account` model output list member is `PermissionSets` — list of permission-set ARN strings — and `AccountId` input member; auto-paginated `result_key: PermissionSets`):
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${ACCT:?}" "${PS_ARN:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT length"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern"; exit 1 ;; esac
       [ -f local-assign-zero.ok ] || { echo "STOP: zero-assignment token missing — refusing to delete permission set"; exit 1; }
       [ -f local-del-succeeded.ok ] || [ -f local-unassigned-zero.ok ] || { echo "STOP: neither deletion-SUCCEEDED nor unassigned-set token present — refusing to delete permission set"; exit 1; }
       grep -qxF "$II|$ACCT|$PS_ARN" local-assign-zero.ok || { echo "STOP: token binding does not match current set/account"; exit 1; }
       if [ -f local-del-succeeded.ok ]; then grep -qxF "$II|$ACCT|$PS_ARN" local-del-succeeded.ok || { echo "STOP: token binding does not match current set/account"; exit 1; }; else grep -qxF "$II|$ACCT|$PS_ARN" local-unassigned-zero.ok || { echo "STOP: unassigned token binding does not match current set/account"; exit 1; }; fi
       case "$PS_ARN" in arn:aws:sso:::permissionSet/*) ;; *) echo "STOP: PS_ARN is not a permission-set ARN"; exit 1 ;; esac
       NM_CHK2=$(aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.Name' --output text)
       [ "$NM_CHK2" = "$SET_NAME" ] || { echo "STOP: PS_ARN describes a different permission set than SET_NAME — refusing to delete permission set"; exit 1; }
       aws sso-admin delete-permission-set --instance-arn "$II" --permission-set-arn "$PS_ARN" --profile "$ICP" --region "$IC_REGION" --output json
       aws sso-admin list-permission-sets-provisioned-to-account --instance-arn "$II" --account-id "$ACCT" --profile "$ICP" --region "$IC_REGION" --output json > local-provisioned-sets.json
       N_PROV=$(jq --arg ps "$PS_ARN" '[.PermissionSets[]? | select(. == $ps)] | length' local-provisioned-sets.json)
       echo "provisioned-set ARN matches remaining: $N_PROV"
       [ "$N_PROV" = "0" ] || echo "NOTE: provisioning may still be propagating — re-read and record 0 before step 4 sign-off (never run manual IAM delete-role)"
     )
     ```
3. **Local hygiene (after step 4 counts are captured, or after step 2 with files kept until step 4 finishes):** remove local CLI profile block `<founder-g2-profile>` from local config and delete the private temp directory holding `agent-roles.tfplan`, `agent-roles.plan.json`, `base-policy.json`, `final-policy.json`, policy readbacks and `local-*` scratch files (`.json`, `.raw`, `.txt`, `.ok` tokens) (they contain account ids/ARNs/variable values — never paste into mailbox or issues). `aws sts get-caller-identity --profile <founder-g2-profile>` failing after profile removal proves ONLY local profile removal, NEVER revocation. Already-issued session credentials expire within at most 1 h of issuance and after `<END_UTC_ISO8601>` are denied by `DenyAfterSittingEnd`.
4. **Remaining admin-side proofs (names and counts ONLY; guarded subshells; account bindings verified before counting):**
   - a) Assignment proof is step 2c (`N_ASSIGN=0` on merged full-page `AccountAssignments` while set still existed) plus step 2d (`N_PROV=0` in `PermissionSets` after deletion; for an unassigned set, 2a0's `AccountAssignments | length` = 0 read and step 2d's `N_PROV` read are both required — only 2c is replaced; if step 2d printed a propagation NOTE, re-run step 2d's read portion or repeat `list-permission-sets-provisioned-to-account` block and record final `0` and UTC time before sign-off). Re-run step 2d's read-only list command if a fresh read is wanted after waiting — do not re-run `delete-permission-set` if already deleted.
   - b) Permission set count named `$SET_NAME` across all pages (`list-permission-sets` auto-paginates merged key `PermissionSets` to file; per-ARN `describe-permission-set` is non-paginated so `--query` safe; shell counter refuses empty `$SET_NAME` before counting; `.PermissionSets` must be a JSON array via `jq -e` and both `jq` commands are standalone commands so `set -e` aborts on `jq` failure). Iteration deliberately uses a file-fed `while IFS= read -r` loop, NOT `for ... in $VAR` or `$(...)`: macOS default zsh does not word-split unquoted parameter expansions, while `read -r` line-by-line from a redirected file runs one ARN per iteration identically in zsh and bash (and `< file` redirection keeps the loop in the same subshell process so `N_NAMED` survives after `done`):
     ```bash
     (
       set -eu
       : "${ICP:?}" "${IC_REGION:?}" "${II:?}" "${SET_NAME:?}"
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern refuses empty or malformed name"; exit 1 ;; esac
       aws sso-admin list-permission-sets --instance-arn "$II" --profile "$ICP" --region "$IC_REGION" --output json > local-all-ps-final.json
       jq -e '(.PermissionSets | type) == "array"' local-all-ps-final.json >/dev/null
       jq -r '.PermissionSets[]?' local-all-ps-final.json > local-ps-arns.txt
       N_NAMED=0
       while IFS= read -r ARN; do
         [ -n "$ARN" ] || continue
         NM=$(aws sso-admin describe-permission-set --instance-arn "$II" --permission-set-arn "$ARN" --profile "$ICP" --region "$IC_REGION" --query 'PermissionSet.Name' --output text)
         if [ "$NM" = "$SET_NAME" ]; then N_NAMED=$((N_NAMED+1)); fi
       done < local-ps-arns.txt
       echo "permission sets named set-name count: $N_NAMED"
       [ "$N_NAMED" = "0" ] || { echo "STOP: permission set name still present"; exit 1; }
     )
     ```
   - c) Provisioned IAM role count for this set in **TEST account `ACCT`**, run with `$TADMP` AFTER confirming `$TADMP` caller `Account` equals `$ACCT` via `sts get-caller-identity` (prevents counting in wrong account, where it would trivially be `0`). `iam list-roles` runs with **NO** `--max-items` and **NO** `--query` truncation: bundled IAM paginator (`result_key: Roles`, `output_token: Marker`) merges all pages into saved JSON; `jq` counts matching role names. Also confirms the expected TEST IAM account via `STS_TA`:
     ```bash
     (
       set -eu
       : "${TADMP:?}" "${ACCT:?}" "${SET_NAME:?}"
       [ "${#ACCT}" = "12" ] || { echo "STOP: ACCT must be 12 characters"; exit 1; }
       case "$SET_NAME" in kiorly-g2-roles-????????) ;; *) echo "STOP: SET_NAME pattern refuses empty or malformed name"; exit 1 ;; esac
       STS_TA=$(aws sts get-caller-identity --profile "$TADMP" --region eu-central-1 --query Account --output text)
       [ "$STS_TA" = "$ACCT" ] || { echo "STOP: TADMP caller account is not TEST ACCT — refusing to count roles in wrong account"; exit 1; }
       aws iam list-roles --profile "$TADMP" --region eu-central-1 --output json > local-iam-roles-final.json
       N_ROLES=$(jq --arg p "AWSReservedSSO_${SET_NAME}_" '[.Roles[]? | select(.RoleName | startswith($p))] | length' local-iam-roles-final.json)
       echo "IAM roles matching set prefix count: $N_ROLES"
       [ "$N_ROLES" = "0" ] || echo "NOTE: IAM role still present (deletion propagation lag possible) — re-run this block once and record final 0 with UTC time before sign-off; never manual delete-role"
     )
     ```
     If `N_ROLES` is still non-zero after one re-read, report count and UTC time to coordinator and do NOT claim revocation MET (no manual `aws iam delete-role`).
5. Leave NO standing change: no new agent role, no widened `kiorly-test-tofu-apply`, no edit of `kiorly-test-tofu-apply-guard`, no KMS key policy edit, no state bucket policy edit. If any of these appears in CloudTrail event NAMES for the session, it is an incident (mailbox BLOCKER). Recovery note: all Deny statements belong only to this permission set, so founder admin/break-glass profiles (`<test-admin-profile>`, `<ic-admin-profile>`) and all other principals are untouched and fully usable for recovery and cleanup.

## 7. Fallback Option A: only if B is impractical, and the G-3 to G-7 verification list

**Practical test of "B impractical"** (founder decides on the day and records a one-line reason plus evidence): (i) founder cannot reach SSO administration or the permission set will not provision within the sitting; (ii) the set fails the same step twice for a missing action that is a code-proven need (not a guess); (iii) `CreateDocument` cannot be scoped on 36 ARNs and the founder judges the residual `Resource: "*"` risk unacceptable; **(iv) `new_role_admitted` is `no`** (state bucket `DenyAllExceptCiAndAdmins` bucket policy or state KMS key policy does not admit the new role per section 4.0, so B1's Allows cannot take effect without editing those resource policies — and editing them in the sitting is forbidden). Any of (i)–(iv) may justify A; "B is more work" does not. B2 session policy is NOT an Option B alternative (unavailable, section 4.1). Switching is a recorded decision (register or mailbox line naming reason and evidence below); no agent switches it, and card G-2 does not pre-authorize A.

With A the IAM ceiling does not exist, so each of G-3 to G-7 must be independently verified (someone other than the author, not the same Claude session). **X7 timing - proposal for the founder (class D, not a ruling):** "Before `apply`: G-3, G-4, G-6, G-7 and the G-5 baseline (the same negatives measured once, read-only); after `apply`: G-5 itself (`Q-816` §5c N1, N2), which closes the sitting; whether baseline plus post-apply G-5 satisfies the 31 Dec condition is the founder's call (class D)." Until the founder rules the G-5 timing, Option A is NOT READY.

| Gate | What must be true | Independent verifier and evidence | State today |
|---|---|---|---|
| G-3 State scope | Plan made against `staging/frankfurt/agent-roles` only; the checker (36 names, PR 1117) rejects any address outside the 36 named `aws_ssm_document` resources; no state migration in the window | non-author reviewer reads checker source at merge SHA on `origin/main` (1037 `083bfb19` + #1041 `5ca1feb5`, both merged; the 36-name update is PR 1117), re-runs its test, confirms `--print-targets` equals section 1's 36 names | READY (PR 1117 merged; 36 names MEASURED on `origin/main`); live plan review still per sitting |
| G-4 Positive auth test | `sts get-caller-identity` shows expected TEST identity class; head-object on state key 200; `tofu init` succeeds (under Option A: the existing founder profile's identity class, not the B permission-set role `AWSReservedSSO_<set-name>_<suffix>`; section 5b item 1 is written for the B profile) | founder reports pass lines (role name class only); reviewer compares with section 5b item 1 | text only (this file), UNVERIFIED |
| G-5 Negative auth test | After apply, an agent assumes `kiorly-test-tofu-apply`: state head-object still 403 and `kms:GenerateDataKey` on state key still denied | read-only agent (kimi or deepseek), 5c / N1, N2 | Probe MERGED (PR 1044); live run still PENDING post-apply |
| G-6 Saved plan | Saved plan in private temp dir (mode 0700), sha256 recorded, only that file applied, directory removed afterwards | founder lines; reviewer binds review to plan sha256 and `<HEAD_SHA>` | NOT READY until sitting text is final |
| G-7 Independent plan review | Non-author reviewer (different agent system from PR author) reads redacted checker output (addresses, actions, counts, sha; no variable values) before apply and returns APPROVE for that exact sha | Q-790 reviewer, review file with Q-321 front matter | NOT READY: reviewer not yet named as standby |

Under A the broader scope of the founder profile is written down as an accepted limitation in the evidence record, with the reason B was not used (for (iv) name `new_role_admitted=no` and the policy SID, never policy body or account id).

## 8. Evidence list (names, shas, counts, exit codes only — never account ids, bucket names, ARNs or policy bodies in shared records)

1. Policy hashes and reviews: base 11-statement placeholder `policy-sha256` (`94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2` with 36-name checker) and `--check` OK line; placeholder 12-statement sha256 (with literal `<END_UTC_ISO8601>`); final local 12-statement policy sha256 after substituting `<END_UTC_ISO8601>` (with `<ACCOUNT>`/key/bucket substituted locally, hash only shared); stated sitting end UTC time; independent policy review verdict (before assignment); Q-816 non-author procedure review verdict on this PR's head (required before any founder ask).
2. Pre-creation resource-policy readbacks (section 4.0): `bucket_policy_admits_new_role` yes/no, `kms_key_policy_admits_new_role` yes/no, `new_role_admitted` yes/no, matched statement SIDs and counts only.
3. Offline probe result (section 5a): builder merge SHA, probe `76/76` (or `met/total`) counts and exit code.
4. Section 5b lines: caller-identity role class (`AWSReservedSSO_<set-name>` yes/no), head-object 200 with `VersionId` presence, `tofu init` success, five negative labels `N-a`..`N-e` with exact matched error code tokens and non-zero exit codes.
5. Q-732 sitting evidence: saved plan sha256, checker PASS line (`19 add, 17 change (in place), 0 destroy, only aws_ssm_document` — 36-name checker from PR 1117, merged), apply summary, second plan `No changes`, sorted list of the 19 new document names.
6. CloudTrail event NAMES for the session (founder-run lookup, availability UNVERIFIED): only S3, KMS and SSM actions of section 2; no IAM event, no `DeleteDocument`.
7. Revocation proof (section 6 steps 2 and 4, all via admin-side `$ICP` for `sso-admin`/`identitystore` and `$TADMP` for IAM, with `sts get-caller-identity` account-match checks passed against `IC_OWNER` and `ACCT` BEFORE counting, on merged full-page `--output json` files, counts only): `AccountAssignmentDeletionStatus.Status` reached `SUCCEEDED` via `describe-account-assignment-deletion-status` (before set deletion); `AccountAssignments | length` = `0` read BETWEEN deletion `SUCCEEDED` and `delete-permission-set` (unassigned-set path: 2a0's `AccountAssignments | length` = `0` read before `delete-permission-set`, with the unassigned token in place of the deletion-SUCCEEDED token); `$PS_ARN` match count `0` in `PermissionSets` from `list-permission-sets-provisioned-to-account` (final read UTC time); permission-set name match count `0` from full `list-permission-sets` + `describe-permission-set` loop; `AWSReservedSSO_<set-name>_*` IAM role count `0` from `jq` over full auto-paginated `list-roles` `Roles` array (no `--max-items` truncation). Local profile removal and temp dir deletion recorded separately as local hygiene, never as revocation proof.
8. Post-apply negatives N1 to N10 (section 5c).

## 9. Readiness (honest)

| Item | State |
|---|---|
| Founder decision B preferred, A conditional | READY (31 Dec decision) |
| Action and resource list derived from code | READY as derivation (36 names at #1041 checker); every live line UNVERIFIED until plan and live checks prove it |
| Checker (PR 1037) and probe (PR 1044) and builder (PR 1065) merged | READY — MERGED on `origin/main` (section 0 SHAs) |
| 36-name checker (PR 1117, A7, MERGED; the 29 / 30-name ones were PR #1041 / PR 1099; PR #1041 merged 2026-12-30T16:57:34Z, merge commit `5ca1feb5`) | READY (PR 1117 merged; MEASURED `--print-targets` 36 lines, builder `policy-sha256 94cf17fd…419aa2`, `--probe` 76/76 on the head of PR 1117 (29 / `ca8feec5…c47b` / 63 were the values at #1041); PR 1051 can merge on its own reviews without ordering dependency on #1041) |
| Q-816 non-author procedure review verdict | **Superseded for the current text.** The records at `de8c250e` (PR 1051 merged `8d78c044`; independent reviews 218, 219 and the deepseek rev7 ANSWER) covered revision 7 only. The Q-919 fix round was reviewed and APPROVED at `25214f3ea` (claude-review-worker-q1093, 0 High, 0 Medium, 6 Low); the r2 follow-up (L1-L6) was reviewed and APPROVED by claude-review-worker-q1099 at `7b36edc2c` (0 High, 0 Medium, 3 Low, wording only). The r3 follow-up (R1-R3) was reviewed and APPROVED by claude-review-worker-q1101 at `3b3ac238d` (0 High, 0 Medium, 3 Low, wording only). The r4 follow-up was reviewed by claude-review-worker-q1103 at `b99890202` with REQUEST_CHANGES (0 High, 1 Medium, 1 Low); the r5 follow-up (fail-closed array-only response check with explicit STOP; `local-no-inprogress.ok` token written by pre) and required by 2a0) was reviewed and APPROVED by claude-review-worker-q1104 at `257e7a1bb` (0 High, 0 Medium, 3 Low) and pre-reviewed APPROVE by reviewer-350 (0 High, 0 Medium, 2 Low: token TTL, umask window). This follow-up commit on r5 adds a 900 s `issued_at` TTL check in 2a0 and `umask 077` in pre) (plus the documented check) and needs re-review at this head. |
| Policy JSON | Built by `g2-policy-build.mjs` + founder-appended `DenyAfterSittingEnd` (section 3); no account id or key id written in repo |
| `new_role_admitted` pre-creation readback (bucket + KMS policies) | NOT_RUN (founder read in section 4.0 before creating set) |
| Independent reviewer on standby (Q-790), CP-03 grant, CP-23 step 2 answer | NOT READY: the reviewer is a standby name only (checklist merged, no coordinator naming recorded); CP-03 grant and CP-23 step 2 answer are same-day items (31 Dec re-read) |
| Founder Identity Center admin access and permission-set creation | UNVERIFIED |

Non-claims: nothing was created, assigned, planned or applied; no permission-set content was tested live; no criterion is marked MET. Four statuses for this deliverable: implementation = docs BUILT (revision 7 addressing 1445Z / IR-192 / IR-193 / 1051b / 1051c / 1051d / 1051e CRs, zsh-safe 4b while-read loop, PS_ARN name checks, placeholder check); TEST = offline builder/`--probe`/`--print-targets` MEASURED on `origin/main` (76/76 probe, 36 targets, sha256 `94cf17fd…419aa2`) (76/76 probe, 36 targets, sha256 `94cf17fd…419aa2`), procedure live NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
