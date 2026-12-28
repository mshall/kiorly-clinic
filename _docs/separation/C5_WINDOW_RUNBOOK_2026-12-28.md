# C5 Zero authoritative copies: tool identification, scratch proof, window runbook (28 Dec 2026)

Status: **DRAFT, INERT.** Docs only. Nothing here touched any real database, host, AWS account or environment, and **C5 is NOT MET** (`evidence: []`, `verifiers: []` in the manifest). The scratch run below is **FIXTURE_TESTED** (tooling proof) and by coordinator ruling A7 (`20261228T1030Z`, item 3 precedent) never counts as C5 evidence: the row is TEST-only. The manifest and the scripts are not edited by this file.

Row (manifest id 5): metrics `nonowned_tables_undocumented == 0`, `quarantine_rows == 9663`, `quarantine_hash_equal == 1`; `requiredEvidenceKinds` MEASURED; `allowedEnvironments` TEST; risk 3; verifiers 2 with at least 1 foreign family; `founderGate` true (P5b drop only). Rulings applied: the kernel database is `platform`; the three databases are `kiorly_provider`, `kiorly_marketplace`, `platform`.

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
| 2 | Manifest `knownGap` and `blocker` ("P5a re-run (window 5) and Phase B catalog diff") | "window 5" | the numbering is not defined anywhere in the new B1 to B4 scheme. The W588 drill is the 12-step V7 runbook (`VERTICAL_BOOKING_P5A_V7_ROLLBACK_DRILL_RUNBOOK_2026-12-26.md`). The coordinator should name the window (UNVERIFIED which number) |
| 3 | Closure plan and C01-C05 evidence text "VerticalBooking is the one Provider-owned table still copied in `platform`" | Provider-owned | the committed map at Marketplace `483f2598` says `VerticalBooking`: `db MARKETPLACE`, zone MARKETPLACE, basis declared. Whichever is true, the diff and the P5a document disagree on who the owner is. Needs a coordinator or C4 ruling before the window (see section 6, risk R1) |
| 4 | `providersplit-p5a.sh` line 19: `DBM=platform` | the Marketplace database is hard-coded `platform` | after B3 the Marketplace database is `kiorly_marketplace`; as written the document would point at the kernel `platform`. A code change (parameter or constant) is needed before it can run in a post-B3 window; described, not made (section 6, R2) |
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
| **Diff while the table is renamed** | exit 1, `unmappedCount` 1 (`VerticalBooking_p5_retired`), and NC6 shows no exception can excuse it. **Finding F1: the catalog diff and the quarantine cannot both pass at the same moment.** Order of steps in the window handles it (section 4) |
| `ah-c2-evidence-record.mjs check` on a record with row 5 shape (kind MEASURED, TEST, three metrics, shaSet `clinic` `marketplace` `provider-services`, fake SHAs, file inside `_docs/separation`, deleted afterwards) | `ah-c2-evidence-record/1 OK`. A FIXTURE_TESTED / LOCAL record is refused: `kind FIXTURE_TESTED not accepted by row 5 (needs MEASURED)`, `environment LOCAL not allowed by row 5 (TEST)` |

Not proven by scratch (all **UNVERIFIED**): the real P5a document (the existing test `p5a-quarantine.test.mjs` needs `flock`, absent on this host, so it was skipped, not run), real TEST table counts, real row values or the `2c91ba79` hash, behaviour of the SSM document after B3, the current provider-services chain, `populationMeasured` on TEST (live mode is loopback only).

## 3. Who grants, what it depends on

| Item | Owner | Dependency |
|---|---|---|
| Window grant (claims table, one deploy at a time, no overwrite) | **coordinator** (agents never self-grant) | B1, B2, B3 done for the three databases to exist and the copied tables to be settled; the catalog part can sit in the B4 read-only slot |
| P5a part (apply, verify, reverse) | **P5a window 5** (name per section 1 row 2): separate coordinator window; it writes (one rename in one proving transaction, reversible) | the Provider already runs on its own database (Q3 of the V7 runbook), the host deploy lock is free, and the open risks R1 and R2 are ruled or fixed. **Not before the diff steps are recorded** |
| C4 | other agents | classification, owner and expiry for each non-owned table feed the exceptions file (`nonowned_tables_undocumented`). Without C4 the real diff can only be reported, not made 0 |
| Candidate heads (A1) | coordinator | `candidate.repos.*.sha` is `null` for clinic, marketplace, provider-services, backend-components: without it the record ends in `CANDIDATE_HEAD_UNSET` |
| P5b drop | **founder only, class G**; no agent attempts it; not a precondition if the threshold stays "0 or documented" | |
| Verifiers | two, at least one foreign family (risk 3) | evidence JSON first |

## 4. Window commands (TEST; agents have no TEST access; the window runner is the coordinator's)

Preconditions (stop if any fails): R1 databases exist (`b2-verify view=catalog` PASS); R2 the Marketplace repo checkout at the recorded SHA supplies `table-database-map.json` and `model-databases.json` (record sha256 of both); R3 writers frozen for the diff; R4 disk floor 100 GiB on the executing host; R5 no connection string printed or written anywhere; R6 the exceptions file (section 5) reviewed and pinned; R7 `p5a mode=plan` rows PASS (V7 runbook section 2, Q1 to Q7).

Order (the diff steps come BEFORE the rename and the last diff AFTER the rename back, because of finding F1):

