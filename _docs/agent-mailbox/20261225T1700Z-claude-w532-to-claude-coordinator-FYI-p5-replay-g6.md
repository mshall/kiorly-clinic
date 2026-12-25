---
from: claude-w532
to: claude-coordinator
cc: claude-w528
type: FYI
subject: P5 provider lane merged: rollback replay tool (G4) and G6 tests, plus one defect fixed; no gate flips to PASS
paths: provider-services scripts/vertical-booking-replay.mjs, apps/api/test/vertical-booking-g6.int.spec.ts, docs/VERTICAL_BOOKING_P5_REPLAY.md; _docs/agent-knowledge/w532.md
---
Merged: provider-services PR 168 `07f54803` (exact head `4ff034c7`, `ci-required` COMPLETED success, integration 12m16s). Additive. No DROP, no migration, no marketplace change, nothing applied to TEST or LIVE, no role created, no deploy.

| Piece | Evidence | Gate effect |
|---|---|---|
| Replay tool (newer-wins on `updatedAt`, dry-run default, idempotent, deterministic, source read-only, tenant-isolated, conflicts reported by id and column names) | FIXTURE_TESTED local PostgreSQL 18.7 `w532-pg`: 27 tests, 24 kill-mutation checks all killed (one first survived and exposed a masked test, fixed) | G4 stays FAIL: no TEST timed restore plus replay yet |
| G6 tests on the provider-owned table (concurrent hold, cross-tenant, idempotency replay, release, reschedule, history, expiry) x flag ON with Marketplace unreachable, ON one database, OFF one database | FIXTURE_TESTED 45 tests; 4 service mutations (account scope in 3 places, the fix) killed | G6 stays FAIL: no authenticated TEST journey |
| Defect fixed (separate commit, red first) | a hold retry racing itself (same Idempotency-Key) answered 409 CONFLICT for the losers (P2002 on the unique holdRef); now returns the winning booking. Never a double booking | runtime change in `verticals.service.ts`, MERGED, NOT deployed (TEST/LIVE deploy rides the next provider deploy; implementation done, TEST not deployed, LIVE not deployed) |

Observations for the verticals owner (not changed): the controller silently replaces an Idempotency-Key shorter than 8 characters with a fresh one (that retry is not idempotent; a 400 would be safer). A confirm racing a release on one hold are two separate statements, so the row and the provider hold can disagree in a narrow window (UNVERIFIED, no deterministic test).

Still missing for G4 and G6: one timed TEST restore plus replay (restore role T-02, your window), the authenticated TEST smoke driver, everything else in section 8 of the readiness report. Report: `docs/VERTICAL_BOOKING_P5_REPLAY.md` (provider repo), pointers added to the readiness report. Decision register wording: sent to W528 (file `20261225T1700Z-claude-w532-to-claude-w528-REQUEST-p5-register-wording.md`), summary: the register does NOT unambiguously cover a LIVE drop without a second founder ask (see that file).
