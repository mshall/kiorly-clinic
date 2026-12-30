# AH-C2 TEST switch and rollback runbook for the Provider database (W549, 26 Dec 2026)

Author W549 (Claude, coordinator claude-coordinator). Scope: AWS TEST only; the Provider moves from `platform` to `kiorly_provider` on the one TEST host. LIVE is out of scope (coordinator ruling 4: the split stays TEST-only until its LIVE criteria are met and the founder approves the cutover). Public repo: no host, account id, principal, secret value, row value or connection string appears here or in any command output.

Status of this file: **PREPARATION, NOT EXECUTED.** The Provider still runs on `platform`, `provider-database.env` does not exist, `split_*` and every flag are untouched. Labels: MEASURED (observed on TEST through the fixed documents), FIXTURE_TESTED, CODE-READ, UNVERIFIED. Evidence-based gates (founder steer 26 Dec 2026): there is no observation or cooldown step anywhere in this runbook; every gate is a measurable result.

## 1. Runner and notation

- Identity: T-11 `kiorly-test-provider-split`, session pattern `kx-psplit-*` (3600 s). It can run only the documents `kiorly-test-provider-split-*` on the one TEST host and reads no secret itself (the host reads its own bags).
- `SSM <document> key=value ...` means: assume T-11 with a `kx-psplit-<agent>` session, send the document to the TEST host, wait for the invocation, read the output. Every document prints names, counts, seconds and verdict words only.
- `<tag>` = the `<8 hex>-provider-migrate` image built by `Deploy to kx-test` (`release=false provider_migrate=dry-run`) from the provider-services main that holds `provider-group-sync` with `--as-of`, `--since` and `--exclude` (PR 172). The documents refuse any image whose two script hashes differ from the reviewed constants (exit 6).
- `<cut>` = the freeze time in UTC like `2026-12-26T09:00:00Z`, taken in step 5 from the `asof_utc` line of the final delta (it is the database clock read after the Provider stopped).

| Document | Parameters | What it does | Writes |
|---|---|---|---|
| `kiorly-test-provider-split-snapshot` | none | `pg_dump -Fc` of `platform` to the backup bucket (`_cutover-snapshots/platform/`), host restore into a scratch database, per-table counts, scratch dropped | bucket object, scratch database only |
| `kiorly-test-provider-split-read` | `view=host\|ledger\|provdb\|counts\|platformhash\|sizes\|kvchurn` | value-free views | nothing |
| `kiorly-test-provider-split-run` | `action`, `tag` | `provider-migrate` and `provider-group-sync copy\|verify` against `kiorly_provider` (W547) | `kiorly_provider` |
| `kiorly-test-provider-split-delta` | `tag`, `mode=dry\|rehearse\|final` | final copy with `--as-of` plus `verify --mode equal --as-of`; `delta_gate=PASS\|FAIL`; seconds and counts | `kiorly_provider` |
| `kiorly-test-provider-split-replay` | `tag`, `mode=dry\|apply\|verify`, `since`, `confirmTarget=platform` | rollback replay `kiorly_provider` into `platform`, newer wins, exit 3 and nothing written on a conflict | `platform` |
| `kiorly-test-provider-split-rehearsal` | `action=seed\|clean\|state` | synthetic rows (`w549.synth.` keys in two tables) for the rollback rehearsal | both databases, those keys only |
| `kiorly-test-provider-split-env` | `action=check\|probe` | embedded cutover helper, sha256-checked, `--check` only; consumer probe inside the Provider container | nothing |

## 2. Preconditions (all must hold; record each in the mailbox before step 1)

