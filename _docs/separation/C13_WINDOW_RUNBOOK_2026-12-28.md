# C13 TEST read window runbook: restore the daily dumps, record the numbers (28 Dec 2026)

Status: **DRAFT, INERT.** A command list only. Nothing here was run against TEST, LIVE, AWS or any host. Executed ONLY by the coordinator or the host-role holder inside a window the coordinator grants (B1 to B3 for `kiorly_marketplace` are separate windows); an agent never self-grants and never runs this alone. Labels: CODE-READ, FIXTURE_TESTED (tools), UNVERIFIED (every host-side fact). No criterion is marked MET; no evidence is registered by this file. Public repo: no account ids, ARNs, hosts, bucket names or secrets; `<placeholders>` are filled by the window holder from the private record.

Covers readiness steps C13-2, C13-4 and C13-5 (`C13_C14_READINESS_2026-12-28.md` section 2.5). C13-1 (md5 in `restore-verify.mjs`) and the heads tool are in the same PR.

## 0. Preflight (all must hold, else do not start)

| # | Check | Command or proof | Stop if |
|---|---|---|---|
| P1 | The window is granted in writing by the coordinator (mailbox file or issue comment), naming the databases | the file name goes in the window log | no grant |
| P2 | Repo checkout on the TEST host at the candidate head, clean | `git -C <checkout> rev-parse HEAD` and `git -C <checkout> status --short` (must print nothing) | dirty, or head differs from the heads file |
| P3 | Tools present and green on this head | `node --test scripts/separation/restore-verify.test.mjs scripts/separation/restore-gate.test.mjs scripts/separation/restore-evidence.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/c13-collect-dryrun.test.mjs` | any failure |
| P4 | Disk and docker | `df -g /` at or above the host floor; `docker version`; image major equal to the dumps' target major | below floor, no docker |
| P5 | Scratch name is unused and private (no published port) | `docker ps -a --format '{{.Names}}'` shows no `c13-scratch-*` | name taken |
| P6 | Marketplace only: B1 to B3 done and `b2-verify view=restore` was green | the B4 postchecks record | not done: skip `kiorly_marketplace`, report `NOT_RUN` |

## 1. Read-only listing (C13-2), per database `platform`, `kiorly_provider`, `kiorly_marketplace`

Read-only: list and hash only, no write to the bucket, no download off the TEST host.

1. List `dumps/test/<db>/` (the host's read-only listing document or the read-only S3 role the coordinator names). Record the NEWEST daily object key as `objectRef`.
2. Hash the object on the host: `sha256sum <local copy on the TEST host>` or the object's recorded sha256 verified against the same bytes. Record `dumpSha256` (64 hex).
3. Gzip integrity: `gzip -t <file>` (exit 0).

Stop rules: an empty listing for a database = record `NOT_RUN: no daily dump` for it and continue with the others (never substitute an on-demand dump: `dumpKind` would not be `daily-uploaded` and the gate does not count it); a hash or `gzip -t` failure = stop that database, keep the output.

## 2. Restore and verify (C13-4), one database at a time

Use a fresh private scratch container per database (`docker run --rm` style; no published port; name `c13-scratch-<db>`), PostgreSQL major equal to the target.

```
START=$(date -u +%s.%N)
docker run -d --rm --name c13-scratch-<db> -e POSTGRES_PASSWORD=<scratch-only> postgres:<major>
# wait for: docker exec c13-scratch-<db> pg_isready -q
docker exec c13-scratch-<db> psql -U postgres -qc 'create database restored'
# create the roles the dump GRANTs to first (the missing-role failure is late and slow); then:
gunzip -c <dump file> | docker exec -i c13-scratch-<db> psql -U postgres -d restored -q -v ON_ERROR_STOP=1
node scripts/separation/restore-verify.mjs --dump <dump file> --container c13-scratch-<db> --db restored
END=$(date -u +%s.%N)
```

- `rtoSeconds` = `END - START` (restore start to `restore-verify` exit; container start included, so the figure is an upper bound of the restore itself). `measuredAtUtc` = the UTC time of `END`.
- `restore-verify` must print 7 `PASS` lines (6 count/constraint checks + `md5: per-table content digest`) and a `RESULT {...}` line. Copy `tables`, `rows` and `md5` from that `RESULT` line verbatim; copy the 7 check lines into `checks`.
- Exit 0 required. Exit 1 or 2 = record the failing lines, mark the database `FAIL`, do not retry with different data, keep the container for the coordinator only until the window ends.
- Cleanup, always: `docker rm -fv c13-scratch-<db>`; delete the local dump copy if the host rules require it.
- Nothing is written to any TEST database. Row contents never leave the host (the tool prints counts and digests only).

Record per database in `results.json` (shape read by `restore-gate.mjs`): `name` (`platform`, `kiorly_provider` or `kiorly_marketplace`, never an alias), `dumpKind: "daily-uploaded"`, `dumpSha256`, `objectRef`, `measuredAtUtc`, `skipped: 0`, `rtoSeconds`, `checks[]`, `tables`, `rows`, `md5`.

## 3. Rollback rehearsal (C13-5; needs B3 done for `kiorly_marketplace`)

Window-holder procedure on the TEST copy that B3 produced, using the B3 runbook documents (`AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md`, rollback pointer `switch-remove-env`):

1. Record the pre-state row counts of the rehearsal tables.
2. Inject at least 10 synthetic post-cutover writes (synthetic ids only, no real data).
3. Freeze, replay per the B3 rollback, count `lost` and `duplicated` against the injected ids.
4. Backup-only path: restore the last daily dump over the scratch copy and report the loss window as an integer number of the injected writes missing.
5. Record `rollback: { method: "freeze-and-replay", injectedWrites: <n >= 10>, lost: 0, duplicated: 0 }` and a second figure for `backup-only` in the window log (the gate takes one `method` per file; the coordinator names which one the file carries).

Stop rule: `lost` or `duplicated` above 0 for freeze-and-replay = FAIL, stop, report.

## 4. After the window (agents, offline, no TEST access)

1. Heads file (coordinator names the refs): `node scripts/separation/c13-heads.mjs --spec clinic=<dir>:<ref> --spec marketplace=<dir>:<ref> --spec provider-services=<dir>:<ref> --out heads.json` (reads git refs only).
2. `node scripts/separation/restore-gate.mjs eval results.json` (exit 0 only on `PASS_SCOPE`).
3. Add `meta: { environment: "TEST", shaSet: <heads> }` to `results.json`, then `node scripts/separation/restore-evidence.mjs --results results.json --heads heads.json --out _docs/separation/evidence/c13.json`; `ah-c2-evidence-record.mjs check`, dry-run `register`, `--write` only in a reviewed PR.
4. Two independent verifiers repeat section 2 on the same dump with their own sessions.

## 5. Rollback of the window itself

None needed: the only things created are private scratch containers, removed in section 2, and a local `results.json`. Nothing in TEST data, roles, bucket or config is written. If a container survives a crash: `docker rm -fv c13-scratch-<db>`.

## 6. Evidence file names (window log, private record)

`window-grant`, `listing-<db>.txt`, `restore-verify-<db>.txt` (full tool output), `results.json`, `restore-gate-eval.json`, `heads.json`, `evidence/c13.json`. Evidence labels only: MEASURED for section 2 and 3 numbers once run; until then NOT_RUN.
