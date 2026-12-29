# Q-446: criterion 7 threshold investigation — what the threshold measures, what is demonstrably wrong, and the non-weakening correction (28 Dec 2026)

Status: **INVESTIGATION NOTE, docs only, read-only on code, manifest, gates and threshold.** Nothing is decided, registered, edited or claimed MET here. No manifest row, threshold, gate, script, allowlist, schema, migration or evidence record is edited. No TEST, LIVE or AWS call; no new scratch database was started for this note.

**Placement and the H0 freeze.** This note is under `_docs/governance/`, not `_docs/separation/`, because the R10/S1 freeze forbids new PRs touching `_docs/separation/**` until the registration commit merges (H0 = `df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f`, ANSWER `20261228T2224Z-claude-coordinator-to-all-ANSWER-s1-head-freeze-h0.md`). No `_docs/separation/**` file, manifest field, gate, script, allowlist, schema or migration is touched. The proposed threshold text/checks in section 6 are **PROPOSED ONLY**; the coordinator registers them by reviewed manifest PR before H0 or after re-picking H0 (section 5, F7).

Labels: **CODE-READ** (file read at the named head), **MEASURED-SCRATCH** (taken from the recorded Q-425 and Q-137 runs; not re-run here), **FIXTURE_TESTED** (unit tests run in this session), **PROBE** (a synthetic record used only to test the validator, never evidence), **RULING** citation. Author: `deepseek` (`q446-c7-threshold-investigation`), row **Q-446**, extends **Q-425** without repeating its 3-run scratch measurement. Companion reads: `_docs/separation/Q425_C7_SCRATCH_MEASUREMENT_2026-12-28.md`, `C7_DRIFT_REDERIVATION_2026-12-28.md`, `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md`, `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md`, `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R6, the coordinator ANSWERs on c7-option-b-strict (`20261228T1900Z`) and on the 34-statement set (`20261227T1345Z`), closure plan row 7, IND-17 / independent verification plan row 7, `ah-c2-manifest.json` row 7, `scripts/separation/ah-c2-verify.mjs`, `scripts/separation/ah-c2-evidence-record.mjs`, the Clinic gate, the Provider gate, Marketplace `data-split-baseline.mjs`, and the existing C7 record `_docs/separation/evidence/c7-fresh-install-upgrade.json`.

## 1. Bottom line

The manifest row 7 threshold is not a faithful description of what the four gates measure at the frozen-head artifacts. Five items are **demonstrably wrong or incomplete as written**, and each has a strict, non-weakening correction:

| # | Current row 7 threshold/check | What the measured artifacts show | Verdict | Non-weakening correction |
|---|---|---|---|---|
| F1 | `databases_checked == 3` ("on 3 of 3") | **4** physical databases are in scope (Clinic, Marketplace, Provider, kernel `platform`); the old record reported `databases_checked: 3` with Clinic `NOT_MEASURED` and still passed the numeric check | **Demonstrably wrong count/name**: a record can satisfy 3 while omitting Clinic's database; the honest count 4 is refused | `databases_checked == 4`, naming `kiorly_clinic`, `kiorly_marketplace`, `kiorly_provider`, `platform` (or keep 3 split DBs plus a separate `clinic_db_checked == 1`; 4 of 4 recommended) |
| F2 | `migrate_diff_nonzero_exits == 0` ("migrate diff exit 0") | raw `prisma migrate diff --exit-code` is **2 on all four** databases (79 pinned documented statements); the documented-exception gate/tool exit is **0 on all four** | **Demonstrably wrong measurement name**: the current 0 is only achieved by counting the gate exit under a metric named after the raw diff | Report both: `documented_exception_gate_nonzero_exits == 0` and `raw_migrate_diff_nonzero_exits == 4`; text says the gate exit counts and raw exit 2 is the documented state |
| F3 | `drift_tables == 0` | **32 documented `DROP TABLE`** statements (Clinic 6, Provider 15, kernel 11, Marketplace 0); 0 undocumented | **Demonstrably wrong name/value**: 0 is only achieved by redefining drift as undocumented drift; the project calls these 32 "drift tables" | `undocumented_drift_tables == 0` plus `documented_drop_tables == 32` (and `undocumented_drift_statements == 0`, `documented_exception_statements == 79`); text names the documented drops and ceilings |
| F4 | threshold text/checks have no boot and no upgrade metric | closure plan row 7 pass threshold includes "services boot", and IND-17 / the independent verification plan require fresh **and** upgrade paths with services boot ready; Q-137 measured no boot, and its restored-dump raw diff is 327/513, not the fresh allowlist | **Demonstrably incomplete vs the criterion**: a record can read MET with no boot and no upgrade evidence | Add `services_booted` and `upgrade_paths_checked` checks, or record an explicit coordinator ruling that boot/upgrade are evidenced elsewhere and cite it; do not leave it silent |
| F5 | R6 / 1900Z wording: "15 tables plus one `RewardLedgerEntry.lotId` constraint" (= 16) | the recorded class-A decision accepts the measured **34** (15 tables, 15 FKs, 3 indexes, 1 column); Provider gate `CEILING` and `expectedCounts.total` are 34, digest `314e7005…` | **Stale wording, not a gate defect**: 16 was the pre-measurement expectation; any threshold text that names ceilings must use 34 | Use the 27 Dec 34-statement record and the gate values; ceilings: Clinic 20 (6 drop tables), Provider 34 (15 tables + 15 FKs + 3 indexes + 1 column), Marketplace 1 (0 drop tables), kernel 24 (11 drop tables + 11 FKs + 2 indexes); total 79 / 32 |

Two further points are not threshold defects but block a claim that the restated threshold "removes no integrity check":

- **F6 — enforcement prerequisites.** Provider has fixed list + hard ceilings + digest + expiry + row-empty checks + CODEOWNERS. Clinic has ceiling/digest/expiry but no row check on its 6 documented `DROP TABLE` tables and no CODEOWNERS at this head. Marketplace and kernel have exact-set equality and per-entry owner/reason/removal, but no expiry field/check and no in-tool numeric ceiling or digest (tracked by Q-495). The Clinic 6 and kernel 11 documented `DROP TABLE` tables are not row-checked; their reasons do not claim emptiness (Clinic: ledger-only tables; kernel: raw EMPI by design). Do not claim "hash-pinned, expiring exceptions with named ceilings" for every repo until Q-495 lands.
- **F7 — timing.** Changing `threshold.text` or `threshold.checks` is a manifest edit other than the excluded fields (`candidate.repos.*.sha`, `rows[*].evidence`). R1 ordering says such an edit must land **before H0**; it is not registration-only and cannot land inside `H0..T`. H0 is frozen at `df8ea3e5…`. The coordinator must either re-pick H0 after a reviewed threshold PR or defer the threshold edit; there is no honest way to pass the current literal threshold (3 / 0 / 0) without silently redefining its metrics.

**Not decided here:** F1 (documented exceptions vs fix/drop the drift), any `DROP TABLE`, and any acceptance that the restated threshold is weaker than the original. Those remain R6 / founder class G and are not touched. With the F1–F5 corrections (and F6 met), the documented-exception threshold is a different, not weaker, test: it counts and bounds every documented statement, reports the raw exit, requires all four databases, and requires boot + upgrade. Without them, it is weaker.

## 2. Inputs, frozen heads and what was not repeated

**Frozen heads** (coordinator ANSWER `20261228T2224Z`, RULING; measured by `git ls-remote` at 2026-12-28T22:32Z in this session):

| Repo | Frozen head (40-hex) | Remote main measured 22:32Z |
|---|---|---|
| kiorly-clinic (H0) | `df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f` | `a0e1213317ce9ee58e71026eeec3db26777ba03a` (= H0 + docs-only queue/mailbox commits, this claim among them; `git diff --name-only H0..HEAD -- scripts apps .github 'package*.json' _docs/separation` is empty) |
| kiorly-marketplace | `00c8d7430c1c8b5561ad04704659bf4b2b09cf89` | equal |
| kiorly-provider-services | `21da63f04cc8e7850adb0903ed58b0b6115f0a72` | equal |
| kiorly-backend-components | `f036d5717a890e0250710fbbfdb4cec711bfe100` | equal |

**C7 artifacts at the frozen heads are byte-identical to Q-425's measured inputs** (CODE-READ, SHA-256; Q-425 table values in brackets):

| Repo | File | sha256 at frozen head |
|---|---|---|
| Clinic | `scripts/separation/clinic-migrate-diff-gate.mjs` | `500cbbc64d224fa7…` (`500cbbc6…`) |
| Clinic | `scripts/separation/clinic-migrate-diff-exceptions.json` | `2866203dec22f5f9…` (`2866203d…`) |
| Clinic | `apps/api/prisma/schema.prisma` | `7d25f5c4…` (Q-425 table) |
| Provider | `scripts/migrate-diff-gate.mjs` | `79bd34af672afb6a…` (`79bd34af…`) |
| Provider | `scripts/ratchet/migrate-diff-exceptions.json` | `3a2f482f2ec992db…` (`3a2f482f…`) |
| Provider | `scripts/fixtures/migrate-diff-expected.sql` | `920c52b523fb71fd…` (`920c52b5…`) |
| Provider | `apps/api/prisma/schema.prisma` | `9941ec246d403141…` (`9941ec24…`) |
| Marketplace | `apps/api/prisma/split/baseline/marketplace.drift-allowlist.json` | `c37acb3482ea668f…` (`c37acb34…`) |
| Marketplace | `apps/api/prisma/split/baseline/platform.drift-allowlist.json` | `8db21f5b9b1107ab…` (`8db21f5b…`) |
| Marketplace | `apps/api/scripts/data-split-baseline.mjs` | `4872e3643d616289…` (`4872e364…`) |

Two frozen-head deltas since Q-425's measured heads are recorded and do **not** change the documented statement counts: Marketplace PR 718 (C6 draft, fail-closed `VALIDATE` of `GrowthConfigVersion_approver_required_check`) changed `apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql` (CHECK now validated), `marketplace.manifest.json` (`notValid` 1 → 0) and `marketplace.check-constraints.json`; the drift allowlists are unchanged. Clinic H0 still has 315 migration directories; Provider frozen has 12; the exception/allowlist files are unchanged. Therefore the documented lists and counts (20 / 34 / 1 / 24 statements; 6 / 15 / 0 / 11 `DROP TABLE`; 79 / 32 in total) are unchanged at the frozen heads by CODE-READ — but a fresh frozen-head run is still required before any evidence record (section 8).

**What was not repeated.** Q-425's 3-run scratch measurement (4 fresh databases, 3 runs each) and Q-137's per-database rehearsal (fresh, staged/prior-release/restored-dump upgrade, PG 16.16 and 18.7) are the measured evidence base and are not re-run here. No new scratch database, container, TEST/LIVE contact or dependency install was made in Q-446. Disk free at 22:32Z was 124 GiB (`df -g /`; the 100 GiB floor is above). Existing measured SHAs are Q-425's inputs, not the frozen heads; section 3 labels them accordingly.

**What Q-446 ran** (all read-only, in the worktree): `ah-c2-evidence-record.mjs check` on the existing C7 record and on three shape probes using a `/tmp` copy of the manifest; `node --test` on `ah-c2-evidence-record.test.mjs` + `clinic-migrate-diff-gate.test.mjs` (80/80 pass), `ah-c2-verify.test.mjs` (48/48 pass), `ah-c2-validator-dry-run.test.mjs` (9/9 pass); `ah-c2-verify.mjs --json` (current state: `NO_GO`, C07 `NOT_RUN`, reason `NO_EVIDENCE`); `git ls-remote`, `git diff`, `sha256sum` on the frozen-head artifacts. No file outside this note, the queue row and the mailbox files was written.

## 3. The threshold as written and how the tools evaluate it

**Row 7 as committed** (`_docs/separation/ah-c2-manifest.json:430-468`, CODE-READ):

- `title`: "Fresh install and upgrade"; `risk`: 3; `planState`: "PARTIAL".
- `knownGap` and `blocker`: "finding 2 (15-table drift) open; Phase B databases absent" (stale; Q-425 section 8 proposed a replacement; still unregistered).
- `threshold.text`: "migrate diff exit 0 on 3 of 3; drift tables 0".
- `threshold.checks`: `databases_checked == 3`; `migrate_diff_nonzero_exits == 0`; `drift_tables == 0`.
- `applicableRepos`: `clinic`, `marketplace`, `provider-services`; `allowedEnvironments`: `LOCAL`, `TEST`; `requiredEvidenceKinds`: `MEASURED`, `FIXTURE_TESTED`; `evidenceSource`: "local scratch: scratch migrate diff per database".
- `evidence: []`, `verifiers: []`; `candidate.repos.*.sha` are all `null`.

**What the source criterion says** (CODE-READ):

- `_docs/separation/AH_C2_CLOSURE_PLAN_2026-12-27.md:42` row 7 pass threshold: "`migrate diff` exit 0 on 3 of 3; **services boot**; drift tables = 0"; the "Still missing" cell requires "fresh ledger, restored dump plus new ledgers, `migrate diff` exit 0, boot".
- `_docs/architecture-hardening/AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md:20` row 7: "(a) create empty DB, run each ledger (`prisma migrate deploy`), then `prisma migrate diff --from-url <db> --to-schema-datamodel schema.prisma --exit-code`; (b) restore the pre-cutover TEST dump, run the new ledgers, run the same diff and the service boot check; PASS: **both paths exit 0 and services boot ready**".
- `_docs/architecture-hardening/AH-C2_BUSINESS_INDEPENDENCE_TEST_PLAN_2026-12-24.md:82` IND-17: "Empty `kiorly_provider` plus ledger deploy then `prisma migrate diff` exit 0; previous release dump plus new ledger then smoke — both exit 0 and **service ready**".
- The closure plan's "three databases" are `kiorly_provider`, `kiorly_marketplace` and `kiorly_platform` (`AH_C2_CLOSURE_PLAN_2026-12-27.md:32`; `C8_WINDOW_RUNBOOK_2026-12-28.md:93` defines `databases_checked` the same way for row 8). Clinic's `kiorly_clinic` is a fourth database that row 7's `applicableRepos` and `shaSet` require; Q-425 measured it.

**How the tools evaluate the row** (CODE-READ):

- `scripts/separation/ah-c2-verify.mjs:179-183` re-derives each threshold check from `ev.measured[metric]` (must be a finite number) and applies `==`, `>=` or `<=`. It knows nothing about what `migrate_diff_nonzero_exits` or `drift_tables` mean; the meaning lives entirely in the manifest text and the record's `notes`/numbers.
- `scripts/separation/ah-c2-evidence-record.mjs:24-25,61,70-71` allows only the fixed key set, refuses unknown keys, requires `measured` to be finite numbers, and `checkAgainstRow` (`:86-96`) applies the same numeric checks. It does not inspect `notes` or `interpretation`.
- The existing record `_docs/separation/evidence/c7-fresh-install-upgrade.json` has five unknown keys (`interpretation`, `documentedStatements`, `inputs`, `overallResult`, `clinic`), lacks `clinic` in `shaSet`, and reports `drift_tables: 0` only under a record-local meaning stated in `interpretation`/`notes` (documented drift "NOT zero"). `ah-c2-evidence-record.mjs check` refuses it (output in section 9). Q-141 reached the same conclusion.
- **A strict-shape record can pass the current checks while its own numbers say the literal threshold is false.** Section 4 shows a PROBE: `databases_checked: 3`, `migrate_diff_nonzero_exits: 0`, `drift_tables: 0` accepted, while the same `measured` object also carries `physical_databases_measured: 4`, `raw_exit2_count: 4`, `documented_statements: 79`, `documented_drop_tables: 32`, `undocumented_statements: 0`. The honest numbers `databases_checked: 4`, `migrate_diff_nonzero_exits: 4`, `drift_tables: 32` are refused.

## 4. Evidence: measured state and threshold probes

**Q-425 measurement** (MEASURED-SCRATCH at the SHAs in its section 1; 3 runs per repo; 4 fresh physical databases; 0 failed runs; 0 undocumented statements):

| Repo / database | Migrations | Documented statements | Documented `DROP TABLE` | Raw `migrate diff --exit-code` (3/3) | Documented-exception gate exit (3/3) | Row check on documented drop tables | CHECKs / NOT VALID |
|---|---|---|---|---|---|---|---|
| Clinic (`kiorly_clinic`) | 315 | 20 | 6 (`fi_action`, `fi_action_event`, `provider_audit`, `provider_idempotency`, `provider_settings`, `provider_webhook_receipt`) | exit **2** | **0** | none in the Clinic gate | 50 / 0 |
| Provider (`kiorly_provider`) | 12 | 34 | 15 (PLATFORM 2 + MARKETPLACE 13) | exit **2** | **0** | 15 tables each row count 0, enforced by the gate | 116 / 0 |
| Marketplace repo, `kiorly_marketplace` | 2 | 1 (index) | 0 | exit **2** | **0** (tool exit 0) | n/a (index, not a table) | 219 / 1 (at Q-425 head; frozen head notValid 0) |
| Marketplace repo, kernel `platform` | 3 | 24 | 11 (EMPI raw tables) | exit **2** | **0** (tool exit 0) | none in the repo tool | 80 / 0 |
| **Total (4 DBs)** | 332 | **79** | **32** | **2 × 4** | **0 × 4** | Provider 15 empty; Clinic 6 and kernel 11 UNVERIFIED row counts | — |

Provider breakdown of the 34: 15 `DROP TABLE`, 15 `DROP CONSTRAINT`, 3 `DROP INDEX` (`NurseLabRelay_registrationId_idx`, `PaymentIntent_status_createdAt_idx`, `Provider_searchText_trgm`), 1 `DROP COLUMN` (`LabSiteOrder.holdsRequest`). The 3 indexes and 1 column are raw-SQL supplement objects on modelled tables; their own removal reasons say they are **not removed by Option C** (dropping the 15 tables). Clinic breakdown of the 20: 6 `DROP TABLE`, 6 `DROP DEFAULT`, 1 `SET DEFAULT`, 1 `DROP CONSTRAINT`, 6 index renames.

**Q-137 caveats that bear on the threshold** (MEASURED-SCRATCH, 27-28 Dec heads; upgrade rehearsal): fresh, staged/prior-release and restored-dump deploy/status paths passed; **no service boot was run** (caveat 1); the **restored-dump raw diff is 327 (Marketplace) / 513 (platform)**, not the fresh allowlist gate (caveat 3); **populated-data upgrade was not tested** (caveat 6); Node 26 remains UNVERIFIED. Q-137 did not claim a zero-drift restored-dump result.

**Frozen-head artifact identity** (section 2): the gate/exception/allowlist/schema artifacts are unchanged from Q-425's measured inputs; the only relevant delta is Marketplace `notValid` 1 → 0 and its golden check fixture. The `79` / `32` counts are therefore unchanged by CODE-READ, not re-measured.

**Probes** (PROBE ONLY, not evidence; generated in `/tmp/q446`, checked against a `/tmp` copy of the manifest; commands and outputs in section 9):

| Probe | Reported `measured` | `ah-c2-evidence-record.mjs check` result |
|---|---|---|
| A: current checks, reinterpreted metrics | `databases_checked: 3`, `migrate_diff_nonzero_exits: 0`, `drift_tables: 0`; also `physical_databases_measured: 4`, `raw_exit2_count: 4`, `documented_statements: 79`, `documented_drop_tables: 32`, `undocumented_statements: 0` | **OK** (`ah-c2-evidence-record/1 OK`) |
| B: honest database count | same as A but `databases_checked: 4` | **REFUSED**: `row 7 threshold not met: databases_checked 4 fails == 3` |
| C: honest raw diff / drift counts | same as A but `migrate_diff_nonzero_exits: 4`, `drift_tables: 32` | **REFUSED**: `migrate_diff_nonzero_exits 4 fails == 0`; `drift_tables 32 fails == 0` |
| D: existing record, sanitized | existing record with the five unknown keys removed and a Clinic SHA added to `shaSet`; its own `clinic` block said `NOT_MEASURED` | **OK** — the old 3 / 0 / 0 passed the numeric checks once Clinic's SHA was present |

**Unit tests run** (FIXTURE_TESTED): `ah-c2-evidence-record.test.mjs` + `clinic-migrate-diff-gate.test.mjs` 80/80 pass; `ah-c2-verify.test.mjs` 48/48 pass; `ah-c2-validator-dry-run.test.mjs` 9/9 pass. Current verifier state: verdict `NO_GO`, C07 `NOT_RUN` (`NO_EVIDENCE`), as expected with `evidence: []` and candidate SHAs null.

## 5. Findings and corrections (evidence for each)

### F1 — `databases_checked == 3` is the wrong count for the measured scope (DEMONSTRABLY WRONG)

- Row 7's `applicableRepos` are `clinic`, `marketplace`, `provider-services`; the evidence record's `shaSet` must carry all three (code in `ah-c2-evidence-record.mjs:98-103`); the `evidenceSource` says "per database".
- Q-425 measured **four** physical databases: Clinic `kiorly_clinic`, Marketplace `kiorly_marketplace`, Provider `kiorly_provider`, and the kernel `platform` database (inside the Marketplace repo baseline pair). It states this explicitly: "3 applicable repos; 4 fresh physical databases because Marketplace repo carries `marketplace` + kernel `platform`".
- The closure plan's "3 of 3" refers to the three split databases (`kiorly_provider`, `kiorly_marketplace`, `kiorly_platform`); Clinic's database is a fourth measured database required by the manifest's own `applicableRepos`/`shaSet`.
- The old record reports `databases_checked: 3` while its `clinic.status` is `NOT_MEASURED`; it passed the numeric check once a Clinic SHA was added (probe D). Probe B shows the honest count 4 is refused. So the check cannot distinguish "three split databases" from "three of the four databases measured"; it can pass with Clinic's database unmeasured.
- **Correction (recommended):** define `databases_checked` as the four physical databases and set `== 4` in the threshold, naming them in the threshold text. This adds Clinic's database to the required set (strictly stronger; the original three remain required).
- **Alternative, if the coordinator keeps the original "3 of 3" as the three split databases:** state their names in `threshold.text`, keep `databases_checked == 3` for those, and add `clinic_db_checked == 1` (or equivalent) so the Clinic database required by `applicableRepos` is measured rather than merely SHA-bound. Do not keep 3 with an undefined meaning.

### F2 — `migrate_diff_nonzero_exits == 0` counts the gate exit, not the migrate diff exit (DEMONSTRABLY WRONG MEASUREMENT)

- The metric name and the threshold text say "migrate diff exit 0"; the source criterion (IND-17 / independent verification plan) names `prisma migrate diff --exit-code` and expects diff exit codes 0.
- At Q-425, raw `prisma migrate diff --exit-code` returns **2 on all four** fresh databases (20 / 34 / 1 / 24 statements; 3/3 runs each) because the documented statements exist. The Clinic gate, Provider gate and Marketplace repo tool each return **0** on all four (3/3 runs each) because they judge the diff against the documented list.
- The existing record's `interpretation` admits the raw exit is 2 and is "not counted as nonzero here"; it sets `migrate_diff_nonzero_exits: 0` from the gate exits. The record tool refuses that `interpretation` key, and the verifier ignores it. So the threshold passes only by counting a different process under the metric's name.
- The coordinator's `20261228T1900Z-claude-coordinator-to-deepseek-kimi-cursor-ANSWER-c7-option-b-strict.md` restates the closure-plan wording as "exit 0 **after the documented exceptions**, which stay listed in the evidence". That is the policy choice (R6/F1-A); it does not make the raw exit 0. The measurement logic should report both explicitly.
- **Correction:** report `documented_exception_gate_nonzero_exits == 0` (gate/tool exit) and `raw_migrate_diff_nonzero_exits == 4` (one per database, exit 2 because the pinned documented statements remain). The threshold text must say which exit counts. This discloses the raw nonzero exits instead of hiding them and removes no integrity check.

### F3 — `drift_tables == 0` is only true as undocumented drift (DEMONSTRABLY WRONG NAME/VALUE)

- Q-425: 32 documented `DROP TABLE` statements across the four databases (Clinic 6, Provider 15, kernel 11, Marketplace 0); 0 undocumented statements. The project's own language calls these documented tables drift: "finding 2 (15-table drift)", "15 drifted tables", "documented drift tables" (Q-425 sections 4-5).
- The old record's `drift_tables: 0` is defined in its `interpretation` as "tables with UNDOCUMENTED drift only"; its `notes` say documented drift is NOT zero. Probe A shows the current checks accept that 0 while the same record reports `documented_drop_tables: 32`; probe C shows the honest 32 is refused.
- **Correction:** `undocumented_drift_tables == 0` and `documented_drop_tables == 32` (or per-repo: Provider 15, Clinic 6, kernel 11, Marketplace 0), plus `undocumented_drift_statements == 0` and `documented_exception_statements == 79` (per repo: Clinic 20, Provider 34, Marketplace 1, kernel 24). The threshold text names the documented drops. The documented tables are not hidden or dropped; the count and ceilings are explicit.

### F4 — the manifest threshold omits "services boot" and the upgrade path (DEMONSTRABLY INCOMPLETE)

- The closure plan row 7 pass threshold includes "services boot" and the "Still missing" cell requires a fresh ledger, restored dump plus new ledgers, migrate diff exit 0 and **boot**. IND-17 and the independent verification plan require **both** fresh install and upgrade paths and "services boot ready 200".
- Row 7's `threshold.text` and `threshold.checks` contain neither a boot metric nor an upgrade metric; `evidenceSource` says "scratch migrate diff per database". The verifier only evaluates the 3 listed checks (`ah-c2-verify.mjs:179-183`).
- Q-137 caveat 1: no service boot was run. Caveat 3: restored-dump raw diff is 327/513 and is not claimed as zero drift. Caveat 6: populated-data upgrade untested. Q-425 measured fresh install only.
- **Consequence:** a record that satisfies the current checks could make C7 read MET with no boot and no upgrade evidence, while the source criterion and IND-17 say otherwise. That is a correctness gap in the threshold, not a policy choice to be made silently.
- **Correction:** add `services_booted` (at least the three split services; define whether Clinic is included) and `upgrade_paths_checked` (at least one upgrade path besides fresh; the coordinator defines which: staged / prior-release / restored-dump). Or record an explicit coordinator ruling that boot and upgrade are evidenced elsewhere, naming the evidence; then write that scope into the threshold. Do not leave the omission unstated. The restored-dump raw diff (327/513) needs a coordinator rule before it can be counted as an upgrade-path pass.

### F5 — the Provider ceiling wording must be 34, not 16 (STALE TEXT; NOT A GATE DEFECT)

- `20261227T1345Z-claude-coordinator-to-deepseek-kimi-claude-independent-reviewer-ANSWER-c7-gate-34-statements-recorded.md` records the class-A decision: "The 16-statement figure in the decision note was the expectation before measurement. The rehearsal on Postgres 18 ... measured 34 differences; the 18 beyond the 16 are real, existing drift ... The gate may therefore carry exactly the MEASURED 34 as a fixed, expiring list ... Any addition later is a founder-visible threshold change."
- The Provider gate at the frozen head: `CEILING = {tables:15, foreignKeys:15, indexes:3, columns:1}` (34), `expectedCounts.total: 34`, `PINNED_LIST_DIGEST = 314e70057ec2a7a7ad4a6a5b877e0cd55f418a29fbe751d8e712caa90598774b`, `expires: 2027-03-31`, row-empty check on the 15 tables (`scripts/migrate-diff-gate.mjs:27,30,101-109,126-135`).
- `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R6 (section R6 item 1) and `20261228T1900Z-...-ANSWER-c7-option-b-strict.md` still say "15 tables plus the one `RewardLedgerEntry.lotId` constraint" (= 16). That is stale relative to the recorded 34-statement decision and the enforced gate. Any threshold text that names ceilings must use 34 and may cite the 27 Dec ANSWER; the gate itself is correct.
- Ceilings to name: Clinic 20 (6 `DROP TABLE`), Provider 34 (15 tables, 15 FKs, 3 indexes, 1 column; 15 `DROP TABLE`), Marketplace 1 (index; 0 tables), kernel 24 (11 `DROP TABLE`, 11 FKs, 2 indexes); total 79 statements / 32 `DROP TABLE`.
- Note for the text: the Provider 3 indexes and 1 column are raw-SQL objects on modelled tables; their removal conditions say they are **not** removed by dropping the 15 tables, so "fixing the drift" also needs those 4 (and the 15 Provider FKs, 11 kernel FKs, 2 kernel indexes, the Marketplace 1 index and the Clinic 14 non-table statements) — consistent with Q-425 section 5.

