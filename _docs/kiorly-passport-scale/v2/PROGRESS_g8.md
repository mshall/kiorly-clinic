# PROGRESS g8: V2 sections 27 and 28 (qualification, scale and integrity; priorities, release and completion)

Branch `passport/v2-g8-clinic`, worktree `/Users/shall/Documents/Peraonal/Work/kiorly-v2/_wt/v2-g8-clinic`, migration prefix 20271218800000 (unused: no migrations). Docs and tooling only, so no deploy is needed from g8.

<!-- STATUS_BLOCK v1 -->
g8 | 2026-12-18T17:05Z | Overall 88% (21/24 own rows); handover refresh: g1..g7 and flag-sync #346 MERGED; marketplace DEPLOYED_TEST at 42dbdee3 (run 50328068595), Clinic g2/g3 at bd41b76c (run 50242476030)
DONE: datasets, suite A-G, entry matrix, manifest/crosswalk/index regenerated 18 Dec; deploy-table.json refreshed (marketplace #341-#346 re-read at TEST build 42dbdee3 run 50328068595, Clinic #319/#320 at bd41b76c run 50242476030); progress-line parser accepts a trailing short cell; Arabic handover refreshed
IN PROGRESS: none; resumable by `npm run passport:v2:manifest` after owners append parseable MERGED/DEPLOYED_TEST lines
PENDING: owners g1..g7 update their PROGRESS lines (aggregator shows 0 done for them; 29 unparseable-line warnings left in g2, g3, g5 files); Arabic native review; hosted restore drill; hosted per-product journeys (UNVERIFIED)
BLOCKED: P18-V2-R007 (admin MFA step-up, founder gate, owner g5); queue lag, index freshness, DB contention, cost need a hosted load harness (not authorised)
<!-- /STATUS_BLOCK -->

## Reconcile (parent reference, existing, delta, owner)
| Section | Parent | Existing implementation reused | Delta | Owner |
|---|---|---|---|---|
| 27 | P28, P30 | ps-08 `tools/passport-qualify` (result model, engine loader, journeys, drill, cohort model) | `tools/passport-qualify/v2/`: seeded datasets, preflight/abort, scale-run, suite A-G, six-entry runner; parent files untouched | g8 |
| 28 | P28, P29, P30 | ps-01 `_docs/kiorly-passport-scale/tools` conventions, ps-08 release docs | `v2/tools` aggregator (read-only over PROGRESS_g*.md), generated manifest, crosswalk, index, deploy table, entry matrix; hand written runbook, verification, P2, Arabic handover | g8 |

## Atomic acceptance rows (short form; the full atomic table columns are in this file's per-row notes below)
```
P27-V2-R001 | FIXTURE_TESTED | tools/passport-qualify/v2/dataset.mjs + test/v2.test.mjs (determinism, planned duplicates) | digests in QUALIFICATION.md; t10m is a 1-in-10 sample, not a full generation
P27-V2-R002 | FIXTURE_TESTED | tools/passport-qualify/v2/lib/preflight.mjs + tests (disk 10/8 GB, concurrency, spend 0, memory, runtime abort) | automatic abort proven with a fake clock
P27-V2-R003 | FIXTURE_TESTED | tools/passport-qualify/v2/scale-run.mjs stage labels | SUSTAINED is UNVERIFIED (not run); MODELED never a pass
P27-V2-R004 | UNVERIFIED | evidence/scale-t10k.json, scale-t100k.json | P50/P95/P99, failures, violations, duplicates measured in process only; queue lag, index freshness, database contention, cost in currency not measured (need hosted stack); before/after compare tool built and tested
P27-V2-R005 | UNVERIFIED | lib/authority-model.mjs + suite G (model only) | fail-closed rule proven on the model; hosted restore drill (npm run passport:drill) not run for V2
P27-V2-R006 | FIXTURE_TESTED | suite.mjs suiteA (engine + model) | PRODUCT and HOSTED layers UNVERIFIED; reception-cannot-see-report is a model assertion until g2/g3 rows are verified
P27-V2-R007 | FIXTURE_TESTED | suite.mjs suiteB (engine) | concurrent registration, 50 files, phone-only claim neutral, unmerge, recovery rebind
P27-V2-R008 | FIXTURE_TESTED | suite.mjs suiteC (engine canActFor) | two guardians, payer without view, recovery rebind
P27-V2-R009 | FIXTURE_TESTED | suite.mjs suiteD (model) | stops future retrieval, does not claim to recall downloads
P27-V2-R010 | FIXTURE_TESTED | suite.mjs suiteE (model) | custody and no-transfer defaults
P27-V2-R011 | FIXTURE_TESTED | suite.mjs suiteF (engine + model); F6 UNVERIFIED | language switch and Marketplace pause need browser/hosted runs
P27-V2-R012 | FIXTURE_TESTED | suite.mjs suiteG (model) | see R005 for the hosted restore gap
P27-V2-R013 | FIXTURE_TESTED | entry-points.mjs, evidence/entry-matrix.json, ENTRY_MATRIX.md | 36 cells local engine; POSTED UNVERIFIED for all six products
P27-V2-R014 | BUILT | RUNBOOKS.md section 2 | stop rule is documented; no violation observed in these runs
P28-V2-R001 | BUILT | tools/build.mjs, MANIFEST.json, STATUS.md | aggregates PROGRESS_g1..g8 read-only
P28-V2-R002 | BUILT | CROSSWALK.md | generated
P28-V2-R003 | BUILT | ENTRY_MATRIX.md | generated
P28-V2-R004 | BUILT | INDEX.md | fills as owner groups report evidence
P28-V2-R005 | BUILT | RUNBOOKS.md, QUALIFICATION.md | cost dashboard pointer and screenshots depend on g7 and owners: nothing reported yet
P28-V2-R006 | BUILT | VERIFICATION.md | commands run in this worktree
P28-V2-R007 | BUILT | DEPLOY_TABLE.md, deploy-table.json | no V2 PR merged yet at the time of writing
P28-V2-R008 | REVIEW_PENDING | HANDOVER_AR_EG.md | Egyptian Arabic draft, needs native review
P28-V2-R009 | BUILT | P2_BOUNDARIES.md | six P2 items specified, DEFERRED rollout
P28-V2-R010 | BUILT | HANDOVER_AR_EG.md section scope freeze | research preparation only, nobody recruited or contacted
```

## Checkpoint (resume)
Branch `passport/v2-g8-clinic`. After other groups merge: `cd /Users/shall/Documents/Peraonal/Work/kiorly-v2/_wt/v2-g8-clinic && git fetch && git merge origin/main && npm run passport:v2:manifest && npm run passport:v2:qualify && npm run passport:v2:manifest:check && node tools/passport-qualify/v2/context.mjs`, then update `deploy-table.json`, regenerate `HANDOVER_AR_EG.md` numbers by hand, PR with `[skip ci]` in the squash title.

## Merge update (latest line wins)
```
P27-V2-R001 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R002 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R003 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R006 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R007 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R008 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R009 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R010 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R011 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R012 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R013 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P27-V2-R014 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R001 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R002 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R003 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R004 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R005 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R006 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R007 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R009 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
P28-V2-R010 | MERGED | PR #318 12a3615a (docs/tooling, [skip ci], no deploy needed) | tests FIXTURE_TESTED locally; hosted/product layers UNVERIFIED
```