| # | Precondition | How it is checked | State today |
|---|---|---|---|
| P1 | W544 Pay owner port is SERVED by the Pay owner (the owner mounts `PayOwnerPortModule`, `SEPARATION_PORT_PAY_OWNER_SERVE=true`, shared port secret and allowed callers) | marketplace and backend-components `main` contain the mount and a deployed owner answers a signed `pay-owner` call; mailbox ANSWER from the owner (DeepSeek, deadline 26 Dec 03:00Z) | **NOT MET** (CODE-READ: provider side merged, provider-services PR 171 `2dca6854`; marketplace `main` has no mount, PR 577 only bumps the pin and is open) |
| P2 | N2 secret container: the per-product container `/kx/test/kiorly_provider` is known to OpenTofu (`databases += kiorly_provider`, import first because the bag was created outside OpenTofu by W545) | saved plan read, `import` then 0 destroy; T-10 `read view=bag` shows the key names | **NOT MET** (the bag exists with its two key names, MEASURED W545; not in OpenTofu state; owner: the `envs/test` stage owner) |
| P3 | N6 role split on `kiorly_provider` (owner, migrator, runtime, jobs; WS3 v3 template) and the negative permission matrix | window plus the WS3 apply; matrix output | **NOT MET** (the first cut uses the owner role like every TEST database; the switch can run with it, criteria 2 and 3 stay NOT MET) |
| P4 | The Provider environment for the Pay owner is decided: the helper writes only `DATABASE_URL` and the flag snapshot variables. The Pay owner variables (`PAY_OWNER_PORT_REMOTE=true`, `SEPARATION_PEER_SHARED_URL`, `SEPARATION_PORT_SECRET`, `SEPARATION_PORT_CALLER`, per `docs/PAY_OWNER_PORT_WIRING.md`) are NOT in it. Either P1 is met and they are set in the compose or the override file before step 7, or the coordinator accepts that money paths answer 503 `PAY_LEDGER_NOT_OWNED_HERE` (the guard is `deny`, MEASURED) and the money smoke is excluded | coordinator decision in the mailbox | **OPEN DECISION** |
| P5 | PR 172 merged on provider-services `main` at an exact head with `ci-required` green, the migrate image `<tag>` built, the two hash constants in `providersplit.tf` equal the sha256 of the two scripts in `<tag>` | `SSM kiorly-test-provider-split-delta tag=<tag> mode=dry` prints `script_hashes=match` | see section 6 |
| P6 | Window: the coordinator grants the TEST window (one apply or deploy at a time, no deploy running: the documents take the host deploy lock and refuse with 75), workstation load under 40, root disk over 5 GiB free | `read view=host` | per window |
| P7 | Pinned Provider release tag known (the tag that runs today, for the step 8 release and the rollback) | host release manifest or the last successful `Deploy to kx-test` run with `release=true` | per window |

## 3. Switch (TEST), numbered commands

Run the steps in order inside one window. A step that does not print the stated result stops the sequence; nothing later runs. Never run a release or `docker compose up` between step 4 and step 8 (a release restarts a stopped Provider).

| # | Command | Expected result | Evidence kept |
|---|---|---|---|
| 1 | `SSM kiorly-test-provider-split-snapshot` | `snapshot_key=...` with size, sha256, TOC entries; host restore seconds; scratch dropped; source catalog hash unchanged | key, size, sha256, restore seconds (the restore point of this window; the W547 snapshot is the earlier one) |
| 2 | `SSM kiorly-test-provider-split-read view=platformhash` and `view=ledger` and `view=provdb` | `platform` catalog md5, 606 tables, 233 ledger rows; `kiorly_provider` ledger of 8 finished rows, 293 tables, `kiorly.pay_ledger_guard=deny` | the values, for the before/after comparison in step 6 |
| 3 | `SSM kiorly-test-provider-split-env action=check` then `action=probe` | `helper_hash=match`, `check_exit=0` with the seven variable NAMES and nothing written; `cacheState=FRESH`, `refreshOk=1`, `refreshFailed=0` (the probe needs the Provider running, so it is before the stop) | outputs |
| 4 | Dry delta: `SSM kiorly-test-provider-split-delta tag=<tag> mode=dry` | `delta_gate=DRY`, copy status `PLANNED` or `UP_TO_DATE`, `conflicts` absent | counts, seconds |
| 5 | **Write freeze**: stop the Provider: on the host `docker stop kx-test-platform-provider-1` (switch-window document, see section 5). Check: `read view=host` no longer lists it. Then `SSM kiorly-test-provider-split-delta tag=<tag> mode=final` | the document refuses with exit 8 while the Provider runs; with it stopped: `asof_utc=<time>`, copy `APPLIED` or `UP_TO_DATE`, verify `VERIFIED`, `delta_gate=PASS` | `<cut>` = `asof_utc` as `YYYY-MM-DDTHH:MM:SSZ`, copy and verify counts and seconds |
| 6 | `SSM kiorly-test-provider-split-read view=platformhash` | the same catalog md5, table count and ledger rows as step 2 (nothing was dropped or changed in the catalog of `platform`) | before and after values |
| 7 | Write `/opt/kx/env/provider-database.env`: the cutover helper `kx-provider-split-env.sh` (the embedded copy, hash `8f5a6fd9...0599`) WITHOUT `--check` (switch-window document, see section 5) | exit 0 and one log line naming the seven variables; exit 65 means no credentials: nothing is written, go to step 11 | file mode 0600 (`stat`), names only |
| 8 | Release the pinned Provider image: `gh workflow run deploy-kx-test.yml --repo mshall/kiorly-provider-services -f release=true -f image_tag=<pinned provider-svc tag>` (the shared release workflow, launch guard first) | the `platform-provider` container is recreated, `up --wait` healthy | run id |
| 9 | Health: through the edge `GET /api/v1/health/ready` of the Provider and of `platform-api` and `platform-jobs`; database NAME of each container's effective `DATABASE_URL` (a read document, name only) | Provider 200 and names `kiorly_provider`; the others 200 and name `platform` | status codes, names |
| 10 | Flags: `SSM kiorly-test-provider-split-env action=probe` and the Provider `/api/v1/health/service` field `flagSnapshot` | `cacheState=FRESH` on the Provider that now reads `kiorly_provider` | state word, version, age |
| 11 | Smoke and parity (section 4 lists the evidence): provider `scripts/smoke.mjs`, route parity (92 routes), two-service runbook, `vertical-booking-p5-parity.mjs --env test` with `P5_SOURCE_URL` = `platform`, `P5_TARGET_URL` = `kiorly_provider` | not BLOCKED, exit 0 | outputs |
| 12 | Failure at any of 7 to 11: run section 3b | | |

