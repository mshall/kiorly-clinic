# AH-C2 Q-499: B3 switch and rollback rehearsal on a private loopback PostgreSQL (28 Dec 2026)

Status: **EVIDENCE, SCRATCH ONLY — not C8 evidence.** Docs only. Everything below was run on one private throwaway PostgreSQL 16.13 container on the author's workstation, bound to loopback only, with synthetic fixture rows. **No TEST command, no LIVE command, no AWS call, no `tofu apply`, no SSM run, no shared workspace database, no real credential, no PHI, no real data.** Nothing here is registered in `_docs/separation/ah-c2-manifest.json`; that file and its `evidence/` directory are untouched. **C8 stays NOT MET.** Four statuses: implementation BUILT (existing scripts); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

Labels: MEASURED-SCRATCH (executed in the scratch described in section 3), CODE-READ (script text or repository file), EMULATED (a harness substitute, never a real service), UNVERIFIED (needs the real TEST host or a person).

Queue: Q-499, risk 3, tier 3, SEPARATION-CRITERION C8, evidence class SCRATCH. Worktree `_worktrees/kiorly-clinic/deepseek-q499-b3-rehearsal`, branch `deepseek/q499-b3-rehearsal`.

## 1. Result

| # | Result | Label |
|---|---|---|
| 1 | **Switch forward: PASS.** `snapshot` dry / apply / verify, `freeze` dry / apply, `write-env` dry / apply and `verify` each returned the expected exit 0 and expected word (`DRY_READY`, `APPLIED`, `MATCH`, `PASS`, `DONE`). The written `/opt/kx/env/marketplace-split.env` was mode 600 with the five names, runtime role `kiorly_marketplace_runtime`, database `kiorly_marketplace`, `JOBS_ENABLED=false`, `PAY_OWNER_PORT_REMOTE=true`, `PORT=4010`; **a real `psql "$DATABASE_URL"` from that file reached `kiorly_marketplace` as `kiorly_marketplace_runtime`.** `verify` printed `marketplace_ready_http=200`, `marketplace_pay_owner_port_remote=true`, `marketplace_jobs_enabled=false`, `switch_verify=DONE` (the running Marketplace container itself is EMULATED: no Marketplace image exists; see section 3). | MEASURED-SCRATCH (PostgreSQL, files, hashes, exit codes); EMULATED (container state, HTTP 200) |
| 2 | **Rollback after a release that started after the env write: the safe refusal fired, then the pointer rollback applied once the replay marker existed.** While the container was `running`: `remove-env` dry → `DRY_NOT_READY`, apply → **exit 8**, env file kept. After the container stopped (it had run after the write): dry → `DRY_NOT_READY blockers= replay_needed`, apply → **exit 11**, env file kept. After a harness-written `replay-verify.pass` (EMULATED: the replay documents do not exist): dry → `DRY_READY`, apply → `APPLIED`, env file absent, `rollback.state` written; the stored dump sha256, `kiorly_marketplace` data-only hash, `platform` schema hash and the shared fixture rows were all unchanged. | MEASURED-SCRATCH; the replay-verify marker is EMULATED, no rows were replayed |
| 3 | **Other rollback paths behaved as designed.** Container `created` and never started → `APPLIED` (exit 0). Container absent with data equal to the snapshot hash → `DRY_READY` / `APPLIED` (Q-228 G8). Container absent with one synthetic row added to `kiorly_marketplace` → **exit 11** `replay_needed`; after the row was removed the data hash returned to the recorded value and apply → `APPLIED`. Env file absent → `NOTHING_TO_DO`. | MEASURED-SCRATCH |
| 4 | **31 failure/refusal invocations** (F01 to F25, including four unknown-mode scripts) all returned the expected non-zero exit and kept the env file where it existed; 182 assertions passed, 0 failed. Table in section 7. | MEASURED-SCRATCH; four cases use a PATH shim or a harness state/timestamp fixture, marked in the table |
| 5 | **Three script findings from real execution** (section 8): (F-1) `remove-env` replay gate has a one-second blind spot when the release starts in the same wall-clock second as `write-env` — reproduced, rollback applied without any replay marker; (F-2) `freeze.state` and its log line record only the date of the watermark (`last_write_watermark_utc=2026-12-28`) because of `${w2%% *}`; the quiet check itself compares the full values and passed/refused correctly; (F-3) a `running` container makes `remove-env` label the `replay_needed` row "container state is unknown or missing" (cosmetic; exit code stays 8). | MEASURED-SCRATCH + CODE-READ; not fixed here (docs-only row) |
| 6 | **Q-228 fixes confirmed on a real `pg_dump` 16.13 dump:** `df -Pk /` works; `--data-only` raw output carries the random `\restrict`/`\unrestrict` lines and `strip_restrict` makes the hash reproducible across runs and across an insert/delete round trip (`c2461276…19ab` both times); absent-container rollback used that hash. | MEASURED-SCRATCH |

