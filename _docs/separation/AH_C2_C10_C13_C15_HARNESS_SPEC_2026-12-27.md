# AH-C2 harness specification for criteria 10, 13 and 15 (W772, 27 Dec 2026)

Status: **SPEC plus first scripts. Nothing here marks any criterion MET.** Labels: BUILT, FIXTURE_TESTED, MEASURED (a recorded local scratch run), SIMULATED, NOT_RUN, PROPOSAL, UNVERIFIED. No TEST, LIVE or AWS contact, no flag, no deploy, no real data, synthetic rows only. Builds on `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` (W639), `AH_C2_C10_IDENTITY_CONSENT_PROOF_PLAN_2026-12-27.md` and `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` section 6. Correction to the task brief: on `origin/main` the in-memory C10 core (`identity-consent-reconcile.mjs`, PR 753) and the C15 verifier skeleton (`ah-c2-verify.mjs`, PR 750) and `restore-verify.mjs` already exist; what was missing was the **database mode of C10**, the **numeric C13 evaluator** and the **C15 calibration**. Those are added here.

## 0. What this PR adds

| File | Criterion | Label |
|---|---|---|
| `scripts/separation/scratch-db-guard.mjs` (+ test) | 10, 13 | BUILT, FIXTURE_TESTED. Guard rules of PR 758: `postgres(ql)` scheme only, host `localhost`, `127.0.0.1` or `::1` only, no query string or fragment at all, no inherited `PG*` variable, one `READ ONLY REPEATABLE READ` transaction. PR 758 is open; this copy is to be merged into one module after 758 lands (UNVERIFIED who goes first) |
| `scripts/separation/identity-consent-db-snapshot.mjs` (+ test) | 10 | BUILT; MEASURED once on a throwaway PostgreSQL 18 container (section 1.3) |
| `scripts/separation/identity-consent-db-fixture.mjs` | 10 | BUILT. Prints SQL for the synthetic dataset so a reviewer can reproduce the scratch run |
| `scripts/separation/restore-gate.mjs` (+ test) | 13 | BUILT, FIXTURE_TESTED (12 of 12 expectations) |
| `scripts/separation/ah-c2-calibrate.mjs` (+ test) | 15 | BUILT, FIXTURE_TESTED; MEASURED once (section 3.2) |

Risk label: C10 database mode **4** (identity, consent; read-only on scratch), C13 evaluator **2**, C15 calibration **2**. Two independent reviews, one a different family from the author; the C10 reviewers also run the negative path (section 1.3) themselves.

## 1. Criterion 10: identity and consent integrity

### 1.1 Assertions (all numeric; run `compare before.json after.json`, exit 0 only when every line holds)

| # | Assertion | Threshold |
|---|---|---|
| A1 | model set equals the ownership fixture (30 PLATFORM, 5 MARKETPLACE, 3 PROVIDER = 38, plus `ReplicaRecord`) | missing 0, extra 0 (missing exits 2) |
| A2 | per table, per partition (`t:<tenant>` or `b:00` to `b:15`): row count and ordered digest, before equals after | differences 0; rows lost 0; rows duplicated 0 |
| A3 | effective consent per `(sub, purpose)` (latest by `createdAt`, `id`), digest per bucket; count of `granted=false` rows | differences 0; `grantedFalse` delta 0 |
| A4 | replica equality: payload digest and version per replicated source row | replica without source 0; source without replica 0 (strict, the default); payload mismatch 0; version mismatch 0; fields outside the replica contract 0 |
| A5 | orphans: link, mapping, consent, dependant rows without a subject; `CONSENT_REVOKED` links whose subject has an effective grant | 0 |
| A6 | duplicate primary keys | 0 |
| A7 | two runs on the same untouched copy | digest differences 0 |
| A8 | privacy: output file contains no subject id, phone, name | 0 matches (the tool refuses to write on a hit) |
| A9 | mutation suite on a scratch copy: delete a consent row, duplicate a mapping row, flip the latest `granted`, move a row to another tenant, remove a replica, change a replica payload | 6 of 6 turn `compare` red; 1 of 1 clean copy green |

### 1.2 Commands

```
# scratch only; the URL lives in an environment variable, never on the command line
node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env SCRATCH_URL --label before --out before.json
node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env SCRATCH_URL --label after  --out after.json
node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json
```