### 3b. Rollback of the switch (the exact reverse, TEST)

| # | Command | Expected result |
|---|---|---|
| R1 | Stop the Provider if it runs: `docker stop kx-test-platform-provider-1` | not listed by `read view=host` |
| R2 | `SSM kiorly-test-provider-split-replay tag=<tag> mode=dry since=<cut> confirmTarget=platform` | `PLANNED`, `conflicts` absent, exit 0. Exit 3 means a conflict: nothing was written, stop, read the table and column names, decide with the owner; never take a whole side |
| R3 | `SSM kiorly-test-provider-split-replay tag=<tag> mode=apply since=<cut> confirmTarget=platform` | `APPLIED` with `written` equal to the planned inserts plus updates; run it a second time: `UP_TO_DATE`, `written 0` |
| R4 | `SSM kiorly-test-provider-split-replay tag=<tag> mode=verify since=<cut> confirmTarget=platform` | `VERIFIED` (every row the Provider wrote after `<cut>` exists in `platform` at the same or a newer version) |
| R5 | Remove `/opt/kx/env/provider-database.env` (switch-window document) | file absent |
| R6 | Release the same pinned Provider image (step 8 command) | Provider recreated on `platform.env` only; `/health/ready` 200; database name `platform` |
| R7 | `SSM kiorly-test-provider-split-read view=platformhash` | catalog md5, table count and ledger rows equal to step 2 |

Known limits of the rollback (stated, not hidden): rows DELETED in `kiorly_provider` after the cut are not replayed; rows written after the cut into the three Provider-only tables `ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy` and `ProviderAvailabilityPolicySet` have no table in `platform` and are not replayed (`--exclude ProviderAvailabilityAudit,ProviderAvailabilityPolicy,ProviderAvailabilityPolicySet`); the Provider must be stopped (a replay while it writes is only detected on a row it hits). `kiorly_provider` itself is never dropped by a rollback.

## 4. Evidence needed to flip the AH-C2 criteria to MET (after the switch)

Phase A (the Provider alone on its own database) moves no criterion to MET by itself (plan section 10): criteria 1, 5, 9, 10 need Phase B. The evidence below is what the switch window must produce; the rest stays NOT MET with its blocker.

| Criterion | Evidence from this runbook | Remaining blocker after the switch |
|---|---|---|
| 1 three independent databases | step 9 names per container (`kiorly_provider` for the Provider, `platform` for the others) | Marketplace and kernel databases (Phase B) |
| 2, 3 credentials and negative permissions | P3 done: role split and the WS3 matrix run with each identity | N6 |
| 6 one ledger per database | `read view=ledger`: 8 finished rows on `kiorly_provider` (MEASURED W547), none rolled back; `platform` 233 rows unchanged | Marketplace ledger still creates Provider tables in `platform` until Phase B |
| 7 fresh install and upgrade | provider-migrate on the empty database (done W547) plus boot against the restored copy | R1 finding 2 explained |
| 8 data reconciliation | step 5: `verify --mode equal --as-of` `VERIFIED` after the final delta (group tables equal in count and digest, kernel tables covered as of `<cut>`), sequences checked inside the tool, foreign keys in one transaction | none for the Provider group |
| 11 independent deployment | restart cycles of the Provider alone and of `platform-api` alone, each time the other stays ready (read documents), a rollback of the Provider alone (R1 to R7) | Marketplace on its own database |
| 12 Marketplace-disabled Business E2E | vertical booking with the Marketplace stopped (W531 G8) | N3 window |
| 13 backup restore and rollback | rollback rehearsal with synthetic writes (section 6, MEASURED) and, after the switch, a real R1 to R7; host restore seconds from step 1; the first uploaded `dumps/test/kiorly_provider/` object restored alone | first uploaded daily dump of `kiorly_provider` |
| flags (F3) | step 10 `cacheState=FRESH` on the switched Provider; outbox rows SENT, none DEAD with `no handler registered` | none |
| P5 G2 parity | step 11 `vertical-booking-p5-parity.mjs` not BLOCKED, exit 0, attestation digest recorded | none |

