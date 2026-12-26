# AH-C2 P12-19 tasks C0 and C1: Marketplace AuditLog read-site inventory and SQL hazards (W834, 27 Dec 2026)

Status: **DESIGN AND INVENTORY (docs only, static).** No runtime code changed, nothing run against a database, built, merged, flagged or deployed. No secret, no PHI, no real data. Public-safe.
Follows W831 (`AH_C2_P12_19_AUDITLOG_CALLER_REPO_RESOLUTION_2026-12-27.md`, Clinic `49f88d427`), which defined C0 (read-site inventory) and C1 (Marketplace-only hazards).
Read at: Marketplace `origin/main` `fc3c6bd5` (own worktree, `apps/api`). Not read this session: backend-components (the `seal` rule below is quoted from W831, label CODE-READ there, not re-read here).
Labels: STATIC (grep or line read), CODE-READ, PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.

## 0. Corrections to W831 found while doing this (STATIC)

| # | W831 said | Found |
|---|---|---|
| 1 | The three functions are "called by `subject-deleted.consumer.ts`, `growth-maintenance.service.ts`, `ai-gateway/assistant/assistant.retention.job.ts`" | `assistant.retention.job.ts` only **mentions** the functions in a comment (lines 10-11, no call, no `auditLog`). Real call path: `growth/maintenance/growth-maintenance.service.ts:31` (`growth_erase_subject`) and `:48` (`growth_purge_expired_v2`); the first is reached from `growth/erasure/subject-deleted.consumer.ts:17` (the patient anonymiser hook), the second from `growth/retention/retention.job.ts:27` |
| 2 | UNVERIFIED 3: whether the v1 purge function is still called | **Yes.** `growth_purge_expired_v2` calls `growth_purge_expired` first (`v_base := growth_purge_expired(...)`, baseline supplement line 487), so one retention run inserts **two** audit rows today (`growth.purge_expired` from v1 and `growth.purge_expired_v2` from v2). v1 is live, not legacy |
| 3 | 13 read files | Confirmed: 13 files, 16 read call sites plus 3 raw-SQL joins, shown as 17 table rows (section 1). One more reader-adjacent fact: six report paths use the quarantine list (`quarantinedTouchIds` in `fraud/quarantine.ts`, `growth-overview.source.ts:31`, `growth-admin.service.ts:85, 109`, `cohort-data.service.ts:56`, plus `model-data.service.ts:48, 58`), so the quarantine rows are a **business input**, not only an audit trail |

## 1. C0: read-site inventory (13 files, STATIC)

Method: `grep -rnE 'auditLog\.(findMany|findFirst|count|findUnique)|"AuditLog"' apps/api/src` (non-test), each site read in place. "Empty table" = what happens when the local table has no rows (after cutover the Marketplace table is empty, or a remote read returns nothing or fails). "Class" says what the reader uses the row for:
- **G** guard / replay protection / maker-checker (the row is state that decides a later action);
- **I** business input (the row is data a report or decision consumes);
- **D** display (admin view of history).