`--scope-file {Model:[ids]}` narrows A4 "source without replica" to those ids; it exists only for the synthetic fixture, where 12 of each model are replicated. On a restored copy leave it off (strict).

### 1.3 Results so far

| Run | Result | Label |
|---|---|---|
| unit tests, guard and database mode (no database) | 14 tests (3 of them need the scratch URL and are skipped in CI), 0 failures | FIXTURE_TESTED |
| synthetic dataset loaded into a throwaway PostgreSQL 18 container on `127.0.0.1` (39 tables), database snapshot vs in-memory snapshot of the same dataset | tables, effective consent and checks deep-equal; `compare` PASS | MEASURED (local scratch, synthetic) |
| A7 two loads of the fixture, two snapshots | `compare` exit 0 | MEASURED (local scratch, synthetic) |
| A9 six SQL mutations, each on a freshly reloaded copy | 6 of 6 `compare` exit 1; clean copy exit 0 | MEASURED (local scratch, synthetic) |
| server-side read-only: a `CREATE TABLE` in the guarded transaction | fails the script | MEASURED (local scratch) |

### 1.4 NOT_RUN and why

| Step | Why NOT_RUN | Needs |
|---|---|---|
| T10a: before-baseline on a restored scratch copy of the real `platform` dump (606 tables) | the restore of a real dump is a separate window; this PR touches no real dump; the fixture tables use `text`/`jsonb` columns, real Prisma column types (timestamps) are UNVERIFIED against the loader (digests are consistent run to run, equality with the in-memory path is only shown for the fixture) | coordinator-granted local restore of an existing dump, then the commands in 1.2 |
| T10b: dry split on scratch into three databases, identity and consent digests equal to T10a | the split copy (Phase B step) is not built | Phase B copy plan |
| T10d: on TEST after Phase B step B4, through the read-only T-11 views with each service's own role, plus one synthetic revocation seen by the Provider consumer and the Marketplace replica with 0 stale reads | TEST window, role and view access | coordinator window |
| legal validity of consent wording (`TODO_NEEDS_HUMAN_v0`) | human and legal gate, never an agent claim | founder or legal |

### 1.5 TEST-window steps (later, not run now)

1. In the granted window, take the T10a baseline through the read-only views (own role per database); store `before.json` with its sha256 in the window record.
2. Phase B copy and switch by its own runbook.
3. Take `after.json` the same way; `compare` exit 0 and A1 to A6 hold on the real databases.
4. Write one synthetic revocation to the kernel, read it from the Provider consumer and the Marketplace replica 200 times each, simulated clock labelled SIMULATED where used: stale reads 0.
5. Two independent verifiers re-run steps 3 and 4 with their own sessions (criterion 15). The database mode needs a local URL, so on TEST the snapshot is produced by the in-memory path fed from the views or a restored scratch copy; a TEST host URL is refused by design.

## 2. Criterion 13: backup, restore, rollback

### 2.1 Assertions (`restore-gate.mjs eval results.json`; exit 0 only on `PASS_SCOPE`)

| # | Assertion | Threshold |
|---|---|---|
| B1 | `restore-verify.mjs` checks for the database (tables, rows, foreign keys, NOT VALID, invalid indexes, sequences) | 6 of 6 ok |
| B2 | tables in dump equal restored; rows in dump equal restored; zero rows with a nonzero table count never passes | 100%, rows above 0 |
| B3 | per-table md5 comparison (operator records `checked` and `equal`) | `equal` = `checked` = tables in dump (coverage 100%) |
| B4 | RTO of the restore of the **first uploaded daily dump** | at most 300 s, a constant in the code and never read from the input file (**PROPOSAL**, coordinator has not accepted a figure; measured so far 8.98 s and 22.17 s) |
| B5 | dump file sha256 recorded | 64 hex |
| B6 | databases covered as daily-uploaded dumps | 3 of 3 (`platform`, `kiorly_provider`, `kiorly_marketplace`); on-demand dumps do not count |
| B7 | skipped steps | 0 (skipped counts as failure) |
| B8 | rollback rehearsal with injected post-cutover writes (at least 1), freeze-and-replay method | rows lost 0, rows duplicated 0 |
| B9 | rollback by backup-only path | loss window reported as a number; never asserted zero |
| B10 | self-test | 1 positive green, 11 negative fixtures flip as expected (12 of 12) |