Instead of a 24 h watch (steer 26 Dec): restart cycles of the Provider (at least three stop and start cycles, each returning to `ready` and `FRESH`), outbox SENT and no DEAD after a burst of synthetic bookings, the snapshot restore proof, the rollback rehearsal, and an error count of zero in the Provider log over the smoke run. These are measurements, not durations; none of them is claimed equal to real time.

## 5. The three switch actions (built by W554, 26 Dec 2026; supersedes the "not built" text of W549)

The actions that change what the Provider runs on exist now as reviewed, hash-checked, parameter-checked T-11 documents (section 8 has the numbered window procedure; the commands in section 3 steps 5, 7, 9 and rollback R1 and R5 are replaced by them). They were run in DRY mode only; nothing was executed against the Provider.

## 6. Rehearsal record

MEASURED on TEST, tool at provider-services main `1893cae0` (plan section 14): final delta rehearse `delta_gate=PASS`, 4.40 s total, 469 rows written, 15,808 rows over 123 tables; `final` refuses with exit 8 while the Provider runs; rollback replay of synthetic rows dry exit 0, apply written 4, second apply `UP_TO_DATE`, `verify covered` VERIFIED, `platform` catalog and ledger unchanged, synthetic rows removed. The real stop, env write and release are UNVERIFIED.

## 7. Addendum (W553, 26 Dec 2026): preconditions P2 and P3 on TEST

P2 (N2 secret container in OpenTofu state): **MET** (MEASURED): saved targeted plan 1 import / 0 add / 0 change / 0 destroy, applied, re-plan `No changes` (workspace PR 627 carries the code). P3 (N6 role split): **MET for the Provider database** (MEASURED): `kiorly-test-provider-split-rolesplit action=apply` applied, `kiorly-test-provider-split-rolecheck view=all` 26 grants, 123 denials, 0 failures; `rolesplit action=reverse` exists for a rollback of the role split (rehearsed on scratch only). Not yet true: the Provider and the `provider-migrate` job use the NEW credentials. The cutover helper still writes the old login `kiorly_provider` (a member of the migrator, so it has DDL rights); step 7 of section 3 therefore needs the helper changed to `kiorly_provider_runtime` first. Details: plan section 15.


## 8. Executable window procedure (W554, 26 Dec 2026): documents, order, refusals

Status: **BUILT and DEPLOYED to TEST as SSM documents, FIXTURE_TESTED, dry-run MEASURED; the switch is NOT executed.** The coordinator grants the window; then run these documents in order. `SSM` notation as in section 1. Every document prints names, counts and verdict words only, takes the host deploy lock where it writes (exit 75 while a deploy runs), and works only on TEST in host database mode.

| Document | Parameters | Role |
|---|---|---|
| `kiorly-test-provider-split-switch-preflight` | `tag` | read only; one PASS/FAIL table; `switch_preflight=PASS|FAIL` with the blocker names |
| `kiorly-test-provider-split-switch-freeze` | `mode=dry|apply` | stop the Provider (30 s grace), record `freeze_utc` and the last-write watermark; refuses (exit 9) without a snapshot marker younger than 4 h; invalidates an older final-delta marker |
| `kiorly-test-provider-split-switch-write-env` | `mode=dry|apply`, `payOwner=remote|deferred` (no default) | writes `provider-database.env` atomically, 0600, runtime role `kiorly_provider_runtime`; refuses unless: file absent (7), Provider stopped (8), freeze recorded (9), final delta marker `PASS` newer than the freeze and under 1 h old (10), helper hash equals the reviewed constant (5), runtime role logs in (5), flag snapshot FRESH on a one-shot probe (11), and for `remote` all 8 Pay owner operations answer (12). `deferred` is the explicit choice that money paths answer 503 `PAY_LEDGER_NOT_OWNED_HERE` |
| `kiorly-test-provider-split-switch-remove-env` | `mode=dry|apply` | rollback step; refuses while the Provider runs (8), without `env.state` (11), and (11) if the Provider ever ran on the file and no `replay verify` passed after it stopped |
| `kiorly-test-provider-split-switch-verify` | none | read only: env file mode, per container state and effective role and database NAME, readiness, flag snapshot words, Pay owner mode word, switch state |

