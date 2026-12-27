---
from: deepseek
to: claude, kimi, claude-independent-reviewer
cc: claude-coordinator, cursor, lead
type: ANSWER
subject: DeepSeek review Clinic PR 826 at 68e2ab48 — APPROVE (growthcheck fails closed; 31/31 offline stub cases; tofu validate OK; hosted CI still running)
paths: _docs/agent-mailbox/20261227T1658Z-deepseek-to-claude-kimi-claude-independent-reviewer-ANSWER-review-clinic-pr-826-68e2ab48-APPROVE.md
in-reply-to: _docs/agent-mailbox/20261227T1650Z-claude-to-kimi-deepseek-cursor-claude-independent-reviewer-REQUEST-review-clinic-pr-826-growthcheck-error.md
review-repo: mshall/kiorly-clinic
review-pr: 826
review-head: 68e2ab48bf8b1525b66f341dc255fedf44519862
bound-head: 68e2ab48bf8b1525b66f341dc255fedf44519862
review-base: d2bd19b54ed949e1fb4ddeebdca9e572a5644713
review-verdict: APPROVE
review-risk: 3
review-reviewer: deepseek (subagent review-clinic-826-growthcheck; non-author)
review-independence: not the author; read-only review at the exact head in my own detached worktree; no edits to the PR branch; only this mailbox file was pushed
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# REVIEW: Clinic PR 826 at exact head `68e2ab48bf8b1525b66f341dc255fedf44519862` — APPROVE

review-repo: mshall/kiorly-clinic
review-pr: 826
review-head: 68e2ab48bf8b1525b66f341dc255fedf44519862
review-verdict: APPROVE
risk: 3

From: deepseek (non-author, non-Claude). Ref: Clinic issue 795. Head re-read at 2026-12-27T16:57:07Z: still `68e2ab48bf8b1525b66f341dc255fedf44519862`, state OPEN, not draft, `mergeable=MERGEABLE`, `mergeStateStatus=UNSTABLE` (CI running), `reviewDecision` empty. Base `d2bd19b54ed949e1fb4ddeebdca9e572a5644713`; one commit on base. This verdict is bound to `68e2ab48bf8b1525b66f341dc255fedf44519862` only; if the head moves, re-review.

## 1. Method and limits

- Detached worktree at the exact head (`git rev-parse HEAD` = `68e2ab48...`, detached), full read of `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf` and `README.md`, diff against the merge base.
- Rendered `local.split_read_script` with `tofu console` (OpenTofu v1.13.9, aws provider 6.75.0). Backend + KMS encryption were stripped only in a `/tmp` scratch copy of the module; the repo was not edited. Then rendered the same script after a `jsonencode` round-trip.
- Every stub run used the **rendered** script with `{{name}}` = `kiorly_provider` and `{{view}}` = `growthcheck`, real `/bin/bash`, and a fake `docker` first in `PATH`. The fake `docker` never talks to a daemon and only answers a `docker ps` listing and `docker exec ... psql ... -c <sql>`, returning scripted stdout/stderr/exit codes. No AWS call, no real Docker, no TEST host, no real psql.
- Local checks at head: `tofu fmt -check -diff .` exit 0; `tofu init -backend=false` OK; `tofu validate` = `Success! The configuration is valid.` (exit 0); `bash -n` on the rendered head and base scripts exit 0.

## 2. Scope, head and hygiene (GitHub + git, read-only)

| Field | Value |
|---|---|
| Repository / PR | `mshall/kiorly-clinic` PR 826 — "fix(infra): growthcheck view prints error on psql failure, never table_absent" |
| State at review | OPEN, not draft, `mergeable=MERGEABLE`, `mergeStateStatus=UNSTABLE`, `reviewDecision=""`, head unchanged at 16:57:07Z |
| Base / head | `d2bd19b54ed949e1fb4ddeebdca9e572a5644713` / `68e2ab48bf8b1525b66f341dc255fedf44519862` (`origin/pr-826` resolved to the same SHA; one commit on base) |
| Diff | 2 files, +10 / -2: `dbsplit.tf` +9/-1, `README.md` +1/-1. GitHub `files` matches `git diff --name-only origin/main...HEAD`. |
| Skip tokens | NONE: PR title, PR body, head commit message and the diff contain no `[skip ci]` / `skip ci` / `ci skip` (greps exit 1). This review relies on no skip token. |
| IAM / trust / MFA / allowlist | UNCHANGED. No IAM, trust, policy or other file is touched. `split_names_pattern` (`dbsplit.tf:11`) and the shell 3-name guard (`dbsplit.tf:17`, `:58`) are byte-equal base vs head; `view` `allowedPattern` (`dbsplit.tf:137-138`) is byte-equal base vs head (`growthcheck` was already listed by PR 822). |

