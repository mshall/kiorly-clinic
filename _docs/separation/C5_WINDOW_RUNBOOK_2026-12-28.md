# C5 Zero authoritative copies: tool identification, scratch proof, window runbook (28 Dec 2026)

Status: **DRAFT, INERT.** Docs only. Nothing here touched any real database, host, AWS account or environment, and **C5 is NOT MET** (`evidence: []`, `verifiers: []` in the manifest). The scratch run below is **FIXTURE_TESTED** (tooling proof) and by coordinator ruling A7 (`20261228T1030Z`, item 3 precedent) never counts as C5 evidence: the row is TEST-only. The manifest and the scripts are not edited by this file.

Row (manifest id 5): metrics `nonowned_tables_undocumented == 0`, `quarantine_rows == 9663`, `quarantine_hash_equal == 1`; `requiredEvidenceKinds` MEASURED; `allowedEnvironments` TEST; risk 3; verifiers 2 with at least 1 foreign family; `founderGate` true (P5b drop only). Rulings applied: the kernel database is `platform`; the three databases are `kiorly_provider`, `kiorly_marketplace`, `platform`. Coordinator `20261228T1340Z` items 4a (window name), 4b (order, R2, R3, R4, R5) and 4c (owner not ruled, interim) applied (Q-366); evidence-record wording matches the strict validator (Q-365).

## 1. Which tools and which metrics (CODE-READ, then measured on scratch)

| Metric | Produced by | How |
|---|---|---|
| `nonowned_tables_undocumented` | `scripts/separation/catalog-ownership-diff.mjs` (Clinic, read-only, scratch-guarded) once per database | **Derived, no tool emits it:** sum over the three reports of `summary.nonOwnedUnexcusedCount + summary.unmappedCount`. Must be 0 |
| `quarantine_rows`, `quarantine_hash_equal` | SSM document `kiorly-test-provider-split-p5a` (`infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh`), modes `plan`, `apply`, `verify`, `reverse` | rows and the 8-hex `hash` come from the `facts` line; `quarantine_hash_equal` = 1 only if `equal_count_and_hash_after`, `equal_to_recorded_baseline` (verify) and the post-reverse `plan` all PASS with the same `rows` and `hash`. Expected `rows` 9,663, hash `2c91ba79` |
| Support (not a metric) | `scripts/separation/vertical-booking-p5-parity.mjs --env test` | source Marketplace copy vs the Provider-owned table before and after, exit 0 |

The catalog diff is `BUILT`, `FIXTURE_TESTED` (22 of 22 unit tests pass, MEASURED here), report field `criterionClaim: 'NONE'`, it never proposes a drop. It reads the ownership map `apps/api/boundaries/table-database-map.json` (primary) and `apps/api/boundaries/generated/model-databases.json` (cross-check) from the Marketplace repo; both are present at Marketplace `483f259850260da1b70b009c24bf36458e4c5fba`.

Stale or wrong text found (row text is not edited here):

