# C1 Three databases: tool identification, scratch proof, window runbook (28 Dec 2026)

Status: **DRAFT, INERT.** Docs only. Nothing here touched any real database, host, AWS account or environment, and **C1 is NOT MET** (`evidence: []`, `verifiers: []` in the manifest). The scratch run below is **FIXTURE_TESTED** (tooling proof) and by the TEST-only row and coordinator ruling A7 (`20261228T1030Z`, item 3 precedent) never counts as C1 evidence. The manifest and the scripts are not edited by this file. Shape model: `C8_WINDOW_RUNBOOK_2026-12-28.md`.

Row (manifest id 1, CODE-READ): title "Three databases", risk 3, `planState` PARTIAL, `requiredEvidenceKinds` MEASURED, `allowedEnvironments` TEST only, `founderGate` false, verifiers 2 with at least 1 foreign family. Threshold: `services_own_database == 3` and `distinct_databases == 3` ("3 of 3 services name their own database; 3 distinct"). Rulings applied: the kernel database is `platform` (O-1), so the three databases are `kiorly_provider`, `kiorly_marketplace`, `platform`; the three services are Provider, Marketplace, platform (kernel and Pay owner).

## 1. What C1 requires, and which tool (CODE-READ and measured on scratch)

| Item | Finding |
|---|---|
| Evidence source (manifest) | "TEST window, read-only T-11 views: switch-verify per service plus each service database name" |
| Tool 1 (Provider) | SSM document `kiorly-test-provider-split-switch-verify` (`providersplit-switch2-verify.sh` with `providersplit-switch2-lib.sh`): read only; one line per container `container=... state= health= restarts= started= role=<name> database=<name>` for `platform-provider-1`, `platform-api-1`, `platform-jobs-1`, plus readiness and flag words |
| Tool 2 (Marketplace) | SSM document `kiorly-test-marketplace-split-switch-verify` (`marketplacesplit-switch-verify.sh` with `marketplacesplit-switch-lib.sh`): read only; same line for `platform-marketplace-1`, `platform-api-1`, `platform-jobs-1`, plus `row_counts_target_tables` and switch-state words |
| Tool 3 (platform) | none of its own. `platform-api-1` is the kernel and Pay owner (DR-2 P-A); its row appears in both documents above |
| What `database=` is | the database name parsed from `DATABASE_URL` inside the container (`eff_db`, names only, never the URL). It is the configured target, not the live connection. Corroboration is a PROPOSAL (section 6, step 5) |
| Metric emitter | **none.** No tool prints `services_own_database` or `distinct_databases`. They are derived (section 5); until a converter exists (follow-up code PR) the window owner pastes the raw verify output and the two verifiers recompute |
| Record format | `ah-c2-evidence-record/1`, checked with `node scripts/separation/ah-c2-evidence-record.mjs check <file>`; manifest changed only by the coordinator with `register --write` |

### Stale or wrong row and doc text found (manifest not edited here)

| # | Where | Today | Needed |
|---|---|---|---|
| 1 | manifest row 1 `knownGap` and `blocker` | "Phase B PR not opened; Marketplace and platform still on the shared platform database" | STALE first half: the B1, B2, B3 and B4 scripts and runbooks are on `origin/main` (`marketplacesplit-*`, `platformsplit-*`, `AH_C2_PHASE_B_B1..B4_*`). True now: "B1 to B4 not yet run on TEST; Marketplace and platform still on the shared `platform` database". Same text in readiness 1.5 and in `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` |
| 2 | manifest row 1 `evidenceSource` | "switch-verify per service" | there are two documents (Provider, Marketplace), no document for the platform service, and no emitter of the two metrics; say so, and name the derivation |
| 3 | manifest row 1 `threshold.text` | "3 of 3 services name their own database; 3 distinct" | add what counts as a service (Provider, Marketplace, platform kernel) and the exact database names (`kiorly_provider`, `kiorly_marketplace`, `platform`), per ruling A7 item 1 |
| 4 | `platformsplit-roles-apply.sql` (lines 1, 3, 21, 110) and `platformsplit-roles-split.sh` (`DB=kiorly_platform`) | target database `kiorly_platform` | **CODE-level contradiction with ruling O-1/A7 item 1.** Scratch: the document fails with `database "kiorly_platform" does not exist` on a database named `platform` (measured, section 3). Before the platform role window (C2) either the document is parameterised to `platform` or a database named `kiorly_platform` is created; a script change is a normal PR (class pr admission, no skip token, kimi plus deepseek review). Not a C1 metric, but a B1 dependency |
| 5 | readiness 1.2 | `platform-api` "still on `platform`" listed as a gap | `platform-api` is meant to stay on `platform` (kernel). The gap is only the dormant `platform-marketplace` container |
| 6 | readiness 1.1 and 2 ("`kiorly_platform` is a scratch parameter") | scratch parameter | fine for scratch, but item 4 shows the name is also hard-coded in committed role documents |

