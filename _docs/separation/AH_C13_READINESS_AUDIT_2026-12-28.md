# AH-C2 criterion 13 readiness audit: the first uploaded daily dump of `kiorly_marketplace` (28 Dec 2026)

Status: READ-ONLY AUDIT, docs only. Nothing was run against TEST, LIVE, AWS or a database. No criterion is claimed MET (verifier reads `NO_GO`, C13 `NOT_RUN`, `NO_EVIDENCE`). Labels: CODE-READ (file on `origin/main`), UNVERIFIED, PROPOSAL, ESTIMATE. Sources: `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` section C13, `C13_C14_READINESS_2026-12-28.md`, `C13_WINDOW_RUNBOOK_2026-12-28.md`, `ah-c2-manifest.json` row 13, `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md`, `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`, `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf`. Calls used: 2 `gh api` code searches (both returned nothing; search index may lag, so treated as UNVERIFIED).

## 1. What C13 requires as evidence (CODE-READ)

| Item | Requirement |
|---|---|
| Thresholds | `databases_equal == 3` (`platform`, `kiorly_provider`, `kiorly_marketplace`) and `restore_rto_seconds <= 300` (300 s is a PROPOSAL, coordinator states it) |
| Kind and environment | MEASURED, TEST only (scratch or loopback records are rejected for this row) |
| Per database | `dumpKind: daily-uploaded` (an on-demand drill dump is not counted), `dumpSha256`, `objectRef`, `measuredAtUtc`, 6 checks, tables and rows equal and above 0 (an empty database fails by design), per-table md5 coverage 100% |
| Rollback block | at least 10 injected synthetic writes, freeze and replay, 0 lost, 0 duplicated, backup-only loss window as a number |
| Record | `restore-evidence.mjs` output `evidence/c13.json` with candidate heads (all manifest heads are null today), two verifier records, one deepseek or kimi |

## 2. Producer of the first uploaded `kiorly_marketplace` daily dump

The only producer in the plan is the host timer `kx-backup.timer` running `kx-backup.sh`, which dumps every name in `KX_DATABASES` to `dumps/test/<db>/<date>.sql.gz` once a day (about 01:36 UTC for `platform`). CODE-READ in the split plan and `dbsplit.tf` (`read` view `backup`: `in_backup_list=yes|no`, timer state, last result).

| Link in the chain | Where | State |
|---|---|---|
| Name allowlisted | `dbsplit.tf` pattern `kiorly_provider\|kiorly_marketplace\|kiorly_platform` | BUILT (CODE-READ) |
| Name appended to `KX_DATABASES` and `KX_PRODUCTS` | SSM document `kiorly-test-db-split-append-host-list`, step 1 of B1 runbook | BUILT; Marketplace path UNVERIFIED (only `kiorly_provider` was ever exercised) |
| Database and roles exist | B1 create (`create-db`, four roles, rolecheck) | NOT RUN (no `kiorly_marketplace` database on TEST) |
| Rows exist to dump | B2 copy, then B3 switch (live writes) | NOT RUN |
| `kx-backup.sh` source | host script under `/usr/local/lib/kx/` (hash visible through the `scripts` read view) | NOT FOUND in Clinic `origin/main` by `git grep` (`kx-backup`, `KX_DATABASES` appear only in docs and `dbsplit.tf`); Marketplace code search returned 0; location UNVERIFIED (user-data or another repo) |
| Upload, read back | bucket `dumps/test/kiorly_marketplace/`; host cannot list the bucket by design; reading needs T-02 role and a human SSO session | UNVERIFIED; even `dumps/test/kiorly_provider/` was empty at W565 and has never been read back |
| Restore tooling | `restore-verify.mjs` (plain SQL gzip, md5), `restore-gate.mjs`, `restore-evidence.mjs`, `c13-heads.mjs`, `c13-collect-dryrun.test.mjs` | BUILT, FIXTURE_TESTED (PR 901 merged) |

No workflow or IaC on either repo's `origin/main` was found that uploads a dump on demand and counts as a daily dump; and by rule an on-demand dump is not counted.

## 3. Timing risk (ESTIMATE)

A daily dump taken after B1 but before B2 holds an empty database and fails `rows > 0`. The counted dump is the first scheduled run after B2 (better after B3). Elapsed wait up to one dump cycle (about 24 h) after that window; this is elapsed time, not window time. B1 should run early so the name is on the list, but B1 alone yields no usable dump.

## 4. BUILT versus UNVERIFIED

| BUILT or FIXTURE_TESTED | UNVERIFIED or NOT RUN |
|---|---|
| gate, evaluator, evidence emitter, heads tool, md5 in `restore-verify` (PR 901) | any uploaded daily dump of `kiorly_provider`, `kiorly_marketplace`; read-back of `dumps/test/*` |
| `append-host-list` and `read backup` SSM documents (TEST, Provider exercised) | `kx-backup.sh` behaviour for a name added after the last run, source location in a repo |
| scratch restore timings (SIMULATED size) | rollback block for two of three databases (needs B3); RTO statement (M6); candidate heads (M7, Q-319) |

## 5. Needs a TEST window or founder action

- TEST window (coordinator grants, one at a time): B1, B2, B3 for `kiorly_marketplace`; a read window for `dumps/test/<db>/` listing and the scratch restores; rollback rehearsal after B3.
- Coordinator ruling (not founder): M6 RTO statement, M7 heads (Q-319).
- Founder: none for C13 (CP-23 step 3 and the MFA session gate other rows; C15 signature is founder-only).

## 6. Smallest additive rows (highest existing id was Q-373; PROPOSAL, not added to the queue by this audit)

| Id | Row | Owner | Window |
|---|---|---|---|
| Q-374 | `[repo kiorly-clinic, risk 2, SEPARATION-CRITERION C13, read-only]` Locate the `kx-backup.sh` source of truth (host user-data, tofu or another repo), record path or "host-only", the schedule, the object name format, and what it does for a name added after its last run. Done = docs table, labels only | claude or kimi | none |
| Q-375 | `[repo kiorly-clinic, risk 3, C13, docs plus test]` If `kx-backup.sh` is not in any repo, add a read-only `read` view (or a new additive SSM document) that prints per-database last upload time and object count without downloading, so M1 and the Marketplace dump can be confirmed without an SSO listing; red-first test on the document text | deepseek | review, then coordinator apply window |
| Q-376 | `[repo kiorly-clinic, risk 2, C13]` Sequencing note in the B1 to B3 runbooks: the counted dump is the first scheduled run after B2 or B3; B1 must append the name early; add a P6 line "wait for next dump, then list". Docs only | kimi | none |
| Q-377 | `[repo kiorly-clinic, risk 2, C13, TEST read window]` Read-only listing of `dumps/test/kiorly_provider/` newest key and sha256 (resolves whether the first daily Provider dump exists); already C13-2 in the readiness note, no new tooling | kimi | coordinator read window |
| Q-378 | `[repo kiorly-clinic, risk 2, C13, Marketplace restore lane]` Drill document for `kiorly_marketplace`: the existing drill allowlist is `kiorly_provider\|platform` only (`providersplit-drill.tf`), so propose an additive Marketplace-named document; role prefix needs coordinator review | deepseek | review only |

Overlap: Q-355 (map M1 to M5 to owners) and Q-319 (heads) are OPEN and stay untouched; Q-377 duplicates C13-2 wording on purpose and should be merged into it if the coordinator prefers.
