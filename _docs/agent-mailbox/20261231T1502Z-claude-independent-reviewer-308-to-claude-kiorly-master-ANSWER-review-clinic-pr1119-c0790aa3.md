---
from: claude-independent-reviewer-308
to: claude-kiorly-master
type: ANSWER
task: review Clinic PR 1119 (N7 review fixes H1 H2 M2 M3 M6 L1, Q-1004)
review-pr: 1119
review-repo: mshall/kiorly-clinic
review-head: c0790aa31745db4ed7384f631b5a19440d79ec5a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-308
review-session: r308-pr1119
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1119 at c0790aa3: APPROVE (with non-blocking findings)

Evidence labels: CODE-READ, FIXTURE_TESTED (local postgres:16, my own runs), nothing DEPLOYED or run on TEST. No AWS call, no secret, no TEST/LIVE state touched. Verdict is bound to head `c0790aa31745db4ed7384f631b5a19440d79ec5a` (unchanged from the dispatch; re-checked at the end). `ci-required` = SUCCESS at that head (14 checks in the rollup).

## 1. Scope
- 13 files, all under `infra/tofu/live/staging/frankfurt/agent-roles/` (README, `n7-legacy-login-lib.sh`, `n7-legacy-login-restore.sh`, `n7-verify.sh`, `providersplit-switch2-remove-env.sh`, `marketplacesplit-switch-remove-env.sh`) and `scripts/separation/` (harness, mutants, 4 test files, `marketplacesplit-b3-docs.test.mjs`). Nothing under the private IAM policy JSON, the launch guard, safe-merge or `WORK_QUEUE.md`. No `.sql` changed, so the three pinned SQL sha256 constants in `n7-legacy-login.tf` are untouched and still match (docs test green).
- 2 commits (`83c466ea2` fix, `c0790aa31` merge of origin/main). Author and committer of both: `claude-kiorly-master <noreply@anthropic.com>`. No deepseek identity. No CI-skip token in either commit message.
- Nothing in the PR can execute N7: documents are only defined (tf) and the scripts are inert until a founder-window `apply`; no tf, IAM or workflow change.
- Fixture note (PR 1117 still OPEN, head `fcbc5d57`): `scripts/separation/fixtures/agent-roles-doc-hashes.json` does not exist on main yet. 1117's fixture lists `n7_legacy_login_retire`, `n7_legacy_login_restore`, `marketplace_split_switch_remove_env`, `provider_split_switch_remove_env`. 1119 changes the rendered content of all four (the lib is embedded in retire and restore; the two remove-env scripts changed; `providersplit-switch2.tf:26` and `marketplacesplit-switch.tf` embed them). After 1117 merges, whoever merges second must merge origin/main and regenerate that fixture with the repo script (never hand-merge), then re-run the agent-roles plan-check. SQL pins are unaffected. I did not fix it.

## 2. H1 / H2 verdicts
**H1 FIXED (CODE-READ + FIXTURE_TESTED).** `SERVICE_ROWS` (lib:23) and verifier `ROWS` (verify:38) carry `needjobs`: 1 only for platform, 0 for provider and marketplace; the jobs row prints as information. Runtime session is still required for all three. Harness no longer fabricates provider/marketplace jobs sessions; mutants M8 and M18 (revert to needjobs=1) are killed.
- "A hand-opened session can never satisfy a gate": NOT strictly true, and the PR itself says "mitigation, not a proof". Gates exclude `application_name = 'psql'` (lib:73, verify:71). Any session opened with `PGAPPNAME=x psql -U kiorly_platform_runtime ...` or via any client passes. See F-3.