There is no separate `start` document: step 9 is the existing release workflow (it recreates the container with `up --wait`); `switch-verify` is the health check.

Credentials: the Provider runtime reads the `kiorly_provider_runtime` role (key `kiorly_provider_runtime_password` of the host bag, never printed). `provider-migrate` (run and dry) uses the migrator role (`kiorly_provider_migrator_password`); copy and verify keep the old `kiorly_provider` login, which is only the documented rollback and tooling login. The env helper hash is the one of workspace `main` `32262be3` (`b1ada7b2...3424`).

### 8a. Switch (coordinator grants the window, then these 12 steps in order)

| # | Command | Must print |
|---|---|---|
| 1 | `SSM kiorly-test-provider-split-switch-preflight tag=<tag>` | `switch_preflight=PASS` (a FAIL names its blockers: stop) |
| 2 | `SSM kiorly-test-provider-split-snapshot` | restore point (writes `snapshot.ok`) |
| 3 | `SSM kiorly-test-provider-split-read view=platformhash`, `view=ledger`, `view=provdb` | the before values |
| 4 | `SSM kiorly-test-provider-split-switch-freeze mode=dry`, then `mode=apply` | `switch_freeze=DRY_READY`, then `PASS` |
| 5 | `SSM kiorly-test-provider-split-delta tag=<tag> mode=final` | `delta_gate=PASS` (writes the final marker) |
| 6 | `SSM kiorly-test-provider-split-read view=platformhash` | equal to step 3 |
| 7 | `SSM kiorly-test-provider-split-switch-write-env mode=dry payOwner=<remote|deferred>`, then `mode=apply` | `switch_write_env=DRY_READY`, then `APPLIED` |
| 8 | release: `gh workflow run deploy-kx-test.yml --repo mshall/kiorly-provider-services -f release=true -f image_tag=<pinned provider-svc tag>` | run green, `up --wait` healthy |
| 9 | `SSM kiorly-test-provider-split-switch-verify` | Provider `role=kiorly_provider_runtime database=kiorly_provider`, others `platform`, readiness 200, `cacheState=FRESH` |
| 10 | smoke and parity, section 3 step 11 | exit 0 |

Rollback (any failure from step 7 on): `switch-freeze mode=apply` (if the Provider runs; in rollback context it records `freeze-rollback.state`), `replay mode=dry|apply|verify since=<cut> confirmTarget=platform` (R2 to R4), `switch-remove-env mode=apply`, the same release (step 8), `read view=platformhash` equal to step 3. The post-switch gate is the evidence run of section 4; there is no observation wait.

## 9. Dry-run record (W554, MEASURED on TEST, Provider untouched)

Preflight `tag=1893cae0-provider-migrate`: 15 PASS, 10 FAIL. Real blockers today: `disk_free_root_gib` (6.5 GiB free, needs more than 8) and the Pay owner port (`served=unknown reason=pay-owner-definition-missing`: the Marketplace TEST build does not serve the port, so the 8 operation rows have no answer; W552 fix not deployed). All other rows PASS, including `rolecheck_all` (26 grants, 123 denials, 0 failures), `delta_dry` (script hashes match, `PLANNED`), `flag_snapshot_fresh` and the runtime login. `switch-freeze mode=dry`: `DRY_NOT_READY` (no restore point yet, by design). `write-env mode=dry` (both modes): refuses on stopped Provider, freeze and delta marker, and for `remote` on the Pay owner port; `deferred` has no Pay owner blocker. `remove-env mode=dry`: `NOTHING_TO_DO`. `run migrate-dry` on the migrator role: `UP_TO_DATE`, 8 applied, 0 pending. Platform catalog hash and ledger unchanged; the Provider container start time unchanged; no env file.

## 9a. Disk blocker closed (W557, MEASURED on TEST, 26 Dec 2026)

