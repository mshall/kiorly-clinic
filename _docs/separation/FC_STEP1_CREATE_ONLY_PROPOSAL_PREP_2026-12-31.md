# F-c step 1: pre-written narrow create-only proposal for the host bag `kiorly_clinic` (31 Dec 2026)

Docs only. **Use this file ONLY if F-c step 1 is denied.** Nothing here was executed or applied: no AWS call, no policy change, no secret write, no registration. Placeholders only; no value, no account id, no secret ARN.
Founder decision of 31 Dec 2026 (REG-FC-HOST-ROLE-BAG): a controlled capability check is approved inside SSO-1, as step 1 of F-c (`FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md`, Step 1). **If it is denied, nothing is broadened automatically.** This proposal is what the coordinator puts in front of the founder as a separate class D card (security policy change) in that case. It is a prepared text, not a grant.
Evidence labels: CODE-READ (Clinic `origin/main`), UNVERIFIED (needs AWS, the host, or the founder's IAM), ESTIMATE.
Sources: `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md` (Steps 1 to 4, preconditions), `Q797_Q798_DECISION_ROWS_2026-12-31.md` (card 2, option B), `infra/tofu/live/staging/frankfurt/agent-roles/providerflags.tf` (pattern: bag `kiorly_provider` "created and filled by the role (create-only IAM, no read, no update)"), `marketplacesplit-roles-split.sh` / `platformsplit-roles-split.sh` (use of `kx_secret_put` on the `postgres` bag).

## 0. What F-c step 1 does, and what a denial looks like (CODE-READ)

Step 1 runs `set -euo pipefail`, sources `/usr/local/lib/kx/kx-lib.sh`, tries `kx_secret_get kiorly_clinic` (a missing or unreadable bag is tolerated: `|| true`), generates a product key (`kxk_` + 12 hex) and a 64-hex secret if no complete bag exists, calls `kx_secret_put kiorly_clinic "$BAG"` and only then runs `registerProduct` (create-only: `created` or `exists`, never overwrite). The bag keys written are exactly `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET`. Because the put precedes the registration and `set -e` is on, a denied put stops the script before any `ProductRegistration` row exists: **a denial leaves nothing half done** (CODE-READ from the commands file; the helper `kx_secret_put` itself is not in this repo, so exactly which AWS call it makes is UNVERIFIED).

What the founder records on a denial, and nothing else (names, no ids): the denied action name (for example `secretsmanager:CreateSecret`), the principal role NAME (the error text names it), the requested secret NAME, and the UTC time. No retry with another profile, no `Resource: *`, no ad hoc policy edit, no agent involvement. Then the founder tells the coordinator "F-c step 1 denied, action X, role Y".

## 1. Proposal P1 (the recommended text): create-only for the single name

| Field | Value | State |
|---|---|---|
| Principal | the ONE role named in the denial message (host role of the F-c shell). Not any agent role, not `kiorly-test-tofu-apply`, not T-01 to T-12 | UNVERIFIED which role it is; the policy home (this repo or the workspace repo) is not proven |
| Statement | one `Allow` | |
| Actions | `secretsmanager:CreateSecret`; `secretsmanager:TagResource` only if the helper tags at creation (drop it if the denial shows it is not needed) | UNVERIFIED |
| Resource | the secret name of bag `kiorly_clinic` as the helper maps it, with the Secrets Manager random suffix wildcard: `arn:aws:secretsmanager:eu-central-1:<ACCOUNT>:secret:<secret-name-of-bag-kiorly_clinic>-??????`. The mapping from the bag name to the secret name is not in this repo (existing TEST secrets use the shape `/kx/test/<name>`, for example `/kx/test/clinic`, `/kx/test/e2e`); the founder reads the exact name from the denial message | UNVERIFIED |
| Conditions | `StringEquals aws:RequestedRegion` = `eu-central-1`; `StringEquals secretsmanager:Name` = the exact secret name (condition key for `CreateSecret`; UNVERIFIED that it is honoured for this call in this form); optional `StringEquals aws:RequestTag/Env` = `test` if the helper tags | UNVERIFIED |
| Explicitly NOT granted | `secretsmanager:PutSecretValue`, `UpdateSecret`, `GetSecretValue`, `DeleteSecret`, `RestoreSecret`, `PutResourcePolicy`, `RotateSecret`, any action on any other bag (`kiorly_provider`, `postgres`, `platform`, `kiorly_marketplace`), any `*` resource, any `iam:*`, any KMS action (`aws/secretsmanager` default key needs none; if the helper uses a customer key the denial will say `kms:GenerateDataKey`, which is a second, separate proposal, never folded in) | |
| Effect | the role can create the secret `kiorly_clinic` once and can neither read nor change nor delete it afterwards. It matches the existing `kiorly_provider` pattern (create-only, no read, no update) | pattern CODE-READ in `providerflags.tf`; role UNVERIFIED |
| Duration | **time-boxed to the F-c sitting by default**: attach for the sitting, remove after Step 1 reports `created` (or after the sitting ends). A standing statement is a different founder decision (not proposed): the statement can create nothing else and nothing a second time, so the residual is small, but "standing" must be the founder's explicit choice | founder |
| Mechanism | the founder applies it through their own SSO administration as an inline statement on the named role (console or CLI), or the policy owner changes the policy source through a reviewed PR if the role is defined in code (UNVERIFIED which). The F-c commands file is not edited | founder |

### Security impact (honest)
- Adds one creation capability on one secret name in TEST, in one region. No read, no write, no delete: the value cannot be exfiltrated or rewritten through this statement.
- Cannot create a secret with another name; with the wildcard suffix it also matches a deleted-then-recreated secret of the same name (intended).
- Limitation 1: create-only means Step 1 cannot reuse an existing bag (its `kx_secret_get` is denied and treated as "no bag") and a RE-run would generate new values and then fail the put (a good property: no overwrite and no desync). If Step 1 fails AFTER the bag is created (for example the registration container is unreachable), the bag exists with values nobody can read back through this role and nothing can update or delete it with this role: recovery is a founder-admin action (delete the bag with the founder's broader role, then re-run). This is a trade-off the founder accepts by choosing P1.
- Limitation 2: **Steps 2 and 4 of the commands file READ the bag** (`kx_secret_get kiorly_clinic` readback; the signed snapshot readback). A create-only principal cannot do that. Those steps must run as a principal that can read the bag (the host runtime role that already reads bags, UNVERIFIED) or the founder must choose P2. This is a finding for the coordinator, not solved by this file.
- No change to any agent role, `kiorly-test-tofu-apply`, its guard, KMS key policies, or any other bag.

## 2. Variant P2 (only if the founder wants read-back by the same principal)

P1 plus `secretsmanager:GetSecretValue` and `secretsmanager:DescribeSecret` on the same one name. It makes Steps 1 (reuse), 2 and 4 work for that principal, but the principal then CAN read the product secret, which is the secret of a control-plane HMAC key. A security-policy widening compared with P1: needs its own sentence in the card, a stronger independent review, and is not recommended unless readback by another principal is impossible. Never combined with write (`PutSecretValue`).

## 3. Independent review need

Class D (security policy change, risk 3, treat as 4 because it is an identity-and-secret permission). Required before the founder applies it:
1. A non-author reviewer (kimi or the independent reviewer; not the author of this file, not a Claude session that authored the card) reads the exact policy JSON in placeholder form and returns APPROVE for its sha256, with the Q-321 review front matter and a statement of what was NOT checked (live role, live policy source, the helper's AWS calls).
2. The reviewer confirms from the denial text that the principal and secret NAME in the JSON are those in the denial (names only).
3. The reviewer confirms the NOT-granted list of section 1 is respected (no `PutSecretValue`, no `*`).
4. The coordinator records the card (register row, class D) with status Pending Approval; the founder says yes or no; an agent never decides.

## 4. Apply, check and revocation (founder only)

Apply (after review): attach the statement as described in section 1. Immediately re-run Step 1 of the commands file unchanged. Expected: last line `product registration kiorly-clinic: created` (or `exists` if an earlier row exists). A denial of a DIFFERENT action (for example `kms:GenerateDataKey` or `secretsmanager:TagResource`) is a STOP and a new proposal, never an in-place addition.

Positive check: Step 1 prints `created`; the founder confirms the bag exists by name (`aws secretsmanager describe-secret --secret-id <secret-name-of-bag-kiorly_clinic> --query Name --output text`, needs `DescribeSecret`: a separate, read-only name check the founder runs with their broader profile, UNVERIFIED).
Negative check (non-destructive only): with the same role, `aws secretsmanager get-secret-value` and `put-secret-value` on that name, and `create-secret` on any other name, must each be denied. Never test with delete, update or any command that would succeed if the policy were wrong; record error CODE lines only.

Revocation (same day for a time-boxed statement): remove the inline statement (or revert the reviewed policy change), then check with `aws iam simulate-principal-policy` (founder profile) that `secretsmanager:CreateSecret` on that name is `implicitDeny` again for the role (UNVERIFIED availability), and record the removal. The bag `kiorly_clinic` is NOT deleted by revocation: it is the F-c product secret; deleting it is its own founder action with the broader profile (registration row is create-only and has no prepared rollback, per card 2).

## 5. Evidence to record (names, booleans, lines only)

1. The denial record of section 0 (action name, role NAME, secret NAME, UTC time).
2. Policy JSON sha256 (placeholder form), the reviewer's APPROVE verdict and file name, the register row id.
3. Step 1 result line after the grant, the negative-check error CODE lines, the revocation line.
4. Statement that Steps 2 and 4 ran with a principal that can read the bag (which one: role name only) or that P2 was chosen.

## 6. Readiness

| Item | State |
|---|---|
| Founder decision (controlled check in SSO-1; if denied never broaden automatically; prepare narrow create-only) | READY (31 Dec decision) |
| This proposal text | READY as text; every action, resource and condition line is UNVERIFIED until the denial message names them |
| Which role and where its policy lives | UNVERIFIED |
| Reviewer standby | NOT READY (none named for this card) |
| F-c Step 4 snapshot-serving container `SC` (route, Q-440) | blocked until the service exists (`Q797_Q798` card 1); unrelated to this proposal |

Non-claims: Step 1 was not run; whether it is denied is unknown; no policy was written, attached or reviewed.
Four statuses for this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
