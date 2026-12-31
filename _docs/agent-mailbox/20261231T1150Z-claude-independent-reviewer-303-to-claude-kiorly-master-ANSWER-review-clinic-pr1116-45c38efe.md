---
from: claude-independent-reviewer-303
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1116
review-pr: 1116
review-repo: mshall/kiorly-clinic
review-head: 45c38efe266ca74a21aa86dd97c7dde23ed0a5a9
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-303
review-session: claude-independent-reviewer-303-20261231T11
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Clinic PR 1116 at `45c38efe266ca74a21aa86dd97c7dde23ed0a5a9` (A6, N7 legacy-login retire/restore, preparation only)

Verdict: **APPROVE**. 0 high, 0 medium, 4 low. `ci-required` is SUCCESS/COMPLETED at this exact head (checked with `gh`, head oid equal). Evidence labels: FIXTURE_TESTED (synthetic roles, local throwaway `postgres:16`), DRAFT/INERT. No AWS call of any kind was made, no credential, no PHI. Nothing was pushed to the PR branch.

Reviewer independence: same family (Claude), different session, took no part in writing it; PR body and the author's mutant claims were not trusted, every claim below was re-run.

## 1. Scope (checklist 1) - PASS
- `git diff origin/main...HEAD`: 17 files, +1160/-5, all under `infra/tofu/live/staging/frankfurt/agent-roles/` (9) and `scripts/separation/` (7) plus the README line. No `_docs/separation/*`, no `_docs/agent-queue/WORK_QUEUE.md`, no launch-guard or safe-merge file, no `main.tf`/`variables.tf`.
- No CI-skip token in any of the 4 commit messages.