| # | File:line | Reads | Class | Behaviour on an empty table today | Fail-closed replacement (PROPOSAL) |
|---|---|---|---|---|---|
| 1 | `revenue-assurance/ra-dossier.ts:18` (feeds `ra-oversight.service.ts:50-51`) | `surgical.facility_assigned` rows for a case, ordered | I | `facilityAudit = []`: `facilities` and `facilityBefore` are empty, so the oversight detector sees no facility change on a case. A leakage or fee finding is **silently not raised** | Move the fact to a Marketplace table written in the same transaction as the assignment (`facilityRef`, `assignedAt`, case id) and read that. Owner read port is not acceptable here: a down owner must not turn into "no facility change". Backfill from existing audit rows before cutover |
| 2 | `growth/referral/referral-qualification.service.ts:187` | latest `growth.referral.override_requested` for the id, last 24 h | G (maker-checker on money) | `open = null`: the call is treated as the first request, writes a new request row, returns `OVERRIDE_REQUESTED`. A second person's confirm never executes (stuck, not unsafe). With owner lag the same happens | Marketplace-owned request row (`ReferralOverrideRequest`: id, relationship, requester, `requestedAt`, `consumedAt`) written with the audit event in one transaction; the audit event stays the evidence, the row is the state. Compare requester inside one transaction with `SELECT ... FOR UPDATE` |
| 3 | `growth/fraud/case.service.ts:152` | latest `growth.fraud.confirm_requested`, 24 h, only when `cfg.twoPersonOnMoney` | G | `open = null`: the first reviewer's reverse decision records a new request and returns `CONFIRM_REQUESTED`; the second reviewer's confirm never executes. Same stuck-not-unsafe shape | Same pattern: request row on `FraudCase` (decision parameters `suspendDays`, `note` already read from the audit `metadata` at `:156-157`, so the row must carry them) |
| 4 | `growth/fraud/case.service.ts:231` | `growth.fraud.suspension_ended` for the case (existence) | G (idempotency) | `null`: **fail-open**. Every sweep re-runs `hold.reinstateReferral(...)` and writes another `suspension_ended` row for every case whose suspension is over. Reinstating again can undo a newer hold on the same relationship | Marker column or row on `FraudCase` (`suspensionEndedAt`), set in the same transaction as the reinstatement |
| 5 | `growth/fraud/review-queue.service.ts:45` | `growth.fraud.sla_breached` for the case (existence) | G (idempotency) | `null`: one duplicate "ops item" row per breached case **per sweep** (noise, unbounded growth), the sweep return count `raised` is wrong | `slaBreachedAt` on `FraudCase`, set once |
| 6 | `growth/attribution-models/model-data.service.ts:66` (used `:48, :58`) | `growth.fraud.touch_quarantine` since `since - 400 d`, up to 100 000 | I | Empty set: **quarantined touches are included** in model data (attribution input) | Marketplace-owned quarantine marker (see C1 section 3.3). Never read from the owner for this |
| 7 | `growth/fraud/quarantine.ts:8` (callers `growth-overview.source.ts:31`, `growth-admin.service.ts:85, 109`, `cohort-data.service.ts:56`) | same action, last 400 d, up to 100 000 | I | Empty list: quarantined touches counted in overview, admin and cohort reports | Same marker table; the function keeps its signature and reads the marker |
| 8 | `growth/fraud/fraud-hold.service.ts:74` | same action since `since` (method `quarantinedTouchIds`; no caller found in `src`) | I | Empty | Same marker; or delete the unused method (class A, not decided here) |
| 9 | `growth/lifecycle/lifecycle-admin.controller.ts:97` | latest `growth.lifecycle.suppression.lift_requested` for the suppression | G (maker-checker) | `req = null`: `LIFT_NOT_REQUESTED` (400). **Fails closed already** (no lift possible), but with owner lag a freshly requested lift is refused | Request row on `CommunicationSuppression` (or `liftRequestedBy`, `liftRequestedAt`) written with the event; the approve path reads it |
| 10 | `growth/admin/growth-admin.service.ts:178` | last 50 widget audit rows | D | Empty list shown as "no activity" | Owner read port; owner down returns an explicit unavailable state (HTTP 503 `AUDIT_OWNER_UNAVAILABLE`), never `[]` |
| 11 | `growth/admin/growth-admin.service.ts:267` | admin audit list (`growth.*`, `Growth*`, widget; filters, `take+1`, cursor) | D | Empty page, `nextBefore` null | Owner read port with the same filters and cursor; same 503 rule |
| 12 | `growth/config/growth-config.service.ts:373` (`auditTrail`) | trail of one `GrowthConfigVersion` | D (change history of a config version) | Empty trail returned inside the version payload (`growth-config-admin.controller.ts:133`) | Owner read port; 503 when the owner is down, not an empty `audit: []` |
| 13 | `growth/loyalty/loyalty.service.ts:151` (inside `$transaction`, `tx.auditLog.findFirst`) | `growth.loyalty.reverse_shortfall` with `metadata.bookingRef = bookingId` | G (idempotency of a money reversal) | `marker = null`: **fail-open.** When the first reversal had a shortfall and took 0 points, no `REVERSE` entry exists (`take > 0` guard at `:158`), so the marker is the only memory. A later call (after the balance has been topped up) reverses points that the first call decided not to take | Marketplace-owned row in the same transaction (`LoyaltyAccrualEntry` of a new type `SHORTFALL_MARKER` with the existing `idempotencyKey` pattern `loyalty:reverse:<bookingId>`, or a dedicated unique row). The audit event stays as evidence |
| 14 | `growth/integrations/integration.service.ts:187` | `findUnique({ id: requestId })` of the run request | G | `req = null`: `NOT_FOUND`. Fails closed (a real-mode run can never be confirmed), but with owner lag a fresh request is refused | Request row `GrowthIntegrationRunRequest` (id, kind, market, range, requester, `createdAt`, `confirmedAt`) written with the event; confirm reads it |
| 15 | `growth/integrations/integration.service.ts:191` | `count` of `growth.integration.run_confirm` for the request (replay protection) | G | `used = 0`: **fail-open.** The same request can be confirmed again within its 1 h window (a second real vendor pull) | Same request row: `confirmedAt` set with a conditional update (`WHERE confirmedAt IS NULL`), count of affected rows decides |
| 16 | `growth/integrations-center/integrations-center.service.ts:80` | last 200 `integration.check` rows, **with `.catch(() => [])`** | D | Empty, and an error is also swallowed to `[]`: every integration shows as never checked. Fail-open display | Owner read port with no `catch`; unavailable state per integration (`checkStatus: 'UNAVAILABLE'`), never "never checked" |
| 17 | `growth/analytics/rollup.service.ts:80, 98, 143` (raw SQL, `NOT EXISTS (SELECT 1 FROM "AuditLog" ...)`) | same quarantine action joined into the rollup | I | `NOT EXISTS` is always true: quarantined touches **counted** in the daily rollup (attribution and spend) | See C1 section 3.3 |

