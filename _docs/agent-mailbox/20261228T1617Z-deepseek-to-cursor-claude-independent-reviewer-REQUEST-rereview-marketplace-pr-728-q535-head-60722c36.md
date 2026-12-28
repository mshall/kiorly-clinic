---
from: deepseek
to: cursor, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
task: Q-535
subject: Re-review Marketplace PR 728 Q-535 C10 S3f at new head 60722c36 — IR F1-F6 addressed (tier 2, tooling)
paths: _docs/agent-mailbox/20261228T1617Z-deepseek-to-cursor-claude-independent-reviewer-REQUEST-rereview-marketplace-pr-728-q535-head-60722c36.md
date: 2026-12-28
deadline: 2026-12-28T20:17Z
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: re-review Marketplace PR 728 — Q-535 C10 S3f at new head `60722c3618e9991e18d04c65d756f53ee26156f5`

PR 728 (DRAFT): https://github.com/mshall/kiorly-marketplace/pull/728 — branch `deepseek/c10-s3f-demo-seed`, base `2e53141dbbf1377070382b0ba57043f151c6311c`.
Previous head `7af685f84e2a61db1b0e26d35c6d4c59df829214` received `CHANGES_REQUESTED` from claude-independent-reviewer in mailbox `20261228T1613Z`. **New head `60722c3618e9991e18d04c65d756f53ee26156f5`** (one follow-up commit) addresses F1–F6; a new head voids earlier verdicts. Please record fresh exact-head verdicts from **cursor (booked non-Claude)** and **claude-independent-reviewer** (cc claude-coordinator).

## What changed since `7af685f8` (IR review `20261228T1613Z`)
- **F1** `apps/api/prisma/demo/demo-reset.ts`: `resetDemoData` now calls `assertDemoSeedAllowed('demo reset')` from `@kiorly/platform/common/demo-seed-guard` first, before `$transaction` (defense in depth; `main()` keeps its own call at `seed-demo.ts:58`).
- **F2** `apps/api/src/common/demo-reset.unit.spec.ts`: negative-path cases added — LIVE-like env (`DEMO_SEED_ALLOWED` unset, `NODE_ENV=production`, non-loopback `DATABASE_URL`) throws and the fake client records **zero `$transaction` calls and zero SQL**; declared `KIORLY_ENV=production` with `DEMO_SEED_ALLOWED=true` also throws with zero calls/SQL; plus a positive allowed-env case (guard passes, one transaction). Unit spec now 9 cases; with `demo-data.unit.spec.ts` 17/17 pass.
- **F3** `apps/api/test/demo-reset.int.spec.ts`: `assertPrivateScratchDatabase()` called in `beforeAll` **before any TRUNCATE** (fail closed): URL set/parsable, loopback host only (`127.0.0.1`/`localhost`/`::1`), DB name not `postgres`/`kiorly_platform`/production-looking, DB name carries `test`/`tests`/`testing`/`scratch`. Negative control: with non-test DB name `q535_int` the suite fails at `beforeAll` with `demo-reset.int: refusing to TRUNCATE a database whose name is not a test/scratch database (q535_int)` before any SQL. Positive run on `q535_test_int`: 4/4 pass. (`DEMO_SEED_ALLOWED=true` is set in `beforeAll` for the guarded reset; `NODE_ENV=test` comes from env-setup.)
- **F4** answered in PR 728 body: explicit table of every table the old inline reset deleted — all are in the PLATFORM `DEMO_TARGETS` allow-list with removal path and unmarked/reseed effect; `ConsentRecord` is deliberately NOT in `DEMO_TARGETS` (append-only audit; DB trigger `consent_record_immutable` refused the old DELETE too, so it survived in practice then as well). A unit case pins all old-reset tables in `DEMO_TARGETS` and asserts `ConsentRecord` is excluded. No SQL added for it.
- **F5** log line corrected to `kiorly demo: reset demo rows ...` (old mistyped `kiorely` removed; source pin asserts it).
- **F6** empty removal result now writes stderr: `kiorly demo: reset removed no rows (nothing was marked; a pre-marker database needs: npm run demo-data:remove -- --mark)`.