Result vocabulary: `PASS_SCOPE`, `FAIL`, `NOT_RUN`. The tool never prints MET.

### 2.2 NOT_RUN and why

| Step | Why |
|---|---|
| first uploaded daily `kiorly_provider` dump restored alone | UNVERIFIED that such a dump exists now (W565 found `dumps/test/kiorly_provider/` empty); reading it needs the TEST host or S3 access in a window |
| `kiorly_marketplace` and `platform` as separate databases | Phase B not built; today there is one `platform` database for both |
| rollback rehearsal for two of three databases | Phase B |
| a stated, accepted RTO and RPO target | coordinator decision (class A to C); 300 s is a proposal |
| md5 comparison command for B3 | `restore-verify.mjs` compares counts, not md5; the per-table md5 query is operator-run, recorded as `md5.checked/equal`; building it into `restore-verify` is a follow-up (edit of a file owned by the restore lane, not done here) |

### 2.3 TEST-window steps (later)

1. List `dumps/test/<db>/` for each database (read-only), record the newest daily object key and sha256 (no download of real data to a workstation outside the window rules).
2. Start a private scratch container; restore the dump with `psql`; time it from start of restore to `restore-verify` exit (record `rtoSeconds`).
3. `node scripts/separation/restore-verify.mjs --dump <file> --container <scratch> --db <restored>`; copy its six results into the input file; add the md5 counts, dump hash, `dumpKind: "daily-uploaded"`.
4. Rollback: inject at least 10 synthetic post-cutover writes, freeze, replay, count lost and duplicated; for the backup-only path record the loss window.
5. `restore-gate.mjs eval results.json`; two independent verifiers repeat step 3 on the same dump and report the same numbers.

## 3. Criterion 15: independent verification

### 3.1 Assertions

| # | Assertion | Threshold |
|---|---|---|
| C1 | verifier self-test (`ah-c2-verify.mjs --self-test`, exists) | 1 of 1 positive green, 8 of 8 negative red |
| C2 | T15b calibration: verifier on today's manifest (`ah-c2-calibrate.mjs`) | criteria 1 to 14 MET = 0; criterion 15 never MET; verdict `NO_GO`; exit 1 |
| C3 | T15c simulated clock: `--now` set 73 h ahead (SIMULATED, no wait) | still 0 of 14 MET |
| C4 | T15d independent run by a verifier of another family on the same manifest | canonical JSON diff of the two reports = 0 except tool-session fields |
| C5 | per criterion the independence rules of W639 section 5.2 (identity, family, session, review record on `origin/main` at the manifest head) | enforced by the verifier; reproduced by the second verifier |
| C6 | founder signature | outside the tool; best tool result is `ELIGIBLE_FOR_FOUNDER_SIGNATURE` |

Note on C3: while 0 criteria are MET the check is trivially true; it becomes informative only after evidence lands, and then the same expectation must be re-baselined in the PR that adds the evidence (the calibration is a "today" check, not a permanent assertion, so it is a script and not part of `*.test.mjs`).

### 3.2 Results so far

`ah-c2-calibrate.mjs` on this PR's base: T15b OK (0 of 14 MET, verdict NO_GO), T15c OK. Label: MEASURED (local, offline). `ah-c2-verify.mjs --self-test`: 1 of 1 positive, 8 of 8 negative (existing, re-run). Unit tests of `judge`: 3 tests.

### 3.3 NOT_RUN and why

| Step | Why |
|---|---|
| C4 independent run by another family | needs a second agent family session; not run by the author |
| manifest rows with real evidence for criteria 1 to 14 | the evidence files are not in the manifest yet (every row reports `NO_EVIDENCE`) |
| signature | founder only |

### 3.4 TEST-window steps (later)

None for the tool itself (offline). Each TEST-dependent criterion contributes a saved output file whose sha256 is in the manifest; the verifier session produces it in its own granted window. The calibration is re-run after every manifest change.

## 4. Non-claims

No criterion is MET; criterion 10 has no TEST evidence; criterion 13 has no evidence for the first uploaded daily dump; criterion 15 is PENDING. A scratch run on synthetic data shows the harness works, not that any real database is intact. The 300 s RTO is a proposal. TEST and LIVE are separate and LIVE has no evidence.