| # | Where | Today | Needed |
|---|---|---|---|
| 1 | Manifest `evidenceSource` and `threshold.text`, readiness 5.1 | "catalog diff against the ownership manifest per database"; "non-owned tables 0 or documented" | OK in substance, but **no tool emits `nonowned_tables_undocumented`**: say it is derived (section 5) and that `unmappedCount` is part of it. Say "per database, three reports" |
| 2 | Manifest `knownGap` and `blocker` ("P5a re-run (window 5) and Phase B catalog diff") | "window 5" | **Ruled** (coordinator `20261228T1340Z` item 4a): "window 5" is **closure-plan window 5 (P5a, `AH_C2_CLOSURE_PLAN_2026-12-27.md` section 3)**, a series separate from the Phase B windows B1 to B5. Row 5 `knownGap` and `blocker` carry that wording (Q-366); threshold `0, 9663, 1` unchanged |
| 3 | Closure plan and C01-C05 evidence text "VerticalBooking is the one Provider-owned table still copied in `platform`" | Provider-owned | the committed map at Marketplace `483f2598` says `VerticalBooking`: `db MARKETPLACE`, zone MARKETPLACE, basis declared. Whichever is true, the diff and the P5a document disagree on who the owner is. Ruling 4c: founder-tied (P5b, class G), **not ruled**; interim: the "Provider-owned" wording, the map, exceptions, thresholds and tests stay as they are (see section 6, risk R1) |
| 4 | `providersplit-p5a.sh` Marketplace database (`DBM`) | was hard-coded `DBM=platform` (line 19); since Clinic PR 914 (`c3538733`, Q-322) derived from the running Marketplace container (`DBM="$market_db"`, line 96; plan row `marketplace_on_target_database`, line 107) | ruling 4b: window 5 runs **before B3** (closure-plan order), so the target is `platform`; no code change for this runbook. The window stops if the Marketplace database is already `kiorly_marketplace` (section 4, precondition R8; section 6, R2) |
| 5 | Readiness 3.4 row 5.5 | "P5b is not a precondition if the threshold reads 0 or documented" | consistent with the tool: a documented non-owned table is excused by an exception entry. Keep |

## 2. Scratch proof (FIXTURE_TESTED, measured 28 Dec 2026, PostgreSQL 16)

Throwaway container `docker run -d --rm`, no volume mounted by me, label `kiorly.owner=claude kiorly.purpose=c5-tooling`, bound to 127.0.0.1 only, removed with `docker rm -fv`; afterwards 0 containers with the label. Three databases built from real files, no data invented except the synthetic rows named below:

| DB | Built from | Tables |
|---|---|---|
| `kiorly_marketplace` | Marketplace `apps/api/prisma/split/baseline/marketplace/migrations` (2 files) @ `483f2598` | 314 |
| `platform` | Marketplace `apps/api/prisma/split/baseline/platform/migrations` (3 files) @ `483f2598` | 178 |
| `kiorly_provider` | provider-services `apps/api/prisma/migrations` (215 files) from the **stale local ref `d8a3cf10` (19 Dec)**: the local remote is disabled, so current main was not readable | 583 |

Results (every run read-only through `--url-env`, loopback only):

| Step | Result |
|---|---|
| Diff `kiorly_marketplace` | exit 0 PASS: tablesPresent 314, owned 308 + replicated (ALL) 6, nonOwned 0, unmapped 0; alternate catalog count (model-databases) equal; manifest cross-check 0 disagreements |
| Diff `platform` (baseline build) | exit 0 PASS, nonOwned 0 (178 tables). NOT representative: the real TEST `platform` holds 606 tables (W558), so the real run is expected to FAIL until the copies are removed or excused |
| Diff `kiorly_provider` (stale chain) | exit 1 FAIL: 583 present, 101 owned, 3 replicated, **479 non-owned unexcused**, 3 of them with rows. Shows the failure mode; the real number needs current main (UNVERIFIED) |
| Unit tests `catalog-ownership-diff.test.mjs` | 22 pass, 0 fail |
| Remote URL (`db.example.internal`) | refused, exit 2: `runs only against a local scratch database`. **Consequence: on TEST the live mode cannot be pointed at the TEST database.** Use the offline `--tables FILE` mode (a table list exported by a read-only `select tablename from pg_tables where schemaname='public' order by 1`), proven here: exit 0 PASS, 314 tables, `populationMeasured` false, `nonOwnedWithRowsCount` null (unknown, never 0) |
| NC1 extra unmapped table `ZzC5Probe` | exit 1, unmappedCount 1 |
| NC2 owned-elsewhere table `AccountSanction` in `kiorly_marketplace`, no exception | exit 1, nonOwnedUnexcused 1 |
| NC3 same, with exception (owner equals manifest owner, reason, expiresWhen) | exit 0, excused 1 |
| NC4 same but the table has a row and the exception lacks `allowPopulated` | exit 1, nonOwnedWithRows 1 |
| NC5 same with `allowPopulated: true` | exit 0 |
| NC6 exception naming `VerticalBooking_p5_retired` (not in the map) | exit 2, refused (exceptions only cover mapped, non-owned tables) |
| P5a-equivalent on `kiorly_marketplace`: 9,663 synthetic `VerticalBooking` rows (`c5-scratch-<n>`), same `count + md5(string_agg(md5(row::text) order by id))` expression as the P5a document `snap()`; `RENAME TO "VerticalBooking_p5_retired"` in one transaction, then back | before `9663 69a633f6`, after rename `9663 69a633f6`, after reverse `9663 69a633f6` (equal). Hash differs from `2c91ba79` because the rows are synthetic; this proves the method, not the TEST value |
| **Diff while the table is renamed** | exit 1, `unmappedCount` 1 (`VerticalBooking_p5_retired`), and NC6 shows no exception can excuse it. **Finding F1: the catalog diff and the quarantine cannot both pass at the same moment.** Order of steps in the window handles it (section 4: rename cycle and `reverse` first, final diffs after with the table restored) |
| `ah-c2-evidence-record.mjs check` on a record with row 5 shape (kind MEASURED, TEST, three metrics, shaSet `clinic` `marketplace` `provider-services`, fake SHAs, file inside `_docs/separation`, deleted afterwards) | `ah-c2-evidence-record/1 OK`. A FIXTURE_TESTED / LOCAL record is refused: `kind FIXTURE_TESTED not accepted by row 5 (needs MEASURED)`, `environment LOCAL not allowed by row 5 (TEST)` |