Summary: 17 table rows = 16 TypeScript read call sites in 13 files + the 3 raw statements as row 17. Class G (state): sites 2-5, 9, 13-15 (8 sites). Class I (business input): 1, 6-8, 17 (5 sites, 3 raw statements counted once as site 17). Class D (display): 10-12, 16 (4 sites). Fail-open on an empty table today: sites 1, 4, 5, 6, 7, 8, 13, 15, 16, 17.

### 1.1 What the replacement rule is (PROPOSAL, class A)

1. **State or input that a later decision depends on (G, I) is never read from the owner.** It becomes a Marketplace-owned row, written in the **same transaction** as the audit event (the audit event is the evidence, the row is the state). Reading it needs no network and cannot fail open on a remote outage. This keeps today's semantics (the reader already depends on its own write being visible at once).
2. **Display reads (D) go through an owner read port** (`AuditReadPort`, paged, same filters as today). A port error, timeout or empty-because-unreachable returns an explicit unavailable result (HTTP 503 with a stable code); no `catch` returns `[]`. The port distinguishes "reachable and empty" from "unreachable".
3. **Backfill before cutover:** each new Marketplace row is seeded once from the existing local audit rows (additive migration plus a one-off backfill); the check is row counts equal per action before the switch. No audit row is deleted or altered by this.
4. The seven pending-request patterns (2, 3, 9, 14, 15 and the markers 4, 5, 13) can share one small table or stay as columns; that is a PR C0 design choice, not decided here.
5. Tests (66 test files use the table directly, section 5): any test that asserts a guard through `auditLog.create` then the service must be rewritten to assert through the new row; an empty or unreachable owner must be a test case for every class-G and class-D site.

## 2. Hard inventory of writes that are not `auditLog.create` (C1 scope, STATIC)