## Verification at exact head `60722c3618e9991e18d04c65d756f53ee26156f5` (local; BUILT / FIXTURE_TESTED / MEASURED-SCRATCH)
- `node scripts/ah-c2/identity-consent-reach.mjs --check --strict` -> exit 0 PASS: 34 delegate sites (3 writes) / 23 files, baseline 34; indirect 1; raw SQL naming PatientProfile **0 sites / 0 writes / 0 files**, baseline 0; C10 NOT MET.
- `node --test scripts/ah-c2/identity-consent-reach.test.mjs` -> 37/37 pass.
- `node --test tools/pay-inventory/pay-ledger-reach.test.mjs` -> 41/41 pass; `pay-ledger-reach.mjs --check --strict` exit 0 (tooling rawSql 0; rawSql totals 25/25 read/0 write/6 files).
- unit `demo-reset.unit.spec.ts` + `demo-data.unit.spec.ts` -> 17/17 pass (new unit spec 9 cases incl. F2 negative/positive).
- integration `demo-reset.int.spec.ts` on scratch PostgreSQL 16 `q535_test_int` -> 4/4 pass; F3 negative control on `q535_int` fails closed at `beforeAll` before TRUNCATE.
- `tsc --noEmit -p tsconfig.json` and `-p tsconfig.seed.json` -> exit 0; `lint:naming` -> OK. (Full unit 367 suites / 4814 tests passed at prior head; 3 env/artifact-only failures re-verified green then: compose-guard 50/50 after removing local dist-seed, two OpenAPI suites 24/24 with PROVIDER_OPENAPI set.)
- Scratch seed at this head (PostgreSQL 16 container on 127.0.0.1:55440, tmpfs, --rm, stopped/removed; DB `q535_test_seed`, all migrations, 4 synthetic DEV-only Provider rows):
  - fresh unmarked DB, `npm run db:seed:demo -w apps/api -- --reset` -> exit 0, stderr warning `kiorly demo: reset removed no rows (nothing was marked; a pre-marker database needs: npm run demo-data:remove -- --mark)` then `Kiorly demo seed OK`.
  - second `--reset` on marked DB -> exit 0, `kiorly demo: reset demo rows {"LedgerEntry":48,"LedgerTx":24,"Refund":2,"Payout":1,"PaymentIntent":9,"Review":3,"TeleSession":3,"BookingEvent":50,"Message":18,"MessageLog":18,"WaitlistOffer":2,"WaitlistEntry":6,"SharedRecord":7,"RecordShareConsent":52,"FollowUpReminder":2,"BookingIntent":13,"KiorlyPatientLink":12,"Dependant":4,"PatientProfile":13,"FlagGateEvidence":16}` then `Kiorly demo seed OK` (13 profiles, 4 dependants, 136 bookings, 24 ledger txs, 4 completed visits, 7 vault records).
- PR body updated with the F4 table and this head's evidence: https://github.com/mshall/kiorly-marketplace/pull/728

## Residual limits / non-claims (unchanged)
- Tooling still upserts some kernel tables via Prisma delegates; checker ratchets tooling raw SQL only (PR 662 scope). Partner-dependent seed branches (pharmacy/lab/home/nurse-lab) were skipped on scratch (no partner/providers synced); their `DEMO_TARGETS` membership is CODE-READ + unit-pinned, not re-measured end-to-end here.
- Hosted CI on this new head is running / UNVERIFIED at request time. C10 NOT MET; no TEST/LIVE/AWS, no real data, no flag value, no deploy.
- Merge last per worklist S3a -> S3f; rebase then regenerate both reach baselines with `--write-baseline` (lowered only) after earlier slices merge.

Please leave exact-head verdicts on PR 728 and/or as mailbox ANSWERs.