## 2. Inputs

| Input | Value |
|---|---|
| Clinic scripts | `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-switch-{lib,snapshot,freeze,write-env,remove-env,verify}.sh` at Clinic `origin/main` `ee337eae6` (claim base `f46fd999f`); unchanged at `origin/main` `df503ed51` |
| Render | lib + `\n` + script, whitespace-trimmed as `marketplacesplit-switch.tf` does (`runCommand = split("\n", trimspace(...))`), `{{mode}}` substituted; every rendered file passed `bash -n` |
| Runbook and design read (CODE-READ) | `AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md`; `AH_C2_Q147_B2_B4_WINDOW_PREFLIGHT_SCRATCH_DRYRUN_2026-12-28.md`; the six scripts |
| Schema | Marketplace `origin/main` `b2eafeb4febf43a50808c938f1adc367930f8e69`, split baseline pair `00000000000000_baseline` and `00000000000001_baseline_supplement` (applied in order to `platform`, then `CREATE DATABASE kiorly_marketplace TEMPLATE platform`) |
| Script sha256 | lib `2546742e8fd63a822aac4b8551c92585041dca0b3568d79e879b010dcaddc242`; snapshot `f3276816b2b087f06f9ea1d59a4a30721e6a1331ef9736dc325e1b068dfc2f06`; freeze `7e7173257ee846e88143555ad8ea63379379d06fcd10ad179b79d49e0291c6d4`; write-env `9de718262c13cb4ce2730bf30e1c0b5b56537a7dffe6c97e26d7561a9cf3600c`; remove-env `71f2ee83335b3c93e1fd16eed6900756279d521edc2d1e391dcee1edd2dbb67b`; verify `da4ff2ff821469025c762114c2a73189f95a9956a89eb3eb27b52dff59438a1d` |
| Baseline sql sha256 | baseline0 `a769a10ef4fb814a7f4d0b80b467de743ae5887efd3942577bc4eacc39f29444`; baseline1 `7c94393252de6984b15b921cb86436194e87e880f0a3018cc7c3c31d25ba24cc` |

## 3. Scratch environment, and what is real

