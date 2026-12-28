# AH-C2 closure windows: one consolidated sequence for the coordinator (28 Dec 2026)

Status: **PLAN, docs only, INERT.** Nothing here was run against TEST, LIVE, AWS or any database. No manifest, gate, script or threshold is edited. **No criterion is claimed MET**: the closure verifier reads `NO_GO`, `metOf14` 0 (28 Dec milestone block in `_docs/LLM_HANDOFF.md`; `evidence: []`, `verifiers: []` in `ah-c2-manifest.json` for every row). All windows are **TEST only**; the manifest rows with `allowedEnvironments` TEST reject scratch and LIVE evidence by code. Agents never self-grant a window: the coordinator grants each one (claims table, one deploy or apply at a time, no overwrite).

Sources (all read on `origin/main`, read-only): `ah-c2-manifest.json`, `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `C1`, `C2`, `C5`, `C8`, `C13` window runbooks, `C3_PROVIDER_BASELINE_MEASUREMENT`, `C2_FOREIGN_SECRET_CLASSIFICATION`, plus the C4, C6, C7, C9, C10, C11, C13/C14 readiness and plan notes, the Phase B runbooks B1 to B4, `governance/FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md`, and the 28 Dec status block in `_docs/LLM_HANDOFF.md`.

Evidence labels: **CODE-READ** (read from a file), **MEASURED** (a recorded run, cited), **FIXTURE_TESTED / MEASURED-SCRATCH** (scratch only, never criterion evidence for TEST rows), **UNVERIFIED**, **ESTIMATE** (my arithmetic, not a measurement), **PLAN**.

## 0. Open PR state used in this plan (4 `gh pr list` calls, 28 Dec, open PRs only)

| Repo | Open now | Matters for |
|---|---|---|
| Clinic | 909 (provider roles document: jobs drops `InboundEventInbox`, C3 F1), 904 (kernel database is `platform`: parameterise platform role and migrate documents, C1 F4 and C2 F-DB), 810 DRAFT (CP-02 Marketplace role grant document and scratch matrix; CP-23 step 3 needs it merged), 896 (P12-26 readiness note), 907 (C6 and C9 verifier-session record) | C1, C2, C3, C6, C9 |
| Marketplace | 718 DRAFT (C6 fail-closed `VALIDATE` of `GrowthConfigVersion` approver check), 581 DRAFT (`VerticalBooking` leaves the schema; held, merges only after the P5a re-run passes), 706 DRAFT (red vehicle, never merges), 707, 712, 713, 714, 715, 717, 719, 720 DRAFTS (owner-port and EMPI probe work feeding T-A8 and C10), 709 (CI action bump) | C5, C6, C10, C12 |
| provider-services | **none open** (the C7 migrate-diff gate PRs 188 and 189 are not in the open list: merged or closed, state **UNVERIFIED** here, no extra `gh` call spent) | C7, C11 |
| backend-components | 247 (role-scoped `assertProductionSecrets`, 0.88.0, in review), 246 absent from the open list, DRAFTS 141, 177 (P5 contract step, held), 234, 235, 240 | C2, C5, C10 |

Merged and therefore NOT prerequisites any more (CODE-READ `git log origin/main`): Clinic 912 (foreign-secret audit tool), 914 (Q-322: kernel name in business-only profile; p5a derives the Marketplace database), 908 (C2 manifest text fix), 898 (review-to-`--reviews` producer), 903 (C14 declared-guards and step briefs), 902 (rolecheck matrix), 901 (C13 restore tooling), 891 (C14 inventory), 892 (B2 table-list gap). Marketplace 669 (C9 baseline harness) is no longer open: merged or closed, **UNVERIFIED**.

## 1. Per-criterion tables

Common to every row: status is **NOT MET** (verifier `NOT_RUN`, `NO_EVIDENCE`; C4 is `BLOCKED`). Common prerequisite **A1**: the coordinator freezes the four candidate heads (`candidate.repos.{clinic,marketplace,provider-services,backend-components}.sha` are `null` today, so any registered record ends in `CANDIDATE_HEAD_UNSET`). Common evidence path: record `ah-c2-evidence-record/1` checked with `node scripts/separation/ah-c2-evidence-record.mjs check <file>`, dry-run `register`, `--write` only in a reviewed PR by the coordinator; two verifiers (counts per row) bind review records to the frozen heads; then `node scripts/separation/ah-c2-verify.mjs`. Evidence is valid 72 h (`maxEvidenceAgeHours`), see section 3.

### C1 Three databases (risk 3, verifiers 2, 1 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. Tool CODE-READ plus FIXTURE_TESTED on scratch (5 scenarios), TEST NOT_RUN |
| Commands | After B3: SSM `kiorly-test-provider-split-switch-verify` and `kiorly-test-marketplace-split-switch-verify` (read only); derive `services_own_database` and `distinct_databases` offline from the two outputs (no emitter exists; the `platform-api-1` row must be identical in both). Target 3 and 3. Repeat after B4 |
| Environment | TEST only |
| Open prerequisite PRs | Clinic 904 (kernel name `platform` in role and migrate documents; needed before the kernel half of B1). Converter from outputs to record is an optional follow-up PR (not opened) |
| Prerequisite windows | Provider on `kiorly_provider` (already switched on TEST, last measured 26 Dec, UNVERIFIED today), B1 to B3, Q-019 memory decision (dormant `platform-marketplace` container does not fit without swap or an idle stop) |
| Founder-only | none (SSO prefix check for `kiorly-test-marketplace-split-*` is the same item as CP-23 step 2 below) |
| Rollback | C1 writes nothing. The switch itself rolls back by the B3 rollback (`switch-remove-env`, B2 rollback document); shared copy is never deleted |
| Evidence artefact | `evidence/c1-<stamp>.json`: raw verify lines (names, counts only), `measured {services_own_database, distinct_databases}`, `shaSet` |

### C2 Credentials isolated (risk 4, verifiers 2, 2 foreign, founderGate)

| Field | Value |
|---|---|
| Status | NOT MET. `foreign_secrets` = **88** today (TRUE 32, FALSE 29, UNKNOWN 27; 6 foreign env files; 14 unclassified), tool exit 1, "UNKNOWN coverage" (MEASURED, `C2_FOREIGN_SECRET_CLASSIFICATION`). `roles_total` 12 only proven on scratch |
| Commands | Roles: SSM `kiorly-test-marketplace-split-rolesplit` `action=dry` then `apply`; platform role document (`platformsplit-roles-split`, CP-23) dry then apply; Provider roles already applied (re-read in B4); `rolecheck view=catalog` per database; `roles_total` = derived sum over the 3 databases (12). Secrets: `node scripts/separation/foreign-secret-audit.mjs --root clinic=<dir> --root marketplace=<dir> --root provider=<dir> --root workspace=<dir> --root backend=<dir> --out <report.json>` rerun after the fixes below (target 0, complete coverage, negative control exit 1) |
| Environment | TEST only (audit itself is offline, its evidence still counts as TEST for this row) |
| Open prerequisite PRs | Clinic 904 (platform document hard-codes `kiorly_platform`; apply to `platform` fails on scratch), Clinic 810 DRAFT (CP-02; step 3 apply needs it), backend-components 247 (role-scoped boot guard, then publish and consume). Not yet PRs: per-service env rendering in the workspace repo (`provider.env`, `marketplace.env` instead of both loading `platform.env`), per-domain `FIELD_ENCRYPTION_KEY` and `BUSINESS_PG_PASSWORD`, platform rolecheck document or accepted matrix route (F-NOCHK), coordinator ruling on the owner map of the 14 names |
| Prerequisite windows | B1 (Marketplace roles), kernel role window (CP-23), then B4 read. Evidence to close 27 UNKNOWN pairs needs a run of the Provider and the `marketplace-split` container with the remote pay-owner port (TEST) |
| Founder-only | CP-23 step 2 (prefix check) and step 3 (agent-roles apply). N7 (old login retirement) is **not** in this row's metrics (ruling item 5) and stays founder-only |
| Rollback | rolesplit `action=reverse` (removes LOGIN, hands ownership back, drops nothing); Marketplace before the switch: `kiorly-test-marketplace-split-b1-rollback`; after the switch: B3 rollback |
| Evidence artefact | `evidence/c2-<stamp>.json` with `roles_total`, `foreign_secrets`, audit report digest; N7 not included |

### C3 Negative permission tests (risk 4, verifiers 2, 2 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. Provider scratch baseline (PR 902 tool, Provider main `c1063c65`): 2488 denials (threshold 123 per database holds) but **16 failures** (1 real: jobs holds SELECT on `InboundEventInbox`, 14 `mt-<MoneyTable>` probes return 23502 instead of P0001, probe-fixture cause not investigated). FIXTURE_TESTED, not C3 evidence |
| Commands | Per database after its roles exist: SSM `kiorly-test-provider-split-rolecheck` and `kiorly-test-marketplace-split-rolecheck` with `view=all`; platform: no document exists, either a new parametrised document (normal PR) or `node scripts/separation/rolecheck-matrix.mjs` route accepted by the coordinator. Re-measure after the fix PRs; target `rolecheck_failures == 0`, denials at least 123 per database |
| Environment | TEST only |
| Open prerequisite PRs | Clinic 909 (Provider jobs `InboundEventInbox` fix, then the agent-roles apply carries it), Clinic 904, Clinic 810 DRAFT. The 14 `mt-` probe failures: no PR, needs a probe-fixture investigation first |
| Prerequisite windows | Roles on all 3 databases must exist **before** the re-measure (roles before C3). Provider re-apply of the changed document needs one agent-roles apply window; read in B4 |
| Founder-only | CP-23 step 3 for the platform half (same item as C2) |
| Rollback | read-only; the role documents roll back as in C2 |
| Evidence artefact | `evidence/c3-<stamp>.json` with per-database failures and denial counts, ACL digest equality after a second apply |

### C4 Non-owned models accounted (risk 2, verifiers 2; LOCAL or CI)

| Field | Value |
|---|---|
| Status | **BLOCKED** (verifier). Generator BUILT; pinned record gives 152 non-owned accounted (149 transitional + 3 contract), 0 unowned, 0 without expiry (CODE-READ); record bound to old head `423f19c9`, expires 2026-12-30T15:31Z |
| Commands | `node scripts/separation/ah-c2-c4-independent.mjs` (command string in `evidence/c4-non-owned-accounted.json`) at the frozen head; `check`; `register --write`; kimi recompute from own checkouts and APPROVE with `review-head` = frozen head; `node scripts/separation/ah-c2-verify.mjs --reviews <file> --remote-heads <file>` |
| Environment | LOCAL and CI (no window) |
| Open prerequisite PRs | none for the code; provider-services main moved (`2d21d973` changes the schema hash), so the coordinator decides pin versus owner mapping (readiness B6) |
| Founder-only | none |
| Rollback | none (no write beyond a reviewed manifest PR) |
| Evidence artefact | `_docs/separation/evidence/c4-non-owned-accounted.json` regenerated at the frozen head, plus the review record |

### C5 Zero authoritative copies (risk 3, verifiers 2, 1 foreign, founderGate for the drop only)

| Field | Value |
|---|---|
| Status | NOT MET. Catalog diff tool BUILT, 22 of 22 unit tests; scratch only. Real TEST `platform` holds 606 tables, so the real diff is expected to FAIL until copies are removed or excused (UNVERIFIED) |
| Commands | Order matters (finding F1: the diff fails while the table is renamed): (1) SSM `kiorly-test-provider-split-p5a mode=plan`; (2) read-only table lists per database; (3) `node scripts/separation/catalog-ownership-diff.mjs --db <MARKETPLACE\|PLATFORM\|PROVIDER> --table-map $MAP --model-databases $MD --tables <list> --exceptions <ex.json> --out <report.json>` x3; (4) p5a `mode=apply` then `mode=verify`; (5) `mode=reverse` then `mode=plan`; (6) diff again; (7) `node scripts/separation/vertical-booking-p5-parity.mjs --env test` before and after. Metrics: `nonowned_tables_undocumented` (derived, 0), `quarantine_rows` 9663, `quarantine_hash_equal` 1 (hash `2c91ba79`) |
| Environment | TEST only (live diff mode refuses a remote URL, so the offline `--tables` mode is used) |
| Open prerequisite PRs | Marketplace 581 DRAFT and backend-components 177 DRAFT (the contract step; 581 merges only after the P5a re-run passes), Clinic 914 already merged (p5a derives the Marketplace database). Decisions: `VerticalBooking` owner differs between the map (MARKETPLACE) and the closure text (Provider-owned); `quarantine_rows == 9663` is exact and breaks on any write since W588 (coordinator reading or writer freeze); C4 classifications feed the exceptions file |
| Prerequisite windows | Provider evidence gate (closure plan windows 1, 4, 5) then Phase B B1 to B3 so the three databases exist (the C5 diff steps may sit in the B4 read slot). Window name for the P5a re-run is undefined in the B1 to B4 scheme (coordinator names it) |
| Founder-only | **P5b drop** (class G) is not a precondition if the threshold stays "0 or documented"; N7 old copies likewise |
| Rollback | diff steps read-only; the one write (P5a rename) is reversed by `mode=reverse` (always open); stop on any non-PASS, repair nothing in-window, P5b never run |
| Evidence artefact | `evidence/c5-<stamp>.json` with the three report digests and the p5a hash and catalog words; no URL, row value or id |

### C6 One ledger per database (risk 3, verifiers 2, 1 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. Provider ledger MEASURED earlier (8 finished rows; `platform` 233 rows md5 equal). One open finding `not_valid_constraints = 1` (`GrowthConfigVersion_approver_required_check`); Marketplace and platform ledgers do not exist yet |
| Commands | Merge the validate migration (no backfill expected, no quiet window needed: `VALIDATE CONSTRAINT` takes `SHARE UPDATE EXCLUSIVE`, INFERRED, table size UNVERIFIED), apply with the B2 install, then the per-database ledger read through the T-11 `verify` view (`kiorly-test-marketplace-split-b2-verify`, provider `-verify`; platform per the B4 slot). Targets: 1 directory per database, 0 unfinished rows, checksums equal, `not_valid_constraints` 0 |
| Environment | TEST only |
| Open prerequisite PRs | Marketplace 718 DRAFT (fail-closed VALIDATE; needs a Provider twin PR if the same constraint exists there, UNVERIFIED), Clinic 907 (verifier sessions) |
| Prerequisite windows | B2 and B3 (ledger of `kiorly_marketplace` exists after install), B4 read; kernel ledger owner design choice (F-A, F-B) open |
| Founder-only | none |
| Rollback | no un-validate in PostgreSQL: second additive migration `DROP CONSTRAINT` then `ADD CONSTRAINT ... NOT VALID`, revert the golden file; before the switch drop `kiorly_marketplace` via the B1 rollback |
| Evidence artefact | `evidence/c6-<stamp>.json` per-database ledger status lines |

### C7 Fresh install and upgrade (risk 3; LOCAL or TEST)

| Field | Value |
|---|---|
| Status | NOT MET. 15-table Provider drift re-derived on scratch; manifest `blocker` text stale ("Phase B databases absent": **no B window is needed for C7**). Scratch record from Clinic PR 834 is `NOT_PASS` and stale |
| Commands | Re-run at the frozen heads: Provider migrate-diff gate x3, Marketplace and kernel scratch tools, `scripts/separation/clinic-migrate-diff-gate.mjs gate --deploy` x3 (315 of 315 migrations, 20 documented); write a strict record (`shaSet` with all three repos, `drift_tables` meaning stated in `notes`); `check`, `register` in a manifest PR |
| Environment | LOCAL scratch or TEST (the row allows both; the coordinator confirms scratch is accepted for C7 only, unlike A7 item 3 for the 3-database rows) |
| Open prerequisite PRs | none in the open lists (Provider gate PRs 188 and 189: state UNVERIFIED) |
| Prerequisite windows | none |
| Founder-only | **criterion 7 threshold**: the manifest still says exit 0 and drift 0; 15 documented `DROP TABLE` statements make literal 0 unreachable without a class G drop. Option A (documented hash-pinned expiring exceptions with named ceilings) or B (keep exit 0, fix the drift) |
| Rollback | none (scratch, docs) |
| Evidence artefact | `evidence/c7-<stamp>.json` |

### C8 Reconciliation (risk 3, verifiers 2, 1 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. Tool (provider-services `scripts/provider-group-sync.mjs`) FIXTURE_TESTED on scratch (25 synthetic rows per group). Marketplace compares 314 tables (308 owned + 6 replicated kernel) |
| Commands | From the provider-services checkout, 8 read-only commands: `verify --group PROVIDER --kernel --mode equal [--as-of <freeze ISO>]`, `orphans --group PROVIDER --kernel`, the same two for MARKETPLACE, `orphans --group PLATFORM --kernel`, and two `verify --mode covered` into `platform` (`--since <cutover ISO>`, `--exclude` Provider-only tables). Expected exit 0, `bad=[]`, orphans 0; `databases_checked == 3`, `bad_tables == 0` (derived by hand) |
| Environment | TEST only (ruling A7 item 3; the manifest still lists LOCAL, text fix pending) |
| Open prerequisite PRs | none open for the tool; the host or image wrapper that carries the script and `pg` is **UNVERIFIED** (coordinator names it) |
| Prerequisite windows | B1, B2 (copy done, `b2-verify view=catalog` PASS), B3; writers frozen (or `--as-of`); the B2 table-list gap 301 vs 308 closed by Clinic 892 |
| Founder-only | none |
| Rollback | no apply step; stop on any non-zero exit, repairs belong to the copy and replay runbooks |
| Evidence artefact | `evidence/c8-<stamp>.json` (command lines without URLs, per-line status and exit, table counts, `tablesDigest` values) |

### C9 Payment ledger integrity (risk 4, verifiers 2)

| Field | Value |
|---|---|
| Status | NOT MET. Harness BUILT (Clinic `scripts/separation/payment-ledger-baseline.mjs` selftest/snapshot/compare, PR 758) and FIXTURE_TESTED. Stale text in manifest ("harness PR not opened"). Evidence converter not written (plan step S3) |
| Commands | Rows Q-381 to Q-391 of the work queue. BEFORE: restore the TEST `platform` dump to a loopback copy, `phase-b-baseline.mjs snapshot --label before` (commands in the CP-17 mailbox file); AFTER on the same class of copy after B3: `snapshot --label after`, `compare` exit 0 EQUAL; converter emits the record |
| Environment | TEST. Founder decision 28 Dec 2026: a restored TEST snapshot in a local isolated loopback environment is approved for the data reconciliation measurement and carries evidence class `TEST_SNAPSHOT_VERIFIED` (classes: `LOCAL_VERIFIED`, `TEST_SNAPSHOT_VERIFIED`, `TEST_VERIFIED`, `TEST_RUNTIME_VERIFIED`); runtime behaviour finishes on AWS TEST; a loopback restore is never presented as AWS TEST runtime; manifest acceptance of the class is registered by the coordinator (Q-387) |
| Open prerequisite PRs | converter script (new Clinic PR, tier 4, not opened); Clinic 907 |
| Prerequisite windows | BEFORE snapshot **must precede B3** (a window or earlier, quiesced copy, disk headroom for the psql output cap); AFTER after B3 inside B4; Pay owner on its own side |
| Founder-only | none |
| Rollback | read-only (restore into a private scratch container, removed with `docker rm -fv`) |
| Evidence artefact | `evidence/c9-<stamp>.json` with `sum_diffs`, `duplicate_idempotency_keys`, `double_entry_diff` |

### C10 Identity and consent integrity (risk 4, verifiers 2, both foreign)

| Field | Value |
|---|---|
| Status | NOT MET, **NO_EVIDENCE**. Snapshot tool `identity-consent-db-snapshot.mjs` exists (34 tests pass, 2 skipped, FIXTURE_TESTED); 62 Marketplace-zone call sites and 3 direct kernel writes still to classify; T-A8 owned-only boot reached 8 non-owned relations and 3 of 19 probe routes returned 500 |
| Commands | S1 BEFORE snapshot on a restored copy (pseudonymous only), S4 dry split and AFTER, then on TEST through the T-11 views after B3 (`compare` exit 0 on `tenant_hash_diffs`, `rows_lost`, `rows_duplicated`, `replica_diffs` all 0, mutation suite 8 of 8 red) |
| Environment | TEST. Founder decision 28 Dec 2026: restored TEST snapshot on loopback is approved for the identity and consent reconciliation, class `TEST_SNAPSHOT_VERIFIED`; deployed-runtime items (T-11 views after B3, owner-port behaviour) finish on AWS TEST; synthetic scratch results stay `LOCAL_VERIFIED` (MEASURED-SCRATCH) and are never criterion evidence; privacy-preserving output only, protected provider datasets excluded |
| Open prerequisite PRs | Marketplace DRAFTS 720, 717, 715, 714, 713, 712, 707 (owner-port and probe work), backend-components 234, 235, 240 DRAFTS (designs), plus classification PRs C10-S3a..c (not opened, risk 4, non-Claude approval) |
| Prerequisite windows | BEFORE snapshot before B3; AFTER in B4 (the only step that yields MEASURED) |
| Founder-only | **EMPI owner flag ON** is a founder item and is not an input of this row; consent wording and extra replicated fields are class F |
| Rollback | read-only; scratch containers removed |
| Evidence artefact | `evidence/c10-<stamp>.json` |

### C11 Independent deployment (risk 3, verifiers 2, 1 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. Provider-to-Marketplace direction MEASURED on Provider `5ddaa42d` (951/951, 2,744/2,744, 1,910/1,910 samples 200; outage 7.3 to 7.4 s). Not on current main; restarts under load and revoke test missing. Provider 183 and 184 are BUILT, not DEPLOYED |
| Commands | Deploy the merged Provider main to TEST (normal release), then Provider-alone and Marketplace-alone releases with the 0.5 s probe, then the same under the V1 load driver with 3 graceful and 3 kill restarts; revoke test (after Phase B): revoke the Marketplace role `CONNECT` on the other databases, read the Provider (ready 200, signed owner read 200); reverse direction; Marketplace-alone restore (V9 restore half). Probe logs hashed. Targets `other_service_non200_samples == 0`, `provider_outage_seconds_max <= 10` |
| Environment | TEST only |
| Open prerequisite PRs | none for the probe; Marketplace 581 and backend-components 177 (V9 delegate-removed boot) are held DRAFTS |
| Prerequisite windows | Q-019 `MemAvailable` read (floor 600 MB) with swap or idle-stop decision (no spend: a larger host is founder-only), then the release-under-load window (independent of Phase B), then the revoke test after B3 and B4 |
| Founder-only | larger host spend (a financial commitment) is founder-only; not proposed |
| Rollback | release rollback to the previous image tag; revoke test is reversible by re-grant; a window with swap activity is void, not rounded |
| Evidence artefact | `evidence/c11-<stamp>.json` with run ids and hashed probe logs |

### C12 Marketplace-disabled Business E2E (risk 3, founderGate)

| Field | Value |
|---|---|
| Status | NOT MET. TEST Demo 14 of 20 steps PASS; local run 18 steps FIXTURE_TESTED |
| Commands | One complete `test-window.sh run` (`Business-only journey`) with the Marketplace container held and its database role revoked, in the founder MFA session; evidence JSON of the run. Targets 20 of 20 PASS, 0 requests to the Marketplace |
| Environment | TEST only |
| Open prerequisite PRs | none Clinic-side (720 and 722 merged per the closure plan corrections; 719 and 723 not re-read); T-A8 owned-only boot not met (8 non-owned relations), so the Marketplace-side revoke depends on the C10 and P12 owner-port drafts above |
| Prerequisite windows | after B4 (Marketplace database revoked, B3 switched) and after the C11 revoke test; founder MFA session |
| Founder-only | S04, S10, S11, V8(b) and V12 (section 4) |
| Rollback | re-grant the Marketplace role and restart the container; test data is synthetic Demo data only |
| Evidence artefact | `evidence/c12-<stamp>.json` (test-window run JSON) |

### C13 Backup, restore, rollback (risk 3, verifiers 2, 1 foreign)

| Field | Value |
|---|---|
| Status | NOT MET. First uploaded `kiorly_provider` daily dump not restored; restore tools merged (PR 901) and FIXTURE_TESTED; an RTO statement draft awaits coordinator signature |
| Commands | Runbook `C13_WINDOW_RUNBOOK`: preflight P1 to P6; list `dumps/test/<db>/` and hash the newest daily dump, `gzip -t`; fresh private scratch Postgres per database, `restore-verify.mjs --dump <file> --container c13-scratch-<db> --db restored` (7 PASS lines); rollback rehearsal `freeze-and-replay` with at least 10 injected synthetic writes (0 lost, 0 duplicated) and backup-only loss window; then `node scripts/separation/c13-heads.mjs ...`, `restore-gate.mjs eval results.json`, `restore-evidence.mjs --results ... --heads ... --out _docs/separation/evidence/c13.json`. Target 3 of 3 databases equal, RTO at most 300 s (PROPOSAL, coordinator states it) |
| Environment | TEST only |
| Open prerequisite PRs | none open (tools merged). Coordinator-only: M6 RTO statement, M7 heads |
| Prerequisite windows | Provider half any time; Marketplace needs B1 to B3 **and a first uploaded daily dump of the new database** (an on-demand dump is not counted: this may add elapsed time that is not window time, ESTIMATE up to one dump cycle, trigger availability UNVERIFIED); platform dump exists; rollback rehearsal needs B3 |
| Founder-only | none |
| Rollback | the window creates only private scratch containers: `docker rm -fv c13-scratch-<db>`; nothing in TEST is written |
| Evidence artefact | `_docs/separation/evidence/c13.json` plus `restore-verify-<db>.txt`, `restore-gate-eval.json`, `heads.json` |

### C14 CI without unjustified bypasses (risk 3; LOCAL or CI, 4 repos)

| Field | Value |
|---|---|
| Status | NOT MET (`NOT_RUN`). Inventory script and declared-guards file merged (PRs 891, 903); declared guards are `AUTHORED_PENDING_CONFIRMATION`, not independently reviewed. Expected honest first result even after all agent steps: NOT MET on `negative_controls_not_red` (the control workflow exists in 1 of 4 repos) |
| Commands | C14-3 after-the-fact review records (W599 `e933fe635` and `6713ca4e8`; PR 733 copies), C14-4 control workflows `c14-negative-control.yml` in marketplace, provider-services, backend-components, C14-5 coordinator rules `requiredChecks` and each exclusion, C14-6 `gh api rate_limit` at least 500 and fresh `heads.json`/`starts.json`, C14-7 `node scripts/separation/ci-gate-inventory.mjs --collect --declared declared.json --heads heads.json --starts starts.json --out c14-evidence.json`, C14-8 `check` and `register`, C14-9 two verifier records |
| Environment | LOCAL and CI (the dispatches write runs in GitHub Actions, not an environment) |
| Open prerequisite PRs | three control-workflow PRs in marketplace, provider-services and backend-components (not opened), one confirmation record of the 10 guard lines, the two after-the-fact review records |
| Prerequisite windows | none; but it must run **last before C15** because it reads `main` heads, and a moved head ends in `MOVED_REMOTE` or `STALE_HEAD` |
| Founder-only | the four `workflow_dispatch` negative-control writes (ruling `20261228T0800Z` item 1), branch protection and required-check edits |
| Rollback | dispatches only create runs; no repo setting changes |
| Evidence artefact | `evidence/c14-<stamp>.json` (collect output, rate-limit value, per-repo control run ids) |

### C15 Independent verification and founder signature (risk 4)

| Field | Value |
|---|---|
| Status | PENDING. Self-test and two-family run not done; 1 to 14 not MET |
| Commands | `node scripts/separation/ah-c2-verify.mjs` self-test T15a (1 positive green, 8 negative red) and the independent run T15d (two families, byte-equal output); the founder signs outside the tool |
| Environment | LOCAL and CI |
| Open prerequisite PRs | all of C1 to C14 |
| Prerequisite windows | all of section 2 |
| Founder-only | **the signature** (class G), plus the decision on LIVE, which is out of scope for this plan |
| Rollback | not applicable (a read of evidence); a moved head or a stale record sends rows back to `STALE` or `MOVED_REMOTE` |
| Evidence artefact | verifier report from two families plus the founder signature record |

## 2. Dependency order and critical path

Hard orderings (each from a cited runbook, CODE-READ):

| # | Must precede | Reason |
|---|---|---|
| D1 | A1 (head freeze) precedes every registered record | `CANDIDATE_HEAD_UNSET` otherwise |
| D2 | Q-019 memory decision precedes the first start of `platform-marketplace` (B2 to B4) and the C11 load windows | host 3,824 MB, 564 to 615 MB available vs floor 600 MB |
| D3 | Clinic 904 and 909 merged and one agent-roles apply (Provider `InboundEventInbox` fix, `platform` name) precede the platform role window and the C3 re-measure | `kiorly_platform` is hard-coded; scratch apply fails |
| D4 | Founder CP-23 step 2 then step 3 (needs Clinic 810 merged) precede the kernel role window | `kiorly-test-platform-split-rolesplit` does not exist until applied |
| D5 | **Roles on all 3 databases precede the C3 re-measure and the C2 count** | the matrix needs the roles to exist |
| D6 | Provider evidence gate (closure plan windows 1 to 5: V4 case 2 re-run, V4 6 to 9, V9 restore half, V7 9b rollback, **P5a**) precedes B3 | closure plan section 3; Marketplace 581 merges only after P5a passes |
| D7 | **P5a (re-run) precedes B3**, and the C5 diff plus a second P5a cycle follow B3 in the read slot | `providersplit-p5a.sh` now derives the Marketplace database (Clinic 914), so the second cycle can target `kiorly_marketplace`. Whether the coordinator runs one P5a cycle or two is UNVERIFIED and is the coordinator's call |
| D8 | BEFORE snapshots for C9 and C10 precede B3 | the "after" side does not exist before the switch; the candidate head set (Q-383) is recorded first and each record carries its evidence class |
| D9 | B1 precedes B2 precedes B3 precedes B4 | B1 database and roles; B2 install, copy, verify; B3 dormant container profile and switch; B4 post-checks (ORDER `20261227T2346Z` item D5) |
| D10 | B3 precedes C1, C8, C9/C10 AFTER, the C13 Marketplace restore and rollback rehearsal | they read the switched state |
| D11 | B4 precedes C12 and the C11 revoke test | Marketplace database must be revoked |
| D12 | C7 and C4 are independent of every window | scratch and CI only |
| D13 | C14 collect and the C14 founder dispatches are the **last** evidence-producing steps; C15 is after everything | heads must not move; 72 h window |

```
prep (A1, merges, Q-019, rulings) ───────────────┐
   │                                              │
   ├─ founder CP-23 step 2 ─ step 3 ─ kernel roles (platform B1, CP-23)  ─┐
   │                                                                       │
   ├─ Provider gate: V4 case 2 → V4 6-9 → V9 restore → V7 9b → P5a ──────┤
   │                                                                       ▼
   └─ BEFORE snapshots (C9, C10) ──────────────►  B1 → B2 → B3 → B4 ──┬─ C1, C2, C3, C6, C8 reads
                                                                         ├─ C5 diff + 2nd P5a cycle
                                                                         ├─ C13 Marketplace restore + rollback
                                                                         ├─ C9/C10 AFTER
                                                                         └─ C11 revoke → C12 (founder MFA)
   C4, C7 (no window) ─────────────────────────────────────────────────────────────┐
                                                           C14 collect (last) ──── C15 verify + signature