| Writer | Where | Called by |
|---|---|---|
| `growth_erase_subject(p_sub text)` | `apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql:236-317`, INSERT at `:314-315` | `growth-maintenance.service.ts:31` (`eraseSubject`) from `subject-deleted.consumer.ts:17` |
| `growth_purge_expired(p_now, p_linked_months, p_unlinked_months)` | same file `:429-478`, INSERT at `:475-476` | `growth_purge_expired_v2` (`:487`); no TypeScript caller of v1 directly |
| `growth_purge_expired_v2(...)` | same file `:480-533`, INSERT at `:530-531` | `growth-maintenance.service.ts:48` (`purgeExpired`) from `growth/retention/retention.job.ts:27` |
| Superseded bodies (history only; replaced by later `CREATE OR REPLACE`) | `prisma/migrations/20261128100000_growth_core/migration.sql:341` (erase) and `:383` (purge), INSERTs `:376`, `:425`; `20261203095000_growth_p2_erase_retention_v2/migration.sql:6` and `:72`, INSERTs `:67`, `:113`; `20261203096000_growth_p2_credit_ledger_v2/migration.sql:194` and `:274`, INSERTs `:268`, `:323` | replayed only on a fresh database in the legacy `prisma/migrations` chain |
| Same three bodies in the **platform** baseline supplement | `prisma/split/baseline/platform/migrations/00000000000002_baseline_supplement/migration.sql:314, 475, 530` | runs against the platform database where `AuditLog` lives; not part of the Marketplace cutover (UNVERIFIED: whether anything calls them there) |
| `AuditChainCheckpoint` | `prisma/migrations/20270502093000_audit_chain_checkpoint/migration.sql` | seal and verify; one log, `orgId 'kiorly'` |

Other SQL functions in the baseline supplement (`growth_erase_rewards_engine`, `growth_erase_loyalty`, `growth_purge_loyalty`, `growth_erase_experiments`, `growth_purge_experiments`, `growth_erase_corporate`, `growth_purge_corporate`, and the guards) contain **no** `AuditLog` reference (grep: only the 3 INSERT lines above). The legacy-migration INSERT rows are the same three functions at older revisions.

### 2.1 Exact function bodies, audit part only (the rest of each body is unchanged by this note)

`growth_erase_subject` (`:312-316`):

```sql
v_result := jsonb_build_object('touchpointsDeleted', v_deleted, ... 'assistantSessionsDeleted', v_sessions);
INSERT INTO "AuditLog" ("id", "actor", "action", "resource", "resourceId", "metadata")
VALUES (gen_random_uuid()::text, 'system:growth', 'growth.erase_subject', 'GrowthSubject',
        encode(sha256(convert_to(p_sub, 'UTF8')), 'hex'), v_result);
RETURN v_result;
```

`growth_purge_expired` (`:474-477`):

```sql
v_result := jsonb_build_object('ipHashBlanked', v_blanked, 'touchpointsDeletedUnlinked', v_unlinked, 'touchpointsDeletedLinked', v_linked, 'eventsDeleted', v_events, 'fraudSignalsDeleted', v_fraud);
INSERT INTO "AuditLog" ("id", "actor", "action", "resource", "resourceId", "metadata")
VALUES (gen_random_uuid()::text, 'system:growth', 'growth.purge_expired', 'GrowthRetention', NULL, v_result);
RETURN v_result;
```

`growth_purge_expired_v2` (`:526-532`): `v_result := v_base || jsonb_build_object(... 11 counters ...)`, then the same INSERT with action `growth.purge_expired_v2`, resource `GrowthRetention`, resourceId `NULL`, metadata `v_result`.

All three are `SECURITY DEFINER`, `SET search_path TO 'public'`, `LANGUAGE plpgsql`. The audit row is the **last statement before RETURN**, inside the function's own implicit transaction: delete and audit are atomic today. The erase audit stores `sha256(sub)`, never the sub.

## 3. C1: Marketplace-only hazards

### 3.1 What breaks when `AuditLog` leaves the Marketplace database (PROPOSAL, reasoning over STATIC facts)