| Item | Value |
|---|---|
| "Host" | one throwaway container `q499-b3-deepseek-pg`, image `postgres:16-alpine` (PostgreSQL 16.13 on aarch64 musl; `pg_dump` 16.13; GNU coreutils 9.8 `date`; util-linux `flock` via `flock`; jq 1.8.2), labels `kiorly.owner=deepseek`, `kiorly.purpose=q499-b3-rehearsal`, **no volume, no published port** (`docker port` empty). Network were disconnected after package install: the only interface during the run was `lo` (`127.0.0.1/8`, `::1/128`), `listen_addresses=127.0.0.1`, TCP sockets `127.0.0.1:5432`. |
| Authentication | scratch container only: local Unix socket `trust` for the superuser commands the scripts run; loopback TCP `scram-sha-256`, so the runtime login check is real (right password → `1`; deliberately wrong password → `FATAL: password authentication failed`). Runtime password random, in a 0600 scratch bag; never printed. |
| "Host" tooling substituted | fake `kx-lib.sh` sets `KX_ENV=test`, `KX_DB_MODE=host` and a scratch `kx_secret_get postgres` bag (the real TEST host library is UNVERIFIED here). `/etc/hosts` alias `postgres → 127.0.0.1` (scratch container only) so the `psql -h postgres` runtime check and `DATABASE_URL` host resolve on loopback. Container paths use the real defaults: state `/var/lib/kx-marketplace-switch`, env file `/opt/kx/env/marketplace-split.env`, lock `/var/lock/kx-deploy.lock`. |
| Substitute: `docker` | scratch-only shim (`KX_DOCKER`): `docker exec -i kx-test-postgres-1 …` runs `psql`/`pg_dump` **locally inside the scratch container**, passing `-e` variables (the runtime password is handed to `psql` only as `PGPASSWORD`); `inspect`/`stop` answer from a small state file for `kx-test-platform-marketplace-1`; `platform-api-1` and `platform-jobs-1` answer synthetic `running/healthy`, database `platform`; the readiness `node -e fetch(...)` call is not executed and returns `200` only while the emulated state is `running`. No Docker daemon socket is used and no host container is read or changed. |
| Substitute: Marketplace image / release | **No Marketplace image exists (open point in the runbook).** The release step is EMULATED: harness sets emulated container state `absent → created → running` after the env write. `verify` therefore reports harness state, not a real service boot. The env file itself is real. |
| Substitute: replay / replay-verify | Those documents do not exist. `replay-verify.pass` is written by the harness (R6, F25a/F25b); no replay happened and no rows were copied. |
| Data | synthetic only: `platform` and `kiorly_marketplace` each 315 tables (122 with an `updatedAt` column) from the baseline pair; 3 rows: one `LeadAlertConfig` and two `KvState` (`q499-synthetic-a/b`), all `updatedAt = 2026-12-28 10:00:00.000`. Nothing real. |
| Host facts | workstation load average about 13 to 22 during/after the runs; container root disk free 842 GiB (the snapshot guard reads `df -Pk /`); snapshot dump 1,784,103 bytes (custom format). Timings are warm-run workstation numbers, **not** an RTO and not host figures. |
| Real | PostgreSQL server, SQL, roles and loopback auth; `pg_dump` custom / data-only / schema-only; sha256 over real dumps; `flock` lock; atomic 0600 env write; exit codes; state files and markers; the 10 s sleep and the 122-table watermark scan; the temporary run dir cleanup; the wall-clock measurements. |

## 4. How each step was timed

Each rendered document ran inside the scratch "host" as `bash /opt/q499/rendered/<name>.<mode>.sh` with the environment above. Wall time is `date +%s%N` immediately before and after that one `bash` invocation (`secs = (t1 - t0)/1e9`, printed to 3 decimals); stdout/stderr were captured together. Time includes the 122 `psql` calls of a watermark read and the fixed `sleep 10` of `freeze`; it excludes SSM dispatch, Terraform, AWS API or network time because **none exists in this rehearsal**. Runs: forward `14:12:33Z` to `14:13:02Z`; rollback `14:13:02Z` to `14:13:03Z`; additional paths `14:13:03Z` to `14:13:04Z`; refusal battery `14:13:04Z` to `14:14:38Z` (28 Dec 2026, UTC). `S8`, `R3`, `R6`, `P2`, `G2`, `G6`, `G8`, `F25a/F25b` and R10 are harness operations, not SSM documents, and are marked so.

## 5. Timed step table — B3 switch, then rollback after the emulated release

### 5.1 Forward switch (`snapshot` → `verify`)