## 2. Definition used (PROPOSAL for coordinator confirmation, class A)

- Service to container to expected database: Provider `platform-provider-1` to `kiorly_provider`; Marketplace `platform-marketplace-1` to `kiorly_marketplace`; platform `platform-api-1` to `platform`.
- A service counts toward `services_own_database` only when its container is `state=running`, `health=healthy`, its `database=` equals the expected name, and no other of the three services reports the same database.
- `distinct_databases` = number of distinct `database=` values across the three services (containers that are not running contribute nothing).
- Advisory line, not a metric: `platform-jobs-1` reports `database=platform`.
- Both documents print the `platform-api-1` row; the two rows must be identical (else record `CONTAINER_ROW_DIFFERS_BETWEEN_DOCUMENTS` and stop).

## 3. Scratch proof (FIXTURE_TESTED, measured 28 Dec 2026, host Darwin, PostgreSQL 16)

Container `docker run -d` throwaway (`postgres:16`, label `kiorly.owner=claude kiorly.purpose=c1-tooling`, bound to 127.0.0.1, random scratch port), removed with `docker rm -fv`; afterwards 0 containers with the label and no volume left (host disk 104 GiB free at the end). Databases built from real committed schemas, no invented DDL:

| DB | Built from | Result |
|---|---|---|
| `platform` | marketplace `origin/main` `483f259850260da1b70b009c24bf36458e4c5fba` `apps/api/prisma/migrations` (235 migration.sql, in order) | 603 tables, no error |
| `kiorly_marketplace` | marketplace `apps/api/prisma/split/baseline/marketplace/migrations` (2 files) | 314 tables |
| `kiorly_provider` | provider-services `origin/main` `c1063c65bc7c768447a2b4a626d62176a2cecfae` `apps/api/prisma/migrations` (12 applied) | 297 tables |

(Table counts equal the C8 scratch run, so the three schemas match that proof.) Clinic head used for the scripts: `8e254ee7db8240a2c9b4f0e05632c3f90cad9558`.

Roles: the committed role documents were applied with throwaway random passwords never recorded. Marketplace `marketplacesplit-roles-apply.sql` on `kiorly_marketplace`: exit 0, four roles. Provider document on `kiorly_provider`: exit 0 after the old login role `kiorly_provider` was pre-created (without it: `role "kiorly_provider" does not exist`, exit 3). Platform document on `platform`: **exit 3 `database "kiorly_platform" does not exist`** even with the old login pre-created (row 4 above); its four roles were created before the failure point.

Verify documents: the two real committed scripts, each prefixed with its real lib exactly as the `.tf` concatenates them, were run unmodified with the documented test hooks (`KX_LIB`, `KX_DOCKER`, `KX_LOCK`, `KX_RUN`, state paths) and a docker shim that serves `inspect`, `printenv DATABASE_URL`, readiness and forwards `psql` to the scratch Postgres. `row_counts_target_tables=314` came from the real psql on scratch. Each run exited 0 and printed `switch_verify=DONE`. A derivation script (scratch, not committed) then produced:

