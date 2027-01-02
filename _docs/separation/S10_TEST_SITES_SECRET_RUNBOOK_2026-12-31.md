# S10 runbook: the TEST `/kx/test/sites` secret (31 Dec 2026)

Docs only. Nothing here was executed: no AWS call, no secret created or read, no plan, no apply. Names only; no value, no account id, no secret ARN. Every `<...>` token is filled by the founder locally.
Founder decision of 31 Dec 2026 (REG-S10-SECRET-COST, class E): **Option A approved.** The one specific Secrets Manager secret `/kx/test/sites` (about USD 0.40 per month, ESTIMATE) on AWS TEST, resource-specific, no wider spend: provision it securely, validate the integration, document recovery and cleanup. No secret value in GitHub, logs, the mailbox or any public artifact. This approval covers this one secret only; CloudFront and Route 53 usage charges are not part of it (ESTIMATE: small at TEST volume, not measured).
Evidence labels: CODE-READ (Clinic `origin/main`), UNVERIFIED (needs AWS, the TEST host or the founder), ESTIMATE.
Sources: `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` (prerequisites, rollback item 5), `_docs/provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md` (secret row), `Q797_Q798_DECISION_ROWS_2026-12-31.md` (card 3), `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.4 (action 3, gates 1 to 7), `scripts/separation/provider-edge-apply.sh` and `provider-edge-plan-check.mjs`, module `infra/tofu/modules/aws/provider-site-edge/` (variable validation), live stack `infra/tofu/live/staging/frankfurt/provider-sites/`.

## 0. What the secret is and what depends on it (CODE-READ)

| Fact | Source | State |
|---|---|---|
| Name `/kx/test/sites`; content is JSON with the key `PROVIDER_SITE_INGRESS_SECRETS` (a comma-separated list; the FIRST entry is the one the edge signs with; at least 32 characters per entry, no whitespace) | Q448 secret row; `FOUNDER_APPLY_COMMANDS.md` prerequisites; module `variables.tf` regex `^[^,[:space:]]{32,}$` | CODE-READ |
| It is NOT created by any OpenTofu resource: the provider-sites stack, the edge module and the 11-add plan contain no `aws_secretsmanager_*` resource | grep of the three paths above | CODE-READ |
| The same value is used in two places: (1) the origin side, rendered on the TEST host to `/opt/kx/env/sites.env` as `PROVIDER_SITE_INGRESS_SECRETS` for `platform-sites` (snapshot server) and `platform-provider` (journey route); (2) the edge side, `TF_VAR_origin_edge_secret`, which the 11-add plan stores as the CloudFront KeyValueStore key `ingress-secret` | `FOUNDER_APPLY_COMMANDS.md` lines 19 and 89; module `main.tf` KVS key | CODE-READ |
| Without the secret both the snapshot server and the journey route answer 421 (fail closed); with `KX_SITES_ROUTE=off` the public answer stays Caddy's 404 | Q448 secret row and rollback item 5 | CODE-READ |
| Host rendering (31 Dec update, review finding F1): `kx-deploy.sh:18` runs `/usr/local/lib/kx/kx-render-env.sh` on deploy; the renderer runs under `umask 077` (line 12) and, only when `kx_secret_exists sites` is true (line 130), writes `/opt/kx/env/sites.env` with one `KEY=VALUE` line per string entry of the `sites` bag (lines 131 to 133); `kx-lib.sh` maps `kx_secret_get sites` to `${KX_SECRETS_PREFIX}/sites` (TEST `/kx/test/sites`). Facts read in `mshall/kiorly-workspace` `origin/main` `4ccea5df`, `infra/tofu/deploy/host/` (git show, no checkout edit) | CODE-READ (`kiorly-workspace`); the file owner, the instance role that reads the secret, and the run on the host remain UNVERIFIED until the host session |

Consequence: the secret is created by a founder-run CLI step outside the checked plan. A checked plan cannot create it today, and a tofu-created secret would also write its value into the plaintext provider-sites state (finding F9, row Q-616), which is why route (b) below is not recommended.

## 1. How the secret is created (founder, S10 sitting, own profile)

Two routes were evaluated, as the request asked:

| Route | Verdict |
|---|---|
| (a) The founder creates it by hand in the S10 sitting, before the checked plan, with `aws-kiorly-profile` (decision `REG-S10-G6-IDENTITY`: S10 uses the founder's own profile inside SSO-1) | **Recommended and the only route available today.** Value is generated locally and never printed |
| (b) The "reviewed saved plan" creates it | **NOT available today.** There is no `aws_secretsmanager_secret` resource in the stack, and `provider-edge-plan-check.mjs` allows exactly the 11 named creates and STOPs on anything else. It would need a reviewed code change, a checker change and a state-protection decision first (F9, Q-616). If the founder wants (b) later, it is a new row, not part of this sitting |

Order inside the S10 sitting (reconcile first, as the checklist says): step R read-only reconcile, then THIS secret, then the checked plan of `provider-edge-apply.sh`. The secret must exist before the plan because the plan needs the same value as `TF_VAR_origin_edge_secret` (section 3).

### 1a. Creation block (text; founder shell, never run by an agent)

Before the block the founder exports `EXPECTED_TEST_ACCOUNT_ID` locally (variable name only; the value is the TEST account id, typed by the founder, never written in any file, chat or evidence). Paste the block exactly as written, including the parentheses: the subshell is what makes the `trap` delete the temp directory when the block ends and what lets a refusal (`exit 3` or `exit 4`) stop the block without closing the founder's terminal.

```bash
export AWS_PROFILE=aws-kiorly-profile AWS_REGION=eu-central-1
(
set -euo pipefail
umask 077
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
acct="$(aws sts get-caller-identity --query Account --output text)"
[ -n "${EXPECTED_TEST_ACCOUNT_ID:-}" ] && [ "$acct" = "$EXPECTED_TEST_ACCOUNT_ID" ] || { echo "refused: not the expected TEST account" >&2; exit 3; }
if aws secretsmanager describe-secret --secret-id /kx/test/sites >/dev/null 2>&1; then echo "refused: /kx/test/sites already exists, do not recreate" >&2; exit 4; fi
openssl rand -hex 32 | jq -Rn '{PROVIDER_SITE_INGRESS_SECRETS: input}' > "$T/s.json"
jq -e '.PROVIDER_SITE_INGRESS_SECRETS | test("^[^,[:space:]]{32,}$")' "$T/s.json" >/dev/null
aws secretsmanager create-secret --name /kx/test/sites --description "TEST provider-sites ingress signing key" --secret-string "file://$T/s.json" --tags Key=Purpose,Value=provider-sites Key=Env,Value=test --query Name --output text
)
```

Expected output of the block: exactly one line, `/kx/test/sites` (the secret name). A `refused:` line, any other output, or any error means STOP: do not continue to section 4 or to the checked plan; record the line (no value) and tell the coordinator. Any error from `describe-secret` (missing, no permission, throttling) is treated as "does not exist" and falls through to `create-secret`; this fails safe, because `create-secret` itself errors with a resource-exists message when the name is taken and never replaces a value. If the block is interrupted (Ctrl-C or a terminal close), the `trap` may not run: before any re-run, delete the `tmp.*` directory holding `s.json` under `$TMPDIR`, then run `describe-secret` on the name.

Properties (CODE-reasoning, UNVERIFIED until run): the value is 64 hex characters from `openssl rand`, so it satisfies the 32-character, no-comma, no-whitespace rule; it exists only in a mode-0600 file in a mode-0700 temp directory that the `trap` deletes when the subshell ends (measured on synthetic data with a stubbed `aws`, in bash 3.2 and in interactive zsh; see the PR that revised this block); it is never on an argv, never echoed (the CLI prints only the secret NAME because of `--query Name`); the guard refuses a second creation, so a rerun never replaces the value. Do not add `--debug` or paste the command output anywhere. Do not run it under `set -x`. Shell history holds no value because none is typed.

Choice of CMK: the secret uses the default AWS-managed key `aws/secretsmanager` (no extra key cost). A customer-managed key would add about USD 1 per month per key (ESTIMATE) and is not approved by the decision; do not add `--kms-key-id`.

## 2. How the value never touches repos, logs or the mailbox

| Surface | Rule | Check |
|---|---|---|
| Repository, PR, issue, mailbox, report, chat | no value, no secret ARN (it carries a random suffix), no account id; only the NAME `/kx/test/sites`, a boolean, a count or a length | the founder reports lines of section 4 only; reviewers reject any 32+ character hex string in evidence |
| Terminal and CI logs | the creation block prints only the secret name; the S10 runbook already forbids printing `TF_VAR_origin_edge_secret` | no `set -x`, no `--debug` |
| Saved plan and state | the 11-add plan embeds the value (KVS key), and the provider-sites state is plaintext JSON with SSE-S3 (finding F9, row Q-616). The saved plan lives only in the founder's private temp directory and is deleted after the apply. The typed confirmation `RECORDED-F9-AND-CHECKS:<hash12>` in `provider-edge-apply.sh` exists to force the F9 record before apply | UNVERIFIED until Q-616 is answered |
| Agent roles | no agent role is given `secretsmanager:GetSecretValue` on this name. Agents never read the value, never create the secret, never hold the profile | N-series check (section 4, item 6) |
| Host | the host renders the value into `/opt/kx/env/sites.env` (mode expected 0600 from the renderer's `umask 077`, CODE-READ; actual mode and owner UNVERIFIED until the host session); it must never be copied off the host or into a log | section 4, item 4 reports booleans only |

## 3. Using the same value for the edge plan (do not break the rule above)

`FOUNDER_APPLY_COMMANDS.md` reads the edge value with `aws secretsmanager get-secret-value --secret-id '<edge-secret-id>' --query SecretString --output text`. Two UNVERIFIED points to settle before the sitting (they are text findings, nothing was run):
1. It is unproven that `<edge-secret-id>` is `/kx/test/sites`. If it is, `SecretString` is the JSON object, not the bare key, and the module's regex `^[^,[:space:]]{32,}$` would reject it only because the stored JSON is multi-line (pretty-printed, so it contains whitespace); braces, quotes and colons are not excluded by the regex, so a compact one-line JSON object would pass the regex and the edge would then sign with the wrong key. Never rely on the regex to catch this. The founder must then extract only the first list entry, without printing it, for example: `TF_VAR_origin_edge_secret="$(aws secretsmanager get-secret-value --secret-id /kx/test/sites --query SecretString --output text | jq -r '.PROVIDER_SITE_INGRESS_SECRETS | split(",")[0]')"` then `export TF_VAR_origin_edge_secret`. If `<edge-secret-id>` is a different secret, the founder must make sure its value equals the first entry of `/kx/test/sites`, otherwise the edge signs with a key the origin rejects (every tenant request fails closed).
2. `provider-edge-apply.sh` only checks that the variable is non-empty. It cannot detect a mismatch between edge and origin; the mismatch would show as 421 after the route is turned on (S11), not during S10. So the value equality is a founder-attested line in the evidence (section 6), not a machine check.

## 4. Integration validation (existence and consumer access by NAME, never the value)

Everything is read-only and prints no secret. Runner column: F = founder profile, H = founder on the TEST host (privileged host session already used for F-c), A = agent, allowed only for the plain HTTPS probes of items 7 and 8 (a public host, no AWS API call). Agents never call AWS; every `aws` command in this file is run by the founder (F or H).

| # | Check | Command or method (text) | Expected | Runner | State |
|---|---|---|---|---|---|
| 1 | Exists, by name | `aws secretsmanager describe-secret --secret-id /kx/test/sites --query '{Name:Name,Deleted:DeletedDate,Rotation:RotationEnabled}'` | name matches, `Deleted` null, `Rotation` false or null | F | UNVERIFIED |
| 2 | Value shape, not value | `aws secretsmanager get-secret-value --secret-id /kx/test/sites --query SecretString --output text \| jq -e '(.PROVIDER_SITE_INGRESS_SECRETS \| split(",") \| map(test("^[^,[:space:]]{32,}$")) \| all)' >/dev/null && echo shape-ok` | `shape-ok` only (the per-entry test is the same regex as the module's `variables.tf` and the creation block, finding F2: a length-only check would accept a whitespace-padded entry that the module rejects) | F | UNVERIFIED (this reads the value into a pipe that prints a fixed word; the founder may skip it and rely on the creation guard) |
| 3 | Consumer access, by name | `aws iam simulate-principal-policy --policy-source-arn <host-instance-role-arn> --action-names secretsmanager:GetSecretValue --resource-arns <secret-arn> --query 'EvaluationResults[].EvalDecision' --output text`. The founder reads `<secret-arn>` locally from `aws secretsmanager describe-secret --secret-id /kx/test/sites --query ARN --output text` into a shell variable and never pastes it into evidence | `allowed` for the host role that renders `sites.env`; the host role name and its policy are not in this repo | F | UNVERIFIED |
| 4 | Rendered on the host, booleans only | on the host after the renderer ran: `test -s /opt/kx/env/sites.env && echo present`; `grep -c '^PROVIDER_SITE_INGRESS_SECRETS=.' /opt/kx/env/sites.env`; `stat -c '%a %U' /opt/kx/env/sites.env` | `present`, `1`, restrictive mode (UNVERIFIED expected value) | H | UNVERIFIED |
| 5 | Container side, names only | `docker inspect platform-sites` and `platform-provider` show which variables the container receives: list the `Config.Env` variable names only, never values (`docker inspect <container> \| jq '.[0].Config.Env \| map(split("=")[0])'`) | `PROVIDER_SITE_INGRESS_SECRETS` among the names | H | UNVERIFIED |
| 6 | No wider read | agent roles `kiorly-test-tofu-apply`, T-08, T-09, T-11: the founder runs `aws iam simulate-principal-policy` for `secretsmanager:GetSecretValue` on the secret ARN (same `--query 'EvaluationResults[].EvalDecision'` and ARN handling as item 3) | `implicitDeny` or `explicitDeny` | F only (an agent never runs this AWS call) | UNVERIFIED (see the offline probe `scripts/separation/agent-roles-authz-probe.mjs`, merged with PR 1044, for the offline variant) |
| 7 | Fail-closed, route still off | `curl -sS -o /dev/null -w '%{http_code}\n' https://sites-origin.test.kiorly.com/` | `404` (Caddy, route off). The 421 path appears only when `KX_SITES_ROUTE=on` and the signed headers are wrong; do NOT turn the route on in S10 (human gate) | A or F | MEASURED earlier (29 Dec) as 404; UNVERIFIED today |
| 8 | No tenant answer yet | a tenant host before any published site/snapshot returns the same uniform empty 404 (checklist gate 7); nothing involves data | 404 | A or F | UNVERIFIED |