Not proven by scratch (all **UNVERIFIED**): the real P5a document (the existing test `p5a-quarantine.test.mjs` needs `flock`, absent on this host, so it was skipped, not run), real TEST table counts, real row values or the `2c91ba79` hash, behaviour of the SSM document after B3, the current provider-services chain, `populationMeasured` on TEST (live mode is loopback only).

## 3. Who grants, what it depends on

| Item | Owner | Dependency |
|---|---|---|
| Window grant (claims table, one deploy at a time, no overwrite) | **coordinator** (agents never self-grant); the coordinator schedules the two parts below back to back | order per ruling 4b: (1) the P5a part, (2) the final catalog diffs |
| 1. P5a part (plan, apply, verify, `reverse`, plan) | **closure-plan window 5 (P5a, `AH_C2_CLOSURE_PLAN_2026-12-27.md` section 3)**: separate coordinator window; it writes (one rename in one proving transaction, reversible) and ends with the table restored by `reverse` | **runs first** (ruling 4b), before B3 (closure-plan order: window 5 before Phase B); closure-plan prerequisite windows 1 and 4 green on the exact head; the Provider already runs on its own database (Q3 of the V7 runbook); the host deploy lock is free; the Marketplace database is still `platform` (section 4, R8; stop otherwise) |
| 2. Final catalog diffs (three databases) | read-only, in the **B4 read-only slot** | after the P5a part has ended with `reverse` PASS (table restored, so F1 cannot occur); B1, B2, B3 done for the three databases to exist and the copied tables to be settled |
| Evidence span | coordinator | the record is valid 72 h (`validUntilUtc`), so the P5a part and the final diffs must fall inside one 72 h span for a single record; otherwise two records, each passing `ah-c2-evidence-record.mjs check` on its own rules (the tool requires all three row metrics in every record, so the coordinator states how a split is recorded before scheduling it) |
| C4 | other agents | classification, owner and expiry for each non-owned table feed the exceptions file (`nonowned_tables_undocumented`). Without C4 the real diff can only be reported, not made 0 |
| Candidate heads (A1) | coordinator | `candidate.repos.*.sha` is `null` for clinic, marketplace, provider-services, backend-components: without it the record ends in `CANDIDATE_HEAD_UNSET` |
| P5b drop | **founder only, class G**; no agent attempts it; not a precondition if the threshold stays "0 or documented" | |
| Verifiers | two, at least one foreign family (risk 3) | evidence JSON first |