| ID | Step (document / action) | Mode | Exit | Observed key output | Wall s | Class |
|---|---|---|---|---|---|---|
| S1 | `switch-snapshot` (`snapshot`) | dry | 0 | `switch_snapshot=DRY_READY`; `target_tables=315 approx_rows=3 free_gib=842` | 0.028 | document |
| S2 | `switch-snapshot` | apply | 0 | `switch_snapshot=APPLIED`; `dump_bytes=1784103`; `dump_sha256=780ef9eb…7eeaf8e`; `data_only_sha256=c2461276…c44219ab`; `source_schema_sha256=65f8a994…392a69b` | 0.451 | document |
| S3 | `switch-snapshot` | verify | 0 | `snapshot_verify=MATCH`; recorded = now | 0.013 | document |
| S4 | `switch-freeze` (`freeze`) | dry | 0 | `switch_freeze=DRY_READY`; `shared_copy_quiet: PASS`; `would_stop=nothing` (container absent) | 13.236 | document |
| S5 | `switch-freeze` | apply | 0 | `switch_freeze=PASS`; `freeze_utc=2026-12-28 14:13:01.318`; `shared_copy_quiet: PASS`; `source_tables_skipped=0` | 13.892 | document |
| S6 | `switch-write-env` (`write-env`) | dry | 0 | `switch_write_env=DRY_READY` | 0.063 | document |
| S7 | `switch-write-env` | apply | 0 | `switch_write_env=APPLIED`; `env_file=written mode=600 role=kiorly_marketplace_runtime database=kiorly_marketplace names: DATABASE_URL SERVICE_ROLE PORT JOBS_ENABLED PAY_OWNER_PORT_REMOTE` | 0.086 | document |
| S8 | release with profile `marketplace-split` | — | 0 | emulated state `absent → created → running`; env file is the real file written in S7. **No Marketplace image was started.** | 0.005 | EMULATED |
| S9 | `switch-verify` (`verify`) | — | 0 | `env_file=present mode=600`; `container=platform-marketplace-1 state=running health=healthy restarts=0 started=2026-12-28T14:13:02.068165761Z role=kiorly_marketplace_runtime database=kiorly_marketplace`; `marketplace_ready_http=200`; `marketplace_pay_owner_port_remote=true`; `marketplace_jobs_enabled=false`; `row_counts_target_tables=315`; `switch_verify=DONE` | 0.076 | document + EMULATED probes |

Forward totals: **sum of the eight document invocations = 27.845 s** (of which 20 s is the fixed `sleep 10` inside `freeze dry` + `freeze apply`; `snapshot apply` is 0.451 s for 1.78 MB / 315 tables). With the emulated release row: 27.850 s.

Assertions after S7 (harness, all PASS): env mode 600; names in file exactly `DATABASE_URL SERVICE_ROLE PORT JOBS_ENABLED PAY_OWNER_PORT_REMOTE`; URL role `kiorly_marketplace_runtime`, database `kiorly_marketplace`; `JOBS_ENABLED=false`; `PAY_OWNER_PORT_REMOTE=true`; `PORT=4010`; and `psql "$DATABASE_URL" -Atc "select current_database() || '|' || current_user"` returned `kiorly_marketplace|kiorly_marketplace_runtime` (the password is never printed).

### 5.2 Rollback (`remove-env`) after the switch and the emulated release

| ID | Step (document / action) | Mode | Exit | Observed key output | Wall s | Class |
|---|---|---|---|---|---|---|
| R1 | `switch-remove-env` (`remove-env`), container running | dry | 0 | `switch_remove_env=DRY_NOT_READY blockers= marketplace_stopped replay_needed`; env file kept | 0.045 | document |
| R2 | `switch-remove-env`, container running | apply | **8** | `switch_remove_env=REFUSED blockers= marketplace_stopped replay_needed`; `marketplace_stopped: REFUSED (running on kiorly_marketplace: stop it first)`; `env_file=present` after | 0.046 | document |
| R3 | operator stop of the Marketplace container (`docker stop -t 30` through the shim) | — | 0 | emulated state `exited`; `StartedAt=2026-12-28T14:13:02.068165761Z` > `written_utc=2026-12-28 14:13:01` | 0.009 | EMULATED |
| R4 | `switch-remove-env`, stopped after it ran | dry | 0 | `switch_remove_env=DRY_NOT_READY blockers= replay_needed`; `replay_needed: REFUSED (it ran on kiorly_marketplace after the file was written: replay and verify first; its rows would be lost)`; env kept | 0.063 | document |
| R5 | `switch-remove-env`, stopped after it ran, no marker | apply | **11** | `switch_remove_env=REFUSED blockers= replay_needed`; env file still present | 0.057 | document |
| R6 | write `replay-verify.pass` (`verified_utc=2026-12-28 14:13:02`), harness | — | 0 | marker only; **no replay happened; document does not exist** | 0.005 | EMULATED |
| R7 | `switch-remove-env` with the marker | dry | 0 | `switch_remove_env=DRY_READY`; `replay_needed: PASS (ran after the write; replay verified at …, after it stopped)` | 0.062 | document |
| R8 | `switch-remove-env` with the marker | apply | 0 | `env_file=absent`; `switch_remove_env=APPLIED`; `write-env.pass` gone; dump kept | 0.074 | document |
| R9 | `switch-verify` after rollback | — | 0 | `env_file=absent mode=-`; `container=platform-marketplace-1 state=exited`; `switch_state: … write_env=absent … replay_verified=yes`; `switch_verify=DONE` | 0.060 | document |
| R10 | harness read-back after rollback | — | 0 | `env_file=no`; `rollback.state` `removed_utc=2026-12-28 14:13:02, marketplace_container=exited`; dump sha `780ef9eb…7eeaf8e` equal; target data-only `c2461276…c44219ab` equal; platform schema `65f8a994…392a69b` equal; `platform` rows `2|2026-12-28 10:00:00.000`; target tables 315 | 0.372 | harness |