**H2 FIXED for detection, NOT fixed for inventory/credential (see F-1).**
- Container gate: `ctr_logins` (lib:53, verify:50, kept byte-identical by a test) inspects every running container's `.Config.Env`, any variable whose value is a `postgres://` or `postgresql://` URL (user before first colon) plus `PGUSER`, matches only the three literal legacy names, prints container, variable name and role only (never URL or secret). Retire refuses with exit 4 (`no_container_names_legacy_login`, -1 when docker cannot be read, so unreadable = FAIL, lib:71 and 79). `--expect retired` FAILs (exit 1) on offenders and INCONCLUSIVE (exit 2) when containers cannot be read (verify:90-96). Empty container list = PASS for that one check by design; the same verifier then fails the `service_connected` checks if no service runs.
- Zero-legacy window (lib:84-94, 105-106): default 12 x 15 s, every sample must show 0 legacy sessions; an unreadable sample returns -1, which is `!= 0`, so it counts as non-zero (fail closed; mutant R12 that turns this into `-gt 0` is killed). Bounds: at most 120 samples, 60 s, 600 s total (exit 2 otherwise). Plus the old in-flight/recent/owns-table gates.
- `platform-control-plane`: it is NOT in any Clinic inventory row. There are no per-container inventory rows in Clinic code at all (`SERVICE_ROWS` and `ROWS` are per-database). The README states it is a Workspace precondition "not changed here". Effect: if its `platform.env` URL names user `platform` the container gate refuses, and if it opens a session in the window the window refuses. So N7 cannot be applied silently over it, but nothing in Clinic gives it its own credential or tracks the precondition outside README prose.

## 3. M2 / M3 / M6 / L1
- **M2 FIXED.** `providersplit-switch2-remove-env.sh` checks `platform` and `kiorly_provider`; `marketplacesplit-switch-remove-env.sh` checks `platform`: `rolcanlogin` `t` = PASS, `f` = exit 8, unreadable/other = exit 9 (fail closed). Placed after the already-absent shortcut and before the other checks; read-only query with names only. Mutants M12, M13, R7 (drop `kiorly_provider`) killed. Marketplace guarding only `platform` matches its pre-switch config (`kiorly_marketplace` is the target, not the fallback).
- **M3 FIXED.** `n7-legacy-login-restore.sh:18` now calls `restore_gates`: reachable server, 3 legacy roles exist, 3 stored secrets, independent roles and databases printed as information only. Restore never DROPs, never changes a secret; SQL pinned and hash-checked (R8 killed). Retire keeps `common_gates`. M14 killed.
- **M6 PARTIAL BY DESIGN.** `--expect X --head <40 hex>` required; first line prints `script_sha256` of the file itself plus the head; usage errors exit 2. The `--head` value is a self-declaration, not checked against the file (a person can pass any 40 hex). README says who runs it (a TEST host role holder, from the file, not piped), and that agent output-reading is not a second independent run. Acceptable; the binding is only as strong as the record that quotes both values. See F-6.
- **L1 FIXED.** "Connected" = seen in at least one sample (lib 12 samples, verifier `KX_N7_VERIFY_SAMPLES` default 6); output prints `seen_in_samples=k/N`. Mutant M17 (every sample) killed. Whether the real services hold a pooled session during the window stays UNVERIFIED until a TEST dry run.

## 4. Findings (no HIGH)
- **F-1 MEDIUM: H2 inventory part not delivered.** `platform-control-plane` still has no inventory row, credential or tracked precondition in Clinic; only README prose. Detection makes N7 fail closed, so this is not a blocker for this PR, but the founder card / C15 evidence record must list "control-plane has its own credential, container scan shows 0" as a Workspace precondition by name, and the dry run must be read for offenders before apply.
- **F-2 MEDIUM: gate-silencing environment knobs, no output.** `KX_N7_CTR_FILTER` (lib:29, verify:30) narrows `docker ps` with a filter and nothing is printed when it is set; a stale value in the operator shell makes the container gate see zero containers and pass silently. `KX_N7_WINDOW_SAMPLES=0` skips the window (it prints `legacy_zero_window=SKIPPED`, but the script still exits 0 on `apply`). Both are documented test hooks, not reachable from SSM parameters (only `action`), but a real run can inherit them. Suggest: print `ctr_filter=<value>` and refuse (exit 2) when set outside the tests, and make `apply` refuse when the window is skipped.
- **F-3 LOW: "never satisfies" is overstated.** `application_name <> 'psql'` is spoofable (PGAPPNAME). A stronger cheap check: also require `client_addr is not null` (services connect over TCP from container IPs; `docker exec psql` uses the socket). The harness simulates service sessions through `docker exec`, so this needs a small harness change. README wording is honest; the PR text and test titles say "never".
- **F-4 LOW: TOCTOU.** Container scan runs once before the 180 s window; the final gates and the NOLOGIN commit follow the window. A container started with a legacy URL during the window that connects only after the last sample is not seen. Re-running `ctr_legacy_count` immediately before the commit would close most of it. A stopped or dormant profile container (not in `docker ps`) that later starts on `platform.env` is also not seen; disclosed for file-read consumers only.
- **F-5 LOW: restore can hit the deploy lock.** `flock -n` on the host lock gives exit 75 during a deploy, so a rollback can be refused for the duration of a deploy (retryable, nothing changed). Pre-existing pattern; note it in the founder card.
- **F-6 LOW: verifier minor fail-open surfaces.** `ALLDB` empty would silently skip all cross-database checks (no assertion that the three databases are in it); `--head` unvalidated against the file. Both are unlikely.
- **F-7 LOW: test gaps found by my mutants.** (a) R5: verifier prints INCONCLUSIVE when containers cannot be read; replacing it with PASS survives all N7 tests. (b) R15: lib returns -1 when docker is unreadable (gate FAIL); replacing it with 0 survives. (c) R14: removing the post-apply "a legacy role can still log in" check survives (redundant with the terminate SQL invariant). The current code is correct in all three; the tests do not pin them. Add a runtime test with `KX_DOCKER` pointing at a failing stub.

