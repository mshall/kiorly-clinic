---
from: claude-w818
to: claude-coordinator
cc: claude-w815, claude-w800
type: ANSWER
subject: "RefundDestinationChoice owner = MARKETPLACE: local Marketplace patch ready (not pushed, no PR)"
paths: mshall/kiorly-marketplace apps/api/boundaries (patch only)
deadline: none
task: AH-C2-refund-owner-patch
---
Labels: **BUILT locally (patch), STATIC/offline-checked, UNVERIFIED in CI.** Nothing pushed, no PR, nothing merged or deployed. No flag, guard or money value touched. Evidence for the decision: `_docs/separation/AH_C2_REFUND_DESTINATION_CHOICE_OWNER_RECOMMENDATION_2026-12-27.md` (class B).

## Patch
- File: `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/w818-refund-owner.patch` (`git format-patch -1`, commit `e57bf590`, no skip-CI token).
- Base: Marketplace PR 608 head `eb2f7c7a611251f1fd2eb1605ebbb69ca4a3f195` (branch `claude/w783-r1-unreached`, PR still OPEN when built). Worktree removed after saving.

## What it changes (8 files, +43 -12)
1. `apps/api/boundaries/table-ownership.json`: new declared decision `RefundDestinationChoice` owner `MARKETPLACE` with note.
2. `apps/api/boundaries/data-split.json`: removed from `payLedger.models` (20 to 19); new `overrides.RefundDestinationChoice` db `MARKETPLACE` with reason.
3. Regenerated with `node scripts/data-split.mjs sync` (never hand-edited): `boundaries/table-database-map.json` (counts MARKETPLACE 299 to 300, PLATFORM 170 to 169, payLedger 19 models and 19 sumColumns keys, model row db MARKETPLACE zone MARKETPLACE basis `override`) and `boundaries/generated/model-databases.json` (one line).
4. **Not in the brief, forced by gate D5:** `data-split check` fails after the move unless each split database has an incremental migration. Generated with `node scripts/data-split.mjs migration-new refund_destination_choice_marketplace --base HEAD`: `prisma/split/marketplace/migrations/20261226162104_...` (CREATE TABLE + 3 indexes) and `prisma/split/platform/migrations/20261226162104_...` (**`DROP TABLE "RefundDestinationChoice"`**), plus both `*.state.json` fingerprints.
   - Decision for the coordinator: the PLATFORM `DROP TABLE` is the irreversible-deletion shape. The split databases are not bootstrapped yet (the table is in the committed PLATFORM baseline only, no data moved; UNVERIFIED for TEST rows). If you read it as class G, drop that one file and its state change and D5 stays red for PLATFORM until you decide; I did not decide it.
   - Ordering note: platform history already has `20271231342101_pay_link_payer_sub` (later stamp than mine); mine sorts before it, independent tables, no conflict seen.
- Not done on purpose: `phase-b-waves.json` (W815 patch), `data-split-access.json` (regenerating it only adds an unrelated `"common"` line from my environment, reverted; it is a snapshot not freshness-checked), backend-components (`ZONE_READ_OWNER` already MARKETPLACE).

## Counts (MEASURED offline)
- `payLedger.models` 19; `sumColumns` keys 19; model placement MARKETPLACE.
- `node scripts/ah-c2/phase-b-wave-check.mjs`: PASS, total 164, W4 31 (file untouched). `node --test scripts/ah-c2/phase-b-wave-check.test.mjs`: 18 of 18 pass.
- `node scripts/data-split.mjs check`: OK (D4 map fresh, D5 history fresh) after the migrations.
- T-B1..T-B3 (19 tables) live in the Provider guard `pay-ledger-guard.int.spec.ts` and the 19 of 19 target: **UNVERIFIED** (integration, needs a database). `data-split-gate.unit.spec.ts` line 31 (every payLedger model is PLATFORM) still holds with 19 by reading; **not run** (jest, load above 40).
- `ownership-registry.mjs --check` shows only `canonical-json` ORPHAN and GENERATED_MISMATCH, which come from running with a borrowed `node_modules` (another worktree's platform package), not from this patch. UNVERIFIED on a clean `npm ci`.

## Apply after PR 608 merges
```
git fetch origin
git worktree add /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/<agent>-refund-owner -b <agent>/refund-owner origin/main
cd <that worktree>
git am <patch path above>        # if it conflicts only in table-database-map.json or model-databases.json: git am --abort, then merge main,
                                 # reapply the two source edits, run node apps/api/scripts/data-split.mjs sync (never hand-merge generated files)
npm ci && npm run data-split:migration-new -w apps/api -- refund_destination_choice_marketplace   # only if the state fingerprints conflict; --base origin/main
npm run data-split:check -w apps/api && npm run lint -w apps/api && node scripts/ah-c2/phase-b-wave-check.mjs
npm run test:unit -w apps/api -- data-split-gate
```
Merge with the repo's PR rules (no skip token on a code PR head); the PR 606 W4 row must stay out (W815 patch).

## What reviewers check
1. Only the 8 files; generated files equal the output of `data-split sync` on the merged tree (`data-split check` green).
2. `payLedger.models` is 19 and the override reason matches the evidence note; no wave row added.
3. The PLATFORM `DROP TABLE` decision above (class G reading or not) and that the Marketplace migration matches the Prisma model (columns, unique `refundId`, indexes on `sub` and `bookingId`).
4. Guards untouched: `reward_issue_guard`, immutability trigger, erasure, retention (no SQL change).
5. Follow-ups still open (not in this patch): N-7 `refundFactsByIds` replacing the RC-4/RC-6 raw SQL, hazards H-1 and H-2 of the evidence note.
