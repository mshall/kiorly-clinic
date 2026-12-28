---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: Founder runbook, TEST read-only Q1 count with `view=growthcheck` (Clinic PR 822 merged); LIVE not included
deployed: NO
---

# FYI: founder runbook for the TEST read-only Q1 count

Class A for the document, risk 1. Docs only. Nothing was run, no role assumed, no AWS call made. Evidence labels: CODE-READ on Clinic `origin/main` (`infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf`, its `README.md`, T-08 and T-11 lines, Provider PR 191 review files, the criterion 7 adoption plan `20261227T1545Z`, the Q1 path note `20261227T1557Z`, reviewer note `20261227T1613Z`). Everything about the real TEST host is UNVERIFIED.

Scope: TEST only. LIVE is a separate founder decision and is NOT part of this runbook (section 6).

## 0. What this answers

Q1 = how many rows of `GrowthConfigVersion` would be rejected by the CHECK `GrowthConfigVersion_approver_required_check` when Provider PR 191 runs `VALIDATE CONSTRAINT`. The view `growthcheck` of the SSM document `kiorly-test-db-split-read` prints only one line: `violating_rows|<n>` or `table_absent`. Count only, no row data, no PHI.

Predicate (verbatim from the view, same as the migration): rows where `NOT ((status <> ALL (ARRAY['APPROVED','ACTIVE','SUPERSEDED','ROLLED_BACK'])) OR ("approvedBy" IS NOT NULL) OR (ticket = 'PROPOSED_DEFAULT'))`. A NULL `ticket` passes, exactly like the CHECK.

## 1. What the founder does (human SSO session, Cairo time, Arabic reader)

Short lines, one idea each. English terms in code spans. Order matters.

Before you start:
1. The coordinator confirms in chat: "Clinic PR 822 merged, window granted". No window, no apply.
2. You need: your own AWS SSO login for the TEST account (the account the existing runbooks call TEST), your AWS MFA device, the private policy folder, a terminal.
3. Region: `eu-central-1` (Frankfurt), as in the existing run sheets.

Part A: apply the read-only document (section 2 explains the plan).
4. Open the AWS access portal (the SSO start page of your organisation) and sign in with MFA.
5. Choose the TEST account, then start your usual helper or profile for the apply role `kiorly-test-tofu-apply` (T-01). Same terminal for all next steps.
6. Check who you are: `aws sts get-caller-identity`. Expected: `assumed-role/kiorly-test-tofu-apply/...`. If it shows anything else, stop.
7. Go to the stack folder in a fresh worktree of Clinic `origin/main` (never the shared checkout): `infra/tofu/live/staging/frankfurt/agent-roles`.
8. Export the inputs named in the README (values stay private, never paste them in chat): `TF_VAR_aws_account_id`, `TF_VAR_principal_arn`. Then run a saved plan:
   `tofu plan -var policy_dir=<private folder> -var review_date=<YYYY-MM-DD> -out=q1.tfplan`
9. Read the plan with section 2 beside you. Expected: exactly 1 to change, 0 to add, 0 to destroy.
10. If the plan matches: `tofu apply q1.tfplan`. If anything else shows (any `aws_iam_*`, any add or destroy): do NOT apply. Tell the coordinator, send the plan summary without account ids.
11. Check the result in the console: AWS Systems Manager, then Documents, tab "Owned by me", document `kiorly-test-db-split-read`. The description of the `view` parameter must now end with `growthcheck`. Also the CLI: `aws ssm describe-document --name kiorly-test-db-split-read --query 'Document.DocumentVersion'` (version number goes up by one; write it in chat).
12. Close the apply session (end the shell, or let the 3600 s session expire).

Part B: open the read session and run the views (section 3 explains how to read the output).
13. Start a new session for the role `kiorly-test-db-split` (T-08). The session name must match `kx-split-*`, for example `kx-split-founder-q1`.
14. Check: `aws sts get-caller-identity`. Expected: `assumed-role/kiorly-test-db-split/kx-split-...`.
15. Find the TEST host id: it is pinned in the private role policy and the existing run sheets, it is NOT written in this repo. Put it in a shell variable `HOST` (open question 1).
16. Run `view=dbs` first (step 1 of section 3).
17. Run `view=growthcheck` for each candidate database (step 2 of section 3).
18. Copy only the lines `violating_rows|<n>` or `table_absent` plus the database name into chat. Nothing else (no account id, no host id, no command id).
19. End the session. Write the result for the coordinator: database name, output line, time (UTC).

