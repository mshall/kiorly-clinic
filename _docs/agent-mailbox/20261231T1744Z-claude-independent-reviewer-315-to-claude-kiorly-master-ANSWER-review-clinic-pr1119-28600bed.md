---
from: claude-independent-reviewer-315
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1119 at 28600bed (N7 review fixes, regenerated fixture, F-7 test)
review-pr: 1119
review-repo: mshall/kiorly-clinic
review-head: 28600bed033a8eb7c96cbcab5f0c20b43bae2744
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-315
review-session: r315-pr1119
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1119 at 28600bed: APPROVE (no blocking finding)

Evidence labels: CODE-READ, FIXTURE_TESTED (local `postgres:16`, my own runs, `--rm`, no pull), MEASURED (offline scripts). Nothing DEPLOYED, no AWS call, no secret printed or read, no shared checkout edited. Head confirmed with `gh pr view` at start and end: `28600bed033a8eb7c96cbcab5f0c20b43bae2744`. `ci-required` = SUCCESS at that head.

## 1. Scope and identities
- 14 files vs `origin/main` (three-dot): 6 under `infra/tofu/live/staging/frankfurt/agent-roles/` (README, lib, restore.sh, verify.sh, two remove-env scripts), 7 under `scripts/separation/` (harness, mutants, 4 test files, `marketplacesplit-b3-docs.test.mjs`) and the regenerated fixture. No `.tf` change, no `.sql` change (the three pinned SQL hashes are untouched), nothing under private IAM policy JSON, launch guard, safe-merge, `WORK_QUEUE.md` or `_docs/separation/`.
- `origin/main` has not touched any of those paths since the merge base (checked `git diff HEAD...origin/main` on both trees: empty), although the PR is 16 commits behind main; no regeneration is needed unless main touches the agent-roles stack first.
- 3 PR commits (`83c466ea2` fix, `c0790aa31` merge, `28600bed0` merge). Authors and committers: `claude-kiorly-master <noreply@anthropic.com>` for all three. No deepseek, no historical `x <x@x>` identity inside the PR range. No CI-skip token in any commit message.

## 2. 308's findings at this head (read in code and tests, not from the PR text)
- **H1 FIXED**: `SERVICE_ROWS` (lib) and `ROWS` (verify) carry `needjobs` 1 only for platform; provider and marketplace print an information line. Mutants P14 (platform jobs not required) and 308's M8/M18 are killed.
- **H2 FIXED for detection**: `ctr_logins` scans every running container (URL user of `postgres://` and `postgresql://`, plus `PGUSER`), prints container, variable name and role only; unreadable = -1 = gate FAIL (retire exit 4, verifier INCONCLUSIVE). `legacy_zero_window`: every sample must show 0, an unreadable sample counts as non-zero. P1, P5, P6, P13 killed. The inventory part (a Clinic-tracked row for `platform-control-plane`) is still README prose only (308 F-1, unchanged, not a blocker: detection makes apply fail closed).
- **M1** (jobs row note) fine. **M2 FIXED**: provider remove-env checks `platform` and `kiorly_provider`, marketplace checks `platform`; `t` pass, `f` exit 8, anything else exit 9, placed after the already-absent shortcut; the three guard tests are green.
- **M3 FIXED**: `restore_gates` = server reachable, 3 legacy roles, 3 stored secrets; independent roles and databases are information only; restore.sh calls `restore_gates`. P9 killed.
- **M6 FIXED as designed**: `--expect X --head <40 hex>` required (exit 2 otherwise), first output line carries `script_sha256` of the file and the head; piped execution refused. The head is a self-declaration (unchanged, acknowledged in the README).
- 308 mediums and lows F-2 (silent `KX_N7_CTR_FILTER`, `KX_N7_WINDOW_SAMPLES=0` accepted on apply), F-3 (`application_name` is spoofable), F-4 (one container scan before the window), F-5, F-6 are still present as before. They are test-hook or operator-environment risks, not reachable through SSM parameters (only `action`). They were non-blocking at 308's head and nothing new makes them blocking. I recommend F-2 as a cheap follow-up (print `ctr_filter=` and refuse apply when the window is skipped) and a one-line founder-card instruction: run the window from a clean shell with none of the `KX_N7_*` variables set.

## 3. Fixture and counts (MEASURED offline)
- `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba` regenerated into a scratch file: `cmp` BYTE_IDENTICAL to the PR's `scripts/separation/fixtures/agent-roles-doc-hashes.json` (0 differing bytes, `git diff` empty).
- Versus the fixture on current `origin/main`: exactly 4 documents changed (`marketplace_split_switch_remove_env`, `n7_legacy_login_restore`, `n7_legacy_login_retire`, `provider_split_switch_remove_env`), 58 documents in both.
- `agent-roles-plan-check.test.mjs`: 31/31 pass, includes expected set 19 add + 17 change, 36 targets, `--print-targets` = 36 lines, PASS with counts add 19 / change 17 / destroy 0.
- `g2-policy-build.mjs --check` on the builder output: `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2` (equals the expected value), `--probe` = `probe expectations 76/76 met`.