STOP rule for sections 4 and 6: any result that differs from Expected, or any command error, is a STOP. Do not continue to the checked plan or run `provider-edge-apply.sh`; record the item number and the line (no value) and tell the coordinator.

The functional proof that the origin accepts what the edge signs (secret equality) can only run in S11, after `KX_SITES_ROUTE=on`, a published site and snapshot. S10 therefore proves: the secret exists, has the right shape, the host role can read it, the host rendered it, and nothing is served yet.

## 5. Rotation and recovery

| Situation | Action | Owner | State |
|---|---|---|---|
| Rotate the signing key | **No checked path exists.** The 11-add checker refuses an update of `aws_cloudfrontkeyvaluestore_key.ingress_secret` (runbook, "Signing key rotation"). Do not put a new value in Secrets Manager and do not remove the old one from the origin until a reviewed checker change exists. The intended order then is: origin gets `<new>,<old>` first, put `<new>` in the secret, apply the checked plan, wait for edge propagation, then remove `<old>` | founder after a reviewed change | row open (Q-616 follow-up); UNVERIFIED |
| Secret deleted by mistake | `aws secretsmanager restore-secret --secret-id /kx/test/sites` is possible only inside the recovery window of a scheduled deletion (default 30 days, minimum 7 for the explicit delete in section 6). A secret pending deletion still answers `describe-secret` (`DeletedDate` set), so the creation guard in 1a refuses to recreate it: restore it inside the window, or wait for the window to end, before creating again (finding F3) | founder | UNVERIFIED |
| Value lost or leaked | treat as a leak of an ingress HMAC key: turn the route off (`KX_SITES_ROUTE=off`, caddy recreate), then follow rotation once the path exists; until then the safe action is to delete the secret and the edge (section 6), which fails closed | founder, coordinator | UNVERIFIED |
| Secret exists but the host did not render it | re-run the host renderer (name from the host runbook, UNVERIFIED), recheck section 4 item 4; the services stay at 421 until it does | founder or host runbook owner | UNVERIFIED |
| Edge and origin disagree (edge value differs) | every tenant request answers 421 after the route is on; re-attest equality (section 3), do not guess | founder | UNVERIFIED |

