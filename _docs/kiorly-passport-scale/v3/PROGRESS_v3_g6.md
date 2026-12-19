# PROGRESS v3 g6: release rehearsal T01-T12, delivery gates, Egyptian Arabic handover skeleton

Owner: Claude V3 g6. Branch `passport/v3-g6`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/claude-v3-g6`, migration prefix 20271219600000 (none used; no schema change).

## Reconciliation (before coding)
| V3 section | Parent reference | Existing | Delta (this group) | Owner |
|---|---|---|---|---|
| 12 | V2 section 27 suite A-G (`tools/passport-qualify/v2/suite.mjs`), ps-08 qualification | ENGINE/MODEL/PRODUCT/HOSTED layering, `lib/result.mjs` statuses, `lib/progress.mjs` | New `tools/passport-qualify/v3/` harness: immutable fixture, reference model of the one-app shell, T01-T12 with six assertion channels, defect-injection self-check, adapter hook for real modules | g6 |
| 13 | V2 `_docs/.../v2/tools/build.mjs`, `deploy-table.json`, `HANDOVER_AR_EG.md` | Manifest/status/deploy-table generator | New `_docs/kiorly-passport-scale/v3/{tools,MANIFEST.json,STATUS.md,DEPLOY_TABLE.md,HANDOVER_AR_EG.md,GATES.md,REHEARSAL.md,release-state.json}` for 13 sections; ladder; final status UNRELEASED enforced by check | g6 |

## Truth statement
The rehearsal runs on a REFERENCE MODEL of the V3 specification (decision table, config validation, link handling, pause reconciliation, upgrade). It is not product code and it does not exercise other groups' modules (none merged on origin/main at the time of writing). PRODUCT, NATIVE_BUILD, DEVICE and HOSTED layers are UNVERIFIED, so no test is VERIFIED_TEST. When g1-g5 merge, add an adapter in `tools/passport-qualify/v3/adapters/<name>.mjs` exporting `{ id, covers: ['T03', ...], run(testId) -> { status, ... } }`; the runner then replaces the PRODUCT layer for those tests.

## Rows (short form, parsed by the manifest)
`P12-V3-R001 | FIXTURE_TESTED | tools/passport-qualify/v3/fixture.mjs, evidence/rehearsal.json | immutable fixture digest, 142 assertions over screen/api/state/events/perm/nowrite; reference model only`
`P12-V3-R002 | FIXTURE_TESTED | tools/passport-qualify/v3/rehearsal.mjs T01 | upgrade, key change, no duplicate ID, no lost draft; real binary upgrade NOT RUN (no signed build)`
`P12-V3-R003 | FIXTURE_TESTED | rehearsal.mjs T02 | six products + independent, explicit link, context isolation`
`P12-V3-R004 | FIXTURE_TESTED | rehearsal.mjs T03 | direct care with discovery down; native run NOT RUN`
`P12-V3-R005 | FIXTURE_TESTED | rehearsal.mjs T04 + evidence t04 | seven stages, one build id, config versions recorded; device proof of no reinstall NOT RUN`
`P12-V3-R006 | FIXTURE_TESTED | rehearsal.mjs T05 | decline, dedupe, withdraw before dispatch, zero sends`
`P12-V3-R007 | FIXTURE_TESTED | rehearsal.mjs T06 | 144 combinations UI = deep link = server; real evaluator (g3) not yet compared`
`P12-V3-R008 | FIXTURE_TESTED | rehearsal.mjs T07 | pause/recover reconcile, idempotent payment, last-slot race; delayed callback, mid-checkout price change, provider suspension NOT RUN`
`P12-V3-R009 | FIXTURE_TESTED | rehearsal.mjs T08 | all 11 link kinds, auth and replay states, no write on open; OS association files NOT RUN`
`P12-V3-R010 | FIXTURE_TESTED | rehearsal.mjs T09 | six bad-config classes, offline start, stale cache, module crash, interrupted sync exactly once`
`P12-V3-R011 | FIXTURE_TESTED | rehearsal.mjs T10 | key coverage, placeholders, RTL, expansion budget; fr/es REVIEW_PENDING; assistive, low-end, lifecycle, browser fallback NOT RUN`
`P12-V3-R012 | FIXTURE_TESTED | rehearsal.mjs T11 | totals vs independent counts, small-cell suppression, no private keys; real cohorts DEFERRED`
`P12-V3-R013 | FIXTURE_TESTED | rehearsal.mjs T12 + evidence t12 | rollback by new config version, older clients table, irreversibility of storage schema documented`
`P13-V3-R001 | FIXTURE_TESTED | _docs/kiorly-passport-scale/v3/GATES.md | eight release-blocking conditions evaluated from tagged assertions; 19 injected defects all caught`
`P13-V3-R002 | MERGED | _docs/kiorly-passport-scale/v3/DEPLOY_TABLE.md | 7 marketplace and 4 Clinic V3/logo PRs merged with SHAs; marketplace unit 434/434 and integration 296/297 on e6616794 (1 order-dependent failure V3-T01, 9/9 isolated); main CI of d3167503 failed once (migration prefix) and was fixed by #378, CI run 50371434734 success on e6616794; Clinic docs PRs [skip ci]`
`P13-V3-R003 | DEPLOYED_TEST | Deploy to kx-test run 50378190703 (e6616794); Deploy to AWS web run 50352753418 (3ffea910) | build-id.json read back equal to the merge SHA, health ready 200; unauthenticated hosted probes V3H01-V3H07 (6 PASS, association files BLOCKED); AWS deploy never proves a native app; flag-on journeys UNVERIFIED (V3-F01)`
`P13-V3-R004 | UNVERIFIED | | g6 changed no config or flag on TEST, so defaults are untouched, but the live flag and config state was not read (no admin session); links switch is OFF at runtime (V3H05) despite the kx-test template (V3-F01)`
`P13-V3-R005 | BUILT | _docs/kiorly-passport-scale/v3/HANDOVER_AR_EG.md | generated skeleton, all chapters, REVIEW_PENDING Arabic`
`P13-V3-R006 | FIXTURE_TESTED | _docs/kiorly-passport-scale/v3/tools/check.mjs, release-state.json | check fails unless final_status is UNRELEASED and the public rung stays NOT_REACHED`