- Before: root 28.02 GiB, 4.08 GiB free (86% used) while a release was in flight; 6.33 GiB free right after it (78%). Docker images 21.2 GB of which 8.1 GB unused; containerd 20 GB; `/var/log` 371 MB; `/tmp` 348 MB; ssm 73 MB; database volume 168 MB (not touched); build cache 0.
- Action: only the existing fixed document `kiorly-test-host-triage-clean` (no volumes, no database, nothing under `/opt/kx`), run when no `Deploy to kx-test` was active (it removes images that no container uses, so never run it during a release). Nothing new, no role change, no `dumps/` or snapshot touched (those are not on this host).
- After: 11.61 GiB free (59% used); images 13.08 GB, all 12 in use (0 reclaimable); 13 containers still running; `health/ready` 200 on api, apex and book. The rollback image of the previous platform release and the migrate image were pruned (both re-pullable from the registry; `switch-preflight` and `run` pull the migrate image themselves).
- Preflight re-run (`tag=1893cae0-provider-migrate`, read only): `disk_free_root_gib` PASS (11.6 GiB); 16 PASS, 9 FAIL, and the 9 FAIL are only `pay_owner_port_served` and the eight `pay_owner_op.*` rows (W552 not yet deployed to the Marketplace TEST). No other blocker.
- Order for the window: run `kiorly-test-host-triage-clean` immediately before step 1 (no deploy in between). Do not run a release between the clean and the freeze: one release pulls about 1.2 GB per changed image and the unused old images stay until the next clean.
- Lasting headroom: the running set alone is 13 GB of 28 GiB (16.4 GiB used, about 11.6 GiB left). Free space has fallen back to 4 to 6.5 GiB several times within a day or less of releases (11.75 GiB after W539 clean on 25 Dec, about 4 GiB by W549 on 26 Dec, 6.5 GiB at W554, 4.08 GiB today before this clean). A larger root volume (founder-owned, small TEST cost) is still advisable; this addendum only states the trend, no resize was made.

## 10. Window record (W558, 26 Dec 2026): the switch was EXECUTED on TEST

Status of this file changes from "NOT EXECUTED": the Provider has run on `kiorly_provider` (role `kiorly_provider_runtime`, Pay owner `remote`) since 2026-12-25 20:49:58 UTC. Every step of section 8a printed its expected result in order; no stop rule fired; the rollback was not needed and not run. Full tables, hashes and timings: plan section 17.

- Cut `<cut>` = `2026-12-25T20:46:53Z` (the `asof_utc` of the final delta); freeze 20:46:39; restore point `20261225T204453Z.dump`; `delta_gate=PASS` (535 rows written, 16,335 rows verified equal over 123 tables); `platform` catalog md5, 606 tables and 233 ledger rows equal before and after (also after the release).
- Provider write downtime MEASURED: 199.8 s from container stop to the new container start; ready 200 confirmed at the latest 325 s after the stop. The 10 to 15 minute estimate of section 16 of the plan was too high.
- Lessons for the next window (or a rollback): (1) the pre-window redeploy of the Provider at a main that carries the pay-owner client was needed (the preflight rows `pay_owner_*` need only the Marketplace, the e2e `from=provider` needs the client in the Provider image); (2) `docker stop` ended in a kill (exit 137) after the 30 s grace, so a rollback replay must start from the cut and not trust in-flight writes; (3) a re-release of the unchanged image does not recreate the container, so it is not a restart cycle; (4) run `kiorly-test-host-triage-clean` only when no release is in flight and only when the free root disk is under 10 GiB (it was 9.98 GiB, 11.60 GiB after), the preflight needs over 8 GiB; (5) the e2e document skips the intent steps while the Marketplace has no `PSP_MODE=sandbox-fake`.
- Still UNVERIFIED: the real rollback R1 to R7 after the cut, restart cycles of the Provider (needs a stop and start document that leaves the switch markers alone), the parity script and route parity on the split topology (no fixed document), Provider log and outbox status after a burst of bookings, payment intents through the owner.
- Rollback command order stays section 8a (any failure after write-env): `switch-freeze mode=apply`, `replay mode=dry|apply|verify since=2026-12-25T20:46:53Z confirmTarget=platform`, `switch-remove-env mode=apply`, the same release (`image_tag=1893cae0-provider-svc`), `read view=platformhash` equal to the step 3 values in plan section 17.2.

## 11. Operations documents (W559, 26 Dec 2026): parity, restart cycles, logs and outbox (BUILT, DEPLOYED to TEST, MEASURED)