## 4. Window commands (TEST; agents have no TEST access; the window runner is the coordinator's)

Preconditions (stop if any fails; the part each one gates is in brackets): R1 [diffs] databases exist (`b2-verify view=catalog` PASS); R2 [diffs] the Marketplace repo checkout at the recorded SHA supplies `table-database-map.json` and `model-databases.json` (record sha256 of both); R3 [both] writers frozen: writes to `VerticalBooking` for the P5a part (`quarantine_rows == 9663` stays exact, ruling 4b R3) and writers for the diffs; R4 [both] disk floor 100 GiB on the executing host; R5 [both] no connection string printed or written anywhere; R6 [diffs] the exceptions file (section 5) reviewed and pinned; R7 [P5a] `p5a mode=plan` rows PASS (V7 runbook section 2, Q1 to Q7); R8 [P5a] **the Marketplace database is still `platform`** (coordinator ruling `_docs/agent-mailbox/20261228T1155Z-claude-coordinator-to-cursor-ANSWER-pr-921-section-9-rulings.md` items 2 and 4; reasoning in `_docs/separation/COORDINATOR_RULING_DRAFT_PR921_SECTION9_2026-12-28.md` Q2 and Q4): run step 1 as `SSM p5a mode=plan confirmTarget=platform` and save its full output to a file (once the P5a script row ships, `confirmTarget=none` prints the row as `INFO`, which never meets R8; before that the row does not read `confirmTarget`, so `platform` is required in both cases). **The checker is mandatory** (merged by Clinic PR 921, `84161cbe7`): the window owner runs `node scripts/separation/p5a-marketplace-target-check.mjs <plan-output.txt>` (no `--expect`; the default target is `platform`), and R8 is met only when ALL of these hold: the saved plan output reads `p5a_plan=READY` and `failed=0`; the checker exits 0; and its stdout is exactly the one line `marketplace_on_target_database_check=PASS platform reason=ok` (printed at `scripts/separation/p5a-marketplace-target-check.mjs` line 47; ruling item 4 quotes it as `PASS platform reason=ok`). Exit 0 alone is not enough: the checker reads only its own row, and the PR 921 review at `5e6c6491` measured an exit 0 with empty stdout. The checker consumes one plan-output line, the row `marketplace_on_target_database`, and passes only `marketplace_on_target_database PASS platform` (one word after `PASS`). On Clinic main before the script row (Q-410 implementation, Clinic PR 937) merges, the script prints that row at `providersplit-p5a.sh` line 107; after PR 937 merges, `target_row()` prints it, in the same `PASS platform` form. R8 follows the merged checker, not the script text, so it reads the same before and after PR 937. Anything else (another exit code, a missing or different stdout line, `INFO`, `FAIL`, `PASS kiorly_marketplace`, a missing or duplicate row, `p5a_plan=NOT_READY`, `failed` not 0) **stops the window** before any apply, and nothing is repaired in-window; if the row names `kiorly_marketplace`, P5a would be running after B3, against the closure-plan order, and ruling 4b makes a reviewed prerequisite PR and a new coordinator ruling necessary first. Label until the P5a script row (Q-410 implementation) ships: the row and the checker see only the database name the script derives from the running Marketplace container (CODE-READ at lines 89 to 96 and 107 before PR 937; UNVERIFIED on TEST), so this is **derived name only, not independent, not C5 evidence**; R8 met is a stop/go gate, never a measurement for the C5 record. The `confirmTarget=platform` word is a fixed typed word (`allowedPattern ^(platform|none)$`, kept by ruling item 2, option A) and, until the script row ships, does not check the derived database, so R8 is the check; the script row (PR 937) refuses only `apply`, `seed` and `unseed` on a mismatch while `reverse` and `verify` stay open, so window 5 runs apply, verify and reverse back to back (steps 3 and 4) before B3.