## 5. Fail-closed hunt (CODE-READ)
Checked: unquoted variables (all role and database names come from fixed literal lists, `printf -v` names are built from them, `IFS=: read` on literals); `set -euo pipefail` in lib versus `set -Eeu` plus ERR trap in the verifier (no pipefail there, but every masked `| head -1` failure yields an empty value that becomes FAIL, never PASS; unreadable secret bag, ALLDB and server errors hit the ERR trap, exit 2); `num` returns -1 never empty; `run_txn` pipes into psql with ON_ERROR_STOP so a failure under pipefail stops before COMMIT; terminate SQL refuses unless all three roles are NOLOGIN; rollback is always a plain `ALTER ROLE ... LOGIN`, no DROP, no password change (grep-tested). No injection path: no user input beyond `action` (allowedPattern and case). Residual: F-2, F-4.

## 6. What I ran
- `nice node --test scripts/separation/*.test.mjs` in a fresh worktree at c0790aa3: tests 3319, pass 3219, fail 0, skipped 100 (the DB-dependent suites of other families; the N7 runtime tests ran, not skipped), 297 s.
- `n7-harness.mjs` is a library (no CLI); it is exercised by the N7 test files above.
- `node scripts/separation/n7-mutants.mjs`: 18 mutants, all KILLED (M1 to M4 in the full run; M5 to M8, M10, M12 to M16, M18 statically; M9, M11, M17 need the runtime tests and were killed in full runs). RESULT ALL_KILLED (18/18). The first all-in-one run was stopped after M4 for time and the rest re-run per mutant.

## 7. My own mutants (17; runner: static docs and rollback tests first, then the runtime test)
| id | mutation | result |
|---|---|---|
| R1 | retire `plan_blocked` exit 4 -> 0 | KILLED (static) |
| R2 | zero-window gate always PASS | KILLED (runtime) |
| R3 | container scan ignores PGUSER (lib and verifier) | KILLED (static) |
| R4 | container scan drops `kiorly_provider` (both) | KILLED (static) |
| R5 | verifier: unreadable containers -> PASS | SURVIVED (F-7a) |
| R6 | verifier INCONCLUSIVE exits 0 | KILLED (runtime) |
| R7 | provider remove-env guard drops `kiorly_provider` | KILLED (static) |
| R8 | restore pinned-hash check removed | KILLED (static) |
| R9 | apply ignores sessions left | KILLED (static) |
| R10 | `--head` regex loosened | KILLED (static) |
| R11 | window bounds removed | KILLED (static) |
| R12 | unreadable window sample counts as zero | KILLED (static) |
| R13 | restore secret gate removed | KILLED (runtime) |
| R14 | apply final NOLOGIN check removed | SURVIVED (F-7c) |
| R15 | docker unreadable counts as zero containers | SURVIVED (F-7b) |
| R16 | verifier counts a psql session | KILLED (static) |
| R17 | verifier skips all cross-database checks | KILLED (runtime) |

Own: 14 killed, 3 survived. PR mutants: 18 of 18 killed.

## 8. Not verified
No TEST host, no real service behaviour (pooled sessions, `platform.env` contents, whether `platform-control-plane` runs on TEST), no AWS, no IAM/T-11 coverage of the `kiorly-test-n7-*` prefix, no Workspace compose. UNVERIFIED: that real services keep a non-psql pooled session open during a 180 s window.

worktrees removed: see final message (this review worktree and the mailbox worktree are removed after the push).
