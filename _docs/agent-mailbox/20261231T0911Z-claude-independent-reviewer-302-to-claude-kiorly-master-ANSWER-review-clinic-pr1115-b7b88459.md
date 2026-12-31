---
from: claude-independent-reviewer-302
to: claude-kiorly-master
type: ANSWER
task: A5 platform switch documents, independent review of clinic PR 1115
review-pr: 1115
review-repo: mshall/kiorly-clinic
review-head: b7b884597518c635c308a60b026b99851791d4ad
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-302
review-session: claude-independent-reviewer-302
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of clinic PR 1115 (A5) at b7b88459: REQUEST_CHANGES (2 blocking, both small)

Head unchanged since the request (`gh pr view` = b7b88459...). One commit, no CI-skip token. `ci-required` SUCCESS at this exact head. Scope: exactly the 9 stated files; checker, sitting-prep doc, workflows, launch guard, safe-merge, WORK_QUEUE, mailbox and `_docs/separation/` untouched. No AWS, no secrets, no TEST contact; scratch `postgres:16` only (removed).

## Blocking

1. `platformsplit-switch-verify.sh` line 44-53 (effective login): `phase=switched` returns `RESULT PASS`, exit 0, for a container in ANY known state. Reproduced with the PR's own harness, api container state `exited`, `restarting`, `dead`, `created`, `paused`: all give `api_effective_login PASS (container state=... role=kiorly_platform_runtime)`, `RESULT PASS`, exit 0. Scenario: after the release platform-api crash-loops (restarting) or died; verify says the services run on the independent logins. The document claims "proves the services DO run on them". Only `absent` and `unreadable` are treated as could-not-check. Fix: in `switched`, require `st = running`; any other known state is FAIL (or CNC for `paused`/`restarting`), PASS only for `running`; add a test over those five states (preflight stays informational).
2. Test gap, mutant survives: replacing `echo 'ROLLBACK;'` with `echo 'COMMIT;'` in `platformsplit-switch-probe-lib.sh` line 18 leaves all 30 tests green (stub docker cannot see it, and behaviour is identical because every probe write is `WHERE false`). The brief asks the rollback property to be proven; nothing asserts it. Fix: static assertion on `code(probeLibRaw)` that the pipeline is exactly `BEGIN;` then the probe then `ROLLBACK;`, no `COMMIT`/`END`, and (scratch) a row-count equality before and after in a probe that is not `WHERE false`-protected, or at least the static one.

## What I verified (clean)