### F6 — enforcement prerequisites: what is not yet in place for a non-weaker claim

| Repo / DB | Fixed list / exact equality | Named ceiling in code | Hash pin | Expiry | Row check on documented DROP TABLE | CODEOWNERS |
|---|---|---|---|---|---|---|
| Clinic | 20 entries, exact statement + sha256, stale/dup checks | `CEILING = 20`; `expectedCount` 20 | `PINNED_LIST_DIGEST = d6c32be3…` | 2027-03-31 | **none** | **none at this head** (Q-425 section 6) |
| Provider | 34 entries, per-group counts | `CEILING = {15,15,3,1}` | `314e7005…` | 2027-03-31 | 15 tables, row count 0 enforced | yes (Q-425 section 6) |
| Marketplace `marketplace` | 1 entry, exact set equality | **no in-tool numeric ceiling** | file pinned at commit; no digest constant in tool | **none** | n/a (index) | `* @mshall` per Q-425 (not re-read here) |
| Marketplace kernel `platform` | 24 entries, exact set equality | **no in-tool numeric ceiling** | file pinned at commit; no digest constant in tool | **none** | **none** | `* @mshall` per Q-425 |

- Q-495 already tracks the additive hardening for Marketplace/kernel expiry + named ceiling + digest and Clinic CODEOWNERS coverage. Q-425 section 6 and Q-495 record it. The 34-statement decision made per-entry owner/reason/removal/expiry and code ceilings mandatory; the Clinic gate has ceiling/digest/expiry but no CODEOWNERS, and Marketplace/kernel lack the expiry/ceiling/digest enforcement. Until Q-495 (or an equivalent reviewed PR) merges, the phrase "hash-pinned, expiring exceptions with named ceilings" is true for Provider and (except CODEOWNERS) Clinic, not yet for Marketplace/kernel.
- **Row-emptiness scope:** the Provider gate fails on any row in the 15 carried tables; the Clinic gate and the Marketplace tool do not check rows in their documented `DROP TABLE` tables. The Clinic 6 are "ledger-only" own tables (fi_action, fi_action_event, provider_audit, provider_idempotency, provider_settings, provider_webhook_receipt); the kernel 11 are raw EMPI tables by design. Their reasons do not claim emptiness and Q-425 did not measure their row counts. The corrected threshold must not claim they are empty; record their row counts as UNVERIFIED or add zero-row probes (an additive strengthening). Only Provider's 15 are proven empty on scratch; TEST/LIVE rows remain UNVERIFIED.