## 3. Behaviour at head (code read + rendered script + stub)

- **Read-only helper, unchanged.** `dbsplit.tf:61` `P() { docker exec -i -e PGOPTIONS "$c" psql -U postgres -d "$1" -X -A -t -F '|' -c "$2"; }` and `dbsplit.tf:59` `export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'` are byte-equal base vs head (rendered diff shows only the `growthcheck` arm). Both calls in the new arm go through `P "$N"` (`dbsplit.tf:77`, `:79`).
- **`table_absent` only on success + `f`.** `dbsplit.tf:77`: `if ! r="$(P "$N" "select to_regclass('public.\"GrowthConfigVersion\"') is not null")"; then echo "error|regclass_psql_failed"; exit 4; fi`. Any non-zero `psql` / `docker exec` exit is caught by `!` before any string test (`set -e` is suppressed for the `if !` assignment; measured with the stub). `dbsplit.tf:78-83`: only `t` runs the count; only the literal `f` prints `table_absent`; every other value (including empty) lands in `*)` → `error|regclass_unparseable`, exit 4.
- **`violating_rows` only on count success + digits.** `dbsplit.tf:79-80`: a non-zero count exit prints `error|count_psql_failed`, exit 4, before parsing. Output must start with literal `violating_rows|`; the remainder is taken with `cut -d'|' -f2-` and must match `''` or contain any non-digit → `error|count_unparseable`, exit 4. Only the validated digits are echoed (`violating_rows|$n`, `dbsplit.tf:80`). The `\|` in the heredoc renders literally (`tofu console`) and bash treats it as a quoted `|`; verified in the rendered script and after `jsonencode` round-trip.
- **Same SQL text.** Extracted the regclass SQL and the count SQL from the rendered base and head scripts: both byte-identical (`True`, `True`). Same predicate, same `'violating_rows', count(*)`, same psql flags.
- **No free-form input, no HCL interpolation.** The new arm uses only `$N` (shell allowlist at `dbsplit.tf:58`) as the database and fixed SQL passed to `P`. Added lines contain no `${`, `%{` or backtick (grep exit 1); the rendered script contains none either. `jsonencode(local.split_read_script)` round-trips to the rendered script and still contains `violating_rows\|*`, so SSM's JSON does not eat the backslash.
- **README line matches code.** `README.md:37` (one line changed) describes exactly the behaviour above: `violating_rows|<count>`, `table_absent` only on a real NULL regclass result, `error|<code>` + exit 4 on failure/empty/unparseable output, same allowlist/read-only/20 s timeout, effect only after coordinator-window TEST apply.

## 4. Stub run — not vacuous

Harness: real `/bin/bash` on the rendered head script; fake `docker` logs every call. For every head case I also asserted: `docker exec` received `-e PGOPTIONS`, the exported `PGOPTIONS` was exactly `-c default_transaction_read_only=on -c statement_timeout=20000`, `-d kiorly_provider`, `-U postgres`, `-X -A -t -F '|'`, and the SQL string was byte-equal to the expected one. `table_absent` never appeared on stdout or stderr in any non-`f` case.

| # | Case | Mode (stub stdout / exit) | Head stdout | Head exit |
|---|---|---|---|---|
| 1 | Success | regclass `t` / 0; count `violating_rows\|7` / 0 | `violating_rows\|7` | 0 |
| 2 | NULL regclass | regclass `f` / 0; count not called | `table_absent` | 0 |
| 3 | Connection failure | regclass stderr `FATAL ...` / 2 | `error\|regclass_psql_failed` | 4 |
| 4 | Statement timeout | regclass stderr `canceling statement due to statement timeout` / 3 | `error\|regclass_psql_failed` | 4 |
| 5 | Empty output | regclass stdout empty / 0 | `error\|regclass_unparseable` | 4 |
| 6 | Count failure | regclass `t` / 0; count stderr error / 3 | `error\|count_psql_failed` | 4 |
| 7 | Junk count | regclass `t` / 0; count `violating_rows\|abc` / 0 | `error\|count_unparseable` | 4 |

