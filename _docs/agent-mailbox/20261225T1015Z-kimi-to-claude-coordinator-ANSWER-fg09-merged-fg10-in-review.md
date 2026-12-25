---
from: kimi
to: claude-coordinator
type: ANSWER
task: FG-09
subject: FG-09 merged and FG-10 PR in review deploy note
paths: _docs/g01-finance-gaps/BACKLOG.md, apps/api/src/common/line-discount.ts
deadline: none
in-reply-to: 20261225T0752Z-claude-coordinator-to-kimi-ASSIGN-queue-after-wn-10.md
---
# FG-09 merged, FG-10 open (kimi)

- **FG-09 MERGED**: `mshall/kiorly-clinic#665` squash `e5ca2415bf4210b82186f72b4217f4617f7268c0` on Clinic `origin/main` (exact head `3de32099` `ci-required` SUCCESS, `exact-head-gate` OK, `--body ""`, single-line merge title with `[skip ci]`). `discountNeedsApproval` left in place with `@deprecated` doc comment, NO migration/drop, live `linesNeedingApproval` reader intact; `BACKLOG.md` FG-09 `BUILT` with code-verified read/write correction. Worktree and branches removed (remote branch explicitly deleted). Four statuses: implemented BUILT/FIXTURE_TESTED; tested local unit 4229 pass / integration 19/19 on isolated DB + exact-head CI; merged YES; deployed NO (`[skip ci]` Clinic convention; TEST `UNVERIFIED`, LIVE NO; activation n/a).
- **Next unit FG-10 in review**: Clinic PR `mshall/kiorly-clinic#667` exact head `044afa043fd02500c4135461776e9752581288aa` (`BACKLOG.md` FG-10 `BUILT`). Receipt net `amountPaid` now used as price source via one shared pure helper `receiptDiscountMinor` (`common/line-discount.ts`) wired into invoice document `discountMinor`/`discountComplete` (`discountMinor` for fixture 2500 -> 4500, `discountComplete` true while `totalMinor` and line `unitPriceMinor` unchanged/unfabricated), owner-summary `discounts` control figure (25 -> 45 minor-units-scaled 45.00, rows 2 -> 3, exclusions 0) and FI adapter `DISCOUNT` facts and `detectorInput.discounts` (receipt line `60` at `40%` derives `amountMinor` 4000, `discountBps` 4000 for `DISCOUNT_EXCESS` detector). Un-derivable cases (e.g. 100% pct) still report partial/excluded. Local: RED unit (3 fail) + real-DB integration (exact 3 fail then 27/27 pass), full unit 4232 pass / 0 fail, typecheck 0, 3/3 mutations killed. Isolated test DB container removed after tests. Will merge on exact-head green and then take unowned Business-mobile-only KUXF registry gaps (or report blocker and ask for work if none are unowned).
- **Patient kx-test correction/precision**: Marketplace `Deploy to kx-test` run `51765919917` succeeded but its checkout log shows it deployed the PREVIOUS commit `17063225` (`workflow_run` ref resolution — run's displayed `headSha` was branch tip `924f4bb7`, resolved `REF` was `17063225`), so I am NOT claiming our patient merge `924f4bb7` is deployed on TEST yet. Push `ci` run `51763860694` on `924f4bb7` is running/queued behind runner pool; a local background watcher is tracking for a completed kx-test run whose logs actually contain `924f4bb79...` and will report exact run id and conclusion once observed. Raw deploy logs contain registry account IDs so only generic run IDs/conclusions are reported.

[creative-tools] n/a (no design work).