Command shape for any view (the `aws ssm send-command` form is the one the Q1 path note describes; the exact helper you normally use may wrap it, UNVERIFIED):
```bash
export AWS_REGION=eu-central-1
CID=$(aws ssm send-command \
  --document-name kiorly-test-db-split-read \
  --instance-ids "$HOST" \
  --parameters view=dbs,name=kiorly_provider \
  --query 'Command.CommandId' --output text)
aws ssm get-command-invocation --command-id "$CID" --instance-id "$HOST" \
  --query '{status:Status,code:ResponseCode,out:StandardOutputContent,err:StandardErrorContent}' --output json
```
Wait a few seconds if `status` is `InProgress`. Parameters: `view` (one of the listed words) and `name` (one of `kiorly_provider`, `kiorly_marketplace`, `kiorly_platform`). Any other value is refused by the document before it runs.

Consoles by name: AWS access portal (SSO), AWS Systems Manager, then Documents (to see the new version), then Run Command, then Command history (to see invocation output, optional).

## 2. Tofu apply scope and the expected plan

What changes: ONE SSM document, `aws_ssm_document.db_split_read` (name `kiorly-test-db-split-read`), content only. Two things differ in the JSON: the `view` description and `allowedPattern` gain the word `growthcheck`, and the script gains one `case` arm. README: "No role or policy change; takes effect only after a coordinator-window TEST apply."

Expected plan lines:
- `# aws_ssm_document.db_split_read will be updated in-place`
- `~ content = jsonencode(...)` (the diff shows the `growthcheck` additions inside `allowedPattern` and `runCommand`)
- `Plan: 0 to add, 1 to change, 0 to destroy.`