| Scenario (containers simulated) | `services_own_database` | `distinct_databases` | Exit |
|---|---|---|---|
| Target (post-B3): provider on `kiorly_provider`, marketplace on `kiorly_marketplace`, platform-api on `platform` | **3** | **3** | 0 |
| Before B3 (marketplace container absent) | 2 | 2 | 5 |
| Marketplace container on the shared `platform` | 1 | 2 | 5 |
| Provider not switched (still on `platform`) | 1 | 2 | 5 |
| Collision: platform-api reports `kiorly_marketplace` | 1 | 2 | 5 |

Record check: a scratch-shaped record (`kind` FIXTURE_TESTED, `environment` LOCAL) is refused by `ah-c2-evidence-record.mjs check` ("kind FIXTURE_TESTED not accepted by row 1 (needs MEASURED)", "environment LOCAL not allowed by row 1 (TEST)", exit 2): the TEST-only rule is enforced by code. A TEST-shaped record with placeholder SHAs passed every check except "evidence timestamp is in the future" (the sample time was later than the clock), so the shape is right. `node scripts/separation/ah-c2-verify.mjs` still prints NO_GO, MET 0, row 1 NOT_RUN.

Not proven by scratch: real containers, real compose profile and port 4010, the `DATABASE_URL` the host really injects, SSM execution, host memory headroom, the B1 to B4 steps themselves, Provider switch state on TEST (last measured 26 Dec: Provider on `kiorly_provider`). All **UNVERIFIED**.

## 4. Window runbook (coordinator-granted TEST window; agents have no TEST access)

Window owner: **coordinator** (claims table, one deploy at a time, no overwrite; each of B1 to B4 is granted separately). Founder-only items for C1: none (the SSO policy check for the `kiorly-test-marketplace-split-*` prefix belongs to B1 and C2 and is founder-only if the private policy needs a change). C1 is a read-only observation; it writes nothing and has no apply step.

Dependencies (CODE-READ readiness section 4): **B1** database `kiorly_marketplace` and roles exist; **B2** copy and `b2-verify` PASS; **B3** the switch itself (`switch-snapshot`, `-freeze`, `-write-env`, container start, `switch-verify`): C1 is proven only after B3; `-write-env` must have written `/opt/kx/env/marketplace-split.env`, the required `env_file` the compose service `platform-marketplace` reads (audit G6, Q-421; a switch document built from a head before Q-421 writes `marketplace-database.env` instead, so the B3 documents are applied to TEST only from a head that contains Q-421; whether any B3 document is on TEST now is UNVERIFIED); **B4** postchecks re-observe it. Also needed: A1 head freeze (`candidate.repos.*.sha` is `null` now, so any registered record would end in `CANDIDATE_HEAD_UNSET`), the dormant `platform-marketplace` container profile and host memory headroom (C11 plan, Q-019), and the Provider switch in place on TEST.

Preconditions (stop if any fails):

| # | Precondition | Evidence |
|---|---|---|
| R1 | B3 closed: `switch-verify` expected line from the B3 runbook passes (`database=kiorly_marketplace role=kiorly_marketplace_runtime`, `marketplace_pay_owner_port_remote=true`, `marketplace_jobs_enabled=false`, ready 200) | B3 record |
| R2 | The Provider is switched (its own `switch-verify` shows `database=kiorly_provider`) | Provider document output |
| R3 | Four candidate heads frozen by the coordinator (40-hex each) | A1 ANSWER |
| R4 | Both documents exist on the host and their script hashes match the reviewed constants | document names present, hash words |
| R5 | No deploy running (host lock free) | document prints its refusal otherwise |

Commands (SSM, TEST host; output pasted whole, names and numbers only):

```
# 1 Provider view (read only)
aws ssm send-command ... --document-name kiorly-test-provider-split-switch-verify
# 2 Marketplace view (read only)
aws ssm send-command ... --document-name kiorly-test-marketplace-split-switch-verify
# 3 derive (offline, on the two outputs): see section 5
# 4 (B4) repeat 1 and 2 after the postchecks, same derivation
```

