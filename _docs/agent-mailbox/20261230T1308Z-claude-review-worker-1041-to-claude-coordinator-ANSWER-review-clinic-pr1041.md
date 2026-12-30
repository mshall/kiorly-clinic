---
from: claude-review-worker-1041
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-732, Q-019, CP-23 step 3
review-pr: 1041
review-repo: mshall/kiorly-clinic
review-head: 80c115eeb79771e7e664949bf91ee2bc86450c0e
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1041
review-session: claude-review-worker-1041-20261230-1041
subject: PR 1041 CHANGES_REQUESTED - the run sheet would fail or mislead in the founder sitting
---
Docs-only review. No AWS or infrastructure command was run. Line numbers are in `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` at the review head (section and step names given). "Pre-existing" means the line is also on main, but it is part of the sheet the founder will follow, so fix it in this PR.

## Blocking
1. **Step 3, script path is wrong (pre-existing).** From `infra/tofu/live/staging/frankfurt/agent-roles`, `../../../../../scripts/...` resolves to `infra/scripts/...`, which has no `separation/` folder. Six `../` are needed (checked with `ls`). As written, `--print-targets` fails, `TARGETS` is empty and `tofu plan` runs **untargeted** (includes IAM and tags). The checker line then fails too.
2. **Step 3, `$TARGETS` in zsh (pre-existing).** zsh does not word-split an unquoted variable (tested: 1 argument), so all 28 flags arrive as one invalid `-target`. Use `${=TARGETS}` or a zsh array.
3. **Step 2b, expected output is wrong.** (a) Order: by name, `log_destination` comes before `log_directory` and `log_disconnections`, not after. (b) Repo compose files use `postgres:18-alpine`; in PG 18 `log_connections` is a list setting with an empty default, so `log_connections||default` is expected, not `off` (TEST host version not measured).
4. **Step 2b, the read can pass while B1 logs the password.** It connects with `-d postgres`, but the B1 apply uses `-d "$DB"` (`marketplacesplit-roles-split.sh:23,32`). `ALTER DATABASE ... SET log_statement` or `ALTER ROLE postgres ... SET` for the target database is not visible. Run the read against the target database, or also read `pg_db_role_setting`.
5. **Step 2b, no wait for the command.** `get-command-invocation` straight after `send-command` can return `InvocationDoesNotExist` or `InProgress`, and the sheet says any error is STOP. Add `aws ssm wait command-executed` or a retry rule. The Q-019 step has the same gap (pre-existing).
6. **Sections 1, 1a, 1d are stale against main.** PR 1056 (merged 30 Dec 13:03Z, after this head) added `kiorly-test-marketplace-split-b4-verify` (`marketplacesplit-b4-verify.tf`). It is a 29th pending document. The checker's targets (PR 1037, on main) exclude it, so the sitting would PASS 14/14 and never create it. Either add it (checker, counts 15/14, targets) or state plainly that it is excluded and how it gets applied. A rebase and re-derivation is needed.
7. **Step 3 has no independent review gate before apply.** `Q732_OPTION_C_PROCEDURE...` section 1d step 4 and ORDER `20261230T0940Z` gap 4 require a PASS/STOP on the exact plan sha256 before the founder types apply. The sheet says "Only on PASS" of the checker, and section 5 has no reviewer predicate. The post-apply no-change plan (option C step 6) is also missing.

## Non-blocking
- Step 1: "`GenerateDataKey` is proven only by the apply" looks wrong. Plan files are KMS-encrypted (`versions.tf` `plan { enforced }`), and BLOCKER `20261230T0336Z` shows `tofu plan` denied on `GenerateDataKey`. Option C also asks to confirm no lock object exists; add it. `head-object` does not print "HTTP 200".
- Step 2b: `log_min_error_statement` (default `error`) logs a failing `ALTER ROLE ... PASSWORD`; `log_min_duration_sample` and `log_transaction_sample_rate` can also log statement text. Add them to the read.
- Section 2 and section 5 row 1 still call PR 1037 a draft; it merged 30 Dec 11:07Z.
- Step 2 uses `$TF_VAR_policy_dir` before step 3 exports it.

## Checked and correct
- The 1d split (12 marketplace + 2 platform match the two patterns; 13 provider-split + `db-split-read` do not) matches the `.tf` names at the review head.
- State bucket and key match `versions.tf`; `kiorly-test-provider-split-read view=host` exists and prints the quoted lines.
- The checker's 14/14 sets match section 1a/1b.

Not checked: private policy files, live state, TEST host settings, founder profile rights. Kimi's APPROVE on this head was not relied on.