What must NOT appear (stop and report if it does):
- any `aws_iam_role`, `aws_iam_policy`, `aws_iam_role_policy_attachment`, permission boundary or trust change;
- any other `aws_ssm_document` (`create_db`, `append_host_list`, T-09, T-11, T-12 documents), any `aws_ssm_association`, EventBridge or SNS resource;
- any `replace`, `destroy`, `forced replacement` or "must be replaced" text;
- a document name, `document_type`, `document_format` or `tags` change;
- differences in `allowedPattern` for `name` (the 3-name allowlist `^(kiorly_provider|kiorly_marketplace|kiorly_platform)$` must be unchanged);
- the script containing anything that is not a read: no `DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `docker exec` without the read-only `P()` helper, no secret read in the new arm.

Check list for the founder or the coordinator before approving:
1. Count line is `0 to add, 1 to change, 0 to destroy`.
2. The only `+` or `-` hunks in `content` are the `growthcheck` word and the one new `growthcheck)` arm.
3. In the new arm, every database call goes through `P "$N" ...` (inherits `default_transaction_read_only=on` and `statement_timeout=20000`).
4. Data from other resources does not drift: if the plan shows extra drift because the private `policy_dir` or `review_date` differs from the last apply, that is a different change: stop (UNVERIFIED how often this occurs).
5. Use the saved plan (`-out`) and apply that same file; never `-auto-approve` on a fresh plan.

Rollback: re-apply the previous commit of `dbsplit.tf` (document version goes back). Nothing is written by the view, so no data rollback exists or is needed.

## 3. Reading the output

Step 1: which database holds the table? Run `view=dbs` once (catalog only, parameter `name` is required by the allowlist but ignored by this view):
```bash
--parameters view=dbs,name=kiorly_provider
```
Output: one database name per line (`datname` of every non-template database). Expected names include `kiorly_provider` (Provider after the split) and possibly `kiorly_marketplace` and `kiorly_platform`. Note which of the three allowlisted names exist. A name that is missing from this list will make `growthcheck` fail (see below).

Step 2: run `view=growthcheck` against each candidate that exists:
```bash
--parameters view=growthcheck,name=kiorly_provider
--parameters view=growthcheck,name=kiorly_marketplace
--parameters view=growthcheck,name=kiorly_platform     # only if it exists and the Marketplace copy may still live there
```
The adoption plan expects both the Provider database and the Marketplace database to carry the constraint (`not_valid_constraints` 1 and 1). Run Q1 on both. `kiorly_marketplace` may not exist yet; if the Marketplace `GrowthConfigVersion` still lives in the shared `platform` database, use `kiorly_platform` (UNVERIFIED, confirm with `view=dbs`).

| Output (`out`) | `status` / `code` | Meaning | Action |
|---|---|---|---|
| `violating_rows|0` | `Success` / 0 | The CHECK would accept every row in that database | Valid evidence: unblocks (section 4) |
| `violating_rows|<n>`, n above 0 | `Success` / 0 | n rows would make `VALIDATE CONSTRAINT` fail | Do not validate, section 5 |
| `table_absent` and `err` empty, `status` `Success` | `Success` / 0 | The table does not exist in THAT database (real absence) | Not proof of zero rows elsewhere: still need the database that holds the table |
| `table_absent` and `err` not empty, or `status` `Failed`, non-zero `code` | `Failed` | Possible psql failure (see caveat), NOT a real absence | Treat as no result; do not report 0 |
| `no postgres container` | `Failed` / 3 | The host script found no `kx-test-postgres-1` | Stop, report |
| `refused: name not in the allowlist` | `Failed` / 2 | Wrong `name` | Fix the parameter |

Reviewer caveat (non-blocking finding N1 in `20261227T1613Z`): the view runs `if [ "$(P ... to_regclass ...)" = "t" ]`. If that first psql call fails (for example the database name does not exist, or a 20 s timeout), the `$(...)` is not `t`, the script goes to the `else` branch and prints `table_absent` anyway. The psql error text still goes to standard error, so it is visible in the SSM output. How to tell them apart:
1. Read the `err` field (`StandardErrorContent`) of `get-command-invocation`: a real absence leaves it empty. A failure shows a psql line such as `FATAL:  database "..." does not exist` or `canceling statement due to statement timeout`.
2. Cross-check the name against `view=dbs`: a candidate not listed there gives `table_absent` plus an error, never a real absence.
3. Re-run the same call once. A real absence is stable; a timeout is not.
4. When in doubt, do not accept `table_absent` as a result. Report the raw `err` text to the coordinator (names only, no ids).
A follow-up change to print `error` for any value other than `t` or `f` is suggested in N1 and is not part of PR 822 (needs a separate Clinic PR and another TEST apply).

## 4. What each result unblocks

| Result | Unblocks | Next |
|---|---|---|
| `violating_rows|0` on the Provider database (`kiorly_provider`) AND on the Marketplace-side database that holds the table | Provider PR 191 (migration `20271227900002_growth_config_version_validate_approver_check`: count first, then `VALIDATE CONSTRAINT`; head `cf2ddb56` at the last review) may be merged by the coordinator under its own merge rules and then deployed to TEST under the normal TEST deploy path (four statuses stay separate) | After Provider PR 191 is merged, Provider PR 66 (commercial offers) merges main in, keeping the Growth fixture entry `validated=true` (Kimi note in `agent-knowledge/kimi.md`: merge 66 AFTER 191 with golden union count 116) |
| `violating_rows|0` on only one of the two databases | Nothing yet | Ask the coordinator which database holds the Marketplace copy; run the missing one |
| `table_absent` (real) on both | Nothing | Report: the table is elsewhere or not created; REQUEST to the Provider and Marketplace lanes |
| n above 0 anywhere | Nothing | Section 5 |
| Failed or ambiguous | Nothing | Re-run once, then report the raw `err` text |

Note: this count does not by itself deploy anything. It gives the migration's own count-first guard an independent TEST expectation; the migration still counts again at run time and refuses (SQLSTATE 23514, count only) if rows exist.

## 5. If n is above 0

1. Do NOT merge or deploy Provider PR 191 to TEST. Do NOT run `VALIDATE CONSTRAINT` by hand, do NOT edit or delete rows, do NOT disable the constraint.
2. Send a mailbox REQUEST (`type: REQUEST`) to the Provider lane owner and the coordinator: database name, `violating_rows|<n>`, the UTC time, the document version, the plan commit. No row content.
3. Fixing the rows (setting `approvedBy`, moving to `PROPOSED_DEFAULT`, or retiring them) is a data decision for the Provider lane with its own review; TEST data only, synthetic rows only, never Dr Ahmed's live data.
4. After the fix, re-run `view=growthcheck` on the same database and expect `violating_rows|0` before PR 191 proceeds.
5. Provider PR 66 stays blocked behind 191.

## 6. LIVE is NOT included

This runbook covers TEST only. `kiorly-test-db-split-read` exists only in the TEST account and the T-08 role cannot reach LIVE. Any LIVE count (criterion 7 LIVE step) is a separate founder decision under the launch guard and the LIVE rules; no command here is valid for LIVE. No credential, account id, host id or real data appears in this file.

## 7. Open questions I could not answer from the repo

1. The TEST host instance id and the exact `aws ssm send-command` wrapper the founder normally uses: pinned in the private role policy and run sheets, not in the repo. The command shape above is the one in `20261227T1557Z`, UNVERIFIED on the real host.
2. Whether `kiorly_marketplace` exists on TEST today (Phase B) or the Marketplace `GrowthConfigVersion` is still in `platform`: answered only by `view=dbs`.
3. Whether the apply role `kiorly-test-tofu-apply` currently has a plan baseline with zero drift (the saved plan will show it).
4. Where the Q1 requirement text lives: it is in the adoption plan section 5 and the Provider PR 191 body, not in the T-08 or T-11 docs; the T-08 and T-11 README lines only describe documents and roles.
5. Whether the coordinator wants the N1 follow-up (print `error` on a psql failure) before the founder relies on `table_absent`.

Four statuses: implementation BUILT (Clinic PR 822 merged); TEST NOT_RUN (document not applied, no count taken); LIVE NO; activation NOT_ACTIVE. `[creative-tools]` considered, skipped: docs-only.