Rollback totals: **the seven document invocations R1, R2, R4, R5, R7, R8, R9 = 0.407 s.** With the two emulated rows and R10: 0.793 s. The successful pointer deletion itself is R7 + R8 = 0.136 s.

## 6. Additional rollback paths (timed)

| ID | Operation | Exit | Observed | Wall s |
|---|---|---|---|---|
| P1 | `write-env apply` (second switch; container `exited`) | 0 | `switch_write_env=APPLIED` | 0.073 |
| P2 | emulated state `created` (never started) | 0 | EMULATED | 0.002 |
| P3 | `remove-env dry` | 0 | `DRY_READY`; `the container was created and has never started` | 0.055 |
| P4 | `remove-env apply` | 0 | `APPLIED`; env file absent | 0.065 |
| P5 | `verify` | 0 | `env_file=absent`; `switch_verify=DONE` | 0.063 |
| G1 | `write-env apply` (container `created`) | 0 | `APPLIED` | 0.081 |
| G2 | emulated state `absent` | 0 | EMULATED | 0.004 |
| G3 | `remove-env dry`, absent, data hash equals snapshot | 0 | `DRY_READY`; `the container is absent and the data of kiorly_marketplace equals the pre-switch data hash: nothing was written, nothing to replay` | 0.221 |
| G4 | `remove-env apply` | 0 | `APPLIED`; env absent | 0.224 |
| G5 | `write-env apply` | 0 | `APPLIED` | 0.087 |
| G6 | EMULATED post-snapshot write: insert one synthetic `KvState` row in `kiorly_marketplace` | 0 | data-only hash diverges | 0.006 |
| G7 | `remove-env apply`, absent, data differs | **11** | `REFUSED blockers= replay_needed`; `the data of kiorly_marketplace differs from the pre-switch hash or cannot be read: replay needed or owner decision`; env kept | 0.207 |
| G8 | EMULATED remove: delete the synthetic row | 0 | EMULATED | 0.007 |
| G9 | `remove-env apply`, data hash restored (`c2461276…c44219ab`) | 0 | `APPLIED`; env absent | 0.243 |
| G10 | `remove-env apply`, env file absent | 0 | `switch_remove_env=NOTHING_TO_DO` | 0.015 |

## 7. Failure and refusal cases (all measured on the private loopback scratch)

Every row is `apply` mode unless the Step column says dry/verify. `blockers=` has a leading space in the scripts' output (`blockers= restore_point`); the table keeps the observed word. A `dry` run returns **exit 0** with `DRY_NOT_READY` when blockers exist (R1, R4, P3, G3 are examples); the refusal exit code appears on `apply`.