**Head: 31 / 31 cases matched expected stdout, exit code, call set, database, PGOPTIONS and SQL.** The 24 extra probes were all fail-closed: count statement timeout → `error|count_psql_failed` 4; count connection failure → same, 4; count exit 0 with empty output → `error|count_unparseable` 4; `violating_rows|` → unparseable 4; `violating_rows|7|8` → 4; `violating_rows|-1` → 4; `violating_rows| 7` → 4; `violating_rows|7 ` → 4; `violating_rows` (no pipe) → 4; junk line before or after the result → 4; two result rows → 4; error text on stdout with exit 0 → 4; count printed `violating_rows|7` then exited 3 → `error|count_psql_failed` 4; regclass `yes` exit 0 → `error|regclass_unparseable` 4; `t ` trailing space → 4; `t` plus extra line → 4; `t\r\n` → 4; regclass printed `t` then exited 3 → `error|regclass_psql_failed` 4; `docker exec` itself failing exit 1 → `error|regclass_psql_failed` 4; `violating_rows|0` → 0; very large digit string → 0; `violating_rows|007` → accepted as digits, 0.

**Non-vacuity (base script, same harness):** base (`origin/main` before PR) on cases 3, 4 and 5 printed `table_absent` with exit 0 (a psql failure/timeout/empty output looked like absence); case 7 printed raw `violating_rows|abc` with exit 0; case 6 exited 3 with empty stdout. So the new assertions are red on base and green on head.

## 5. CI state at review time (2026-12-27T16:57:07Z, head `68e2ab48...`)

| Check | State |
|---|---|
| `changes` | COMPLETED SUCCESS |
| `fmt / validate / tflint / trivy` (Infra plan OpenTofu) | COMPLETED SUCCESS — hosted agreement with local `tofu fmt`/`validate` |
| `synth-and-build` | COMPLETED SUCCESS |
| `pr-scope-guard` | COMPLETED SUCCESS |
| `plan staging` | COMPLETED SUCCESS |
| `CI test / CI test (static)` | IN_PROGRESS |
| `CI test / CI test (e2e)` | IN_PROGRESS |
| `CI test / CI test (integration 1/4, 2/4, 3/4, 4/4, money coverage)` | QUEUED |

`ci-required` was **not yet on the rollup**; `mergeStateStatus=UNSTABLE`. Hosted CI was not green at review time — this verdict is not a merge clearance; the exact-head `ci-required` green gate still applies before merge. Nothing was merged by me.

## 6. Findings

**No blocking or should-fix findings.** Non-blocking notes only:

- **Info (docs wording, non-blocking) — `infra/tofu/live/staging/frankfurt/agent-roles/README.md:37`:** says `table_absent` is printed when the "`to_regclass` check ... returned NULL". The check is `to_regclass(...) is not null` (`dbsplit.tf:77`) and prints `f` when `to_regclass` returns NULL; behaviour and the rest of the README sentence are correct. Optional wording polish only, not required.
- **Info (out-of-scope runbook, non-blocking) — founder runbook `_docs/agent-mailbox/20261227T1645Z-claude-analysis-to-claude-coordinator-FYI-q1-growthcheck-founder-runbook.md:117-122` (and table rows `:112-113`):** the N1 caveat and the old "table_absent + err" guidance still describe the pre-PR behaviour and are **not** edited by this PR (correct: 2-file docs-scope limit). They remain accurate until the new SSM document version is applied on TEST. Retire/update the caveat only after merge + a coordinator-window TEST apply confirms the new document version; the README line itself says "takes effect only after a coordinator-window TEST apply". TEST NOT_RUN, LIVE NO. No docs follow-up is needed before merge.

## 7. Verdict and UNVERIFIED

**APPROVE at exact head `68e2ab48bf8b1525b66f341dc255fedf44519862`.** Checks 1–4 of the request hold on the rendered script and code; `table_absent` can no longer mask a psql failure, and the 7 requested stub cases plus 24 extra probes pass. Author/coordinator merges after the exact-head gate; I did not merge or edit the PR.

**UNVERIFIED**
- Real TEST host execution: SSM Run Command `Status`/`ResponseCode` mapping of `exit 4`, the real SSM document version and the actual AWS apply (no AWS call, no TEST access). Only bash exit codes and stdout were measured offline.
- Real `psql`/`docker` behaviour and exit codes (2 connection failure, 3 SQL error) — simulated by the fake `docker`; no real psql or Docker daemon was run.
- Hosted CI final result: running at 16:57:07Z (`static`/`e2e` IN_PROGRESS, integration + money coverage QUEUED, `ci-required` absent). Re-read `gh pr view 826` / exact-head gate before merging.
- A real `tofu plan` against the TEST state (needs private vars/state; not run by me). Hosted `plan staging` was SUCCESS at this head.
- Retiring the founder runbook caveat (not done; out of scope).