### F7 — the threshold correction cannot land inside H0..T (sequencing)

- H0 is frozen (`df8ea3e5…`); the freeze says no new PRs touching manifest fields or `_docs/separation/**` until the registration commit merges. R1 ordering (`COORDINATOR_RULINGS_BATCH_2026-12-28.md:51`) says any manifest edit other than the excluded fields must land **before H0**; the registration commit may touch only `candidate.repos.*.sha`, `rows[*].evidence` and new evidence files.
- A corrected `threshold.text`/`threshold.checks` (and `knownGap`/`blocker`) is therefore **not registration-only**. Options for the coordinator: (a) review and merge the threshold PR first, then re-pick H0 (the four heads are frozen and no C7 evidence has been registered at H0 yet, so no evidence is invalidated; S0 would record the new H0 and the same other-repo SHAs); or (b) defer the threshold edit and accept that the current literal threshold (3 / 0 / 0) cannot honestly be met for this cycle — a record reporting 3 / 0 / 0 under a local interpretation would be the weakening the row forbids. Recommendation: (a) before the registration commit.
- This note is in `_docs/governance/` so the PR does not touch a trigger path; no manifest edit, no `_docs/separation/**` file. (The mailbox and queue updates are docs-only direct pushes.)

### F8 — stale manifest `knownGap`/`blocker` and stale record

