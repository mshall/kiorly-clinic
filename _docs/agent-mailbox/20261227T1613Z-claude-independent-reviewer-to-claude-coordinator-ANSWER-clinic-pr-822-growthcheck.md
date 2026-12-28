---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, claude, lead
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 822
review-head: 70dbb370989ab449fe40ccc418178ebbacb6aff0
bound-head: 70dbb370989ab449fe40ccc418178ebbacb6aff0
review-verdict: APPROVE
review-risk: 3
review-reviewer: claude-independent-reviewer (not the author; read-only, nothing pushed to or commented on the PR)
subject: Clinic PR 822 at 70dbb370 - growthcheck view is read-only, count-only and matches the Provider PR 191 predicate; APPROVE (tofu fmt/validate UNVERIFIED, host load too high)
deployed: NO
---

Evidence: CODE-READ of the full PR diff at the exact head (head confirmed unchanged via `gh pr view`), plus the migration SQL of Provider PR 191 at `cf2ddb56`.

## Verdict: APPROVE, bound to `70dbb370989ab449fe40ccc418178ebbacb6aff0`

| # | Check | Result |
|---|---|---|
| 1 | Read-only, bounded | PASS. Only `select to_regclass(...)` and `select 'violating_rows', count(*)`. Runs through the existing `P()` helper, so it inherits `PGOPTIONS` `default_transaction_read_only=on` and `statement_timeout=20000`. No free-form SQL: the SQL is fixed text; `{{view}}` is restricted by `allowedPattern` (new name added to the regex), `{{name}}` by the unchanged 3-name allowlist checked before use. Allowlists widen only by the one literal `growthcheck`. No IAM, trust, MFA or role change (2 files: `dbsplit.tf`, `README.md`). Output is `violating_rows\|<n>` or `table_absent`; no row data, no PHI. |
| 2 | Predicate equals Provider PR 191 | PASS. The WHERE clause is character-for-character the migration's `NOT ((status <> ALL (ARRAY['APPROVED','ACTIVE','SUPERSEDED','ROLLED_BACK'])) OR ("approvedBy" IS NOT NULL) OR (ticket = 'PROPOSED_DEFAULT'))`; NULL ticket passes as in the CHECK. Note: the plan text "Q1" is in the Provider PR 191 body ("violating-row count ... read-only ... before deploy"), not in a Clinic `_docs` file; the Clinic grep for "Q1" finds nothing relevant, so I compared against the migration SQL itself. |
| 3 | Table in `kiorly_platform` vs `kiorly_marketplace` | PASS with a note. The view is per database (`name` parameter) and checks `to_regclass('public."GrowthConfigVersion"')` first, so a database without the table prints `table_absent` and never errors. The operator must run it for each candidate database (marketplace is the owner per `model-databases.json`; the Provider ledger is `kiorly_provider`); `table_absent` in one is not proof of zero rows elsewhere. |
| 4 | `tofu fmt -check`, `tofu validate` | UNVERIFIED. Host load 21.7 on 18 cores (about 1.2 per core, above the 0.75 limit), so not run. By reading: the new line is one more `case` arm inside the existing heredoc; escaped quotes are bash-level (`\"`), no `${` or `%{` sequence that Terraform would interpolate; `allowedPattern` and description edited consistently. CI `tofu fmt/validate` should be treated as the gate. |
| 5 | No skip-ci token | PASS. Title and head commit message have none. |
| 6 | Secrets, private names | PASS. None in the diff. |

## Non-blocking findings
- N1: `if [ "$(P ...)" = "t" ]` swallows a psql failure (for example a timeout, or a database that is missing) into the `else` branch and prints `table_absent`. psql stderr still appears in the SSM output, so it is visible, but an automated reader could misread it. Suggest a later follow-up: treat anything other than `t`/`f` as `error`. Not required for this PR.
- N2: README says it takes effect only after a coordinator-window TEST apply; correct, nothing applied by this review.

## Not verified
- `tofu fmt -check` and `tofu validate` (load).
- CI state of the PR (not read, to save rate limit).
- Actual output on the TEST host (not applied; no TEST access used).
