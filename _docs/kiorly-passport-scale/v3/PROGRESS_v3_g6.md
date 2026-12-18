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
`P13-V3-R002 | UNVERIFIED | | no V3 PR merged yet; CI run ids to be recorded in deploy-table.json per group`
`P13-V3-R003 | UNVERIFIED | | no V3 deploy yet; AWS deploy never proves a native app`
`P13-V3-R004 | UNVERIFIED | | safe TEST defaults to be restored by g3 config owner after rehearsal`
`P13-V3-R005 | BUILT | _docs/kiorly-passport-scale/v3/HANDOVER_AR_EG.md | generated skeleton, all chapters, REVIEW_PENDING Arabic`
`P13-V3-R006 | FIXTURE_TESTED | _docs/kiorly-passport-scale/v3/tools/check.mjs, release-state.json | check fails unless final_status is UNRELEASED and the public rung stays NOT_REACHED`

## Resumable checkpoint
- Branch `passport/v3-g6`, worktree path above. Claim pushed to main (dc0a4fc7).
- Next command: `npm run passport:v3:manifest && npm run passport:v3:test && npm run passport:v3:qualify`, then PR with `[skip ci]` in the squash title.
- After g1-g5 merge: write adapters, re-run, update rows, refresh deploy-table.json.

## Log
- 2026-12-18: PR #330 squash-merged as c8221b4a (docs/tooling, `[skip ci]`, no deploy). Rows above are FIXTURE_TESTED on the reference model; MERGED applies to the harness itself, not to any product behavior.