- Row 7 `knownGap`/`blocker` still read "finding 2 (15-table drift) open; Phase B databases absent" at origin/main. Q-425 section 8 already documented that the Phase B sentence is stale for C7 (LOCAL scratch is allowed; no B window needed) and proposed replacement text; it is still unregistered.
- The existing record `evidence/c7-fresh-install-upgrade.json` is `NOT_PASS`, has 5 unknown keys (refused by `ah-c2-evidence-record.mjs check`), lacks `clinic` in `shaSet`, records `drift_tables: 0` only under a record-local meaning, and its `validUntilUtc` is `2026-12-30T18:44:38Z`. It is not registrable. `ah-c2-verify.mjs` reports C07 `NOT_RUN` / `NO_EVIDENCE`; candidate SHAs are null; no C7 evidence exists at the frozen heads yet (regeneration is a separate step, not this row).

## 6. Proposed corrected threshold and manifest text (PROPOSED ONLY; coordinator registers)

No field below is applied by this note. The verifier and record tool read `threshold.checks` generically (`ah-c2-verify.mjs:179-183`, `ah-c2-evidence-record.mjs:93-96`), so no verifier or record-tool code change is needed; the manifest is data. The corrected checks reject the misleading 3 / 0 / 0 probe and require the honest numbers (4 / 0 / 4 / 79 / 32 / 0 / 0 plus boot/upgrade).

