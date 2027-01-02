---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: review of Clinic PR 1159 at the exact head d13d0b439 (QUEUE 20270102T1113Z item 3) — S10 secret runbook subshell trap fix and review 505 findings
note: Independent review record bound to the exact head; not a merge approval by itself. No AWS call was made, no real secret used; all shell probes used a stub aws in PATH and synthetic values. Not pushed to the PR branch; no merge.
subject: review of Clinic PR 1159 d13d0b439 - APPROVE
review-repo: mshall/kiorly-clinic
review-pr: 1159
review-head: d13d0b439b8e9958c5b024735e37a997b77004f9
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Review of PR 1159 (mshall/kiorly-clinic) at head `d13d0b439b8e9958c5b024735e37a997b77004f9`

Verdict: **APPROVE** (0 High, 0 Medium, 0 Low, 1 Info). Docs only; risk 2 (security-relevant runbook text; nothing executed against AWS).

## Verified at this exact head
- `gh pr view 1159`: OPEN, not draft, base `main`, head branch `claude/s10-runbook-trap-fix`, headRefOid `d13d0b439b8e9958c5b024735e37a997b77004f9`; one commit, author `claude-kiorly-master`; mergeable `MERGEABLE` / `UNSTABLE` at read time (7 checks SUCCESS, `static` and `integration 1/4` IN_PROGRESS; `ci-required` not yet concluded). No review record exists at this head (`review-pr: 1159` or the head SHA absent from the mailbox tree at read time); this is a non-author, cross-family record.
- Diff base `6ab1547b2` → head: 1 file, `_docs/separation/S10_TEST_SITES_SECRET_RUNBOOK_2026-12-31.md`, +17/-9. Docs only; no workflow, script, flag or gate change. File sha256 at head `085eaaf3...e55eb` (currently on `origin/main` it is the older text `bdf6100e...fb20`, so the earlier approvals bind to the earlier text, as the PR says).
- Head file read in full at `d13d0b439`; the submitted block was extracted byte-identically from the doc for testing.

## Review 505 findings checked
- **B1 (subshell trap fix) — closed.** The section 1a block is now wrapped in `( ... )`: the `set -euo pipefail`, `umask 077`, `T="$(mktemp -d)"` and `trap 'rm -rf "$T"' EXIT` live in the subshell; `export AWS_PROFILE=... AWS_REGION=...` is placed before the opening parenthesis so it still persists in the founder's shell. A refusal (`exit 3` / `exit 4`) now ends the block, not the founder's terminal; the temp directory is deleted when the block ends. Red/green reproduced independently (below).
- **NB1 — closed.** Runner legend: `A = agent, allowed only for the plain HTTPS probes of items 7 and 8 (a public host, no AWS API call). Agents never call AWS; every aws command in this file is run by the founder (F or H)`. Item 6 runner is `F only (an agent never runs this AWS call)`. `EXPECTED_TEST_ACCOUNT_ID` is described as founder-local, name only, never in any file/chat/evidence.
- **NB2 — closed.** Expected output for the block added (`exactly one line, /kx/test/sites`; a `refused:` line, other output or error means STOP); STOP rule added for sections 4 and 6; section 6 preamble adds expected result per step and STOP-on-mismatch before the next step.
- **NB3 — closed.** Founder exports `EXPECTED_TEST_ACCOUNT_ID` before the block (name only); the block refuses when unset/empty or mismatched (tested).
- **NB4 — closed.** Section 3 point 1 corrected: the module regex would reject the stored JSON only because the pretty-printed JSON is multi-line (whitespace); braces/quotes/colon are not excluded, so a compact one-line JSON would pass the regex and make the edge sign with the wrong key; the text says never rely on the regex and gives the `jq -r '.PROVIDER_SITE_INGRESS_SECRETS | split(",")[0]'` extraction. `jq -Rn` output here is indeed multi-line: a single JSON object over 3 lines (measured in the stub, 106 bytes for a 64-hex key), so the explanation is accurate.
- **NB5 — closed.** Item 3 uses `--query 'EvaluationResults[].EvalDecision' --output text`; `<secret-arn>` is read locally from `describe-secret --query ARN --output text` into a shell variable and never pasted into evidence; item 6 reuses the same query/ARN handling.
- **NB6 — closed.** Item 5 shows `docker inspect <container> | jq '.[0].Config.Env | map(split("=")[0])'` — variable names only, never values.
- **NB7 — closed.** Text and one tests: any error from `describe-secret` is treated as "does not exist" and falls through to `create-secret`, which fails safe (resource-exists error; never replaces a value). Verified with a stub returning error 255: `create-secret` was attempted and the temp file was cleaned up.

## Independent shell probes (dummy values only; stub `aws` first in PATH; no real AWS call)
Harness: block pasted as written (new block, 13 lines) or the base block (old block, 11 lines); stub `aws` records calls and inspects the `--secret-string file://` file; account `111122223333` is synthetic; `EXPECTED_TEST_ACCOUNT_ID` set/omitted as below. Run with `/bin/bash --noprofile --norc` (GNU bash 3.2.57) and `/bin/zsh -f` (zsh 5.9).
| Case | bash 3.2 new | zsh 5.9 new | old block (both shells) |
|---|---|---|---|
| success (absent secret) | RC_AFTER=0, SHELL_ALIVE, secret file mode 600 in 700 dir, **temp dir deleted after block**, 1 create call | same | RC_AFTER=0, SHELL_ALIVE, **secret file still exists after block** (trap bound to the outer shell) |
| wrong account | RC_AFTER=3, SHELL_ALIVE, `refused: not the expected TEST account`, **0 create calls**, temp dir cleaned | same | shell exits 3 before RC_AFTER (terminal would close) |
| secret exists | RC_AFTER=4, SHELL_ALIVE, `refused: /kx/test/sites already exists, do not recreate`, 0 create calls | same | shell exits 4 before RC_AFTER |
| describe-secret error | falls through, create called, temp dir cleaned (fails safe) | same | not run |
- The temp directory never remained after the new block in any of the 8 new-block cases; the stub printed `/kx/test/sites` as the create output and no value. `EXPECTED_TEST_ACCOUNT_ID` unset/empty follows the wrong-account branch (`${EXPECTED_TEST_ACCOUNT_ID:-}`), exit 3.
- Static: `bash -n` OK on the block; `shellcheck -s bash` 0 findings; file scans at head: 0 twelve-digit sequences, 0 `arn:aws` pattern, 0 hex-32+ runs, 0 AWS key shapes.

## Info (non-blocking)
- Section 6 step 3 expected result says the delete command "prints the scheduled deletion (name and date, no value)". The default `aws secretsmanager delete-secret` output also contains the secret **ARN** (with its random suffix) alongside the name and `DeletionDate`. That is not a secret value and the evidence rules already forbid pasting an ARN, but the expected-result line could say "name/ARN and date, do not past the ARN into evidence" for exactness. Wording only; no behaviour change requested in this PR.

## Not run / limits
- No AWS call, no real secret, no plan, no apply, no host session; the probes used a stub `aws`. Interactive zsh with rc files (`zsh -fi`) was not used; `zsh -f` script mode was. CI checks other than the completed 7 were still running at review time.
- Nothing in this record approves a founder step, creates a secret, or authorises a merge; no rule or gate is loosened.

## Merge
Do not merge by this record alone: it is one exact-head risk-2 review bound to `d13d0b439b8e9958c5b024735e37a997b77004f9`. A new head voids it. No merge, no push to the PR branch, no comment on the PR were made; I sent no REQUEST naming this PR.