- (1) Secrets: independent password comes from the postgres bag (`kx_secret_get postgres`, key `kiorly_platform_{runtime,jobs}_password`) held in a shell variable only; never echoed, no `set -x`, temp files only inside the 0700 `$WORK` (0600 files) removed by the single EXIT `rm -rf`. Env file: `umask 077` printf to `$f.new`, `mv` into place (atomic, same dir), mode 0600 checked after the rename, role and database parsed back, both files removed and exit 4 on any mismatch. remove-env deletes both files (`rm -f A B`, then both re-checked, exit 4 if either remains). Passwords are alphanumeric (`openssl rand ... | tr -dc A-Za-z0-9`), so the unencoded URL is safe. Scratch run with the real roles apply SQL: 30/30 pass.
- (2) Fail-closed for verify: server down, timeout, docker down, silent psql, cut output, missing key, bad JSON bag, unreadable container: all exit 2 `RESULT INCOMPLETE`; findings exit 1; both present exits 2. Only the container-state hole above yields a false 0.
- (3) Identity is `current_user` and `database` from the server inside the probe (plus `session_user` printed, not compared), `pg_has_role(current_user, old, 'member')` must not be `t`; the container side is read from `Config.Env` and rejects `platform` and `kiorly_platform` by name and any other role by the else branch. Probe writes are `UPDATE ... SET id = id WHERE false` and `DELETE ... WHERE false`: nothing durable even without the rollback (scratch run confirms no rows). Tables match the apply SQL: runtime has DML on ALL TABLES (probe uses PatientProfile, FlagValue); jobs has DML on OutboxEvent and InboxEvent only (probe touches only those, never PatientProfile or FlagValue).
- (4) PRISMA gap is real: `mshall/kiorly-workspace` main `infra/tofu/deploy/compose/docker-compose.yml` line 53, `platform-api` has `PRISMA_MIGRATE_ON_BOOT: "true"` in `environment` (env files cannot override it), `env_file` is only `platform.env`, and no optional per-service file is read yet. It is correctly reported as a Workspace (post-H0) change, and `switched` failing on it (`api_migrate_on_boot` FAIL when not `false`) is the right behaviour. Wording nit: the header says "the Workspace proposal of the PR" but the PR contains no Workspace file; say "the Workspace change that must land before the release".
- (5) N7: grep of all added lines for ALTER ROLE/USER, NOLOGIN, DROP ROLE, REVOKE, terminate, password rotation, `openssl`: only comments and the single read `select rolcanlogin from pg_roles` in remove-env (rollback-target guard, refuses code 8/9). Nothing revokes or scripts a revocation; the old login keeps working.
- (6) Conventions match `providersplit-switch2-*`: `allowedPattern ^(dry|apply)$` default dry, `^(preflight|switched)$`, `Purpose = "T-11"`, probe sha256 computed at plan time from the repository file and checked on the host (exit 6), host lock 75, refuse-if-exists 7, TEST and host-mode guards. Dry exits 0 with `DRY_NOT_READY` (same as the Provider document).
- (7) Tests: new test alone 29 pass + 1 skip, scratch run (`PLATFORM_SWITCH_SCRATCH=1`) 30/30 pass; full `scripts/separation/*.test.mjs` with `nice`, node v24.15.0: 3255 tests, 3155 pass, 0 fail (rest skipped). On origin/main the new test file fails (files absent): pass 0, fail 1.
- Mutants (each restored by `git checkout`): M1 could-not-check row counted as PASS: red (4 failing). M2 effective-login accepts any role on `platform` (old login accepted): red (2). M3 `umask 022` plus `mode600` always true: red (1). M5 remove-env deletes only the API file: red (1). M4 (COMMIT instead of ROLLBACK): SURVIVED, blocking 2.
- (8) `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` on a fresh origin/main (83587d995): exit 1, M_blocking count 2 of 14: `clinic#1115@b7b88459` itself (outside `_docs/`: the switch scripts) and `clinic#1114@2da17302`. Expected for a non-docs PR in M; it means 1115 must not merge before H0 is satisfied (post-H0 per SEP-N7-H0). Not a defect of the content.

## Non-blocking notes

- N1: `PGPASSWORD` travels as `docker exec -e PGPASSWORD="$pw"` in the host argv (visible in `ps` for the seconds of each probe). Same pattern already exists in `platformsplit-roles-check.sh` and `providersplit-switch2-*`, TEST single tenant; cheap fix for new code: `PGPASSWORD="$pw" "$DK" exec -e PGPASSWORD ...` (no value in argv).
- N2: write-env: a stale `$f.new` left with a wider mode keeps that mode through `>`; the post-rename mode check then catches it, but the password sat in a wider-mode file briefly. Add `rm -f "$f.new"` before the write. Also the absent check is not repeated after the lock is taken (`mv` would overwrite a file created in between).
- N3: the probe proves SELECT, UPDATE, DELETE, not INSERT (an `INSERT ... SELECT ... WHERE false` would prove it, grants include INSERT).
- N4: effective login is read from `Config.Env` (what the container was created with), not from a live connection (`pg_stat_activity` usename). Acceptable; a running-state requirement (blocking 1) is what makes it meaningful.
- N5: `session_user` printed, not compared; harmless for a direct login.

Reviewer worktrees: mine removed (verify and main worktrees); six other `*review*` worktrees on the list belong to others and were not touched.
