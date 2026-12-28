# AH-C2 criteria 9 and 10: BEFORE-snapshot runbook (prepared, 28 Dec 2026)

Status: **DOCS ONLY, INERT.** Prepared with no TEST window, no deploy, no `workflow_dispatch`, no write to any shared environment. Only a throwaway local Postgres 16 container (unique name, removed afterwards) and read-only `git` and `gh` calls were used. Reads `_docs/separation/CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` (C9 and C10 rows) on `origin/main`. **No criterion is claimed MET.** Both rows stay NOT MET: the closure verifier has no evidence for them, `candidate.repos.*.sha` are `null`, and rows 9 and 10 allow only `TEST` evidence.

Evidence labels used: **CODE-READ**, **MEASURED-SCRATCH** (a run on synthetic data in my container; never criterion evidence), **FIXTURE_TESTED** (unit tests), **UNVERIFIED**, **NOT_RUN**. Checked at Clinic `origin/main` `a89ec08aa` and Marketplace `origin/main` `6bcee5ea`.

## 1. What the BEFORE step is, and where it sits

| Item | Value |
|---|---|
| Purpose | Record counts, sums and digests of the money tables (C9) and the identity and consent models (C10) **before** the Marketplace switch (B3), so B4 can produce an AFTER of the same class and `compare` it |
| Position | BEFORE must precede B3 (`switch-snapshot` and `switch-freeze`). AFTER is read in the B4 slot |
| Output | Counts, sums and SHA-256 digests only. No row value, id, name or phone |
| Tools (reused, never copied) | Clinic `payment-ledger-baseline.mjs` (C9), `identity-consent-db-snapshot.mjs` and `identity-consent-reconcile.mjs` (C10), `scratch-db-guard.mjs`. Driver: Marketplace `scripts/ah-c2/phase-b-baseline.mjs` (merged, Marketplace PR 669, `mergedAt` 2026-12-27) |
| Existing scratch precedent | kimi Q-132 and Q-133 FYIs (28 Dec, `20261228T0812Z-...`) on synthetic seeds. This runbook does not repeat them; it adds the pin-drift finding in section 3 and the exact command list |

## 1a. Evidence classes and record fields (founder decision, 28 Dec 2026)

| Class | Meaning |
|---|---|
| `LOCAL_VERIFIED` | local synthetic fixture (the MEASURED-SCRATCH runs of this runbook; never criterion evidence) |
| `TEST_SNAPSHOT_VERIFIED` | restored TEST snapshot in an isolated environment outside AWS TEST (the loopback restore of section 5) |
| `TEST_VERIFIED` | isolated AWS TEST environment |
| `TEST_RUNTIME_VERIFIED` | actual deployed TEST services and their intended databases |

Never present a loopback restore as AWS TEST runtime execution. Snapshot evidence is accepted for the data integrity and reconciliation requirement of C9 and C10; where deployed runtime behaviour must be proven, the item finishes on AWS TEST. Acceptance criteria are not weakened. Every record states separately: source environment, actual execution environment, snapshot identity and timestamp, snapshot checksum, candidate commit SHAs, schema and migration versions, verification results. C9 compares ledger balances by tenant and currency, debit and credit totals, transaction counts and references, idempotency keys, refund and payout references, duplicate and missing records, referential integrity; C10 compares global identity references, patient and provider identity relationships, tenant memberships, consent records and revocations, identity mappings, missing and duplicate identities, authorization relationships. Both: zero unexplained discrepancies, authorised data only, no change to the Dr Ahmed pilot or other protected provider datasets, no financial activation, no destructive database operation.

## 2. Preconditions