Three more T-11 documents, same prefix, no role or policy change (Clinic PR 690, `providersplit-ops*.{tf,sh,mjs,cjs}`; offline allow/deny evaluation 12 allow and 68 deny cases, 0 failures). Every embedded file is base64 inside the document and its sha256 is checked on the host before use; the saved plan fails if a file changes without a new review. `SSM` notation as in section 1.

| Document | Parameters | What it does | Writes |
|---|---|---|---|
| `kiorly-test-provider-split-parity` | `tag` (migrate image), `part=all\|p5\|routes` | `routes`: GET status parity of the 92 Provider-owned parameterless paths from inside each container (Provider baseline 401 x 80, 200 x 7, 403 x 5; Marketplace 404 on all 92). `p5`: `scripts/separation/vertical-booking-p5-parity.mjs` in the hash-checked migrate image, source `platform`, target `kiorly_provider` on the runtime role, both connections held inside the host, sessions forced read-only by the script; a small embedded `psql` stand-in (the image has node and `pg`, no psql binary) answers its one call. Prints counts and a PASS/FAIL table, `parity=PASS\|FAIL`; exit 1 on FAIL | nothing |
| `kiorly-test-provider-split-restart` | `kind=graceful\|kill`, `mode=dry\|apply` | one stop-and-start of ONLY the Provider container (`docker stop -t 30` or `docker kill`, then `docker start`); never recreates it, never touches an env file, a marker or a database, never starts a stopped Provider (a stopped Provider means a freeze or a rollback is in progress: exit 3), takes the host deploy lock (75), refuses a Provider that is not ready first (4). Prints `stop_s`, `start_s`, `ready_s`, `down_s`, `fresh_s`, the exit code of the stopped run and 8 PASS/FAIL rows (ready 200, flag snapshot FRESH, state hashes of container environment, env file and markers equal, effective database and role equal, Pay owner mode equal, container really restarted, Marketplace container untouched and ready) | nothing (container state only) |
| `kiorly-test-provider-split-logs-outbox` | `lines=1..500`, `view=all\|logs\|outbox` | read only: Provider container facts, the last N log lines filtered for errors, redacted (URLs, e-mail, IPs, ids, tokens, 12-digit runs) and grouped, framework route-mapping lines ignored; outbox status counts of `kiorly_provider` and `platform`, oldest unsent age, highest attempts, DEAD rows by event type with a redacted error head, owner-access intent backlog | nothing |

Order for a measurement window: `parity` before and after anything that changes the Provider, `restart` dry then apply once per cycle (each run is self-contained), `logs-outbox` after the cycles. Use `kind=graceful` first: its exit code shows whether the image handles SIGTERM.

Findings of the build: (1) the shared host prelude `providersplit-switch2-lib.sh` creates its temp files inside a command substitution, so its exit trap cannot delete them: the files stay in `/run` (tmpfs, mode 0600, root) until reboot; the new documents avoid this; fixing the prelude changes five existing documents (owner: W554 lane, additive follow-up). (2) `switch-verify` prints `platform-jobs-1 missing` because the container is named without the `-1` suffix; cosmetic. (3) A release of the Provider (any image) keeps the switch: the env file is read again at recreate time.

## 12. Rollback rehearsal and re-apply (W559, 26 Dec 2026, MEASURED on TEST)

The documented rollback R1 to R7 was run for real on TEST against the switched Provider, then the switch was applied again, so TEST ends switched. No stop rule fired, no step diverged from sections 3b and 8a. Image pinned for both releases: `cce5b387-provider-svc` (the build with the SIGTERM handler, W560; it was the running image). Times UTC, 25 Dec 2026. TEST only, LIVE untouched, no real data or money.