## 6. Cleanup and revert

On S10 revert (or if the founder declines to continue), in this order, each by the founder's own profile. Expected result per step: step 1 the route answers Caddy's 404; step 2 the ordered destroys complete with no error; step 3 the command prints the scheduled deletion (name and date, no value); step 4 the host no longer holds a value; on any mismatch or error STOP and tell the coordinator before the next step:
1. `KX_SITES_ROUTE=off` (instant), per rollback item 1 of `FOUNDER_APPLY_COMMANDS.md`.
2. Roll back the tenant edge by the ordered targeted destroys of rollback item 2 (wildcard DNS first, certificate and alarms last). A rollback plan that adds a destroy needs its own saved-plan review (checklist 4.4).
3. Delete the secret with a recovery window, not a force delete: `aws secretsmanager delete-secret --secret-id /kx/test/sites --recovery-window-in-days 7`. Use `--force-delete-without-recovery` only if the founder wants immediate and irreversible removal (leaked value). Consumers do NOT fail closed automatically at the moment of deletion (finding F3, CODE-READ `kx-render-env.sh:130-133`): `kx_secret_exists` uses `describe-secret`, which still succeeds for a secret scheduled for deletion, `kx_secret_get` then fails, and the renderer's `|| echo '{}'` fallback writes an EMPTY `sites.env` on the next render. Until that next render (or until the file is removed in step 4) the host keeps serving the old value from the existing file, so the actual gate is `KX_SITES_ROUTE=off` (step 1), not the deletion. After the next render, or after step 4, the services answer 421 (fail closed).
4. Remove the rendered file `/opt/kx/env/sites.env` on the host only through the host runbook (UNVERIFIED path owner), or re-run the renderer so it is rewritten empty, and restart `platform-sites` and `platform-provider` so the container drops the old value; delete any private temp directory that held a saved plan; unset `TF_VAR_origin_edge_secret` in the founder shell.
5. Record in the evidence: deletion date, recovery window, and that the monthly cost line stops (ESTIMATE; whether a secret in its recovery window is billed is UNVERIFIED).

