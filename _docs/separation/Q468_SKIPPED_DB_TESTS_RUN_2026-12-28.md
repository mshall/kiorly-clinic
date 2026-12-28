# Q-468: the 76 skipped database-backed separation tests, run on scratch PostgreSQL 16 (2026-12-28)

Evidence label: **MEASURED-SCRATCH** (synthetic data only; no TEST, no LIVE, no AWS). Author: cursor.

## Result

- Before: `node --test scripts/separation/*.test.mjs` at base `039ede8c2ef16e03bbde80b02e504a22088a12e6` gives 1122 tests, 1046 pass, 0 fail, **76 skipped** (same counts as the row measurement at `04341db03`).
- Run for real: **76 of 76** previously skipped tests ran, in 12 files. **75 passed, 1 failed** at base.
- The one real failure (rolecheck-matrix scratch test, a mutation reported as SURVIVED) is fixed red-first in Clinic PR 933 (https://github.com/mshall/kiorly-clinic/pull/933) (`cursor/q468-separation-db-tests`): commit `4af50e91c` (red test), commit `eef646c93` (fix). At the fix head the same file is 36/36 on real scratch PostgreSQL.
- Default run at the fix head (no environment variables): 1123 tests (one new offline test), 1047 pass, 0 fail, 76 skipped. No skip guard, assertion or threshold was removed or weakened.

## Per-file table

| File | Skipped before | Now run | Pass | Fail | Notes |
|---|---:|---:|---:|---:|---|
| `p5a-quarantine.test.mjs` | 46 | 46 | 46 | 0 | run inside the scratch container (needs GNU flock and bash >= 4) |
| `marketplacesplit-b1-docs.test.mjs` | 7 | 7 | 7 | 0 | |
| `vertical-booking-p5-parity.test.mjs` | 6 | 6 | 6 | 0 | |
| `q322-dbname-followups.test.mjs` | 6 | 6 | 6 | 0 | not database-backed: needs bash >= 4; run inside the scratch container |
| `marketplacesplit-b2-docs.test.mjs` | 3 | 3 | 3 | 0 | |
| `identity-consent-db-snapshot.test.mjs` | 2 | 2 | 2 | 0 | |
| `marketplacesplit-b3-docs.test.mjs` | 1 | 1 | 1 | 0 | real `pg_dump` 16.16 restrict token |
| `payment-ledger-db-fixture.test.mjs` | 1 | 1 | 1 | 0 | |
| `providersplit-roles-apply.test.mjs` | 1 | 1 | 1 | 0 | starts its own postgres:16 container |
| `rolecheck-matrix.test.mjs` | 1 | 1 | 0 (1 at fix head) | 1 (0 at fix head) | starts its own postgres:18 containers; failure below |
| `scratch-db-guard.test.mjs` | 1 | 1 | 1 | 0 | |
| `vertical-booking-p5-migration-lint.test.mjs` | 1 | 1 | 1 | 0 | |
| **Total** | **76** | **76** | **75 (76 at fix head)** | **1 (0 at fix head)** | |

Whole-file counts in the run (including the tests that always run): every file 0 fail, except `rolecheck-matrix.test.mjs` 35/36 at base and 36/36 at the fix head.

## Skip guards and the enabling environment (file:line at base `039ede8c2`)

| File | Guard (file:line) | Enabling environment used |
|---|---|---|
| `identity-consent-db-snapshot.test.mjs` | `:56`, `:66` `skip: !process.env.W772_SCRATCH_URL` | `W772_SCRATCH_URL=<local URL>/w772`, database loaded once with `node scripts/separation/identity-consent-db-fixture.mjs` (setup comment `:53-55`) |
| `scratch-db-guard.test.mjs` | `:47` `skip: !process.env.W772_SCRATCH_URL` | same `W772_SCRATCH_URL` |
| `payment-ledger-db-fixture.test.mjs` | `:88` `skip: !process.env.KIORLY_SCRATCH_PG_URL` | `KIORLY_SCRATCH_PG_URL=<local URL>/ledger` (empty database, `:87`) |
| `vertical-booking-p5-parity.test.mjs` | `:37` `W531_PG_URL_BASE` (default `127.0.0.1:55431`), `:39` `up`; guards `:46,53,56,64,70,77` `skip: !up` | `W531_PG_URL_BASE=<local base URL>`; empty databases `mp`, `pv` created first |
| `vertical-booking-p5-migration-lint.test.mjs` | `:36` `W531_PG_URL_BASE`, `:39` `up`; guard `:40` | same; empty database `shared` created first |
| `marketplacesplit-b1-docs.test.mjs` | `:176` `KX_TEST_PG_CONTAINER`, guard `:179` | `KX_TEST_PG_CONTAINER=cursor-q468-pg` (the test creates and drops its own objects) |
| `marketplacesplit-b2-docs.test.mjs` | `:632-633` `KX_TEST_PG_CONTAINER` (`realPg`) | same |
| `marketplacesplit-b3-docs.test.mjs` | `:382-383` `KX_TEST_PG_CONTAINER` | same |
| `p5a-quarantine.test.mjs` | `:18` `W566_PG_URL_BASE`, `:23` `up` (also `W566_PG_SCRATCH === 'yes'`, `psql` and `flock` on PATH), `:24` `skip` | `W566_PG_URL_BASE=<base URL inside the container>`, `W566_PG_SCRATCH=yes` (the test drops and recreates `platform`, `kiorly_provider`, `kiorly_marketplace` on the scratch server only) |
| `q322-dbname-followups.test.mjs` | `:67` `Q322_BASH` / bash >= 4 search, `:74` `bashSkip` | bash 5.2.37 of the scratch container (macOS `/bin/bash` is 3.2) |
| `rolecheck-matrix.test.mjs` | `:124` `skip: process.env.ROLECHECK_SCRATCH !== '1'` | `ROLECHECK_SCRATCH=1` (the tool starts its own throwaway postgres:18 containers) |
| `providersplit-roles-apply.test.mjs` | `:28` `skip: process.env.ROLECHECK_SCRATCH !== '1'` | `ROLECHECK_SCRATCH=1` (starts its own postgres:16 container) |

## Failure found and fixed

**`scripts/separation/rolecheck-matrix.test.mjs:124`** "scratch: the real roles pass and every mutation is killed", assertion at `:129`:
`foreign_reads_sample: ... platform: ... PASS MUTATION foreign_reads_sample SURVIVED (the matrix did not catch it)`, exit 1 instead of 0.

- Root cause: `MUTATIONS.foreign_reads_sample` (`scripts/separation/rolecheck-matrix.mjs:507`, comment "sweep cell class A must catch it", added by PR 902) grants SELECT on a sample table to a foreign runtime role. Only the per-table catalog sweep (class A) can see that, but `--scratch` and `--scratch-doc` only ran the sweep with an explicit `--sweep` (`:613`, `:622`), and the opt-in test calls `--scratch --mutate <m>`. In `--scratch-doc` the foreign login roles are created only with `--sweep` (`:561`), so that mutation could not even be applied there. The test is opt-in, so CI never ran it after PR 902.
- Measured before the fix: `--scratch --sweep` baseline PASS (provider 265 denials, marketplace and platform 99 each, 0 failures); `--scratch --sweep --mutate foreign_reads_sample` KILLED by exactly `t:kiorly_marketplace_runtime:Provider:SELECT(t)`.
- Red commit `4af50e91c`: new offline test in `rolecheck-sweep.test.mjs` (fails: `sweepWanted` not exported; 33/34) and a `--scratch --sweep` baseline assertion added to the scratch test, so a sweep kill is judged against a green sweep baseline.
- Fix commit `eef646c93`: `SWEEP_ONLY_MUTATIONS = ['foreign_reads_sample']` and `sweepWanted(argv)`; the sweep turns on for those mutations, every other run keeps `--sweep` exactly as given. Offline 34/34; `ROLECHECK_SCRATCH=1` 36/36 (7 scratch containers created and removed).

## Environment

- Scratch server: one container `cursor-q468-pg`, `postgres:16` digest `postgres@sha256:8c56a5f8982cf54400049fdfa1887ac6c3894f9a3c2e1c96646a69a7b9751084` (server 16.16, arm64), labels `kiorly.owner=cursor`, `kiorly.purpose=ci-scratch`, `kiorly.created`, `--tmpfs /var/lib/postgresql/data`, port bound to 127.0.0.1 only, random password per run (never printed or committed), removed with `docker rm -fv`.
- Containers the tests start themselves (`ROLECHECK_SCRATCH=1`): a temporary docker PATH shim outside the repo added the same labels, a tmpfs on the image's data volume path (`/var/lib/postgresql/data` for 16, `/var/lib/postgresql` for 18, which the tests already pass) and rewrote `rm -f` to `rm -fv`. postgres:18 digest `postgres@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579`. A first shim version also put a tmpfs on `/var/lib/postgresql/data` for postgres:18; the PG18 entrypoint refuses that mount, so that one run was an environment error, not a code failure, and is not counted.
- Host runs: Node v24.15.0, `psql`/`pg_dump` client 19.0 against server 16.16. `p5a-quarantine` and `q322-dbname-followups` ran inside the scratch container (bash 5.2.37, util-linux flock 2.41.5, psql 16.16) with the official Node v24.15.0 linux-arm64 binary (SHASUMS256 verified) and the tree from `git archive HEAD`; no host mount.
- Docker volumes: dangling volumes before 44, after 44; volumes created by this run 0, removed 0 (every container used tmpfs).

## Run commands (no secrets; `<pw>` and `<port>` were random per run)

```bash
docker run --rm -d --name cursor-q468-pg --label kiorly.owner=cursor --label kiorly.purpose=ci-scratch --label kiorly.created=$(date +%s) \
  --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=<pw> -p 127.0.0.1:<port>:5432 postgres:16
for d in w772 ledger mp pv shared; do docker exec cursor-q468-pg psql -U postgres -qc "create database $d"; done
node scripts/separation/identity-consent-db-fixture.mjs | docker exec -i cursor-q468-pg psql -U postgres -d w772 -q -v ON_ERROR_STOP=1
B=postgres://postgres:<pw>@127.0.0.1:<port>
export KX_TEST_PG_CONTAINER=cursor-q468-pg W772_SCRATCH_URL=$B/w772 KIORLY_SCRATCH_PG_URL=$B/ledger W531_PG_URL_BASE=$B ROLECHECK_SCRATCH=1
export PATH=<temp docker shim dir>:$PATH
for f in identity-consent-db-snapshot scratch-db-guard payment-ledger-db-fixture vertical-booking-p5-parity vertical-booking-p5-migration-lint \
         marketplacesplit-b1-docs marketplacesplit-b2-docs marketplacesplit-b3-docs providersplit-roles-apply rolecheck-matrix; do
  node --test --test-concurrency=1 --test-reporter=tap scripts/separation/$f.test.mjs
done
# inside the scratch container (Node binary copied in, tree from git archive HEAD into /w)
for f in q322-dbname-followups p5a-quarantine; do
  docker exec -w /w -e W566_PG_URL_BASE=postgres://postgres:<pw>@127.0.0.1:5432 -e W566_PG_SCRATCH=yes cursor-q468-pg \
    node --test --test-concurrency=1 --test-reporter=tap scripts/separation/$f.test.mjs
done
docker rm -fv cursor-q468-pg
```

## Non-claims

MEASURED-SCRATCH on a laptop scratch server only. No criterion is marked MET. Nothing ran on TEST or LIVE. The skip guards stay as they are: these tests still skip in CI unless the same environment is given.