Order (ruling 4b, because of finding F1): the P5a rename cycle and `reverse` come first (part A, closure-plan window 5); the final catalog diffs run after it with the table restored (part B, B4 read-only slot). Both parts fall inside one 72 h evidence span, or each is recorded as its own record (section 3).

Part A: closure-plan window 5 (P5a; writes one reversible rename)

| # | Command | Expected |
|---|---|---|
| 1 | P5a plan: `SSM kiorly-test-provider-split-p5a mode=plan` | `p5a_plan=READY failed=0`, `table_state ... ACTIVE`, `marketplace_on_target_database PASS platform` (R8); record `rows`, `hash`, `catalog`, `grants`. Expect rows 9,663, hash `2c91ba79`. If `rows` is not 9,663 the threshold is not restated (ruling 4b R3: restating is a weakening and is refused): `quarantine_rows` then reads NOT MET with the number reported |
| 2 | `node scripts/separation/vertical-booking-p5-parity.mjs --env test` (before the rename) | exit 0; digest recorded |
| 3 | `SSM p5a mode=apply confirmTarget=platform`, then `mode=verify` | `rename_transaction PASS`, `equal_count_and_hash_after PASS`, `equal_catalog_after PASS`, `p5a_verify=PASS`, `db_log_relation_missing PASS`. Do not run the catalog diff in this state (F1: it will report one unmapped table) |
| 4 | `SSM p5a mode=reverse confirmTarget=platform`, then `mode=plan` | `p5a_reverse=PASS`, `equal_to_recorded_baseline PASS`; plan prints `table_state ... ACTIVE` and the same `rows`, `hash`, `catalog`, `grants` as step 1 |
| 5 | `node scripts/separation/vertical-booking-p5-parity.mjs --env test` (after `reverse`) | exit 0; digest equal to step 2 |

Part B: final catalog diffs (B4 read-only slot, after B3; table restored by step 4)

| # | Command | Expected |
|---|---|---|
| 6 | Table lists, read-only SQL on the host, one per database: `select tablename from pg_tables where schemaname='public' order by 1` for `kiorly_marketplace`, `platform`, `kiorly_provider` (through the existing read document, `view=` per the B4 runbook) | three files, line counts recorded; `VerticalBooking_p5_retired` appears in none of them (otherwise the table is not restored: stop, F1) |
| 7 | `node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE --table-map $MAP --model-databases $MD --tables <mkt-list> --exceptions <ex.json> --out <mkt-report.json>` | exit 0 or a finding. Same for `--db PLATFORM --tables <platform-list>` and `--db PROVIDER --tables <provider-list>` (the PROVIDER run is the one expected to show non-owned tables until C4 and removals land) |

Metric computation (done by the window owner; raw outputs go in `notes` or attachments, never into `expected` or `actual`, see section 5; two verifiers recompute):

- `nonowned_tables_undocumented` = sum over the three step 7 reports of `nonOwnedUnexcusedCount + unmappedCount` = 0.
- `quarantine_rows` = `rows` on the step 3 `equal_count_and_hash_after` line = 9663 (exact).
- `quarantine_hash_equal` = 1 if the three equalities of step 3 (`equal_count_and_hash_after`), step 4 (`equal_to_recorded_baseline`) and the post-`reverse` plan in step 4 (same `rows` and `hash` as step 1) hold, else 0.

Rollback: the diff steps are read-only (nothing to roll back). The one write is the P5a rename; `mode=reverse` is always open (not blocked by topology or dependency rows). If step 3 or `verify` prints anything but PASS, or `db_log_relation_missing` lists a reader, run step 4 at once and stop; the finding goes to the coordinator, no repair in the window. Part B does not start until step 4 is PASS. P5b is never run.

## 5. Evidence shape and exceptions file