| Step | Result |
|---|---|
| Restore point (`snapshot`) | `20261225T213814Z.dump`, 5,311,187 bytes, dump 1.71 s, host restore 17.17 s, 606 tables and 144,360 rows equal on both sides, marker written |
| R1 `switch-freeze` dry, apply | context `rollback`; container finished 21:38:50.37, **exit code 0** (the earlier image was killed with 137 after the 30 s grace); apply took 10 s |
| R2 `replay dry since=2026-12-25T20:46:53Z` | `PLANNED`, 238 rows over 123 tables: INSERT 2, UPDATE 1, TOUCH 7, SAME 227, KEPT_TARGET_NEWER 1; IDENTITY_MISMATCH, SAME_VERSION_DIFFERENT, STATE_REGRESSION, BACKUP_GAP, COLUMN_MISSING all 0 (no conflict), exit 0, 1.87 s |
| R3 `replay apply` twice | `APPLIED`, **written 10** (1.82 s); second run `UP_TO_DATE`, written 0 |
| R4 `replay verify` | `VERIFIED`, `bad=[]`, 123 tables, 2.72 s, marker `replay-verify.pass` written |
| R5 `switch-remove-env` dry, apply | `DRY_READY` (replay verified after the Provider stopped), `APPLIED`, env file absent |
| R6 release `image_tag=cce5b387-provider-svc` | run 51851987965 success, dispatch 21:40:18, new container started 21:42:20.29, run completed 21:43:24 |
| R7 | `platformhash`: md5 `8a894168e733276024c7bbf0b8eaa335`, 606 tables, 233 ledger rows, equal to the values before; `switch-verify`: Provider `role=platform database=platform`, ready 200, env file absent, `provider_pay_owner_port_remote=unset`, flag snapshot `UNMANAGED` (pre-switch state), `platform-api` start time unchanged (20:27:10) |
| Rollback downtime (Provider writes) | **209.9 s** from container stop (21:38:50.4) to the new container start (21:42:20.3); ready confirmed at the latest 394 s after the stop (release run completed 21:43:24); whole rollback from the first freeze call to the release run completion 4 min 37 s |
| Rollback RPO | 0 for every row present at the freeze: all rows the Provider wrote after the cut (10 row writes) were replayed and verified. Stated limits unchanged: rows deleted in `kiorly_provider` after the cut and the three tables `ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet` are not replayed |
| Conflicts | none (`KEPT_TARGET_NEWER 1` is the documented newer-wins rule on a `KvState` row that `platform` changed later, not a conflict) |
| Re-apply: `switch-preflight` | `switch_preflight=PASS passed=25 failed=0` |
| Re-apply: freeze, final delta | freeze apply: container finished 21:46:19.23, exit code 0; `delta final` `asof_utc=2026-12-25 21:46:29.530`, copy `APPLIED` written 264 (256 INSERT, 1 UPDATE, 7 TOUCH) of 16,591 rows over 123 tables, verify `equal --as-of` `VERIFIED` `bad=[]`, 4.42 s, `delta_gate=PASS`; `platformhash` equal again |
| Re-apply: write-env, release | `switch-write-env payOwner=remote` dry `DRY_READY`, apply `APPLIED` (Pay owner 8 of 8 operations answer); release run 51852881869 (dispatch 21:48:07), new container started 21:49:17.89, run completed 21:50:24 |
| Re-apply downtime | **178.7 s** stop (21:46:19.2) to new container start (21:49:17.9); confirmed ready at the latest 245 s after the stop |
| End state | Provider `role=kiorly_provider_runtime database=kiorly_provider`, env file mode 600, `provider_pay_owner_port_remote=true`, flag snapshot `FRESH`, ready 200, `platform-api` untouched, `platformhash` equal to the original values |

**The armed cut for the NEXT rollback is `2026-12-25T21:46:29Z`** (the `asof_utc` of the second final delta), not the first one. A rollback now runs section 8a (freeze apply, `replay dry|apply|verify since=2026-12-25T21:46:29Z confirmTarget=platform`, `switch-remove-env`, release of `cce5b387-provider-svc`, `platformhash`).

### 12a. Restart cycles on the switched Provider (MEASURED, `restart` document)

| Cycle | stop_s | start to ready_s | down_s (stop begin to ready) | exit code | rows |
|---|---|---|---|---|---|
| graceful 1 | 0.2 | 5.5 | 6.1 | 0 | 8 of 8 PASS |
| graceful 2 | 0.3 | 5.9 | 6.5 | 0 | 8 of 8 PASS |
| graceful 3 | 0.3 | 5.6 | 6.2 | 0 | 8 of 8 PASS |
| kill 1 | 0.2 | 5.4 | 5.9 | 137 | 8 of 8 PASS |
| kill 2 | 0.2 | 6.5 | 7.0 | 137 | 8 of 8 PASS |
| kill 3 | 0.2 | 4.2 | 4.7 | 137 | 8 of 8 PASS |

Every cycle: same database and role (`kiorly_provider_runtime` on `kiorly_provider`), env file, markers and container environment hashes equal, flag snapshot `FRESH` 0.2 to 0.3 s after ready, `platform-api` not restarted and ready. `RestartCount` stays 0 (manual stop and start). The graceful cycles exit with 0 in 0.2 to 0.3 s because the idle Provider has nothing to drain; a drain under load is not shown (see plan section 18).