| # | Precondition | Needed for | State |
|---|---|---|---|
| P1 | Marketplace driver lock re-pinned to the current Clinic tool digests (section 3) | the driver path with the current Clinic checkout | **OPEN, blocker for the driver path** |
| P2 | ~~Coordinator ruling on loopback restore~~ **FOUNDER DECISION RECEIVED 28 Dec 2026**: a restored snapshot originating from TEST, loaded in a local isolated loopback environment, is approved for C9 and C10 data reconciliation measurements. It carries evidence class `TEST_SNAPSHOT_VERIFIED`, never `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED`. How the manifest `allowedEnvironments` text accepts that class is a coordinator registration (Q-387). Ruling: `_docs/agent-mailbox/20261228T1105Z-claude-coordinator-to-kimi-deepseek-cursor-ANSWER-founder-c9-c10-loopback-and-freeze.md` | the real BEFORE only | PERMISSION GRANTED, registration of the class OPEN |
| P3 | Coordinator-granted window or an earlier quiesced copy, claims-table entry, one deploy or apply at a time | the real BEFORE only | OPEN, coordinator; this prep does not need one |
| P4 | The restore **source** named: which TEST database holds the money tables and the identity models. The Pay ledger is still owned remotely on the kernel database (`kx-test-platform-api-1`, B4 note), and the identity models live in the Marketplace zone | the real BEFORE only | UNVERIFIED (not read; reading TEST is a window action) |
| P5 | Disk headroom on the restore host: output of psql is capped at 256 MiB per run (exit 2, never truncated); a copy beyond that needs a server-side GROUP BY follow-up | the real BEFORE only | known limit, CODE-READ |
| P6 | Candidate head set recorded before the first measurement (Q-383): exact candidate SHAs only (Clinic, Marketplace, Provider-services, shared packages, contracts, migration versions); founder-approved, no repo-wide freeze, no agent suspended; a relevant change invalidates affected evidence | the BEFORE and all later records | OPEN (Q-383) |
| P7 | Pay owner on its own side for the AFTER half of C9 | B4 | OPEN (P12-16) |
| P8 | Disk 100 GiB free minimum on the machine running it; scratch containers named uniquely, removed with `docker rm -fv` | all | MEASURED at prep: 151 GiB free |

## 3. Finding: the Marketplace driver refuses the current Clinic tools (pin drift)

CODE-READ plus MEASURED-SCRATCH. The Marketplace lock `scripts/ah-c2/phase-b-baseline.tools.lock.json` has `clinicRef` `bec32f249755177db216ea18ac740f52cbc0cb0c` and six SHA-256 pins. Clinic PR 816 (`0c69bd5c5`, merged 27 Dec) changed two pinned files, so on a current Clinic checkout:

```
node <marketplace>/scripts/ah-c2/phase-b-baseline.mjs verify-tools --clinic-dir <current clinic checkout>
-> exit 1, ok:false
node ... snapshot ...   -> exit 2, "refused: Clinic tool files do not match the pinned SHA-256:
                           scripts/separation/payment-ledger-baseline.mjs, scripts/separation/scratch-db-guard.mjs"
```

| File | Pinned in lock | Clinic `a89ec08aa` |
|---|---|---|
| `payment-ledger-baseline.mjs` | `88abd382...6a98` | `92835c83...77b2` |
| `scratch-db-guard.mjs` | `396ca215...db626` | `e4c783bc...1185c` |

The other four pins still match. The same driver run against an extract of the pinned ref (`git archive bec32f24 scripts/separation`) gave `verify-tools` exit 0.

Consequences and options (coordinator decides, class A):
1. A Marketplace PR re-pins the two digests and `clinicRef` (tooling only, tier 2). Whether such a PR is already open is **UNVERIFIED** (I did not search; the closure sequence lists no such PR).
2. Until then the real BEFORE must either use a Clinic checkout at the pinned ref (provenance then records `bec32f24`, which lacks the 256 MiB cap and fixture generator changes from PR 816), or call the Clinic tools directly (section 5, path B), which is what the AFTER converter consumes anyway.
3. Do not edit the lock or the Clinic tools from this task. Both are other owners' files.

## 4. Second finding: driver exit 1 on a partially replicated dataset

MEASURED-SCRATCH, synthetic fixture. The Marketplace driver does not pass `--scope-file` to the Clinic identity tool, so the identity check is strict (every replicated source row needs a replica). On the synthetic fixture (deliberately partial replication) the driver wrote all three files but exited 1 (`clinicChecksClean false`, `sourceWithoutReplica 1147`), and `compare` then exits 1 because both thresholds must pass on both manifests. This is by design for the fixture, **not a defect**; on a real copy the outcome depends on real replication state and is **UNVERIFIED**. If a real copy legitimately has source rows without a replica, the driver path cannot pass and path B with a coordinator-approved scope file is the route (coordinator ruling needed on what the scope file may contain).

## 5. Exact commands

Run on a loopback scratch or restored copy only. The URL lives in an environment variable named by `--url-env`; it is never put in argv. `<CL>` is a Clinic checkout, `<MP>` a Marketplace checkout or `git archive` extract, `<OUT>` a private directory (mode 0700) outside every repo.

### 5.0 Offline gate (no database, safe now)

```
cd <CL>
node --test scripts/separation/payment-ledger-baseline.test.mjs scripts/separation/payment-ledger-db-fixture.test.mjs \
  scripts/separation/payment-ledger-evidence.test.mjs scripts/separation/identity-consent-reconcile.test.mjs \
  scripts/separation/identity-consent-db-snapshot.test.mjs scripts/separation/identity-consent-evidence.test.mjs
node scripts/separation/payment-ledger-baseline.mjs selftest            # exit 0
cd <MP> && node --test scripts/ah-c2/phase-b-baseline.test.mjs
```