## 7. Cost note

About USD 0.40 per month for the one secret (ESTIMATE, from `FOUNDER_PENDING_DECISIONS.md` row D-AG step 3 and Q-798 card 3), plus a small per-10,000-API-call charge for reads (ESTIMATE, not quantified; reads happen at render time and for any founder check). No customer-managed key, no rotation Lambda, no replication: each of those would be a separate paid item and is NOT approved here. TEST account only. CloudFront and Route 53 charges of the S10 edge are a different, unmeasured line. The approval does not cover LIVE.

## 8. Evidence list (names, booleans, counts, lines only)

1. The founder's line "created `/kx/test/sites`, name printed" (no value).
2. Section 4 items 1, 3, 4, 5, 6, 7 results as pass/fail lines; item 2 `shape-ok` if run.
3. Attestation that edge value (first list entry) equals the secret (section 3), no value shown.
4. For the S10 saved plan: plan sha256, checker PASS (11 add, 0 change, 0 destroy), typed confirmation hash12, F9 record.
5. CloudTrail event NAMES (founder lookup, availability UNVERIFIED): `CreateSecret` once by the founder role; no `GetSecretValue` by any agent role.
6. Cleanup record if reverted (section 6).

## 9. Readiness

| Item | State |
|---|---|
| Founder approval of the secret cost (REG-S10-SECRET-COST option A) | READY (31 Dec decision); the register row is the coordinator's to set Approved (Q-449), not done here |
| S10-G6 identity (founder's own profile) | READY as a coordinator ruling record (Q-798 card 4) |
| Creation block and checks | READY as text; UNVERIFIED until run |
| Open decisions Q-613, Q-615, Q-616 (alarm topic, `www`/`mail`, state protection F9) | NOT READY |
| Reconcile read R and saved plan | NOT READY (founder in the sitting) |
| Edge value equals secret (section 3 points) | UNVERIFIED |
| Route on, S11 functional proof | OUT OF SCOPE (human gate, S11) |

Non-claims: no secret exists yet; no value was generated; no consumer was tested; the 0.4 USD figure is an estimate.
Review findings F1 to F3 (deepseek, `20261230T1036Z`, APPROVE with 3 non-blocking findings on sha256 `44ba8dea...1713`) are folded in by this 31 Dec update; this changes the file hash, so the APPROVE binds to the earlier text and the changed sections are 0 (row 16), 2 (host row), 4 (item 2), 5 (restore row) and 6 (steps 3 and 4). Revision of 2 Jan 2027 (review 505 findings B1, NB1 to NB7): the section 1a block is now wrapped in a subshell; the changed sections are 1a, 3 (point 1) and 4 (runner legend, items 3, 5, 6, STOP rule) and 6 (expected result); this changes the file hash again, so the earlier approvals bind to the earlier text.
Four statuses for this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
