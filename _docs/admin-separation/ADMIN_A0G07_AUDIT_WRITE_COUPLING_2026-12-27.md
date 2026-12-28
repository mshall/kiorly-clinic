# A0G-07: audit-write coupling table for the 21 Admin-owned AuditLog writer sites (Claude, 27 Dec 2026)

Status: **PROPOSAL (docs only, class A for the inventory, risk 3 because it touches the audit seam).** No code, flag, schema, CI, gate, migration or deploy is changed or authorised here. This file is the companion table for task `A0G-07` of `_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md`. It annotates the A0 inventory in a companion doc only: the inventory JSON schema `1` is NOT touched (rules-lane JSON `crossAccess` update lands after the rules lane, as the task file orders).

## 1. Evidence base and labels

| Item | Value | Label |
| --- | --- | --- |
| A0 inventory | `ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json` on Clinic `origin/main` (components with `class = ADMIN_OWNED`, kind `backend-*`, `modelsWritten` containing `AuditLog`): exactly 21 files | MEASURED |
| Source read | `mshall/kiorly-backend-components` at `1d9651358e6407d4961306e86443350eceabb933` (the inventory `inputs.platform` pin, version 0.64.0), `git grep` only, no build, no container | CODE-READ |
| Line numbers | Lines of the `auditLog.create` call (the helper `audit()` body where the file has one, so every `this.audit(...)` call site goes through that one line). Lines can differ on a newer BC `main`: UNVERIFIED there | CODE-READ at the pin |
| Owner of `AuditLog` | `PLATFORM_OWNED` (inventory model row: "platform audit trail written by every module; Admin writes through one audit writer API"). `AuditChainCheckpoint` is `PLATFORM_OWNED` too | MEASURED |
| Seams reused | `SL-01` audit append, `SL-10` audit read and chain verify, `SL-11` replace audit-as-state, `N1` relay and inbox (`ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md`); P12-19 `xdb.audit.recorded.v1` payload and drain watermark (`_docs/separation/AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md`) | CODE-READ |

Two findings that shape the table (CODE-READ):

1. Today Admin code writes `auditLog.create` directly on the shared Prisma client, always AFTER the business mutation (the transactions at `cms-publish` 342, `exception-lifecycle` 110, `seat-assignment-apply` 150 end before the audit call; no `tx.auditLog` found). So the audit write is not currently in the mutation transaction; the target (Admin outbox row in the same local transaction) is stronger than today, never weaker.
2. Eight audit write lines in 6 files are best-effort today (error swallowed, or fire-and-forget with an unhandled rejection); the other 15 files are durable (row 16 awaited with no catch) (the audit error propagates to the caller). The list is in section 2a (CODE-READ at the pin; corrected after the independent review of PR 815, which found that an earlier draft named only the clinical-deny site). The cutover must keep each of them no more droppable than today. Whether each group becomes strict (outbox row in the same transaction) is a retention-adjacent choice, so it is listed as a coordinator point per group (section 5), not decided here.

## 2. The 21 sites