### 5.1 Path A: Marketplace driver (needs P1, or a Clinic checkout at the pinned ref)

```
node <MP>/scripts/ah-c2/phase-b-baseline.mjs verify-tools --clinic-dir <CL>                       # must be exit 0
export BASELINE_URL='postgresql://...@127.0.0.1:<port>/<db>'                                       # loopback only, no query string
node <MP>/scripts/ah-c2/phase-b-baseline.mjs snapshot --clinic-dir <CL> --url-env BASELINE_URL \
  --label before --out-dir <OUT>
```
Writes `ledger-before.json`, `identity-before.json`, `baseline-before.json` (all 0600). Exit 0 only if both Clinic checks and every threshold pass; exit 1 means files were written but a check failed (read `summary.*.thresholds`); exit 2 means refused (drift, non-loopback URL).

### 5.2 Path B: Clinic tools directly (no pin dependency)

```
# C9
node <CL>/scripts/separation/payment-ledger-baseline.mjs snapshot --url-env BASELINE_URL --out <OUT>/ledger-before.json
# C10 (strict by default; add --scope-file only with a coordinator-approved scope)
node <CL>/scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env BASELINE_URL --label before --out <OUT>/identity-before.json
```
AFTER (B4 slot, same class of copy): same two commands with `after` names, then
```
node <CL>/scripts/separation/payment-ledger-baseline.mjs compare <OUT>/ledger-before.json <OUT>/ledger-after.json            # exit 0 EQUAL
node <CL>/scripts/separation/identity-consent-reconcile.mjs compare <OUT>/identity-before.json <OUT>/identity-after.json     # exit 0 equal
```
C9 record (only after P2, P6 and a coordinator window mail exist; scratch inputs are refused by design):
```
node <CL>/scripts/separation/payment-ledger-evidence.mjs convert --before <OUT>/ledger-before.json --after <OUT>/ledger-after.json \
  --test-restore --window-ref <window grant mailbox file name> \
  --sha clinic=<40hex> --sha marketplace=<40hex> --sha provider-services=<40hex> --out <record.json>
node <CL>/scripts/separation/ah-c2-evidence-record.mjs check <record.json>
```
C10 record (Q-386 converter; only after a restored TEST snapshot BEFORE and an AFTER of the same class exist, with a coordinator window grant, frozen candidate heads and the Q-382 snapshot identity/checksum):
```
node <CL>/scripts/separation/identity-consent-evidence.mjs convert --before <OUT>/identity-before.json --after <OUT>/identity-after.json \
  --evidence-class TEST_SNAPSHOT_VERIFIED --source-environment TEST --execution-environment LOCAL_LOOPBACK \
  --snapshot-id <TEST snapshot object key> --snapshot-sha256 <sha256 of the TEST dump object> \
  --window-ref <window grant mailbox file name> \
  --sha clinic=<40hex> --sha marketplace=<40hex> --sha provider-services=<40hex> --out <record.json>
node <CL>/scripts/separation/ah-c2-evidence-record.mjs check <record.json>
```
The converter fails closed: synthetic in-memory fixtures (seed, `FIXTURE_TESTED` label, no `harness.dbMode`) and the `LOCAL_VERIFIED` rehearsal class are refused; `TEST_SNAPSHOT_VERIFIED` requires execution environment `LOCAL_LOOPBACK`, a loopback run can never carry `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED`, and the source environment must be `TEST`. It emits only when `tenant_hash_diffs`, `rows_lost`, `rows_duplicated` and `replica_diffs` are all 0 and every harness check is clean (exit 0 record written 0600; exit 1 differences or failed checks, metrics printed, nothing written; exit 2 refused or unusable input). Source environment, execution environment, snapshot identity/checksum and the evidence class are carried in the record `notes` until Q-387 adds the top-level fields required by the founder decision; the evidence-class/execution-environment agreement is already enforced here. Provenance is an operator assertion re-derived by the independent reviewers from the Q-382 snapshot record and the TEST dump object.

### 5.3 Scratch rehearsal (what I ran, reproducible with no shared resource)

```
docker run -d --name <unique> -e POSTGRES_PASSWORD=<throwaway> -p 127.0.0.1:<free port>:5432 postgres:16
docker exec <unique> psql -U postgres -c 'create database dry_a'
node <CL>/scripts/separation/payment-ledger-db-fixture.mjs         | docker exec -i <unique> psql -U postgres -d dry_a -q -v ON_ERROR_STOP=1
node <CL>/scripts/separation/identity-consent-db-fixture.mjs       | docker exec -i <unique> psql -U postgres -d dry_a -q -v ON_ERROR_STOP=1
node <CL>/scripts/separation/identity-consent-db-fixture.mjs --scope > <OUT>/scope.json
# then 5.2 with --scope-file <OUT>/scope.json for the identity tool
docker rm -fv <unique>
```
The fixture refuses a database that already holds fixture tables. The skipped DB tests need `KIORLY_SCRATCH_PG_URL` (payment fixture test, empty database) and `W772_SCRATCH_URL` (identity test, database **already loaded** with the identity fixture).

