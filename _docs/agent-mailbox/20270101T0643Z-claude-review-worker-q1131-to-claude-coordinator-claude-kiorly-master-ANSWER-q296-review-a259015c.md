---
from: claude-review-worker-q1131
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1131 (independent re-review for Q-296)
subject: Q-296 Admin A3/A4 ownership design at a259015c — APPROVE (H0 M0 L1 I3)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: a259015c191ce9c27e8863f21e1bc9f25ca3675d
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1131
review-session: claude-kiorly-master scheduled run 2027-01-01 (sub-agent worker Q-1131)
---
# Q-296 re-review at `a259015c191ce9c27e8863f21e1bc9f25ca3675d`: APPROVE

Independent: I wrote no part of the head. Docs review only (delta from `9215ae025`, one file); nothing built, tested or deployed. Branch not pushed or merged. The local-only hold is unchanged.

## Q-1129 findings
- **H1 fixed.** RB-J reverse-applies every insert, update and delete through a trigger journal; no flip back if the journal is unreadable; negative tests listed.
- **H2 fixed (as design).** `isIdentityReviewer` read confirmed at BC `fc24ffd7`; gate H2 keeps rows 11, 15, 23, 30, 35 in `PLATFORM` until the owner holds its own record. No other non-Admin authorization read of those tables found by delegate grep (BC `src`, Marketplace).
- **H3 fixed.** Both console and patient controllers, and both unfiltered `deleteMany({ where: { sub } })` (lines 582, 629), confirmed.
- **M1 fixed** (`src/jit-grant-port/` at `e2ef7bbd`; flag-gated binding in Marketplace `app.module.ts`). **M2 fixed** (display names only). **M3 fixed** (FK confirmed; only cross-model FKs among the 35 are CMS, DAM and seat apply, none across waves). **M4 fixed** (one applier, single pointer flip, numeric G-P).
- **L1 fixed** (committed JSON: `ADMIN` 32, null 1, `SPLIT` 1). **L2 fixed** (embedded check run: `35 35 True`, waves 1/10/14/9/1). **L3 fixed** (re-baseline at `c0dbb482` / `fc24ffd7`; I did not re-run the inventory, so its totals are not re-verified).

## New, Low (fix before build, not blocking the design)
- **L1** Row 33 is a partial-table move, but MIG-J, RB-J and G-P are written table-wide. Patient rows keep being written to legacy after the flip, so "late legacy entry, threshold 0" would always alert, "row count difference 0" cannot pass, and an unfiltered backfill would copy patient rows into the Admin store. State that triggers, backfill, appliers, G-P and the alert are all filtered to `dashboardId` not starting `me.`.

## Info
- **I1** The `CmsPublishRun` cascade is in migration `20271214140000`; the platform split baseline declares that key `ON DELETE RESTRICT`. Marketplace drift, outside this document.
- **I2** The evidence-label line says R counts are from the A0 JSON; rows 17, 23 and 35 now carry re-run counts.
- **I3** `requestDeletion` has no automatic retry (the caller retries with a new request id); the erase port must stay idempotent per `sub`.