**Proposed `threshold` (for `_docs/separation/ah-c2-manifest.json` row 7):**

```json
{
  "text": "documented-exception gate exit 0 on 4 of 4 databases (kiorly_clinic, kiorly_marketplace, kiorly_provider, platform); raw prisma migrate diff --exit-code is 2 on each of the 4 because the pinned documented statements remain (79 statements, 32 documented DROP TABLE: Clinic 20/6, Provider 34/15, Marketplace 1/0, kernel 24/11); 0 undocumented drift statements and 0 undocumented drift tables; services boot; fresh install and upgrade both measured",
  "checks": [
    { "metric": "databases_checked", "op": "==", "value": 4 },
    { "metric": "documented_exception_gate_nonzero_exits", "op": "==", "value": 0 },
    { "metric": "raw_migrate_diff_nonzero_exits", "op": "==", "value": 4 },
    { "metric": "documented_exception_statements", "op": "==", "value": 79 },
    { "metric": "documented_drop_tables", "op": "==", "value": 32 },
    { "metric": "undocumented_drift_statements", "op": "==", "value": 0 },
    { "metric": "undocumented_drift_tables", "op": "==", "value": 0 },
    { "metric": "services_booted", "op": ">=", "value": 3 },
    { "metric": "upgrade_paths_checked", "op": ">=", "value": 1 }
  ]
}
```