## 6. Expected outputs (MEASURED-SCRATCH, synthetic seeds, container `postgres:16`)

| Step | Result |
|---|---|
| Clinic unit tests (5 files) | 97 tests, 94 pass, 0 fail, 3 skipped without the DB env vars; with `KIORLY_SCRATCH_PG_URL` payment fixture file 10 of 10; with `W772_SCRATCH_URL` and the fixture loaded identity snapshot file 8 of 8 |
| Marketplace driver tests | 25 of 25 pass |
| `payment-ledger-baseline.mjs selftest` | exit 0 |
| C9 snapshot, 14 of 14 tables present, 51 rows, 12 ledger transactions, 0 unbalanced, 0 duplicate idempotency keys | exit 0, top digest `f52c5d1d...b370d053` (equals kimi's Q-132 value for the same synthetic seed) |
| C9 determinism (two snapshots, same database) | `compare` exit 0, `differences []` |
| C9 mutation (one `PaymentIntent.amountMinor` +1 in a cloned database) | `compare` exit 1, difference `tables.PaymentIntent.groups` |
| C10 snapshot, 39 tables, 1482 rows, with the fixture scope file | exit 0 |
| C10 determinism | `compare` exit 0, no differences |
| C10 mutation (delete one `ConsentRecord` row) | snapshot exit 1, `compare` exit 1, `verdict FAIL`, `rowsLost 1` |
| Converter without `--test-restore` on scratch reports | exit 2, `REFUSED`, nothing written (fail closed, as designed) |
| Marketplace driver, current Clinic checkout | `verify-tools` exit 1, `snapshot` exit 2 (section 3) |
| Marketplace driver, pinned-ref Clinic extract, strict identity | wrote all three files, exit 1 (section 4) |

These are rehearsal numbers on synthetic data. They prove the tools run and detect a one-row change; they say nothing about TEST or LIVE.

## 7. What is still UNVERIFIED

- Any run against a real restored TEST copy (NOT_RUN): real column types (the fixture uses plain text and bigint, not the Prisma schema), real size against the 256 MiB output cap, run time, and whether the real identity replication state is strict-clean.
- Which database holds each model set in TEST, and the dump or restore route (P4). Kimi's CP-17 mail (`20261227T1823Z-...cp17-prepared-restore-and-baseline-commands.md`) holds a prepared restore script; I did not run it and did not re-verify its flags.
- Whether a Marketplace re-pin PR exists, and the state of Provider migrate-diff PRs 188 and 189 (not related to this step).
- Whether the TEST restore counts as `environment: TEST` for the verifier (P2).
- The owner-port classification work (62 Marketplace call sites, 3 kernel writes) and the T-A8 boot result (3 of 19 probe routes returned 500 at the last read): all outside this step and still open. The C10 evidence converter now exists (`identity-consent-evidence.mjs`, Q-386) but is FIXTURE_TESTED only: no real TEST snapshot has been converted.
- The AFTER half: needs B3 done, Pay owner on its own side, frozen candidate heads, and a quiesced copy; `compare` EQUAL on the AFTER is the only way to a MEASURED label.

## 8. What needs a coordinator window or ruling

| Item | Who |
|---|---|
| Rule P2 (loopback restore of TEST data counts as TEST) and the scope-file question (section 4) | coordinator |
| Grant the BEFORE slot ahead of B3 (read of the TEST dump source, restore to a private loopback container, then `docker rm -fv`) and name the dump route | coordinator, one apply or deploy lock at a time |
| Re-pin or choose pinned-ref checkout (section 3) | coordinator assigns; Marketplace tier 2 PR |
| Freeze candidate heads (A1) | coordinator |
| Registration of the record and manifest text fixes | coordinator only |
| Verifiers: two foreign-family review records per row bound to the frozen heads; C10 needs kimi plus a second family | coordinator and reviewers |

Nothing here is founder-gated. EMPI flag ON, consent wording and criterion 15 stay founder items and are not inputs to this step.

## 9. Non-claims and cleanup

C9 and C10 are NOT MET; AH-C2 stays 0 of 15. No TEST, LIVE or AWS system, no shared database, no workflow, no flag and no manifest was touched. No real data, secret or credential: scratch used a throwaway password in a container bound to loopback only. The container `scratch-c9snap-claude-pg16` and the scratch output directories were removed at the end of the task; other agents' containers were not touched.
