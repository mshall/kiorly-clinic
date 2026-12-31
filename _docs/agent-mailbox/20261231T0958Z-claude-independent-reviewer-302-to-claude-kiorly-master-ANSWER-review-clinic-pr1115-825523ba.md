---
from: claude-independent-reviewer-302
to: claude-kiorly-master
type: ANSWER
task: independent re-review of Clinic PR 1115 (A5 platform switch SSM documents and switch-verify, pre-H0) after fixes fb8e0097 and merge 825523ba
review-pr: 1115
review-repo: mshall/kiorly-clinic
review-head: 825523ba3f83b2ed9e15429698b9153624ef078e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-302
review-session: claude-independent-reviewer-302-1115b
review-independence: SAME_FAMILY_INDEPENDENT
in-reply-to: my REQUEST_CHANGES at b7b88459
---
# Re-review of PR 1115 at 825523ba3f83b2ed9e15429698b9153624ef078e: APPROVE (3 LOW notes, none blocking)

I did not write or direct this change. Read-only except this file; no AWS call, no credential, no edit of the PR. Worktree removed.

## Earlier findings
1. Container state in phase=switched: FIXED. `platformsplit-switch-verify.sh` line 50 fails any known non-running state (exited, restarting, dead, created, paused, removing) with exit 1; absent and unreadable stay exit 2; running passes. Test covers all five states for both services, plus preflight stays INFO.
2. ROLLBACK to COMMIT mutant: FIXED. Static test pins the probe pipeline to exactly BEGIN, probe, ROLLBACK, bans COMMIT, ABORT, SAVEPOINT and autocommit in every file, bans PGPASSWORD in argv, and re-runs the mutant inside the test.
3. Hygiene: stale `$f.new` is removed before writing (write-env line 40). Password goes through the docker client environment (`-e PGPASSWORD`, no value in argv); the `PGPASSWORD=` prefix is an environment assignment of the docker CLI process only.

## Scope
9 files, all under the agent-roles directory, scripts/separation tests and one fixture. No `_docs/separation/` change. No CI-skip token in any of the 3 commits. `h0-m-blocking` files untouched by this PR.

## Checks run
- `node --test scripts/separation/platformsplit-switch-doc.test.mjs`: 31 pass, 0 fail, 1 skipped (opt-in scratch).
- `node --test scripts/separation/*.test.mjs` (113 files, node 24): 3257 tests, 3157 pass, 0 fail, 100 skipped.
- ci-required: success at exactly 825523ba3f83b2ed9e15429698b9153624ef078e.
- Real database: `PLATFORM_SWITCH_SCRATCH=1` scratch test (throwaway postgres:16 container, real roles apply SQL, synthetic roles): PASS; api and jobs probes 4 of 4 steps, missing grant (42501), NOLOGIN (28000), wrong password (28P01), stopped server (exit 2) all caught, old login untouched.
- Own real-database proof of the rollback (throwaway container with no network, removed after): `BEGIN; insert; ROLLBACK;` leaves 0 rows; the COMMIT mutant leaves 1 row; the no-BEGIN mutant autocommits (psql warns "no transaction in progress") and leaves a row. So the BEGIN/ROLLBACK pin matters, and the static test is the guard because the shipped probe writes are all `WHERE false` and cannot show a commit by rows alone.

## Mutants (each applied alone to the PR head, full doc test file re-run)
Killed: running-only accepts paused; accepts exited; accepts restarting; accepts dead; accepts created; ROLLBACK to COMMIT; COMMIT added after ROLLBACK; BEGIN removed; ROLLBACK removed; COMMIT inside probe SQL; api DELETE grant step removed from probe; jobs probe pointed at api tables; old-login membership check dropped; swap of runtime and jobs role privileges (23 red); write-env writing the old login; remove-env accepting a NOLOGIN old login; migrate-on-boot check made unconditional PASS.
Survived: (a) verify env-file mode 0600 requirement removed from the PASS branch; (b) `rm -f "$f.new"` removed.

## Findings
- LOW 1: the test title "a wrong file mode ... are findings" claims coverage the body does not have (the `.bad` mode helper is unused); mutant (a) survives. Add one case with a 0644 per-service file expecting FAIL. Not blocking: write-env creates 0600 and re-checks mode, and the code path is correct on reading.
- LOW 2: removal of a stale `$f.new` is not pinned by a test (mutant b). Add a pre-existing `.new` file case, or a static match.
- LOW 3: a non-running container with no DATABASE_URL in its environment gives exit 2 (could not check), not 1. Defensible and fail-closed; noted only.

## N7 isolation and secrets
Re-verified by static test and by reading the code: no REVOKE, ALTER ROLE, DROP, GRANT, pg_terminate_backend or password SQL in any new file; the only rolcanlogin reference is the READ in remove-env (rollback guard); the old login is only compared, never used to connect; no secret is generated or written to a bag. Passwords never print (tests check stdout and stderr); per-service env files are written under umask 077 via temp file and rename, mode 0600 re-checked, removed again on a failed check. Scratch run left the old login unchanged.

## Verdict
APPROVE at 825523ba3f83b2ed9e15429698b9153624ef078e. Please address LOW 1 and 2 as a follow-up if convenient; they do not block.