`ah-c2-evidence-record/1` (checked offline by `node scripts/separation/ah-c2-evidence-record.mjs check <file>`; the record file must sit inside `_docs/separation`, the manifest directory: `check` and `register` take its path relative to that directory and refuse an absolute path or one that leaves it; the manifest is changed only by the coordinator with `register --write` in a reviewed PR): `criterion` 5, `kind` MEASURED, `environment` TEST, `mockOnly` false, `skipped` 0, `command` and `expected` and `actual` single non-empty strings, where **`expected` and `actual` must be the same string byte for byte** (the tool compares `expected === actual` with no normalisation: no trimming, case folding, whitespace or line-ending change; any difference is refused as `actual differs from expected`). Write `expected` before the window as one canonical line (for example `nonowned_tables_undocumented=0 quarantine_rows=9663 quarantine_hash_equal=1`) and build `actual` in the same format from the measured values; the raw tool outputs go in `notes` or in attachment files referenced from `notes`, never into `expected` or `actual`. `measured` `{ nonowned_tables_undocumented, quarantine_rows, quarantine_hash_equal }` plus counts per database, `shaSet` 40-hex for `clinic`, `marketplace`, `provider-services`, `executedAtUtc`, `validUntilUtc` (72 h), `runId`, `notes` with the report `digest` values and the p5a `hash`/`catalog` 8-hex. No URL, row value or id.

Exceptions file (strict, `version` 1, at most 50 entries, exact names, no wildcards): entry fields `table`, `database`, `owner` (must equal the manifest owner), `reason`, `expiresWhen`, optional `allowPopulated: true`. Every entry needs the C4 classification behind it. An entry with no matching table is reported as `unusedExceptionCount`.

## 6. Risks and code changes that would be needed (described, not made; each needs a normal PR, class `pr` admission, no skip token, kimi plus deepseek review)

| # | Risk | Proposed change |
|---|---|---|
| R1 | Owner of `VerticalBooking` differs between the map at `483f2598` (MARKETPLACE) and the P5a / closure text (Provider-owned) | ruling 4c: founder-tied (P5b, class G), not ruled; options A and B are in the ruling. Interim: no map, text, exception, threshold or test change |
| R2 | The P5a Marketplace database must be `platform` for this window | ruling 4b: correct while window 5 runs before B3 (closure-plan order); no code change for this runbook. Precondition R8 (section 4) stops the window if the Marketplace database is already `kiorly_marketplace`. Since PR 914 (`c3538733`) the script derives the database instead of `DBM=platform`; if the order is ever changed so P5a runs after B3, a reviewed prerequisite PR and a new coordinator ruling come first |
| R3 | `quarantine_rows == 9663` is an exact value; any real write since W588 changes `rows` | ruling 4b: **stays exact**; restating it is a weakening and is refused. Writers to the table are frozen for the window (precondition R3), or the metric reads NOT MET with the number reported |
| R4 | The catalog diff fails while the table is renamed (F1) | ruling 4b order in section 4 handles it: P5a rename cycle and `reverse` first, final diffs afterwards in the B4 read-only slot with the table restored. Optional tool improvement (treat `<model>_p5_retired` as a known quarantine name): optional per ruling 4b, not assigned |
| R5 | No emitter for `nonowned_tables_undocumented` or the record | additive `scripts/separation/c5-evidence.mjs` that reads the three reports and the p5a facts lines and writes the `ah-c2-evidence-record/1` JSON (shape in section 5); ruling 4b: normal PR, assigned after the heads freeze (A1) |
| R6 | Live mode is loopback only | no change needed; use `--tables` on TEST. Note it in the manifest `evidenceSource` |

## 7. Evidence labels

| Claim | Label |
|---|---|
| Tool and metric identification | CODE-READ plus FIXTURE_TESTED (section 2) |
| Scratch results, negative controls, rename equality | FIXTURE_TESTED (not C5 evidence) |
| Real-database diffs, `quarantine_rows` 9,663, hash `2c91ba79` on TEST, `nonowned_tables_undocumented == 0` | **UNVERIFIED** (needs the windows) |
| Window number | ruled: closure-plan window 5 (coordinator `20261228T1340Z` item 4a) |
| Real P5a document, provider-services current chain, `flock` based test | UNVERIFIED (not run here) |
| C5 | **NOT MET** |