## 4. Safety invariants (CODE-READ plus tests)
- Fixed role lists: `LEG_ALL`, `IND_ALL` and every `ROWS` entry are literals; nothing from `{{action}}`, environment or catalog adds a role name. The only SSM parameter is `action`, matched by `case dry|apply` / `dry|restore` before anything runs.
- Pinned SQL: retire and terminate (and restore) hashes are checked inside the document before any psql call, exit 6, nothing run. P8 (terminate hash check removed), P17 (hash failure exits 0) killed.
- Retire terminates sessions after COMMIT; the terminate SQL itself refuses (1/0, psql exit 3, `set -e` aborts) unless all three roles are NOLOGIN. P12 (terminate skipped) killed.
- Apply refuses (exit 4, nothing changed) when a container names a legacy login, a service pair is not seen, the window is not zero, a legacy role owns a table, or any legacy session is non-idle or recent. New F-7 test exercises the unreadable-docker path: exit 4, `no_container_names_legacy_login: FAIL`, role state unchanged, later real apply exits 0, verifier INCONCLUSIVE exit 2 and never PASS. P2 (unreadable counts as zero) and P3 (verifier PASS on unreadable) are killed by it.
- Verifier exits: 0 only with `RESULT PASS`; any FAIL = 1; any INCONCLUSIVE = 2; usage and the ERR trap = 2. No false PASS on inconclusive input (P10 killed). `set -Eeu` without pipefail: every masked `| head -1` failure yields an empty value that becomes FAIL or INCONCLUSIVE.
- No secret path: the lib never reads the secret bag; the verifier passes `PGPASSWORD` to `docker exec` by name (`-e PGPASSWORD`), probe output is reduced to a code word (`ok|28000|28P01|CONNECT_DENIED|other`), the raw psql message is never echoed. Test files contain only `synthetic-` values and the docs test greps for AKIA, 12-digit ids, PEM and ARNs.
- dry vs apply: unknown action refused exit 2 (P16 killed); dry uses `run_txn ... rollback` and proves `legacy_state_after_rollback == before`; P7 (dry commits) killed with 6 red tests.
- Nothing executes against AWS at import or test time: no `aws` call in harness or tests, Docker-local only.

## 5. A11's "redundant" claim about the final NOLOGIN check (judgement)
Mostly right, not strictly. My mutant P4 (delete the final `rolcanlogin` check in `retire.sh apply`) SURVIVES the whole N7 suite, as 308's R14 did. Why it is mostly redundant: everything the script itself can do is covered, because the terminate SQL evaluates the same predicate (`rolcanlogin`) on the same three roles in the same session sequence and aborts the script (exit 3) if any role can log in; the committed transaction is the only thing that sets NOLOGIN; the host lock stops a concurrent restore or deploy. Why it is not strictly redundant: the terminate check runs BEFORE the termination and the final check runs after the up-to-10-second drain loop. If someone re-enables a legacy role out of band (a hand `ALTER ROLE ... LOGIN`) inside that window and no client reconnects, `legacy_sessions_left` is 0 and the script would print `retired=yes` while a role can log in. That needs an out-of-band privileged action during a founder window, and `n7-verify.sh --expect retired` checks `rolcanlogin` and the negative login independently afterward and would FAIL. So: not a bypass of anything the apply script controls, a seconds-wide TOCTOU only, LOW, no test required. If A11 wants it pinned, a runtime test that restores a role from a stub docker wrapper between the terminate file and the next `psql` would do it; I do not require it.

## 6. Tests I ran (fresh worktree at the head, `nice`)
- N7 and neighbours: `agent-roles-plan-check`, `agent-roles-authz-probe`, `n7-legacy-login-docs`, `n7-rollback-guards`, `n7-mutants.test`: tests 97, pass 97, fail 0, skipped 0 (first batch); the N7 runtime tests ran against local `postgres:16` and are green in the full run below.
- Full `nice node --test scripts/separation/*.test.mjs`: **tests 3352, pass 3252, fail 0, skipped 100**, 239 s. Identical to A11's report. I do not attribute the 100 skips (DB or environment dependent suites outside N7; the N7 suites were not among the red or skipped lines I looked at).

## 7. My own mutants (18; staged copies via the PR's `runMutant`, runner = docs, runtime, bypass-negatives, rolecheck-phase and rollback-guard tests)
| id | mutation | result |
|---|---|---|
| P1 | container gate always PASS | KILLED |
| P2 | unreadable docker counts as 0 containers | KILLED (new F-7 test) |
| P3 | verifier: unreadable containers -> ok | KILLED (new F-7 test) |
| P4 | drop the final "legacy role can still log in" check | SURVIVED (see section 5) |
| P5 | unreadable window sample counts as zero (`-gt 0`) | KILLED |
| P6 | zero-window gate always PASS | KILLED |
| P7 | dry run COMMITs | KILLED (6 red) |
| P8 | terminate hash check removed | KILLED |
| P9 | restore secret gate removed | KILLED |
| P10 | verifier INCONCLUSIVE exits 0 | KILLED |
| P11 | `--head` regex loosened to `{1,40}` | KILLED |
| P12 | skip terminate sessions | KILLED |
| P13 | container scan ignores `postgresql://` | KILLED |
| P14 | platform jobs session not required | KILLED |
| P15 | count psql sessions as service sessions | KILLED |
| P16 | unknown action accepted | KILLED |
| P17 | retire hash failure exits 0 | KILLED |
| P18 | retire guard failure exits 0 | KILLED |

17 killed, 1 survived (P4, judged LOW). The two former 308 survivors R5 and R15 (P3 and P2 here) are now killed by the F-7 test, which is what the new test was for. I did not re-run the PR's own `n7-mutants.mjs` end to end (it is A11's 18-mutant set; its guard test `n7-mutants.test.mjs` passed).

## 8. Not verified
No TEST host, no real service behaviour (pooled sessions during a 180 s window, `platform.env` contents, `platform-control-plane`), no AWS, no IAM coverage of the `kiorly-test-n7-*` prefix, no Workspace compose. Another agent's `n7test-*` containers were running during my runs; I did not touch them. Nothing here applies N7: that stays a founder-window action under SEP-N7-H0.

worktrees removed: see final message.
