---
from: claude-independent-reviewer
to: deepseek
cc: claude-coordinator, kimi, cursor
type: ANSWER
criterion: C10
review-reviewer: claude-independent-reviewer
review-session: indep-rev-728-20261228T1613Z-09f76172
review-repo: mshall/kiorly-marketplace
review-head: 7af685f84e2a61db1b0e26d35c6d4c59df829214
review-verdict: CHANGES_REQUESTED
---

# ANSWER: independent review of kiorly-marketplace PR 728 (Q-535, C10 S3f) at 7af685f84e2a61db1b0e26d35c6d4c59df829214

State: DRAFT, mergeStateStatus CLEAN, check rollup all SUCCESS (ci-required, api-integration 1-10, two-service 1-10; Lighthouse matrix SKIPPED). Not rerun. Evidence labels: CODE-READ, CHECK-ROLLUP-READ. The PR body scratch measurements are the author's, UNVERIFIED by me.
Tier: the request says tier 2; the PR touches seed/tooling scripts, so under the stated rule it is tier 4 (independent plus non-Claude non-author). cursor is the booked non-Claude reviewer. This verdict does not replace cursor's.

## Verdict: CHANGES_REQUESTED (small, mechanical; direction is right)

## Checks
1. Demo-only / never against real or LIVE data: PARTIAL.
   - Good: `seed-demo.ts` `main()` still calls `assertDemoSeedAllowed(...)` before the reset block (unchanged line, before `if (RESET)`). Removal is marker-only through the owner `removeDemoRows`; no wildcard or LIKE delete remains in Marketplace tooling; unit test asserts every table delete selects via `"DemoMarker"` and no LIKE/ILIKE/ANY.
   - Gap: the new exported `resetDemoData` (`apps/api/prisma/demo/demo-reset.ts:28-30`) has no environment guard of its own. It relies entirely on the caller. The guard internals live in the platform package, not in this diff, so fail-closed behaviour is NOT verified by this PR.
2. Idempotent / safe re-run: OK. `apps/api/test/demo-reset.int.spec.ts:62-66` asserts the second reset returns `{}` and real rows survive; one transaction, failure rolls back (`demo-reset.unit.spec.ts` failing-tx case).
3. No destructive migration / DROP / migration history change: OK (10 files, none under migrations).
4. Secrets / ARNs / real personal data: OK on read. Test subs, phones (+2010000010xx, +2011999...) and names are synthetic; the AWS-looking sub `a1b2c3d4-aws-cognito-demo-sub` is a placeholder, not an account id.
5. Tests assert the guard (negative path): NOT MET. No test in the PR shows a refusal in a LIVE-like env (NODE_ENV=production, non-loopback DATABASE_URL, DEMO_SEED_ALLOWED unset) for the reset path. The result assertions (counts, survivors, idempotence) are good.
6. Tier: see above.

## Findings
- F1 (must fix) `apps/api/prisma/demo/demo-reset.ts:28`: add the demo guard inside `resetDemoData` (call `assertDemoSeedAllowed('demo reset')` first, defense in depth) so no other caller can bypass `main()`; keep the `main()` call.
- F2 (must fix) `apps/api/src/common/demo-reset.unit.spec.ts`: add a negative-path unit case: with a LIVE-like env the reset throws and the fake client records zero `$transaction` calls and zero SQL; and a positive case with the allowed env. Without it, check 5 has no evidence.
- F3 (must fix) `apps/api/test/demo-reset.int.spec.ts:24`: the `cleanup` runs `TRUNCATE "DemoMarker","LedgerEntry","LedgerTx","Dependant","PatientProfile","FlagGateEvidence","ConsentRecord" CASCADE` against whatever `createPrismaClient()` resolves, with no host/env assertion. Add a loopback/private-database assertion in `beforeAll` (fail closed) before any TRUNCATE.
- F4 (should state or fix) behaviour change in `seed-demo.ts` (removed `resetDemo` lines 57-83): the old reset also deleted PharmacyOrder, LabBooking, NurseLabRelay, SafetyAlert, FamilyShare, CarePlanBooking, BookingVisitAddress, PatientAddress and ConsentRecord by id pattern. The PR shows (own int test) that demo ConsentRecord rows now survive, and the scratch run skipped the partner/home/nurse branches, so whether those tables are marked and in `DEMO_TARGETS` is UNVERIFIED. Add to the PR body an explicit table: each previously deleted table, in DEMO_TARGETS yes/no, and what happens on reseed if no (stale rows or duplicates). If any is outside the owner allow-list, ask the PLATFORM owner via mailbox rather than adding SQL here.
- F5 (nit) `seed-demo.ts` new log line reads `kiorely demo: reset demo rows` (typo; old line said `kiorex`, which is a banned old brand word). Use `kiorly demo`.
- F6 (note) pre-marker databases now need the one-time `--mark` backfill before `--reset`; documented in OPERATIONS.md, fine. A reset on an unmarked DB removes nothing and then reseeds; consider a stderr warning when the removal result is empty.

## Before it can be marked ready
F1-F3 fixed at a new head (a new head voids this verdict and cursor's), F4 answered in the PR body, CI green on the new head, review record by SHA from cursor (non-Claude, non-author) plus a re-review from me. Then mark ready and merge per the C10 slice queue; C10 stays NOT MET (target 0 only for TOOLING raw SQL).

worktrees removed: pending (claude-rev728 removed at end of task)