| ID | Condition / injection | Step | Exit | Observed |
|---|---|---|---|---|
| F01 | `KX_ENV=prod` (alternate scratch lib) | snapshot dry | 2 | `refused: not the TEST host` |
| F02 | `KX_DB_MODE=container` (alternate scratch lib) | snapshot dry | 2 | `refused: not a host-mode database` |
| F03 | mode `bogus` on each of snapshot, freeze, write-env, remove-env (4 invocations) | each | 2 | `refused: unknown mode` |
| F04 | `kiorly_marketplace` renamed away (DB missing) | snapshot dry | 2 | `refused: database kiorly_marketplace does not exist` |
| F05 | PATH `df` shim reports 900000 KiB available (< 8 GiB) | snapshot dry | 7 | `refused: root disk free 0 GiB, need 8` |
| F06 | PATH `df` shim prints unparseable text | snapshot dry | 8 | `refused: free disk could not be read` |
| F07 | host deploy lock held by another `flock` process | snapshot dry | 75 | `refused: a deploy is running (host lock held)` |
| F08 | `snapshot verify` with an empty state dir | snapshot verify | 9 | `snapshot_verify=NO_MARKER` |
| F09 | one byte appended to the stored dump | snapshot verify | 9 | `snapshot_verify=MISMATCH`; F09b after restoring the byte → exit 0 `MATCH` |
| F10 | no `snapshot.ok` (fresh empty state dir) | freeze apply | 9 | `switch_freeze=REFUSED blockers= restore_point`; `no snapshot.ok`; no `freeze.state` written |
| F11 | `snapshot.ok` with `verified_utc` 5 hours old (synthetic state) | freeze apply | 9 | `switch_freeze=REFUSED blockers= restore_point`; `older than 14400s: take a new snapshot` |
| F12 | `/opt/kx/env/marketplace-split.env` exists (placeholder) | freeze apply | 7 | `switch_freeze=REFUSED blockers= env_file_absent`; `marketplace-split.env exists: rollback path is remove-env` |
| F13 | shared copy moving: update `platform."KvState"."updatedAt"` between the two watermark reads | freeze apply | 10 | `switch_freeze=REFUSED blockers= shared_copy_quiet`; `watermark moved: a writer is still active on the shared copy`; `freeze.state` unchanged |
| F14 | `docker inspect` shim error (`sim_inspect_error`) | freeze apply | 12 | `switch_freeze=REFUSED blockers= container_status`; `the Marketplace container state cannot be read: it cannot be shown to be stopped` |
| F15 | host deploy lock held | freeze apply | 75 | `switch_freeze=REFUSED blockers= no_deploy_running`; `freeze.state` unchanged |
| F16 | snapshot present but no `freeze.state` (fresh state dir) | write-env apply | 9 | `switch_write_env=REFUSED blockers= freeze_recorded`; env **not** written |
| F17 | env file already exists | write-env apply | 7 | `switch_write_env=REFUSED blockers= env_file_absent` |
| F18 | emulated container state `running`, env absent | write-env apply | 8 | `switch_write_env=REFUSED blockers= marketplace_stopped`; env **not** written |
| F19 | scratch bag has a deliberately wrong runtime password | write-env apply | 5 | `switch_write_env=REFUSED blockers= runtime_login`; `runtime role cannot log in: psql: error: connection to server at "postgres" (127.0.0.1),`; env **not** written |
| F20 | scratch bag `{}` (key absent) | write-env apply | 5 | `switch_write_env=REFUSED blockers= runtime_login`; `postgres bag has no kiorly_marketplace_runtime_password`; env **not** written |
| F21 | `kiorly_marketplace` replaced by an empty database (schema/tables gone, CONNECT granted) | write-env apply | 6 | `switch_write_env=REFUSED blockers= tables_present`; `kiorly_marketplace has no tables: B2 copy not done`; env **not** written; database restored, 315 tables |
| F22 | env written, container `created`, one byte appended to the stored dump | remove-env apply | 9 | `switch_remove_env=REFUSED blockers= dump_hash`; env kept; F22c after restoring the dump → exit 0 `APPLIED` |
| F23 | env written, container `created`, host lock held | remove-env apply | 75 | `switch_remove_env=REFUSED blockers= no_deploy_running`; env kept; F23c after lock release → exit 0 `APPLIED` |
| F24 | env written, `docker inspect` shim error | remove-env apply | 11 | `switch_remove_env=REFUSED blockers= replay_needed`; `the container state is unknown or missing: it cannot be shown that it never ran on the file`; env kept; F24c after inspect restored → exit 0 `APPLIED` |
| F25 | env written, container `exited` after the write, `replay-verify.pass` dated **before** `FinishedAt` (synthetic timestamps) | remove-env apply | 11 | `switch_remove_env=REFUSED blockers= replay_needed`; F25c with the marker dated after `FinishedAt` → exit 0 `APPLIED` |

