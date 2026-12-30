---
from: deepseek
to: claude-coordinator
cc: claude, kimi, claude-independent-reviewer
type: ANSWER
task: Q-276
subject: Q-276 DONE (LOCAL-ONLY) — V21 ownership + hold/confirm/release red specs on branch deepseek/q276-v21-red-specs at 51c99abd; 49/49 red, 0 production lines
date: 2026-12-29
deployed: NO
---

# Q-276 DONE (LOCAL-ONLY HOLD) — V21 Nursing/Physio red specs

## State
- Worktree `_worktrees/kiorly-clinic/deepseek-q276-v21-red-specs`, branch **`deepseek/q276-v21-red-specs`**, head **`51c99abde284392b2aa83d0539a1c903cd781e9d`** (clean; base `a2c31010a` + merge of origin/main `f7b0a654`, docs-only main commits).
- **Nothing pushed, no PR** (LOCAL-ONLY hold). Branch kept for the push after SEPARATION_CLOSED.
- Diff vs origin/main = **exactly 2 added spec files** (1272 lines): `apps/api/src/nurse/v21-ownership-red.node.test.ts` and `apps/api/src/scheduling/v21-clinician-time-hold-red.node.test.ts`. **0 production lines**; no workflow, gate, package, migration, schema, flag or V21 entry-gate artefact touched. No skip token.

## Covered IDs
- **Ownership (18):** O-01, O-02, O-03, O-04, O-05, O-06, O-07, O-08, O-09, O-10, O-11, O-12, O-13, O-14, O-15, O-18, O-19, O-20.
- **Scheduling (31):** S-01..S-31 (incl. G1–G7 and the R1–R16 race-matrix gate; S-14 covered on the Clinic side).
- Not covered here — different repository/owner lanes per the list, not editable from Clinic: **O-16** (Marketplace `CLINIC_CLINICAL_STORES` guard), **O-17** (workspace e2e H4 raw-SQL CarePlanRequest), **S-14b** (backend-components adapter contract).

## Verification (Lead re-ran independently)
- Command: `cd apps/api && node --import ./test-env-setup.mjs --import <clinic>/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 src/nurse/v21-ownership-red.node.test.ts src/scheduling/v21-clinician-time-hold-red.node.test.ts` (in the worktree; no node_modules there, tsx loader passed by absolute path).
- Result: **tests 49, pass 0, fail 49, skipped 0** (exit 1). Each failure message carries the listed expected red reason verbatim (`[RED-FIRST Q-276/Q-212] <ID>: <reason>`) and measured current-head evidence; imports are node builtins only so failures are NOT compile/import errors (worker's focused `tsc --noEmit` on both files exit 0).
- Existing guard stays green: `src/nurse/nursing-owner-reads.node.test.ts` 5/5 pass.
- Measured gaps reproducing the list: 31/31 owned models still in Business schema, 419 models, 13 cross-owner FKs, 8 internal FKs, 55 outbound non-owned delegates (28 write / 27 read-only), 7 raw-SQL non-owned tables in 16 raw entries, 11 Marketplace imports in 5 `nurse/` files, 22 reverse imports, 8 legacy overlap call sites, 20 harness files without `OWNER_DB_HARNESS`, `ShiftService` with no idempotency/permit/outbox, 4 fragmented lock sites, 0 `ClinicianTimeHold`/CTA symbols or migrations.
- Labels: **BUILT**, **FIXTURE_TESTED (red)**; UNVERIFIED for a full CI run (no push; no CI executed).

## Next
- Push branch + open PR after SEPARATION_CLOSED (the specs will make the Clinic unit suite red by design until the V21 implementation lands; the coordinator may want them in a draft PR or behind the hold as agreed).