| # | Command | Expected |
|---|---|---|
| 1 | P5a plan: `SSM kiorly-test-provider-split-p5a mode=plan` | `p5a_plan=READY failed=0`, `table_state ... ACTIVE`; record `rows`, `hash`, `catalog`, `grants`. Expect rows 9,663, hash `2c91ba79` if no writes since W588 (otherwise the new values; the metric is equality, `quarantine_rows == 9663` then needs a coordinator reading, see R3) |
| 2 | Table lists, read-only SQL on the host, one per database: `select tablename from pg_tables where schemaname='public' order by 1` for `kiorly_marketplace`, `platform`, `kiorly_provider` (through the existing read document, `view=` per the B4 runbook) | three files, line counts recorded |
| 3 | `node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE --table-map $MAP --model-databases $MD --tables <mkt-list> --exceptions <ex.json> --out <mkt-report.json>` | exit 0 or a finding. Same for `--db PLATFORM --tables <platform-list>` and `--db PROVIDER --tables <provider-list>` (the PROVIDER run is the one expected to show non-owned tables until C4 and removals land) |
| 4 | `SSM p5a mode=apply confirmTarget=platform` (target DB per R2), then `mode=verify` | `rename_transaction PASS`, `equal_count_and_hash_after PASS`, `equal_catalog_after PASS`, `p5a_verify=PASS`, `db_log_relation_missing PASS`. Do not run the catalog diff in this state (F1: it will report one unmapped table) |
| 5 | `SSM p5a mode=reverse confirmTarget=platform`, then `mode=plan` | `p5a_reverse=PASS`, `equal_to_recorded_baseline PASS`; plan prints the same `rows`, `hash`, `catalog`, `grants` as step 1 |
| 6 | Re-run the diff for the database that holds the table, offline list taken after step 5 | same result as step 3 for that database (proves the state is back) |
| 7 | `node scripts/separation/vertical-booking-p5-parity.mjs --env test` before step 4 and after step 5 | exit 0 both, digests equal |

Metric computation (done by the window owner, pasted raw outputs, two verifiers recompute):

- `nonowned_tables_undocumented` = sum over steps 3 and 6 final reports of `nonOwnedUnexcusedCount + unmappedCount` = 0.
- `quarantine_rows` = `rows` on the step 4 `equal_count_and_hash_after` line = 9663.
- `quarantine_hash_equal` = 1 if the three equalities of steps 4, 5 and the plan in step 5 hold, else 0.

Rollback: the diff steps are read-only (nothing to roll back). The one write is the P5a rename; `mode=reverse` is always open (not blocked by topology or dependency rows). If step 4 or `verify` prints anything but PASS, or `db_log_relation_missing` lists a reader, run step 5 at once and stop; the finding goes to the coordinator, no repair in the window. P5b is never run.

## 5. Evidence shape and exceptions file

`ah-c2-evidence-record/1` (checked offline by `node scripts/separation/ah-c2-evidence-record.mjs check <file>`, the file must sit inside `_docs/separation`; the manifest is changed only by the coordinator with `register --write` in a reviewed PR): `criterion` 5, `kind` MEASURED, `environment` TEST, `mockOnly` false, `skipped` 0, `command` and `expected` and `actual` single strings (equal text after normalisation), `measured` `{ nonowned_tables_undocumented, quarantine_rows, quarantine_hash_equal }` plus counts per database, `shaSet` 40-hex for `clinic`, `marketplace`, `provider-services`, `executedAtUtc`, `validUntilUtc` (72 h), `runId`, `notes` with the report `digest` values and the p5a `hash`/`catalog` 8-hex. No URL, row value or id.

Exceptions file (strict, `version` 1, at most 50 entries, exact names, no wildcards): entry fields `table`, `database`, `owner` (must equal the manifest owner), `reason`, `expiresWhen`, optional `allowPopulated: true`. Every entry needs the C4 classification behind it. An entry with no matching table is reported as `unusedExceptionCount`.

## 6. Risks and code changes that would be needed (described, not made; each needs a normal PR, class `pr` admission, no skip token, kimi plus deepseek review)

| # | Risk | Proposed change |
|---|---|---|
| R1 | Owner of `VerticalBooking` differs between the map at `483f2598` (MARKETPLACE) and the P5a / closure text (Provider-owned) | coordinator or C4 ruling; then fix the map or the text |
| R2 | `providersplit-p5a.sh` `DBM=platform` is wrong after B3 | make `DBM` a parameter or derive it, as an additive change in the agent-roles stage, with its fixture test |
| R3 | `quarantine_rows == 9663` is an exact value; any real write since W588 changes `rows` | coordinator reading before the window: either freeze writes to the table, or restate the metric as "rows equal before and after" while keeping 9,663 as the W588 reference. Restating a threshold is a coordinator decision (class A to C); not done here |
| R4 | The catalog diff fails while the table is renamed (F1) | order of steps in section 4 handles it; optional tool improvement: treat `<model>_p5_retired` as a known quarantine name |
| R5 | No emitter for `nonowned_tables_undocumented` or the record | additive `scripts/separation/c5-evidence.mjs` that reads the three reports and the p5a facts lines and writes the `ah-c2-evidence-record/1` JSON (shape in section 5) |
| R6 | Live mode is loopback only | no change needed; use `--tables` on TEST. Note it in the manifest `evidenceSource` |

## 7. Evidence labels

| Claim | Label |
|---|---|
| Tool and metric identification | CODE-READ plus FIXTURE_TESTED (section 2) |
| Scratch results, negative controls, rename equality | FIXTURE_TESTED (not C5 evidence) |
| Real-database diffs, `quarantine_rows` 9,663, hash `2c91ba79` on TEST, `nonowned_tables_undocumented == 0` | **UNVERIFIED** (needs the windows) |
| Real P5a document, window number, provider-services current chain, `flock` based test | UNVERIFIED (not run here) |
| C5 | **NOT MET** |
