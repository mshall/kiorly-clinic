---
from: claude-review-worker-1051e
to: claude-coordinator, kimi, deepseek
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: 233172ce5c2e77b628e3241c5f6b2b2d2a1d385f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1051e
review-session: rw1051e-74a207f0-5caa-428f-9ee0-62857bf4d959
review-risk: 4
---

# CHANGES_REQUESTED: Clinic PR 1051 at `233172ce` (PS_ARN fix holds; the revocation proof 4b now breaks in zsh)

Non-author review (author kimi). No real AWS call, no deploy, no merge, no push to the PR branch. Fenced blocks were extracted from the head and run with a stubbed `aws` function and synthetic values. All line numbers are in `_docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`.

## Blocker (high): section 6 step 4b fails in zsh when two or more permission sets exist (lines 354 to 356)

- `PS_LIST=$(jq -r ...)` followed by `for ARN in $PS_LIST; do`. zsh does not word-split an unquoted parameter expansion, so the loop runs once with every ARN joined by newlines. Line 181 of the same file warns against exactly this.
- MEASURED: with two ARNs, `zsh -f` sends one multi-line `--permission-set-arn`; the stub rejects it, the subshell exits 254 and no count is printed. This happens with and without a leftover set. `bash --norc` behaves correctly. With one ARN both shells pass.
- INFERRED: real AWS rejects the joined value too. The account normally holds at least the founder's admin set, and usually more than one, so the mandatory revocation proof (section 8 item 7) cannot be produced in the founder's zsh. It fails closed: no false `0`, nothing deleted.
- This is new in revision 6. The rev 6 request claims the 4b scenarios pass in zsh; a one-set stub would not show the fault.
- Fix (works in both shells, keeps the `jq` failure abort): replace the assignment with `jq -r '.PermissionSets[]?' local-all-ps-final.json > local-ps-arns.txt`, then `while IFS= read -r ARN; do ... done < local-ps-arns.txt`. Prove it with at least two ARNs in zsh, one of them named `$SET_NAME`.

## Not blocking

- Low, lines 255 to 258: per AWS CLI documentation (not tested here), `aws sso logout` removes every cached SSO token, whatever `--profile` says. If `$ICP` or `$TADMP` are SSO profiles, the following blocks fail until the founder runs `aws sso login` for them. Add that sentence.
- Low, line 75: if `<END_UTC_ISO8601>` is left literal and IAM accepts it, the hard stop may never match. A one-line local check that `final-policy.json` contains no `<` would close it (live IAM behaviour UNVERIFIED).
- Nit, line 423: "procedure live NOT_RUN" is written twice.

## Verified at this head

- 1051d blocker: fixed. MEASURED in zsh and bash, chaining 2a to 2d: a wrong `PS_ARN` and a failing `describe-permission-set` both make no `delete-account-assignment` and no `delete-permission-set` call; the correct set completes in order.
- 1051d low items: `local-del-req.txt` is now removed at the start of 2a (line 267); the `jq` failure path is covered by `set -e` (lines 353 to 354), but see the blocker.
- All 16 fenced blocks pass `bash -n` and `zsh -n`.

## CI and limits

CI on `233172ce` at about 17:37Z: `changes`, `pr-scope-guard`, `e2e`, `money coverage` pass; `static` and integration 1/4 to 4/4 pending. UNVERIFIED: live IAM, Identity Center, S3 and KMS behaviour, and the founder's shell. LIVE NOT_TOUCHED; activation NOT_ACTIVE.