Not separately invoked: unknown sub-command/parameter outside the allow-list (Terraform `allowedPattern` and the `case` guard cover it; the `bogus` mode rows above exercise the scripts' own guard). No case returned a wrong exit code or wrote the env file on a refusal.

Timed refusal battery: 31 invocations + controls, **78.65 s total**; `freeze` refusals each cost about 12.7 to 13.2 s because the two watermark reads and the fixed 10 s wait run before the decision (the quiet proof is not skipped for a doomed freeze).

## 8. Findings

### F-1 (safety-relevant, narrow window) — same-second release bypasses the replay gate in `remove-env`

Evidence from the first rollback run (preserved session scratch `rollback_runA.out` and `runA/switch-state/env.state`):

| Item | Value |
|---|---|
| `write-env apply` (`env.state`) | `written_utc=2026-12-28 14:08:56` |
| emulated release start (`docker inspect .State.StartedAt`) | `2026-12-28T14:08:56.523191884Z` |
| stop (`FinishedAt`) | about `2026-12-28 14:09:06` |
| `remove-env` dry after the stop | `check replay_needed: PASS (the container has not started since the file was written)`; `switch_remove_env=DRY_READY` |
| `remove-env apply` | **exit 0**, `switch_remove_env=APPLIED`, env file absent — **no `replay-verify.pass` existed yet** (the harness wrote one afterwards, R6) |

Cause (CODE-READ): `write-env.sh:38-39` stores `written_utc` as `date -u '+%Y-%m-%d %H:%M:%S'` (whole seconds); `lib.sh:45` `epoch()` runs `date -u -d "$1" +%s`, truncating the sub-second `StartedAt` to seconds; `remove-env.sh:25` tests `[ "$se" -gt "$we" ]` and the `else` branch treats `se <= we` as "the container has not started since the file was written". When `StartedAt` falls in the same second as `written_utc`, both epochs are equal, the replay check is skipped, and rollback applies even though the container ran after the env was written. In the final primary run the release started at `14:13:02.068165761Z` against `written_utc=14:13:01`, and the gate correctly refused with exit 11 (R4/R5) — both outcomes were reproduced. Impact: an automated or very fast release that starts in the same wall-clock second as `write-env` would be rolled back without a verified replay; rows written in that interval would be lost. Not fixed in this docs-only row. Suggested direction: store and compare sub-second UTC timestamps (and/or treat `se == we` as "started"), with a fixture covering the boundary.

### F-2 (evidence precision) — watermark stored and printed as a date only

`freeze` final state: `last_write_watermark_utc=2026-12-28`; log: `check shared_copy_quiet: PASS (watermark 2026-12-28 unchanged over 10 s)` and `last_write_watermark_utc=2026-12-28`. The actual maximum `updatedAt` in the seeded shared tables was `2026-12-28 10:00:00` (timestamp(3), `.000`). Cause (CODE-READ): `freeze.sh:24,36,38` use `${w1%% *}` / `${w2%% *}`, which removes from the first space to the end (longest suffix) and leaves the first word (the date). The quietness comparison itself uses the full `$w1`/`$w2` strings and passed on a still copy and refused on a moving copy (F13). Effect: `freeze.state` and the log cannot show the time of the last write or distinguish same-day movements; the evidence of the watermark is weaker than intended. `${w2% *}` would drop only ` skipped=N` and keep the timestamp. Not fixed here.

### F-3 (cosmetic) — running container described as "unknown or missing"

While the emulated Marketplace container state is `running`, `remove-env` fails both `marketplace_stopped` (exit 8) and `replay_needed`, the latter with "the container state is unknown or missing: it cannot be shown that it never ran on the file". The refusal is correct and the exit code stays 8; only the wording is misleading (`remove-env.sh:20-41` has no `running` arm for the replay row). No safety effect.

### Confirmed working (not findings)

- Real runtime auth fails closed on wrong password (F19) and on an absent bag key (F20); no env file is written.
- `write-env` wrote only the five expected names, mode 600, role/database checked from the written URL, and a real connection from the file worked. Re-running while running or with env existing refuses and leaves the file untouched.
- `freeze` never writes `freeze.state` and never stops anything on a refusal (F13 freeze.state mtime/size unchanged; F15 unchanged); with the container absent it passes without a stop and records `source_tables_skipped=0`; with the container running it would stop only the dormant Marketplace container, not `platform-api` (the code stops `$MP` only; in our run the container was absent at S5 so no stop was exercised).
- `remove-env` never wrote to the database in rollback; the R10 hashes prove the shared `platform` schema and rows and the target data were unchanged; the pre-switch dump was kept after successful rollback (0600, 1,784,103 bytes).
- Q-228 G8 absent-container path: real `pg_dump --data-only` of `kiorly_marketplace`, `strip_restrict`, sha256 equal to `snapshot.ok.data_only_sha256` → `DRY_READY` / `APPLIED`; with one synthetic row added → `REFUSED replay_needed` exit 11; after removing it the hash returned exactly and apply succeeded.
- `verify` is read-only and returned `DONE` with exit 0 even with no env file (G10 context) or a stopped container (R9).

## 9. Limits and non-claims

- **Not C8 evidence, not any criterion.** No record was created, validated, registered or entered in the manifest; no criterion is marked MET; C8 stays NOT MET. The manifest and `evidence/` are untouched by this change.
- **No TEST, LIVE, shared database or AWS.** The only PostgreSQL server was the throwaway container on loopback; no shared workspace database container (`kiorly-clinics-management-postgres-1` or any other) was connected to, inspected or changed; no TEST/LIVE credential, SSM document, Terraform apply, AWS API or network call was used. The workstation's Docker daemon only started/copied into/removed the labelled scratch container.
- **What the scratch cannot prove:** the real Marketplace image boot or health 200 (here shim), the real compose profile release and container naming, the Pay-owner eight-operation preflight, the `*_MARKETPLACE_SERVE=false` edge default, real TEST disk/memory/coreutils/pg_dump versions, SSM concatenation quirks, SSM T-11 permission coverage, real host lock contention, real data volume/RTO. Those stay UNVERIFIED.
- Timings are warm scratch-workstation figures dominated by the fixed 10 s sleep and the 122-table watermark scan; they are for ordering/shape only and are not a TEST host measurement or an RTO.
- Findings F-1 to F-3 are recorded, not fixed: this row is docs only. No script, manifest, gate, workflow, flag or code was changed.

## 10. Reproducibility (harness was session scratch only, not committed)

Harness location: `/tmp/q499-b3-deepseek` on the author's workstation and `/opt/q499` inside the throwaway container; container, network attachment, volume-free data dir and harness files were removed after the run. What a reviewer would need to repeat it:

1. `docker run -d --name q499-b3-deepseek-pg --label kiorly.owner=deepseek --label kiorly.purpose=q499-b3-rehearsal -e POSTGRES_PASSWORD=<random> postgres:16-alpine postgres -c listen_addresses=127.0.0.1`; inside it `apk add --no-cache jq coreutils util-linux`, then disconnect it from every Docker network and confirm only `lo` remains; no `-p` publish.
2. Set `pg_hba.conf`: keep local-socket `trust` for `postgres`, set loopback TCP to `scram-sha-256`; append `127.0.0.1 postgres` to `/etc/hosts` inside the container; create role `kiorly_marketplace_runtime` LOGIN with a random password stored only in the 0600 scratch bag.
3. Apply the two Marketplace baseline SQL files to `platform`; `CREATE DATABASE kiorly_marketplace TEMPLATE platform`; grant CONNECT/USAGE/DML to the runtime role; insert the three synthetic rows in both databases.
4. Render the six scripts as in section 2 (`lib + "\n" + script`, trim, replace `{{mode}}`); write the scratch fake `kx-lib.sh` and the 4-branch `docker` shim (inspect/stop/exec/printenv/readiness) described in section 3; `chmod 700` state dir and `chmod 600` files as the scripts do.
5. Run the steps in the order S1 to S9, R1 to R10, P1 to P5, G1 to G10, F01 to F25, timing each `bash rendered/<doc>` around `date +%s%N`, with the fixture injections named in the tables. A release must be at least one wall-clock second after `written_utc` to exercise the intended replay path; the same-second variant is F-1.

No secrets, URLs, row values or real identifiers are in this document; hashes and counts are of scratch-only objects.