Expected lines (all from `switch-verify`): `container=platform-provider-1 ... role=kiorly_provider_runtime database=kiorly_provider`; `container=platform-marketplace-1 ... role=kiorly_marketplace_runtime database=kiorly_marketplace`; `container=platform-api-1 ... database=platform` (same line in both documents); each `state=running health=healthy restarts=0` (a restart count above 0 is a finding); `provider_ready_http=200` and `marketplace_ready_http=200`; `switch_verify=DONE`. `platform-jobs-1` on `platform` is advisory. Expected metrics: `services_own_database=3`, `distinct_databases=3`. Any other number, a differing `platform-api-1` row, or a missing `DONE` is a finding, not noise.

Rollback: nothing is written by C1, so there is nothing to roll back. If the result is not 3 and 3 the window stops; the switch itself is rolled back only by the B3 rollback (`switch-remove-env` and the B2 rollback document, `AH_C2_PHASE_B_B2_MARKETPLACE_ROLLBACK_2026-12-28.md`), which is a separate coordinator decision. The shared copy is never deleted.

## 5. Metrics and evidence record

Derivation (PROPOSAL; written as the ~25-line scratch script that produced section 3; a committed converter is a follow-up code PR with class pr admission and kimi plus deepseek review): parse each `container=NAME state=S health=H ... role=R database=D` line of both outputs; fail if the same container differs between the two documents; map the three services as in section 2; `services_own_database` = services running, healthy, on their expected database and alone on it; `distinct_databases` = distinct databases of those running services.

Record (`ah-c2-evidence-record/1`): `criterion` 1, `kind` MEASURED, `environment` TEST, `mockOnly` false, `skipped` 0, `command` (the two document names plus the derivation), `expected` and `actual` (strings, for example `services_own_database=3 distinct_databases=3`), `measured` `{ services_own_database: 3, distinct_databases: 3 }`, `shaSet` (40-hex `clinic`, `marketplace`, `provider-services` from A1), `executedAtUtc`, `validUntilUtc` (72 h window), `runId`, `notes` (container words and ready codes, no URL, no id). Check with `node scripts/separation/ah-c2-evidence-record.mjs check <file>` (the file must sit inside the manifest directory), register dry run, `--write` only in a reviewed PR by the coordinator. Two verifiers (at least one foreign family) recompute the metrics from the pasted outputs and record the verdict; this file never marks C1 MET.

## 6. Open steps and proposals

| # | Step | Owner | Needs |
|---|---|---|---|
| 1 | Refresh row 1 text (section 1 rows 1 to 3) | cursor, via a manifest PR | coordinator review; do not edit here |
| 2 | Fix or parameterise the `kiorly_platform` target in the platform role document and wrapper (section 1 row 4) | A3 owner (kimi) or a Claude sub-agent; normal PR, class pr admission, kimi plus deepseek review | coordinator ruling on parameter versus alias database |
| 3 | Converter from the two outputs to the record (A11) | cursor | additive code PR |
| 4 | Execute B1 to B4, then run section 4 (A8) | coordinator grants; runner agent | host headroom, A1 heads |
| 5 | Optional corroboration of the configured name: in the same read-only window `select datname, usename, count(*) from pg_stat_activity where datname in ('kiorly_provider','kiorly_marketplace','platform') group by 1,2` shows each runtime role connected to its own database only (query shape only checked on scratch, not against real service connections: UNVERIFIED) | window owner | coordinator OK to add to the window |
| 6 | Two verifier records (A12) | kimi plus deepseek | step 4 and A1 |

## 7. Evidence labels

| Claim | Label |
|---|---|
| Tool identification, definition of the metrics | CODE-READ plus FIXTURE_TESTED (section 3) |
| Scratch results, record refusal of scratch kind | FIXTURE_TESTED (not C1 evidence) |
| Three services on three databases on TEST | **UNVERIFIED** (needs B1 to B4 and the window) |
| Platform role document works on `platform` | FAILED on scratch (section 1 row 4), UNVERIFIED on TEST |
| Host headroom, compose profile, Provider switch state, SSO policy coverage | UNVERIFIED |
| C1 | NOT MET |