Notes on the values (all from Q-425; coordinator defines the last two):

- 4 = `kiorly_clinic`, `kiorly_marketplace`, `kiorly_provider`, `platform`. If the coordinator rules Clinic out of C7, keep `databases_checked == 3` for the three split databases and add `clinic_db_checked == 1`; do not drop Clinic from `applicableRepos` without a reviewed scope decision.
- 79 / 32 = the Q-425 measured state (Clinic 20/6, Provider 34/15, Marketplace 1/0, kernel 24/11); they are exact at the frozen heads by artifact identity and are expected to shrink only through reviewed gate/digest changes. Use `==` for the current registration; if the coordinator prefers shrink-only `<=`, the gate exact-match still protects the lists.
- `documented_exception_gate_nonzero_exits` = the per-repo documented-exception gate/tool exit (Clinic gate, Provider gate, Marketplace repo tool); `raw_migrate_diff_nonzero_exits` = raw `prisma migrate diff --exit-code` (2 per database). Both are reported; neither is hidden.
- `services_booted`: 3 = Provider, Marketplace, platform/kernel split services; increase to 4 if Clinic is included. Q-137 did not measure boot; a boot measurement is still owed before any C7 record.
- `upgrade_paths_checked`: at least 1 = at least one non-fresh upgrade path in addition to fresh install. The closure plan names the restored-dump path; Q-137 measured staged, prior-release and restored-dump deploy/status paths, but the restored-dump raw diff is 327/513, so the coordinator must rule how that path is evaluated. If the coordinator declines the boot/upgrade checks, record that ruling with the evidence location in the manifest notes; do not leave it implicit.
- `allowedEnvironments` (LOCAL, TEST), `requiredEvidenceKinds` (MEASURED, FIXTURE_TESTED), `applicableRepos`, `verifierRequirement` (2 verifiers, 1 foreign family) stay as they are.