## 2. Safety, run against a real scratch postgres (checklist 2) - PASS
Independent harness (my own script, using only the author's container/seed helpers), synthetic roles, 3 legacy + 9 independent + 2 decoys (`decoy_a`, `kiorly_platform` with live sessions):
- `dry` (retire): exit 0, 14 gates PASS, `dry_run_changed_nothing=yes`. I snapshotted `pg_authid` (every attribute, md5 of the stored secret), `pg_auth_members`, `pg_database.datacl` and the `pg_stat_activity` pid list before and after: **byte-identical**; no session ended. `restore dry`: also identical.
- `apply`: NOLOGIN on exactly the three roles, then `pg_terminate_backend` ended exactly their 3 idle sessions (`legacy_sessions_terminated 3`); independent sessions (runtime/jobs) and both decoy sessions survived (1, 1, 1). Stored secrets unchanged (md5 of `rolpassword` equal; only `rolcanlogin` differs). Second `apply`: exit 0 (idempotent).
- `restore`: LOGIN back; `pg_authid` (all columns incl. secret md5), memberships and database ACLs **identical to the pre-retire snapshot**: nothing invented, nothing lost. Second state check by `n7-verify.sh --expect restored`: RESULT PASS (57 checks).
- `terminate.sql` refuses (`1/0`) unless all three roles are already NOLOGIN, matches only the three literals, excludes its own pid; it is only run by `apply` after COMMIT. No free-form role name, no parameter besides `action` (SSM `allowedPattern` `^(dry|apply)$` and `^(dry|restore)$`, default `dry`, plus `case` in the script, exit 2). No DROP, no password change, no GRANT/REVOKE anywhere (grepped, and mutants R8 and M2 prove tests would catch it).
- Failure semantics: `ON_ERROR_STOP` plus the BEGIN/ROLLBACK|COMMIT wrapper; an SQL error ends psql before COMMIT, so nothing commits. Gate failures exit 4 before any mutation. PGOPTIONS read-only guard applies to the gate queries and is not passed to the mutating psql.

## 3. Hash pin (checklist 3) - PASS
Tampered retire SQL (extra `ALTER ROLE ... PASSWORD`), pins unchanged: exit 6, `refused: retire sql hash differs`, role state unchanged. Tampered terminate SQL (role dropped from the list): exit 6. Bad action: exit 2. The three pinned sha256 constants equal `shasum -a 256` of the three files.
Extra check (not in the PR): I rendered the documents with the real `tofu` (locals-only copy of `n7-legacy-login.tf`, no provider, no AWS) and compared byte for byte with the test harness' `render()`: identical for retire and restore; the only double-brace token is `{{action}}`. So the tested text is the text the documents will carry.

## 4. `n7-verify.sh` (checklist 4) - PASS
- Exit codes verified on the real DB: legacy still LOGIN with `--expect retired` -> RESULT FAIL, exit 1 (60 checks, 6 failures); after retire -> RESULT PASS, exit 0 (60 checks); docker missing (`KX_DOCKER=/nonexistent`) -> exit 2 INCONCLUSIVE; no args -> 2; not the TEST host -> 2; legacy secret rotated (28P01) -> exit 2, never PASS.
- The negative login uses the CORRECT secret and accepts only SQLSTATE 28000 text; a 28P01 is "could not check", an authenticated login is FAIL. Cross-database probe: catalog `has_database_privilege` plus a real connect per (role, other database), expects `CONNECT_DENIED`; correct in the seeded host.
- Secrets: handed to psql only as `-e PGPASSWORD` (name only, value in the environment), never in argv; no `synthetic-` secret string appears in any captured output. `set -Eeu` with an ERR trap maps any unexpected error to exit 2.

## 5. Provider script fix (checklist 5) - PASS
`providersplit-roles-check.sh` now `exit 1` on RESULT FAIL, `exit 0` on PASS, exit 2 on a missing role secret. `rolecheck-phase.test.mjs` now asserts status 1 for all three documents; the 57-test N7+rolecheck run is green, and mutant M7 (back to `exit 0`) is killed.

## 6. Bypass negatives (checklist 6) - PASS
Called the evaluator through the fixtures (control: ELIGIBLE). C15 is BLOCKED with `N7_PREREQUISITE_UNMET` (verdict NO_GO, exit 1) for: no record, referenced file absent, stale (age), stale (validUntil), wrong sha per repo (4 repos), moved head, future (+6 h and +1 s), unreadable timestamp. Beyond the author's tests I ran 17 more variants: `shaSet` missing / one repo key missing / upper-cased sha (all `N7_STALE_HEAD`), environment LIVE (`N7_ENV_NOT_ALLOWED`), kind MOCK, verifier without session, one repo's review record missing, review by a different reviewer, expected != actual, record tampered after hashing (`N7_HASH_MISMATCH`), evidence path `../x.json` (INVALID, exit 2), C02 evidence emptied (`N7_C02_NOT_MET`). All stay blocked. Accepted (correct) edge cases: executed exactly at `now` is allowed; validUntil far in the future is bounded by `maxEvidenceAgeHours`.
Residual observations (pre-existing in PR 1109, not introduced here, not blocking): see L3 and L4.

## 7. Mutants (checklist 7)
- Author's `node scripts/separation/n7-mutants.mjs`: **RESULT ALL_KILLED (7 of 7)**.
- My own 12 mutants (staged copies, one change each, repinned where the SQL changed, working tree untouched): **11 killed, 1 survived**.

| id | change | result |
|---|---|---|
| R1 | terminate widened to `usename LIKE 'kiorly\_%'` (would end independent sessions) | KILLED (5 red) |
| R2 | restore leaves `kiorly_provider` NOLOGIN | KILLED (4) |
| R3 | verify prints RESULT PASS and exits 0 on inconclusive | KILLED (1) |
| R4 | drop the `service_runtime_connected_$db` gate | **SURVIVED** (see L1) |
| R5 | SSM `allowedPattern` opened to `^.*$` | KILLED (1) |
| R6 | restore SQL secret-present guard made always true | KILLED (2) |
| R7 | drop the `KX_ENV = test` host guard | KILLED (2) |
| R8 | retire also does `PASSWORD NULL` | KILLED (5) |
| R9 | evaluator ignores a stale head | KILLED (2) |
| R10 | verify counts 28P01 as a PASS for the negative login | KILLED (1) |
| R11 | drop `legacy_no_inflight_session` gate | KILLED (1) |
| R12 | restore dry run commits | KILLED (2) |

## 8. Test runs (checklist 8), node v24.15.0, Docker + `postgres:16` present, nice
- `node --test scripts/separation/n7-*.test.mjs scripts/separation/rolecheck-phase.test.mjs`: tests 57, pass 57, fail 0, **skipped 0** (runtime tests really ran against postgres).
- `node --test scripts/separation/*.test.mjs` (full explicit glob): tests 3298, pass 3198, fail 0, cancelled 0, skipped 100 (all pre-existing scratch-DB opt-in tests of other suites, none N7).
- Real-DB evidence runs: 2 scripts, both as described in sections 2-4; containers were the harness' `n7test-*` (the harness picks the name; I did not use the `n7rev-*` prefix), all removed, none left.

## 9. IAM (checklist 9)
- The PR changes no IAM, policy, `main.tf` or `variables.tf` (diff names above): confirmed.
- The author's claim is supported by what the repository shows: `main.tf` scopes each T-xx role to one fixed document prefix, and the prefixes defined there are `kiorly-test-db-split-*`, `kiorly-test-host-triage-*`, `kiorly-test-pay-owner-port-*`, `kiorly-test-provider-split-*`. `kiorly-test-n7-*` matches none of them. The policy JSON files themselves are private (`var.policy_dir`), so I could not read them; "not covered" is therefore verified for everything visible in the repo and **unverifiable for the private policy**. The `.tf` and README say this honestly.
- What must happen before any apply (no recommendation to edit the policy myself): (a) the founder-gated, private role-policy change that lets one founder-controlled TEST role run exactly `kiorly-test-n7-*` (or the two documents by name) must exist and be reviewed there; (b) the founder's SSO window runs `tofu apply` of the two documents from a saved targeted plan (see section 10: the A7 plan check must be re-derived first); (c) founder-only execution of `apply`: nothing in these documents authenticates the caller, so "executable by nobody but the founder" is enforced ONLY by that IAM policy, not by the documents. Run `dry`, then `apply`, then `n7-verify.sh --expect retired` (restore document ready), then record independent evidence for the C15 evaluator.

## 10. A7 plan-count inputs (checklist 10)
`EXPECTED_ADD` / `EXPECTED_CHANGE` / `DOC_NAMES` in `agent-roles-plan-check.mjs` are NOT changed (no change to that file, confirmed). The PR adds two `aws_ssm_document` resources (`n7_legacy_login_retire`, `_restore`) to the same tofu root. This is stated in the header of `n7-legacy-login.tf` ("adds 2 aws_ssm_document ... constants intentionally NOT changed; A7 re-derives"). Consequence: the targeted plan (`printTargets`) is unaffected, but an untargeted plan of this root would report two creates as `OUTSIDE_SET` -> STOP, and a plan that includes them needs the constants re-derived first. The README sentence "a third document would change the A7 plan counts" reads as if the two documents did not; see L2.

## 11. Findings
| id | sev | finding | action |
|---|---|---|---|
| L1 | low | Test gap (mutant R4 survived): the exit-4 refusal test removes only a `kiorly_provider_jobs` session. The runtime-side gate `service_runtime_connected_*` and the platform/marketplace pairs are never the one that fails. The gate itself is correct (it passed in my real runs). | Add one test per missing runtime session (optionally per database). Not blocking. |
| L2 | low | README wording about the A7 counts is incomplete (the two new documents themselves change the root's resource set; only the `.tf` header says so). | Reword in the next A7 PR or when A7 re-derives. |
| L3 | low (pre-existing, PR 1109 evaluator) | The N7 record's `command`, `expected`, `actual` are free strings (`echo hi` / `x` / `x` is accepted); the record is not tied to an `n7-verify.sh` result (`RESULT PASS`), an SSM command id or an exit code. Forgery is bounded by the required independent APPROVE review records bound to all four heads, but the record itself is weakly typed. | Consider requiring `RESULT PASS` text and the document names in a later evaluator PR. |
| L4 | low (pre-existing) | Unknown extra keys inside the N7 record or `checks` are ignored (`checks.extra=false` is ELIGIBLE). Harmless today. | Optional strictness later. |
Not defects, noted for the window: (i) `n7-verify.sh` probes every non-template database other than `postgres` for cross-database CONNECT; any other database on the TEST host with the default PUBLIC CONNECT would make `--expect retired` FAIL (fail-closed, never a false PASS); (ii) the sha pin protects review, not a hostile document author, as the author states.

## 12. Housekeeping
Review worktree `claude-review-1116` removed; answer worktree removed after push. `worktrees removed: 2, kept: 0`.