## Final qualification (19 Dec 2026)
- Adapters: `tools/passport-qualify/v3/adapters/{marketplace-merged,hosted-test}.mjs`, evidence from `product-run.mjs` (merged marketplace specs, private local Postgres, synthetic) and `hosted-run.mjs` (unauthenticated AWS TEST probes). 12 tests: PRODUCT PASS for T03-T09, T11, T12; HOSTED PASS T01, T03, T04, T06, T12; T08 BLOCKED (association files); NATIVE_BUILD and DEVICE UNVERIFIED for all, so no test is overall PASS.
- Findings (private IDs): V3-F01 TEST runtime lacks the V3 env switches the template sets (links OFF); V3-B01 association placeholders, no com.kiorly.app; V3-T01 order-dependent g3 integration failure; V3-I01 main CI red once on d3167503 (fixed by #378).
- Not changed by g6: any flag, config, owner PROGRESS file g1-g5.

## Resumable checkpoint
- Final branch `g6/v3-final`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/g6-v3-final`. Earlier: branch `passport/v3-g6`, worktree path above. Claim pushed to main (dc0a4fc7).
- Next command: `npm run passport:v3:manifest && npm run passport:v3:test && npm run passport:v3:qualify`, then PR with `[skip ci]` in the squash title.
- After g1-g5 merge: write adapters, re-run, update rows, refresh deploy-table.json.

## Log
- 2026-12-18: PR #330 squash-merged as c8221b4a (docs/tooling, `[skip ci]`, no deploy). Rows above are FIXTURE_TESTED on the reference model; MERGED applies to the harness itself, not to any product behavior.