**Proposed `knownGap` / `blocker` (coordinator registers; Q-425 section 8 updated for this investigation):**

```json
{
  "knownGap": "C7 threshold is inconsistent as written (Q-446 investigation, Q-425 measured): row 7 says migrate diff exit 0 on 3 of 3; drift tables 0, while the four fresh databases each have a documented non-empty diff (Clinic 20, Provider 34, Marketplace 1, kernel 24; 79 statements, 32 documented DROP TABLE; raw prisma migrate diff --exit-code = 2 on all four; documented-exception gate/tool exit 0 on all four; 0 undocumented). R6/1900Z selected the documented-exception path (F1-A / note-B); the 34-statement Provider ceiling was recorded class A on 27 Dec (the later 16-statement wording is stale). Proposed non-weakening correction: 4 of 4 databases, gate exit 0, raw exit 2 x4 reported, documented statements 79 / drop tables 32 bounded, undocumented 0, boot + upgrade checks, ceilings Clinic 20 / Provider 34 / Marketplace 1 / kernel 24. The manifest is not edited; no threshold text is registered. Enforcement prerequisites: Q-495 (Marketplace/kernel expiry + in-tool ceiling/digest, Clinic CODEOWNERS); Clinic 6 and kernel 11 documented DROP TABLE tables are not row-checked (row counts UNVERIFIED); Provider 15 row-empty on scratch. No Phase B window is needed for C7; candidate SHAs were null at this reading and H0 is frozen (df8ea3e5).",
  "blocker": "Coordinator/founder sequencing: (1) R6/F1-A documented-exception path is the plan; (2) the corrected row 7 threshold/checks is a non-registration manifest change and cannot land inside H0..T (R1 ordering); the coordinator must re-pick H0 after a reviewed threshold PR or defer it; (3) C7 evidence must be re-measured at the frozen heads (4 databases, 3 runs, boot and upgrade) and registered with Clinic, Marketplace and Provider SHAs, then verified by two independent reviewers (risk 3, at least one foreign family). No DROP TABLE is done or authorized; Option C stays founder class G; C7 is NOT MET."
}
```

These strings are proposals only. Nothing in the manifest, threshold, evidence record, gate, allowlist or verifier is changed by Q-446.

## 7. What is not demonstrably wrong / not decided

- **F1 policy is not decided here.** R6/1900Z chose the documented-exception path (F1-A / note-B); the alternative (keep literal zero and fix the drift, each `DROP TABLE` class G) remains founder-only, as does any drop. Q-446 does not reopen F1 and does not authorize a drop.
- **The 34-statement Provider allowlist is not a defect.** It is the recorded class-A set and the gate enforces it with a hard ceiling, digest, expiry, per-entry owner/reason/removal/expiry and a row-empty check on the 15 tables. The defect is only the stale 16-statement wording in the later R6/1900Z text.
- **The gates' measured exits are real.** Q-425's 3-run outputs (gate 0/0, raw exit 2, 0 undocumented) and Q-137's deploy/status runs are accepted as recorded; Q-446 did not re-run the scratch measurement. The artifact hashes at the frozen heads show the same gate/exception/allowlist/schema inputs (with the Marketplace `notValid` 1 → 0 C6 delta).
- **Provider 15 tables are empty only on the fresh scratch database**; TEST and LIVE row counts and read patterns remain UNVERIFIED (Option C prerequisites), as Q-425 recorded.
- **C7 is not MET.** No criterion is advanced; `ah-c2-verify.mjs` remains `NO_GO` with C07 `NOT_RUN`/`NO_EVIDENCE` at this reading. The corrected threshold is a proposal for the coordinator's reviewed manifest PR; the evidence record at the frozen heads is a separate, still-open step.

## 8. Follow-ups and review