| Hazard | Today | After the table leaves (no change) |
|---|---|---|
| H1a subject erasure | `growth_erase_subject` deletes and anonymises, then inserts one audit row | `INSERT INTO "AuditLog"` raises `relation does not exist`; the **whole function rolls back**: the erasure fails (the patient's data is not erased; the failure surfaces in the `subject.deleted` hook). A legal obligation fails closed on the wrong side (data kept, audit absent) |
| H1b retention purge | v2 calls v1 (inserts audit), then purges, then inserts audit | same: the purge fails on the first function; retention stops silently except for job logs (`retention.job.ts` catches per its own logging; UNVERIFIED how it alerts) |
| H1c double row | two rows per purge run (v1 and v2) | any replacement must keep or consciously change this (class note in 3.2) |
| H2 rollup join | `NOT EXISTS (... "AuditLog" ...)` | the **statement fails** (undefined relation) if the table is dropped, or **silently includes quarantined touches** if the table is kept empty. The two cases differ: drop = loud, empty = silent; the loud case is also an outage of the daily rollup |
| H3 readers | 17 table rows (section 1) | see section 1: 10 of 17 fail open |

### 3.2 Options for the three functions (PROPOSAL)

| Option | Mechanism | Atomic with the erase or purge | Callers change | Fits the extension model | Verdict |
|---|---|---|---|---|---|
| A. Owner exposes an apply op, the SQL function calls it | the function would call the owner | impossible: a plpgsql function in the Marketplace database cannot call the owner process, and a cross-database call is exactly what the split removes. The only in-database way to "call through the outbox" is B | none | n/a | Not buildable as stated; collapses to B |
| **B. The function writes an outbox row** (recommended) | replace the `INSERT INTO "AuditLog"` by an `INSERT INTO "OutboxEvent"` (type `xdb.audit.recorded.v1`, same payload the TypeScript extension builds from `toAuditRow`, `dedupeKey` = the audit row id, target the audit owner). `OutboxEvent` is Marketplace-owned (`schema.prisma:13`: type, aggregateType, aggregateId, target, payload, status, dedupeKey unique) | **Yes**, by construction: the delete and the outbox row commit or roll back together, same as the audit row does today | none (the three TypeScript callers and the signatures are unchanged) | same event as the 151 TypeScript sites, one relay, one owner apply | **Recommended** |
| C. TypeScript writes the audit row after the function returns | function returns the result only, caller writes the row with the extended client in a transaction | only if the caller wraps function and audit in one `$transaction`; today both are separate `$queryRaw` calls (`growth-maintenance.service.ts:31, 48`), and the function is callable from anywhere. A crash between the two = erasure without audit evidence | 2 call sites plus tests | yes | Fallback only; weaker because atomicity depends on every caller |
| D. Erasure and purge move to the owner | the audit owner (platform) runs erase and purge | no: the data is Marketplace-owned (touchpoints, referral, rewards, loyalty); the owner would need write access to the Marketplace growth tables, which breaks the ownership the split creates | many | no | Reject |

Recommended: **B**, with these details (all PROPOSAL, for the PR C1 author; the SQL is not final):
1. Additive migration `CREATE OR REPLACE FUNCTION` for the three functions (a body change, not a new column or table; label it as a function replacement in the migration header, class A).
2. **Mode switch inside the function** so mode `off` keeps today's behaviour exactly until activation: for example read one Marketplace-owned setting row or `current_setting('kx.audit_mode', true)` set by the service wrapper; `off` or unset inserts into the local `AuditLog` (unchanged), `outbox` inserts the `OutboxEvent` only. The exact switch is a PR C1 decision (a GUC set in the same transaction is session-bound and easy to forget; a one-row config table is simpler to audit). Not decided here.
3. The audit event payload must equal what the extension would produce for the same row: id (`gen_random_uuid()::text`), actor `system:growth`, action, resource, resourceId, metadata, and the **database `createdAt`** (`now()` of the transaction), so the owner keeps id and `createdAt` (W831 section 4).
4. Keep the double row (v1 and v2) as is in the first change; merging them is a behaviour change to the audit trail (see 3.5).
5. The platform copy of the three functions (`platform/.../00000000000002_baseline_supplement`) must not be touched by this PR.
6. Guard (PR B7): extend the static scan to fail on `INSERT INTO "AuditLog"` outside migrations that define the mode switch, and on any new `$queryRaw`/`$executeRaw` that names `"AuditLog"` outside the rollup fix.
7. Tests (FIXTURE, to be written): erasure persists the data change and the outbox row, or neither (inject a failure between them); mode `off` still writes the local row; purge run produces exactly the same number of audit events as today (2).

### 3.3 The rollup join and the quarantine list (PROPOSAL)

Facts: `rollup.service.ts:80` (visitor-stream lateral join), `:98` and `:143` (`BOOKING_JOINS`, revenue facts) each have `AND NOT EXISTS (SELECT 1 FROM "AuditLog" q WHERE q."action" = 'growth.fraud.touch_quarantine' AND q."resourceId" = t."id"/p."id")`. The same list feeds the six report paths of section 0 row 3. A quarantine is written only by `FraudHoldService.quarantineTouch` (`fraud-hold.service.ts:70-72`, one `auditLog.create`); `src` has 0 `auditLog.update/delete`, so a quarantine is permanent today, although the metadata says `reversible: true` (no un-quarantine code found, UNVERIFIED beyond grep).

Fix (class A, additive, same pattern as section 1.1):
1. New Marketplace table `GrowthTouchQuarantine` (`touchId` primary key, `quarantinedAt`, `source`), written in the **same transaction** as the audit event by `quarantineTouch` (insert with `ON CONFLICT DO NOTHING`).
2. Raw SQL: replace the three `NOT EXISTS (... "AuditLog" ...)` by `NOT EXISTS (SELECT 1 FROM "GrowthTouchQuarantine" q WHERE q."touchId" = t."id")` (in `:80` the key is `p."id"`). Same shape, same plan, no cross-database read, no owner dependency, cannot fail open on a remote outage.
3. The five TypeScript quarantine readers (`quarantine.ts`, `model-data.service.ts`, `fraud-hold.service.ts`) read the same table. The 400-day and 100 000-row bounds can go (a primary-key table does not need them); keep them in the first change if the goal is zero behaviour change.
4. Backfill once from existing `growth.fraud.touch_quarantine` audit rows (`resourceId`, `createdAt`), then compare counts: distinct `resourceId` in `AuditLog` equals rows in `GrowthTouchQuarantine`. Do the backfill before the switch, so the loud-or-silent difference of 3.1 never appears.
5. Test (FIXTURE): with an empty `AuditLog` and a populated quarantine table, the rollup excludes the touch; with an empty quarantine table and a populated `AuditLog` the rollup includes it (documents that the marker is now the source of truth); owner unreachable has no effect on the rollup.
6. The audit event for the quarantine stays (evidence, chain); only the decision input moves.

### 3.4 Seal rule on the owner side (quoted, UNVERIFIED here)

From W831 section 5.3 (the engine file was not re-read): `AuditIntegrityService.seal(actor, marginMs = 60000)` seals one log (`orgId 'kiorly'`) up to `now - margin`; verify flags an insert **inside a sealed range** as back-dated tampering. An outbox event that reaches the owner after the seal, with a `createdAt` older than the seal's `upTo`, is exactly such an insert, so a late event must not be flagged and tampering must still be. The rule to implement: `upTo = min(now - margin, oldest pending or dead audit event createdAt)` over every producer's outbox; the seal **waits for pending events**; verify reports an unsealed tail as "pending drain". Consequences for C0 and C1:
1. The functions of 3.2 write the outbox row with the database `createdAt` of the same transaction, so their events are visible to the seal rule as pending by `createdAt` the moment they commit.
2. A DEAD audit event (retries exhausted) holds the seal at its `createdAt` until resolved; this is the safe direction and is intentional, not a bug (no event may be dropped, W831 section 6).
3. The new request and marker rows of section 1.1 are Marketplace state, not audit rows; they do not enter the chain and need no seal rule.
4. Acceptance remains W831 item 4: relay delay 0.5x, 1x, 3x the margin, 0 findings in 3 of 3 runs; seeded back-dated forgery still detected 3 of 3. Not re-measured here.

### 3.5 Anything that deletes or retains audit data differently from today (flag, not decided)

| # | Item | Why it is flagged | Class (PROPOSAL) | Status |
|---|---|---|---|---|
| F-1 | Backfill of new state rows from existing audit rows, and **no deletion** of the old local `AuditLog` rows | Keeping the old rows locally after cutover means audit data lives in two places until the old table is dropped; dropping the table is a deletion of audit data | **F** (professional validation of retention) or **G** (irreversible deletion) when the old table is dropped | Not decided; this note does not drop or delete anything. The cutover plan must say whether the old local rows are migrated to the owner first (an additive copy) and who approves the drop |
| F-2 | Merging the two purge audit rows (v1 and v2) into one | Changes what the audit trail records per run (a retention evidence record) | **F** | Not proposed; B keeps both |
| F-3 | Removing the 400-day or 100 000-row bounds of the quarantine reads | Changes what reports exclude if a quarantine older than 400 days existed | **A** (business behaviour, reviewed) | Keep the bounds in the first change |
| F-4 | Making an audit-bearing action fail when the owner is down | Not applicable with the outbox: the producer never calls the owner synchronously; only display reads (D) return 503 | none | Recorded for completeness |
| F-5 | A DEAD event holding the seal | Retention of an unresolved audit event is open-ended by design | **A**, ops rule | Per W831 no event is dropped; not a change from the owner-side plan |

Nothing in sections 1 to 3 deletes an audit row, changes a retention period or turns an audit write into best-effort. Class A, risk 3 for C0, risk 4 for C1 (functions that erase personal data, under V22).

## 4. What each task becomes (PROPOSAL)

| Task | Scope (this note adds) | Size | Risk | Order |
|---|---|---|---|---|
| C0 | The 17-row table above; the replacement rule 1.1; new Marketplace rows (request or marker per section 1); `AuditReadPort` for the 4 display sites with 503 semantics; 66 test files audited and the guard tests rewritten; backfill and count check | M | 3 | before PR C; row-writing changes can land with mode `off` (the local write stays) |
| C1 | The 3 functions (option B, mode switch, additive `CREATE OR REPLACE`); `GrowthTouchQuarantine` and the 3 rollup statements; one-off backfill; guard extension; erase and purge atomicity tests; platform copy untouched | M | 4 | after C0 row design, before activation; mode `off` default |
| Both | acceptance rows: 0 events lost, 0 business rows without their event, empty or unreachable owner never changes a guard, a replay window or a report (tests per class G, I, D site) | | | P12-20 |

## 5. What is not claimed (UNVERIFIED)

1. Counts are grep and line reads at `fc3c6bd5`; calls through wrappers or aliased delegates (for example the `db` and `tx` receivers in helper functions, `Pick<PrismaService, 'auditLog'>`) were seen where they use `auditLog` directly, but a reader that takes the delegate through another name would not show.
2. The effect of an empty table on each site is read from the code, not executed; no database was run.
3. Whether the platform-copy functions are exercised, and whether `retention.job.ts` alerts on a failed purge, were not traced.
4. The 66 test files were counted by W831, not re-listed here (this note found 77 files under `apps/api/test` that mention `auditLog` or `AuditLog` by `grep -l`; the two counts differ by pattern, neither is audited).
5. `ra-oversight.service.ts` consumption of `facilityAudit` was read for lines 44-62 only; the full detector effect (which finding is lost) is inferred, not traced to a rule.
6. The seal rule is quoted from W831; backend-components was not read this session.
7. Nothing here changes any branch of any repo other than adding this note and its mailbox ANSWER.

Evidence labels: STATIC, CODE-READ, PROPOSAL, UNVERIFIED. Not built, not tested, not merged, not deployed.