Common target for all 21 (PROPOSAL, consistent with P12-18, P12-19, P12-25, P12-26 and `SL-01`): replace the direct `prisma.auditLog.create` with one `AuditWriter` call. The writer inserts an Admin-DB `OutboxEvent` row in the SAME local transaction as the mutation (a new transaction where the site has none); the `N1` relay delivers it at-least-once to the Platform audit owner, which applies it with `INSERT ... ON CONFLICT (id) DO NOTHING` (idempotency key = `auditKey`, the audit row `id`, carried unchanged with the caller's `createdAt`), under a named actor profile. The day seal on the owner uses `upTo = min(now - margin, oldest PENDING or DEAD audit event)` so a pending or dead event blocks the seal and is never silent. No site keeps a direct cross-database insert, none becomes droppable, none changes retention. Outbox requirements (review F3): the Admin-DB outbox row is not purged or compacted before the owner has acknowledged it; a `DEAD` outbox row raises an alert (page) and is never silently dropped; an idempotent apply that hits an existing id with a different payload hash raises an alert instead of a silent `DO NOTHING` (it would hide tampering or a bug). This makes the trail append-only and fail-closed for the privileged and security events (rows 10, 15, 17, 18, 19).

Port name: `bc:AuditAppendPort@1` (`SL-01`, backend-components, Platform-owned, class `C` command). Event type: reuse the P12-19 contract `xdb.audit.recorded.v1` payload (every `AuditLog` column) for the Admin producer, versioned with the P12-19 contract; the final event name and version are pending the P12-19 contract version (PROPOSAL, coordinator decides). Reads of audit rows are not covered by the write port: see section 4.

Columns: `Calls` = number of `this.audit(...)` call sites plus direct creates in the file. `Tx` = the file already runs `$transaction` (so the audit row can join it). Risk follows the programme scale (1 low, 3 integrity-sensitive, 4 design-level).

| # | file:line (BC `1d96513`) | Caller (route owner) | What is written (action family, resource) | Calls / Tx | Owner of the audit table | Proposed seam | Risk | Order |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `src/ops/billing-read.service.ts:64` | `billing-read.controller.ts` (1 route) | `internal.billing_read_snapshot`, resource `control-center` (read-access audit) | 1 direct / no | Platform | `SL-01` append, new local transaction around read plus outbox row | 1 | W1 |
| 2 | `src/ops/control-center-business-calendar.service.ts:131` | `control-center-business-calendar.controller.ts` (2 routes) | `control_center.business_calendar.query`, resource `control-center-business-calendar` (read audit) | 1 direct / no | Platform | `SL-01` append | 1 | W1 |
| 3 | `src/ops/control-center-exception-feed.service.ts:58` | `control-center-exception-feed.controller.ts` (1 route) | `internal.exception_feed_viewed`, resource `control-center` (read audit) | 1 direct / no | Platform | `SL-01` append | 1 | W1 |
| 4 | `src/ops/control-center-revenue-feed.service.ts:134` | `control-center-unit-economics.controller.ts` (6 routes) | `internal.revenue_snapshot_captured` (writes `ControlCenterRevenueSnapshot` rows, then audits) | 1 direct / no | Platform | `SL-01` append; the snapshot write and the outbox row share one Admin-DB transaction (new) | 2 | W1 |
| 5 | `src/ops/ops-queue-board.service.ts:83` | `ops-queue-board.controller.ts` (1 route) | `internal.queue_board_viewed`, resource `control-center` (read audit) | 1 direct / no | Platform | `SL-01` append | 1 | W1 |
| 6 | `src/ops/executive-dashboard.service.ts:88`, `:142` | `executive-dashboard.controller.ts` (2 routes), `control-center-reporting.service.ts` | `internal.executive_dashboard_viewed`, `internal.executive_dashboard_exported` | 2 direct / no | Platform | `SL-01` append; the 2 sites use the same writer | 1 | W1 |
| 7 | `src/ops/control-center-patient-admin.service.ts:25` (helper) | `internal-dashboards.controller.ts` (37 routes) | `internal.patient_account_lookup` (masked patient lookup, found true or false); metadata fields to be preserved as they are today (not re-read for PHI content here: UNVERIFIED) | 2 calls / no | Platform | `SL-01` append. The metadata must stay masked: the writer contract carries the same fields as today, no widening; the lookup itself moves to the Passport query `SP-04a` (a separate seam) | 3 (PHI-adjacent audit) | W2 |
| 8 | `src/ops/control-center-clinical-deny.service.ts:19` (helper) | `internal-dashboards.controller.ts` | clinical-deny kind rows via helper; best-effort today (`:41` `.catch(() => undefined)` at the call site; see section 2a) | 1 call / no | Platform | `SL-01` append; behaviour must be no weaker than today (see section 2a and section 5 point 1) | 3 | W2 |
| 9 | `src/enterprise-ops/enterprise-ops.service.ts:45` (helper) | `enterprise-ops.controller.ts` (33 routes) | `enterprise.registry_*`, `enterprise.support_route`, `enterprise.support_escalate`, `enterprise.trust_safety_case_created`, `enterprise.marketing_overview`, `enterprise.compliance_item_created`, `internal.patient_account_lookup` | 10 calls / no | Platform | `SL-01` append; mutation row and outbox row in one new transaction | 2 | W2 |
| 10 | `src/enterprise-ops/governed-action.service.ts:38` (helper) | `enterprise-ops.controller.ts` | `enterprise.governed_action_requested/approved/applied/rejected/withdrawn/retried` (governed-action ledger; approvals and role delegation) | 6 calls / no | Platform | `SL-01` append with `approvalRef` ({governedActionId, approverSubs, decidedAt, hash}) carried in the payload | 3 (governance trail) | W3 |
| 11 | `src/ops/control-center-p12.service.ts:52` (helper) | `internal-dashboards.controller.ts` | `internal.support_ticket_*`, `internal.support_defect_linked` (support tickets and defects) | 12 calls / no | Platform | `SL-01` append. Also reads `AuditLog` for the unified Audit Center (`:569`): that read is `SL-10`, not this write | 2 | W2 |
| 12 | `src/ops/control-center-customer-success.service.ts:182` (helper) | `control-center-customer-success.controller.ts` (9 routes), `provider-360`, `reporting` | `customer_success.*` (viewed, created, updated, access_denied, free_text_blocked) | 12 calls / 1 tx (`:859`) | Platform | `SL-01` append. The same file reads `provider_success.evaluate` from `AuditLog` (`:432`, `:1194`): audit-as-state, handled by `SL-11` BEFORE this site is converted | 3 | W3 (after `SL-11`) |
| 13 | `src/ops/control-center-provider-360.service.ts:144` (helper) | `control-center-provider-360.controller.ts` (11 routes) | `provider_360.*` (registry listed, profile viewed, migration job requested or refused, saved view created) | 20 calls / no | Platform | `SL-01` append. Also reads `AuditLog` for bulk-operation idempotency replay (`:776`): `SL-11(a)` first | 3 | W3 (after `SL-11`) |
| 14 | `src/ops/control-center-renewal-retention.service.ts:93` (helper) | `control-center-renewal-retention.controller.ts` (8 routes) | `renewal_retention.*` (overview, org viewed, note created or updated, follow-up, report) | 10 calls / no | Platform | `SL-01` append | 2 | W2 |
| 15 | `src/ops/control-center-reporting.service.ts:81` (helper), `:525` (direct) | `control-center-reporting.controller.ts` (12 routes), `control-center-reporting.job.ts` (scheduled), `internal-dashboards.service.ts` | `internal.reporting_*`, `internal.export_requested/approved/generated/revoked/download`; `:525` `internal.reporting_disclosure_revoked` (actor `actorSub`, resource target sub) | 9 calls + 1 direct / no | Platform | `SL-01` append. Export and revoke are governed, so they carry `approvalRef`; `:525` is called by offboarding (`SM-05b` seam) | 3 | W3 |
| 16 | `src/ops/control-center-exception-lifecycle.service.ts:159` (direct) | `control-center-exception-lifecycle.controller.ts` (3 routes) | `internal.exception_<action>` for each lifecycle transition (assign, resolve, ...) | 1 direct / 1 tx (`:110` is the first-touch record creation; the audit at `:159` follows a separate non-transactional event write at `:156`) | Platform | `SL-01` append; needs a NEW transaction wrapping the record update, the `:156` event write and the audit outbox row (the `:110` transaction only covers first-touch creation and does not include the audit; improvement over today) | 3 | W3 |
| 17 | `src/ops/control-center-jit.service.ts:31` (helper) | `internal-dashboards.controller.ts` (37 routes), `control-center-seat-assignment-apply.service.ts` | `internal.jit_requested/approved/rejected/cancelled/activated/revoked/revoked_all/expired` (just-in-time privileged grants; actor can be `system`) | 8 calls / no | Platform | `SL-01` append. Privileged-access trail: the outbox row for the audit and the existing JIT notify outbox write (`:63`, see section 3) must both join the grant's transaction. Enforcement of `ControlCenterJitGrant` stays a HELD item of the A1 seams | 3 | W4 |
| 18 | `src/ops/control-center-seat-assignment-apply.service.ts:67` (helper) | `internal-dashboards.controller.ts` | `internal.control_center_seat_assignment_apply_*`, `..._applied`, `..._revoked`, `..._listed` (cross-owner seat apply; calls Passport) | 8 calls / 1 tx (`:150`, audit after commit at `:208`/`:212`) | Platform | `SL-01` append, joining the apply transaction; its own `OutboxEvent` enqueue (`:182`) already runs in a transaction and stays local | 3 | W4 |
| 19 | `src/ops/internal-dashboards.service.ts:95` (helper) | `internal-dashboards.controller.ts` (37 routes) | `internal.dashboard_viewed`, `internal.approvals_inbox_viewed`, `internal.control_center_migration_preview`, `internal.staff_onboarded`, `internal.staff_offboarded`, `internal.staff_offboard_revoke_replay` (writes `InternalStaffMember`, `InternalAccessReview`) | 11 calls / no | Platform | `SL-01` append; staff on and offboarding is a privileged trail (same transaction as the `InternalStaffMember` write). Also injects `AuditIntegrityService` (`SL-10`/`SL-12`, not a write) | 3 | W4 |
| 20 | `src/ops/control-center-cms-publish.service.ts:123` (helper) | `control-center-cms-publish.controller.ts` (23 routes), `control-center-cms-publish.job.ts` | `cms.publish.<action>` (create, edit, blocks, publish, verify, rollback, status transitions) | 7 calls / 7 `$transaction` sites (`:342`, `:436`, `:473`, `:544`, `:591`, `:624`, `:840`) | Platform | `SL-01` append; the outbox row joins each of the existing transactions (publish and rollback are the integrity-critical ones) | 3 | W5 |
| 21 | `src/ops/control-center-cms-dam.service.ts:125` (helper), `:724` (direct) | `control-center-cms-dam.controller.ts` (10 routes), `control-center-cms-dam-public.controller.ts` (3 routes) | `cms.dam.<upload,version,scan.*,patch,archive,restore>`; `:724` `cms.dam.cdn.purge_residual` (actor `system`) | 10 calls + 1 direct / 3 `$transaction` sites (`:345`, `:424`, `:653`) | Platform | `SL-01` append; joins the DAM transactions. `:724` is the CDN purge residual note: the CDN purge itself is `NOT_CONFIGURED`, so the audit row is the only trace and must not be lost | 3 | W5 |

Counts: 21 files, 24 lines that contain `auditLog.create` (`executive-dashboard` 2, `cms-dam` 2, `reporting` 2, the other 18 files 1 each) and 126 `this.audit(...)` call sites in total (sum of the Calls column), which pass through the helper lines. Source for the counts: `grep -c` on the pinned files, CODE-READ.

Sites with the helper pattern route every call through one line, so each is one code change (replace the helper body), not one per call.

### 2a. Durability of each audit write today (CODE-READ at `1d96513`, added after review F1)

Best-effort = the audit failure is swallowed or not awaited, so the business action succeeds without an audit row. Durable = the audit error propagates to the caller.

| Row | Site (BC `1d96513`) | Pattern | Today |
| --- | --- | --- | --- |
| 1 | `billing-read.service.ts:79` | `auditLog.create(...).catch(() => undefined)` | best-effort (read audit) |
| 2 | `control-center-business-calendar.service.ts:145` | `.catch(() => undefined)` | best-effort (read audit) |
| 8 | `control-center-clinical-deny.service.ts:41` | helper `audit` returns the promise, the call site does `await this.audit(...).catch(() => undefined)` | best-effort (security-relevant: clinical deny) |
| 11 | `control-center-p12.service.ts:525` and `:548` | `void this.audit(...)`: fire-and-forget, rejection unhandled (the helper at `:51` does not catch) | best-effort and unhandled (commercial simulate and the gated apply stub) |
| 20 | `control-center-cms-publish.service.ts:125` | helper `.catch(() => undefined)`, so all 7 calls (create, edit, blocks, publish, verify, rollback, status) | best-effort (integrity-critical: publish and rollback) |
| 21 | `control-center-cms-dam.service.ts:127` | helper `.catch(() => undefined)` for the upload, version, scan, patch, archive and restore audits | best-effort |
| 21 | `control-center-cms-dam.service.ts:737` | direct `.catch(() => undefined)` on `cms.dam.cdn.purge_residual` | best-effort, although it is the only trace when the CDN purge is `NOT_CONFIGURED` or `FAILED` |
| 16 | `control-center-exception-lifecycle.service.ts:159` | awaited, no catch | durable (but after commit and not in the mutation transaction) |

The other 14 rows (3 to 7, 9, 10, 12 to 15, 17, 18, 19) were not found to swallow the audit error in the helper bodies or in the `.catch`/`void` patterns scanned; a per-call-site try/catch wrapper was not exhaustively grepped (UNVERIFIED, to be re-checked per file at conversion). Moving a best-effort site to a strict outbox row is an availability change (an outbox failure now fails the action), not a durability weakening.

## 3. The `OutboxEvent` writers (the other half of A0G-07)

`OutboxEvent` is `PLATFORM_OWNED` as a replicated kernel table: one copy per database; Admin gets its own copy in its own database. Rule: an `OutboxEvent` row is written only in the local transaction of the service that owns the business change, and never by a remote service into another database. Inventory writers on the Admin side (MEASURED, inventory `modelsWritten`/`eventsProduced`):

| # | file:line | Writes | Today | Target |
| --- | --- | --- | --- | --- |
| O1 | `control-center-jit.service.ts:63` | `outboxEvent.create` of the JIT notify event (`jitNotifyOutboxEvent`), wrapped in `try`, outside any transaction (best effort today) | Local Admin outbox in its own database stays correct. The notify event is not an audit write; making it transactional is a separate improvement, not part of this audit cutover (no change proposed) | Stays local; unchanged by A0G-07 |
| O2 | `control-center-seat-assignment-apply.service.ts:182` | `outbox.enqueue` of `ControlCenterSeatProjectionRevocation` in the apply transaction | Already in the local transaction | Stays local; the audit outbox row (#18) joins the same transaction |

`jwt-auth.guard.ts` also writes `OutboxEvent` but is `SHARED_LIBRARY`, out of this table. Reads of `OutboxEvent` counts by `executive-dashboard.service.ts:792`, `internal-dashboards.service.ts:199,322-323` and `ops-queue-board.service.ts:94` are `SL-12` reads, not writes.

## 4. Audit READ couplings (not part of the 21, listed so none is lost)

| Site | Coupling | Seam |
| --- | --- | --- |
| `control-center-p12.service.ts:569` (Audit Center `findMany`) and `ops.controller.ts:157` | Admin reads the Platform audit table | `SL-10` (`kc:audit-read@1`, query) |
| `control-center-customer-success.service.ts:432`, `:1194` | audit-as-state (`provider_success.evaluate` marker is written by Provider Services) | `SL-11(b)` and `SZ-02` |
| `control-center-provider-360.service.ts:776` | idempotency replay rebuilt from 7 days of audit rows | `SL-11(a)`, Admin-internal record, before `SL-01` |
| `audit-integrity.service.ts` (not an Admin site) | writes `audit.seal` rows and `AuditChainCheckpoint` | stays Platform-owned (`SL-10`, `SL-12`) |

## 5. Points for the coordinator (no decision taken here)

1. Best-effort audit sites (section 2a, 8 write lines in 6 files): ask **strict (fail-closed, outbox row in the same transaction) or keep best-effort, per group**. Converting to strict is stricter than today (never droppable) but is an availability change; keeping best-effort stays as weak as today. Anything that makes an audit write droppable, or changes retention, is class F or G and stays INACTIVE; this table proposes neither. Default recommendation (coordinator class A, to be confirmed):
   - Security-relevant: clinical deny (`#8`), CMS publish and rollback (`#20`, all 7 audits), CDN purge residual (`cms-dam:737`, `#21`): **strict**. The rest of the DAM audits (`cms-dam:127`) follow the same group as CMS publish: strict.
   - Reads and low-risk: billing-read (`#1`), business-calendar (`#2`): **keep best-effort** (outbox failure must not break a read).
   - `#11` p12 simulate and apply stub (`:525`, `:548`): at minimum replace `void` with a handled, logged best-effort write (no unhandled rejection); strict for the apply stub once it becomes a live writer.
2. Event contract: reuse `xdb.audit.recorded.v1` for the Admin producer or a distinct Admin-origin type, decided together with the P12-19 contract version (docs only here).
3. Order W1 to W5 is a conversion order after `N1` (A2-N), the Platform `AuditAppendPort` consumer and `SL-11`. W1 (7 files, risk 1 to 2, no transaction, read audits) is the pilot; W5 (CMS publish and DAM, 10 transaction sites) comes last and needs independent review per site group.
4. Reviewer routing per the task row: 2R, non-author pair including one non-Claude reviewer.

## 6. Acceptance mapping (task row `A0G-07`)

| Criterion | Where |
| --- | --- |
| 21 sites, file:line, one disposition each | section 2, rows 1 to 21 (files counted against the inventory: 21) |
| 0 rows propose a direct cross-database `AuditLog` insert after cutover | every row is `SL-01` append through the Admin outbox |
| 0 rows propose a droppable audit or changed retention | section 1 finding 2 and section 5 point 1 |
| `OutboxEvent` never written remotely into another database | section 3 |
| Regenerated A0 output `--check` clean | UNVERIFIED here: this PR changes no generator input and no JSON, so the A0 `--check` is unchanged; not re-run (host load, no builds) |

Evidence labels: counts MEASURED from the inventory; file:line, call patterns and transaction facts CODE-READ at BC `1d96513`; target seams PROPOSAL; nothing BUILT, nothing deployed.