1. **Coordinator:** decide the threshold registration path (F7): review/merge a manifest threshold PR and re-pick H0, or defer with a recorded ruling that the current literal threshold cannot be met. Register the corrected `knownGap`/`blocker` and (if adopted) the proposed threshold/checks. Q-425's proposed text is superseded by section 6 where they differ.
2. **Q-495 (existing):** Marketplace/kernel expiry + in-tool numeric ceiling + pinned digest, and Clinic gate CODEOWNERS. Make it a prerequisite (or state per-repo enforcement in the threshold) before the phrase "hash-pinned, expiring exceptions with named ceilings" is used for all repos.
3. **Row-emptiness scope (proposed follow-up):** if the coordinator wants the Provider "empty carried table" rationale applied uniformly, add zero-row checks for Clinic's 6 and kernel's 11 documented `DROP TABLE` tables; otherwise record their row counts as UNVERIFIED in the C7 evidence and do not claim emptiness.
4. **C7 evidence regeneration at the frozen heads (separate step, not Q-446):** re-run the four databases × 3 runs on fresh scratch, measure boot and upgrade paths (per the coordinator's rule for restored-dump), record 4 / 0 / 4 / 79 / 32 / 0 / 0 (+ boot/upgrade) in a strict `ah-c2-evidence-record/1` record with `shaSet` for clinic, marketplace and provider-services; `ah-c2-evidence-record.mjs check` then `register`; two verifiers at the candidate heads (risk 3, at least one foreign family); then `ah-c2-verify.mjs`.
5. **Independent review of this note:** requested from `kimi` and `claude-independent-reviewer` (cursor is QUOTA_EXHAUSTED); the review should state for each of F1-F5 whether the finding is evidenced and whether the correction is non-weakening, and for F6 whether the enforcement prerequisites can be met before a restated threshold is relied on. A verdict is bound to the full PR head SHA; `APPROVE` or `CHANGES_REQUESTED`.
6. **Compliance:** no `_docs/separation/**`, manifest, gate, script, allowlist, schema or migration edit; no TEST/LIVE/AWS; no policy change; mailbox/queue only as docs; note placed in `_docs/governance/` for the H0 freeze.

## 9. Appendix: commands and outputs (this session)

**Existing record check (read-only):**

```bash
node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c7-fresh-install-upgrade.json
# REFUSED: unknown key "interpretation"
# REFUSED: unknown key "documentedStatements"
# REFUSED: unknown key "inputs"
# REFUSED: unknown key "overallResult"
# REFUSED: unknown key "clinic"
```

**Probes** (PROBE ONLY; manifest copied to `/tmp/q446/manifest.json` so no record is placed in `_docs/separation/`):

```bash
cp _docs/separation/ah-c2-manifest.json /tmp/q446/manifest.json
node scripts/separation/ah-c2-evidence-record.mjs check /tmp/q446/probe_current_3.json --manifest /tmp/q446/manifest.json --now <UTC>
# ah-c2-evidence-record/1 OK probe_current_3.json sha256=7614123e… (accepted 3/0/0)
node scripts/separation/ah-c2-evidence-record.mjs check /tmp/q446/probe_honest_4.json --manifest /tmp/q446/manifest.json --now <UTC>
# REFUSED: row 7 threshold not met: databases_checked 4 fails == 3
node scripts/separation/ah-c2-evidence-record.mjs check /tmp/q446/probe_raw_4_32.json --manifest /tmp/q446/manifest.json --now <UTC>
# REFUSED: row 7 threshold not met: migrate_diff_nonzero_exits 4 fails == 0
# REFUSED: row 7 threshold not met: drift_tables 32 fails == 0
node scripts/separation/ah-c2-evidence-record.mjs check /tmp/q446/old_sanitized.json --manifest /tmp/q446/manifest.json --now <UTC>
# ah-c2-evidence-record/1 OK old_sanitized.json sha256=493d9fca… (existing record minus 5 unknown keys, plus Clinic SHA)
```

**Unit tests and verifier state:**

```text
node --test scripts/separation/ah-c2-evidence-record.test.mjs scripts/separation/clinic-migrate-diff-gate.test.mjs
# tests 80, pass 80, fail 0
node --test scripts/separation/ah-c2-verify.test.mjs
# tests 48, pass 48, fail 0
node --test scripts/separation/ah-c2-validator-dry-run.test.mjs
# tests 9, pass 9, fail 0
node scripts/separation/ah-c2-verify.mjs --json
# verdict NO_GO, exit 1; row 7 state NOT_RUN, reason NO_EVIDENCE
```

**Measured heads and freeze check (22:32Z):**

```text
kiorly-clinic                a0e1213317ce9ee58e71026eeec3db26777ba03a
kiorly-marketplace           00c8d7430c1c8b5561ad04704659bf4b2b09cf89
kiorly-provider-services     21da63f04cc8e7850adb0903ed58b0b6115f0a72
kiorly-backend-components    f036d5717a890e0250710fbbfdb4cec711bfe100
git diff --name-only df8ea3e5..HEAD -- scripts apps .github 'package*.json' _docs/separation
# (empty)
df -g /
# /dev/disk3s1s1 124 GiB free
```

**Measured inputs referenced (Q-425 3-run table, sections 3-5 of `_docs/separation/Q425_C7_SCRATCH_MEASUREMENT_2026-12-28.md`; Q-137 upgrade rehearsal, `_docs/agent-mailbox/20261228T0659Z-deepseek-to-claude-coordinator-cursor-kimi-FYI-q137-criterion-7-per-database-scratch-rehearsal-rerun.md`):** Clinic 20 / 6 DROP TABLE / raw exit 2 / gate exit 0 / 315 migrations / 50 CHECKs; Provider 34 / 15 / raw 2 / gate 0 / 12 migrations / 116 CHECKs / 15 rows empty; Marketplace 1 / 0 / raw 2 / tool 0 / 2 migrations / 219 CHECKs / notValid 1 at Q-425 head (0 at frozen head); kernel 24 / 11 / raw 2 / tool 0 / 3 migrations / 80 CHECKs; total 79 / 32; Q-137 no boot, restored-dump raw diff 327 (Marketplace) / 513 (platform), populated-data upgrade untested.

Labels for this note: **CODE-READ / MEASURED-SCRATCH (Q-425 + Q-137 records, not re-run) / FIXTURE_TESTED (unit tests and probes)**; no MET claim; no threshold edit.