```

**Critical path (PLAN):** prep (heads, merges 904 and 909 and 810, Q-019 and rulings) → Provider gate ending in P5a → Marketplace B1 (and kernel roles, once the founder steps are done) → B2 → B3 → B4 → C11 revoke test → C12 (founder MFA session) → C14 collect → C15. The longest chains that can stall it are the two founder gates (CP-23 step 3 gates the kernel roles; the MFA session gates C12) and the C13 first uploaded daily dump of `kiorly_marketplace`.

## 3. Time estimate: ESTIMATE (not a measurement)

Basis: measured Provider timings are the only anchors (P5a rename 0.27 s, Provider stop at most 300 s per freeze, restore 17.17 s for 606 tables and 144,360 rows, R1 to R7 209.9 s). The Marketplace and platform volumes on TEST are **UNVERIFIED**, so the ranges below are mine. Unit: coordinator window time in hours (the time a coordinator or window holder is actively driving a granted window). Excludes PR authoring and review lead time and any retry after a failed check.

| Block | ESTIMATE low | ESTIMATE high | Parallelisable |
|---|---|---|---|
| Prep: head freeze, merges, Q-019 read, rulings | 0.5 | 1 | partly with PR reviews |
| Provider gate (V4 case 2, V4 6 to 9, V9 restore, V7 9b, P5a) | 5 | 7 | no (one apply at a time, host lock) |
| Kernel roles (CP-23 steps 4 to 12) | 1 | 1.5 | no (one apply at a time); needs the founder first |
| B1 Marketplace database and roles | 1 | 1.5 | no |
| B2 install, copy, verify | 1.5 | 3 | no |
| B3 switch | 1 | 2 | no |
| B4 post-checks (includes C1, C2 count, C6 ledger read) | 1 | 1.5 | reads yes |
| C3 re-measure (3 rolecheck views) | 0.5 | 1 | yes, read-only |
| C8 eight reconciliation commands | 1 | 1.5 | yes, read-only |
| C5 diff plus second P5a cycle | 1.5 | 2.5 | after C8 or in parallel if the host lock allows |
| C9 and C10 snapshots (before and after) | 2 | 3 | yes, loopback copies |
| C13 restore three databases plus rollback rehearsal | 1.5 | 3 | yes, private scratch containers |
| C11 under load plus revoke | 3 | 5 | no (writes and restarts) |
| C12 founder session | 1.5 | 3 | founder-bound |
| C14 collect and register | 0.5 | 1 | agents |
| Final verify (C15 run) | 0.5 | 1 | agents, then founder signature |
| **Total work if run serially** | **~23 h** | **~40 h** | |

| Measure | ESTIMATE |
|---|---|
| Critical-path window time (prep, Provider gate, B1 to B4, C11 revoke, C12, C14, C15) | about 13 to 20 h |
| Reduction from parallel read-only windows (C3, C8, C9/C10, C13, parts of C5) | up to about 8 to 12 h of the serial total |
| Not window time and not included | PR review lead time for 904, 909, 810, 718, 247 and the new converters and control workflows; the first uploaded daily dump of `kiorly_marketplace` (C13); founder availability for the items in section 4; any failed check and retry (each failure adds a fix PR and a repeat window) |

Evidence freshness: records live 72 h (`maxEvidenceAgeHours`). A1 heads move every merge, so register records in the last block (B4 to C15) as one sweep: plan roughly one working day of the coordinator holding the heads frozen; a moved head means redo only the affected records. This is why C14 and C4 are produced last.

## 4. Founder-action list (only the real founder-only items)

Source: `governance/FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` (details, prerequisites and run sheets live there). Nothing below is actioned by this file.

| # | Item | Class | Blocks | Can the founder act today? (per that list) |
|---|---|---|---|---|
| F1 | **Criterion 7 threshold**: option A (documented hash-pinned expiring exceptions with named ceilings) or B (keep exit 0, fix the drift; each drop is class G) | G | C7 MET | Yes, as a decision |
| F2 | **N7**: retire old login roles, `split_*` and old Marketplace copies (not a metric of C2) | G | C2 tail, C5 tail | No: Phase B has not run |
| F3 | **P5b**: `VerticalBooking` drop (not a precondition if C5 reads "0 or documented") | G | C5 tail | No |
| F4 | **S04** provider review on the Demo stack (privileged MFA) | D | C12 | Conditional |
| F5 | **S10** `kiorly.sites` apply on TEST | D | C12 | Conditional: needs a TEST slot |
| F6 | **S11** `clinic.direct_site_api_v1` approval (launch-locked) | D | C12 | No: S10 first |
| F7 | **V8(b) and V12** step-up session (care-hub, customer-success, month-end readers, Business web smoke with the Marketplace stopped) | D | C12 | No: after P5a on the split target |
| F8 | **CP-23 step 2** (confirm the T-11 prefix covers `kiorly-test-platform-split-*`, and `kiorly-test-marketplace-split-*` for B1) and **step 3** (agent-roles `tofu apply`; or state that the standing principal may apply, which settles the doc conflict) | D | C1, C2, C3 (kernel half), B1 | Step 2 yes; step 3 after Clinic 810 merges and a plan shows 1 add, 0 change, 0 destroy |
| F9 | **C14 negative-control dispatches** (`workflow_dispatch` writes, one red run per repo at the candidate head) | G | C14 | No: control exists in 1 of 4 repos |
| F10 | **Branch protection and required-check changes** | G | C14 proof | A decision is possible; proof (c) has not run |
| F11 | **Criterion 15 signature** | G | C15 | No: 0 of 14 MET |

Out of scope here and unchanged: LIVE release, G20, MFA-gated and launch-locked flags, EMPI flag, spend for a larger TEST host.

## 5. Non-claims

0 of 15 MET. Every TEST fact above is UNVERIFIED until a window runs. Scratch results are FIXTURE_TESTED and never count for TEST-only rows. PR states are from one `gh pr list` per repo on 28 Dec and move; re-read before granting a window. The ESTIMATE section is arithmetic on stated assumptions, not a commitment. No LIVE, no flag, no gate, no manifest or script change, no secret.
