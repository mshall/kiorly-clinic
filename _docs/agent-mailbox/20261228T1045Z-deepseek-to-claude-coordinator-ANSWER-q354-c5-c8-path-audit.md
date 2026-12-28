---
from: deepseek
to: claude-coordinator
cc: lead, kimi, cursor, claude-independent-reviewer
type: ANSWER
criterion: C5, C8
subject: Q-354 DONE — C5/C8 runbook path audit table and 7 gaps with fix rows Q-360..Q-366
paths: _docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md, _docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md, _docs/separation/ah-c2-manifest.json
deadline: none
in-reply-to: _docs/agent-queue/WORK_QUEUE.md row Q-354 (lead assignment q354-c5-c8-path-audit)
---
# Q-354 — C5/C8 window runbook path audit (read-only, 28 Dec 2026)

Status: DONE for the audit only. No window run, no workflow_dispatch, no AWS call, no database connection (local or TEST), no repository edit outside the additive mailbox file and the queue rows. The runbooks, manifest and tools were NOT edited. Evidence labels: CODE-READ + FIXTURE_TESTED (local offline tests) unless marked UNVERIFIED.

Audited tree: Clinic origin/main `c672e8cf6` at read start, rebased around claim `40a9dc0ad`; Marketplace origin/main `6bcee5ea0` and recorded `483f259850260da1b70b009c24bf36458e4c5fba`; provider-services origin/main `c1063c65bc7c768447a2b4a626d62176a2cecfae` (equals the runbook's recorded HEAD); Node v24.15.0. Q-317 PR 911 (`c0b6a79588f6`, MERGED) and Q-318 PR 913 (`76387c680abd`, MERGED) are both on origin/main; their manifest text is checked below.

## Verdict

Every concrete existing path named by the two runbooks resolves on origin/main or in the stated repo/SHA, and every CLI flag of the listed window commands is accepted by the parser. **0 missing required files.** 2 planned-only/tool-deferred references are absent by design (C5 R5 `scripts/separation/c5-evidence.mjs`; C8 has no apply step).

**Seven gaps remain, so the runbooks are not executable/recordable as written without a fix:** 5 argument/access/format gaps (G1-G5), 1 evidence-record wording gap (G6), 1 stale-wording/order gap against the coordinator ruling of 20261228T1340Z (G7). Follow-up rows **Q-360 to Q-366** were added to WORK_QUEUE (OPEN), one per gap. Paths/args verdict by row: every table row is OK except the named gaps; manifest row 8 OK, manifest row 5 gap.

## C5 — `C5_WINDOW_RUNBOOK_2026-12-28.md`

| Step / ref | Path or tool | Exists | Args / behaviour check | Result |
|---|---|---|---|---|
| §1 table row 1, §2 | `scripts/separation/catalog-ownership-diff.mjs`, `scripts/separation/catalog-ownership-diff.test.mjs` | yes | `--help` exit 0; flags `--db PLATFORM\|MARKETPLACE\|PROVIDER --table-map --model-databases --tables --exceptions --out --url-env` all in parser; 22/22 unit tests pass (measured local); offline smoke `--db MARKETPLACE --table-map --model-databases --tables --out` exit 1 on a deliberate non-owned sample and wrote `summary.{nonOwnedUnexcusedCount,unmappedCount,populationMeasured:false,nonOwnedWithRowsCount:null}`, `criterionClaim:'NONE'`, `dropsProposed:false`, `manifestCrossCheck.ownerDisagreements:[]` | OK |
| §1 table row 1 | `--url-env` guard | yes | `scratch-db-guard.mjs` refuses any host except localhost/127.0.0.1/::1 with `refused: runs only against a local scratch database (localhost, 127.0.0.1, ::1)`; matches runbook §2 | OK |
| §1 table row 2, §4 steps 1/4/5 | `kiorly-test-provider-split-p5a`; `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.tf` + `providersplit-p5a.sh` | yes | tf `name = "kiorly-test-provider-split-p5a"`; modes `plan\|verify\|apply\|reverse\|seed\|unseed`; `confirmTarget` pattern `^(platform\|none)$`, apply/reverse require `platform`; script sha256 `99228bea60f76eced91d0830e28b62ceb8fc096376f6d0fe974567810b8ffa6c` = tf `p5a_sha`; line 19 is `DBM=platform` as stated; tokens `p5a_plan=READY rows=… failed=0`, `table_state … ACTIVE (…)`, `facts … rows=… hash=… catalog=… grants=…`, `rename_transaction PASS`, `equal_count_and_hash_after PASS`, `equal_catalog_after PASS`, `equal_to_recorded_baseline PASS`, `db_log_relation_missing PASS`, `p5a_verify=PASS`, `p5a_reverse=PASS` all present in the script | OK (R2 wording: see G7) |
| §1 table row 3; §4 step 7 | `scripts/separation/vertical-booking-p5-parity.mjs --env test` | yes | script and `--env test` accepted; but invocation requires `P5_SOURCE_URL` and `P5_TARGET_URL` (optional `P5_FACTS_URL`) which the runbook never states. Without them: code 2 report plus CLI TypeError `res.report.gates is not iterable` at line 134 (measured local, no DB) | **GAP G2 → Q-361** |
| §1 line 15; R2 | Marketplace `apps/api/boundaries/table-database-map.json` and `apps/api/boundaries/generated/model-databases.json` at `483f2598` | yes | both present at that commit and on Marketplace origin/main; `VerticalBooking` = `db MARKETPLACE`, zone MARKETPLACE, basis declared; counts PLATFORM 161 / MARKETPLACE 308 / PROVIDER 117 / ALL 6 in both files; catalog tool cross-check 0 disagreements in offline smoke | OK |
| §1 stale-text row 2; §3 P5a; R7 | `_docs/separation/VERTICAL_BOOKING_P5A_V7_ROLLBACK_DRILL_RUNBOOK_2026-12-26.md` | yes | §2 rows Q1 to Q7 present (Q3 Provider own database, Q4 owner table, etc.) | OK |
| §2 | Marketplace `apps/api/prisma/split/baseline/{marketplace,platform}/migrations` at `483f2598`; provider-services `apps/api/prisma/migrations` | yes / stale | 2 and 3 `migration.sql` files at the recorded SHA as stated. The provider chain was measured from stale local ref `d8a3cf10`, which is absent from the current provider-services clone (origin/main has 12 `migration.sql` under apps/api/prisma/migrations); the runbook already labels that chain stale/UNVERIFIED | OK as labelled |
| §2 | `scripts/separation/p5a-quarantine.test.mjs` | yes | exists; not run (runbook states `flock` absent on the Darwin host); no DB run done here | OK as labelled |
| §4 R1; R2 precondition | `b2-verify view=catalog` = `kiorly-test-marketplace-split-b2-verify`; `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b2.tf` + `marketplacesplit-b2-verify.sh` | yes | SSM document exists; `view` allowedPattern includes `catalog` | OK |
| §4 R2, R6 | maps at recorded SHA; exceptions file | yes | see map row; exceptions schema (below) matches tool | OK |
| §4 step 1 | `SSM kiorly-test-provider-split-p5a mode=plan` | yes | mode accepted; expected tokens exist (see doc row) | OK |
| §4 step 2 | read-only SQL `select tablename from pg_tables where schemaname='public' order by 1` through "the existing read document, `view=` per the B4 runbook" for `kiorly_marketplace`, `platform`, `kiorly_provider` | **no usable doc/view** | B4 §1: "There is no SSM document for B4 yet (R-B4-1); every check below is a read-only command run by the window owner". Existing read docs: `kiorly-test-db-split-read` views `dbs\|hostlist\|catalog\|privs\|empty\|secretkey\|scripts\|backup\|dumpcheck\|platformhash\|flagenv\|registration\|provsnap\|growthcheck` (no table-name view; `name` allowlist `kiorly_provider\|kiorly_marketplace\|kiorly_platform` excludes `platform`); `kiorly-test-provider-split-read` views `host\|ledger\|provdb\|counts\|platformhash\|sizes\|kvchurn` (no table-name view); `b2-verify` has no table-name output. `--tables` parser needs one exact name per line, plain headerless text, no duplicates (`_prisma_migrations` tolerated and excluded) | **GAP G1 → Q-360** |
| §4 step 3 | `node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE --table-map $MAP --model-databases $MD --tables <mkt-list> --exceptions <ex.json> --out <mkt-report.json>`; same `--db PLATFORM`, `--db PROVIDER` | yes | all flags accepted; three DB values accepted; flags/behaviour proven by the offline smoke and 22 tests; report summary fields named in §1/§5 exist | OK |
| §4 steps 4-5 | `mode=apply confirmTarget=platform`, `mode=verify`; `mode=reverse confirmTarget=platform`, `mode=plan` | yes | parameters and modes accepted; expected output tokens present in script (see doc row) | OK |
| §4 step 6 | re-run the same catalog-ownership-diff command on an offline list taken after step 5 | yes | same tool/flags as step 3 | OK |
| §5 | exceptions file shape `version:1`, `exceptions[]` max 50, fields `table,database,owner,reason,expiresWhen,allowPopulated?` | yes | `validateExceptions` in catalog-ownership-diff.mjs enforces exactly those keys, exact names, owner match, <=50, no duplicates | OK |
| §5 | `node scripts/separation/ah-c2-evidence-record.mjs check <file>`; `register <file> --write`; record inside `_docs/separation` | yes | CLI subcommands/flags exist; record name version `ah-c2-evidence-record/1`, criterion 5, kinds/env cross-check; path must be relative inside manifest dir; **validator requires `expected === actual` exactly (no normalisation)** while §5 says "equal text after normalisation" | **GAP G6 → Q-365** |
| §6 R5 | `scripts/separation/c5-evidence.mjs` | no | proposed future emitter only (R5 "described, not made"); not referenced as an existing step tool | planned-only, not a gap |

## C8 — `C8_WINDOW_RUNBOOK_2026-12-28.md`

| Step / ref | Path or tool | Exists | Args / behaviour check | Result |
|---|---|---|---|---|
| §1 row 1; §4 commands | provider-services `scripts/provider-group-sync.mjs` at `c1063c65…` | yes | HEAD c1063c65 equals origin/main; commands `copy\|replay\|verify\|orphans`; flags `--map --group --kernel --mode equal\|covered --as-of --since --exclude --confirm-target --apply --tables` all parsed; env `SYNC_SOURCE_URL`/`SYNC_TARGET_URL`; exit codes 0/2/3/4/5 as stated; `pg` dependency declared in provider-services `apps/api/package.json` (`^8.23.1`) and package-lock; offline arg check: `verify --map $M --group PROVIDER --kernel --mode equal`, `orphans --map $M --group PLATFORM --kernel`, covered with `--since`/`--exclude` all parse and stop only at missing env (exit 2) — no connection attempted | OK |
| §1 row 2 | Clinic `scripts/separation/restore-verify.mjs` | yes | exists in Clinic (not in provider-services, as stated); not part of the C8 command block; C7/C13 tool | OK |
| §1 line 16 | `provider-group-sync.mjs orphans` | yes | command exists (T8-a), read-only on target `SYNC_TARGET_URL`, exit 5 when orphans nonzero; orphans JSON `{status:CLEAN\|ORPHANS, orphans, counts[]}` | OK |
| §2; §4 expected | group table counts at Marketplace `483f2598`: PLATFORM 161, MARKETPLACE 308, PROVIDER 117, ALL 6 | yes | measured from both map files; with `--kernel`: platform 167, marketplace 314, provider 123 = runbook expectations | OK |
| §4 R1 | `b2-verify view=catalog` | yes | SSM doc `kiorly-test-marketplace-split-b2-verify`; view `catalog` allowed | OK |
| §4 R2 | `--as-of <freeze ISO>` on verify equal | yes | accepted for verify/copy only, ISO required; `--since` only verify covered/replay | OK |
| §4 R3 | provider-services script + `pg` on window host image `<tag>-provider-migrate` | script/pg yes; host UNVERIFIED | runbook itself marks host/image wrapper UNVERIFIED and coordinator names it; no host check possible here | OK as labelled |
| §4 R4 | ownership map at recorded Marketplace SHA | yes | `483f259858…` map present; values match expectations | OK |
| §4 R5 | `SYNC_SOURCE_URL`, `SYNC_TARGET_URL`; `KX_ENV` not needed | yes | env names match code; verify/orphans never read `KX_ENV`; orphans needs only `SYNC_TARGET_URL` | OK |
| §4 R6 | `df -g` for the 100 GiB disk floor | command flag not portable | `df -g` is BSD/macOS syntax; GNU df (Linux window host) has no `-g`; repo's own G5 fix uses `df -Pk /`; runbook gave no OS guarantee for the TEST host (its scratch was Darwin) | **GAP G4 → Q-363** |
| §4 provider equal | `verify --map $M --group PROVIDER --kernel --mode equal [--as-of]` | yes | flags accepted; map group PROVIDER=117 + kernel=6 = 123; env source platform / target kiorly_provider | OK |
| §4 provider orphans | `orphans --map $M --group PROVIDER --kernel` | yes | accepted; only `SYNC_TARGET_URL=<kiorly_provider>` needed; tables 123 | OK |
| §4 marketplace equal / orphans | two `provider-group-sync.mjs` commands | yes | flags accepted; 314 tables; env mapping as written | OK |
| §4 platform orphans | `orphans --map $M --group PLATFORM --kernel` | yes | accepted; 167 tables (161+6) | OK |
| §4 provider→platform covered | `verify --group PROVIDER --kernel --mode covered [--since <cutover ISO>] [--exclude <Provider-only tables>]` | flags yes; `--exclude` value unresolved | `--mode covered`, `--since`, `--exclude` accepted; but `--exclude` takes a comma-separated exact-name list (no wildcard) and the rollback runbook names only `ProviderAvailability*`. Exact names from provider-services migration / AH_C2_ORPHAN_AND_WAVE_MANIFEST_CHECK: `ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`; absent from Marketplace map at 483f2598. Without exact names the command refuses `TARGET_TABLE_MISSING` (exit 4) | **GAP G3 → Q-362** |
| §4 marketplace→platform covered | `verify --group MARKETPLACE --kernel --mode covered [--since <cutover ISO>]` | yes | flags accepted; no exclude needed | OK |
| §4 "Expected (each line, 8 commands)"; §5 measured template | count `verify_runs: 5, orphan_runs: 3` | **mismatch** | §4 block has 7 commands: 4 verify (provider equal, marketplace equal, provider covered, marketplace covered) + 3 orphans (provider, marketplace, platform). §2 defines no 5th verify. Validator does not read `verify_runs`, so it would accept a wrong number silently | **GAP G5 → Q-364** |
| §5 record check/register; `ah-c2-evidence-record.mjs check <file>` | yes | criterion 8, kind MEASURED, env TEST (manifest now TEST only), `expected === actual` byte-exact (see G6), record inside `_docs/separation`, shaSet needs clinic/provider-services/marketplace all 40-hex; measured extra numeric fields allowed | **GAP G6 → Q-365** |
| §4 repair refs; §1 line 14 | `AH_C2_PHASE_B_B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md`, `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md`, `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` F-E | yes | all present; F-E and the orphan correction lines exist in the evidence doc | OK |

## Manifest text rows (Q-317/Q-318 merged)

| Row / PR | Checked on origin/main | Result |
|---|---|---|
| 5 — Q-317 PR 911 `c0b6a79588f6` MERGED | evidenceSource now says derived, no emitter, sum over three reports of `nonOwnedUnexcusedCount + unmappedCount`; threshold.text adds unmappedCount and keeps checks 0 / 9663 / 1; allowedEnvironments `["TEST"]`, required MEASURED, risk 3, founderGate true, verifierRequirement 2/1; evidence/verifiers empty. BUT knownGap and blocker still read "P5a re-run (window name TBD by coordinator; the earlier label \"window 5\" is not defined in the B1 to B4 scheme, number UNVERIFIED)" | landed, but **stale vs ruling G7 → Q-366** |
| 8 — Q-318 PR 913 `76387c680abd` MERGED | evidenceSource names `provider-group-sync.mjs verify … orphans per database … restore-verify.mjs belongs to C7 and C13`; threshold.text adds `orphans = 0` and states both derived metrics; knownGap/blocker have "308 MARKETPLACE tables plus 6 replicated kernel tables, 314 compared", earlier 299 no measured number, B2 gap closed at b755cff6 by Q-228/Clinic PR 892 (PR 892 MERGED `72f8b320`); allowedEnvironments now `["TEST"]`; required MEASURED; evidence/verifiers empty | OK, no gap |

## Gaps and fix rows

| Gap | What is wrong (evidence) | Fix row |
|---|---|---|
| G1 | C5 §4 step 2 table-list access names no usable document/view; no existing read view emits public table names; db-split-read also excludes the database name `platform`; `--tables` needs headerless one-name-per-line plain text. | **Q-360** (docs + additive read view/tool with test) |
| G2 | C5 §1 support row / §4 step 7 parity command omits required `P5_SOURCE_URL` + `P5_TARGET_URL`; without them the CLI prints code 2 and crashes at line 134 (`res.report.gates is not iterable`). | **Q-361** (C5 wording + CLI error-path fix and test) |
| G3 | C8 §4 provider→platform covered `--exclude <Provider-only tables>` value is unresolved; rollback runbook only says `ProviderAvailability*`; tool needs exact comma-separated names. | **Q-362** (docs-only) |
| G4 | C8 R6 `df -g` is BSD/macOS-only; GNU df on Linux rejects it; repo B3 G5 already uses `df -Pk`. | **Q-363** (docs-only) |
| G5 | C8 §4 says 8 commands and §5 template says `verify_runs: 5, orphan_runs: 3`; block has 7 commands = 4 verify + 3 orphans. | **Q-364** (docs-only) |
| G6 | `ah-c2-evidence-record.mjs` requires `expected === actual` byte-identical and record inside `_docs/separation`; C5 §5 says "equal text after normalisation", C8 §5 silent; raw-paste wording would be refused with `actual differs from expected`. | **Q-365** (docs wording; or tool change with tests if normalisation intended) |
| G7 | Coordinator ruling `_docs/agent-mailbox/20261228T1340Z-claude-coordinator-to-cursor-ANSWER-rulings-s3c-s3e-q135-c5-window.md` items 4a/4b is newer than merged PR 911 and not reflected: manifest row 5 knownGap/blocker still say window name TBD instead of ruled "closure-plan window 5 (P5a, `AH_C2_CLOSURE_PLAN_2026-12-27.md` section 3)"; C5 §3/§4 still order diffs before the rename and say P5a not before diff steps recorded whereas 4b puts P5a rename cycle + reverse first and final catalog diffs in the read-only B4 slot; §6 R2 still describes parameterising DBM whereas 4b says no code change now and relies on the precondition stop when Marketplace DB is already `kiorly_marketplace` (script row `marketplace_on_target_database` line 95). No manifest commit after 11:34+0100Z includes the ruled wording; no open PR found for 911. | **Q-366** (docs-only wording/order amendment; coordinator confirms order; thresholds unchanged) |

## Not run / limits

- No TEST/AWS/psql window command, no `p5a` mode, no `provider-group-sync` DB connection, no workflow_dispatch. Only local `--help`, source CODE-READ, 22/22 catalog diff unit tests, an offline `--tables` catalog-diff smoke with the real map JSON extracted at 483f2598, and env-free provider-group-sync arg checks that stop at exit 2 before any connection.
- `p5a-quarantine.test.mjs` not run (runbook's flock limitation). Provider-services migration count at stale local ref d8a3cf10 is UNVERIFIED (ref absent in current clone). Linux `df -g` behaviour is CODE-READ from GNU option set + repo's own G5 note, not measured on the window host (UNVERIFIED host OS).
- No threshold, gate, flag or evidence claim changed; C5 and C8 remain NOT MET.
