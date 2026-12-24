# AH-PS DB: Provider Sites database migration plan (24 Dec 2026)

Status: **DESIGN, docs only.** Owner: claude (W102). Reviewers: deepseek (AH-C2 owners), coordinator. Nothing here is built, applied or run.
Evidence labels: CODE-READ (read with `git show origin/main:` in `kiorly-provider-services` and `kiorly-marketplace`, 24 Dec 2026, not run), DESIGN (proposal), UNVERIFIED. Public repo: no secrets, ids, IPs or emails.
Builds on (not repeated): `PROVIDER_SITES_PLATFORM_DESIGN_2026-12-24.md` (W86, section 5.5 and P3, R2), ADR-213, `AH-C2-db-independence-plan.md`, `AH-C2-WS1-OWNERSHIP-MATRIX`, `AH-C2-WS3-ROLE-DESIGN` (v2), `AH-C2-WS9`, `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT`, provider-services PR #73 (merged, owner-aware derive-schema: 288 to 273 models, 120 provider-owned).

Founder decisions of 24 Dec that bind this plan: (3) evaluate moving the site tables DIRECTLY to their final logical destination, never twice, do not delay AH-C2, a shared physical instance is fine; (4) migration safety is a hard precondition of any writer cutover; (8) **P7 destructive operations are NOT approved**: no old table is dropped by anything in this plan.

## 1. Decision summary

| # | Decision | Status |
|---|---|---|
| 1 | **One final destination: logical DB `kiorly_provider_sites`** on the existing instance (ADR-213, W86 5.5). It is the fourth logical DB next to `kiorly_marketplace`, `kiorly_provider`, `kiorly_platform`. | DESIGN, needs DeepSeek confirmation (section 9, 4 h) |
| 2 | **Land once.** The site tables go from today's shared `platform` DB straight to `kiorly_provider_sites` at the AH-C2 cutover (route B1). They are not copied into `kiorly_provider` first. | DESIGN |
| 3 | **Fallback L (lift-and-shift once, stable cut)** if the readiness test in section 8.1 is not green when AH-C2 reaches its cutover gate: tables follow the rest of the provider set into `kiorly_provider` and a second move happens later with the same recipe. Recorded as accepted double-move risk R1; AH-C2 is never delayed for it. | DESIGN |
| 4 | Moving set is **14 tables** (W86's 11 + `ProviderSiteHandoff` + `ProviderSlugReservation` + `ProviderSlugReview`). `SitePlanSetting`, `ProviderSlotClaim`, `ProviderBookingAttribution`, `KiorlyPlanPriceProposal` stay with the provider DB. | DESIGN (section 2) |
| 5 | Cutover method: **one-way change capture from the old DB, idempotent applier, shadow read, short DB-enforced write fence, reverse capture for rollback**. No dblink or foreign data wrapper across databases. | DESIGN |
| 6 | Old tables are fenced (read-only) and kept. **No drop, truncate or rename** until the separate P7 founder approval (section 7). | Binding |

Why direct and not "provider first": W86 R2 sequenced P3 after the AH-C2 provider split to avoid moving twice, but that only avoids the double move if the sites move is *later* and cheap. Today the sites tables are 14 of the 120 provider-owned models, they are transactionally self-contained (section 3), and the data-access seam is about 14 adapter files, so adding a destination to the same copy run costs one more empty database and one manifest value, whereas a second move later costs a second full safety rehearsal and a second write freeze. Direct landing is cheaper if, and only if, the seam and recipe are ready by the AH-C2 gate; hence the fallback.

## 2. The table list (CODE-READ)

Source: `apps/api/prisma/schema.prisma` of `kiorly-provider-services` `origin/main` (post #73) and `apps/api/prisma/schema.prisma` of `kiorly-marketplace` `origin/main` (the same models exist in both because the shared DB carries both ledgers). The "12" in the founder's note equals W86's 11 + `ProviderSiteHandoff`; code-read found **two more tables that must travel** (slug policy) and four that look related but must not.

| # | Model | Role | PK / unique keys that matter | Owner today (ledger) | Final owner | Moves? |
|---|---|---|---|---|---|---|
| 1 | `ProviderSite` | site root, publication, entitlement mirror | `id`, `slug` unique | shared `platform` DB; provider schema (marketplace ledger also) | SITES | yes |
| 2 | `ProviderSiteRevision` | draft/published model JSON | `id`, `openKey` unique, `(siteId,number)`, `(siteId,publishKey)` | same | SITES | yes |
| 3 | `ProviderSiteLive` | live pointer per site | `siteId` | same | SITES | yes |
| 4 | `ProviderSiteEvent` | site event log (also VIEW counter source) | `id` | same | SITES | yes |
| 5 | `ProviderSiteRoleGrant` | per-site roles | `id`, `(siteId,sub)` | same | SITES | yes |
| 6 | `ProviderSiteSetting` | separation-of-duties setting | `siteId` | same | SITES | yes |
| 7 | `ProviderSiteLaunchRun` | quick-launch runs | `id` | same | SITES | yes |
| 8 | `ProviderSiteRedirect` | QR redirect ids | `id` | same | SITES | yes |
| 9 | `ProviderDomainBinding` | hostname registry | `id`, `hostKey` unique, `primaryKey` unique | same | SITES | yes |
| 10 | `ProviderDomainAudit` | binding audit | `id` | same | SITES | yes |
| 11 | `ProviderSlugQuarantine` | slug quarantine and redirect window | `slug` | same | SITES | yes |
| 12 | `ProviderSiteHandoff` | single-use handoff to a Kiorly origin (hashes only) | `refHash` | same | **SITES** (site-origin artifact, `siteId`-keyed, TTL-bound, no patient identifiers; issue and redeem both run in the sites booking module over one store) | yes |
| 13 | `ProviderSlugReservation` | temporary slug hold | `id`, `slugKey` unique, `purposeKey` unique, `(siteId,idempotencyKey)` | same | **SITES** (not in W86) | yes |
| 14 | `ProviderSlugReview` | impersonation review queue | `slug` | same | **SITES** (not in W86) | yes |
| - | `SitePlanSetting` | singleton key/value rows for plan config and offers (`site-plans` module) | `key` | same | **PROVIDER** (commercial configuration, consumed by entitlements; Sites receives entitlement changes by event or port, never reads this table) | no |
| - | `KiorlyPlanPriceProposal` | plan price proposals (`site-plans`) | `id` | same | PROVIDER | no |
| - | `ProviderSlotClaim` | one live claim per booking slot | `id`, `slotKey` unique | same | PROVIDER (booking, same store file as the two below but no shared transaction) | no |
| - | `ProviderBookingAttribution` | booking channel and commission source | `bookingId` | same | PROVIDER (commission input; carries `siteId` as soft ref) | no |

Why 13 and 14 must travel: slug uniqueness is enforced across `ProviderSite.slug`, `ProviderSlugQuarantine.slug` and `ProviderSlugReservation.slugKey`. An atomic claim needs all three in one database. Splitting them would reintroduce a cross-DB uniqueness race.

Not moved, owned by verticals (about 25 models: `ClinicSite*`, `DentalSite*`, `LabSite*`, `NursingSite*`, `PharmacySite*`, `RadiologySite*`): they carry `siteId` as a plain string with no relation (CODE-READ for seven of them). After the move they reference a site in another database, so they validate existence through the sites port and the reconciliation includes an orphan check (section 4.4).

Row volumes: UNVERIFIED (no query was run). Gate 0 below measures them before any rehearsal.

## 3. Foreign keys, joins and cross-owner references (CODE-READ)

- **No database foreign keys and no Prisma `@relation`** exist among these 14 models or between them and any other model; no `REFERENCES` in the provider site migrations (`provider_site_models`, `provider_site_dental_models`). Every link is a soft string reference. Moving them cannot break an enforced constraint, and it also means the destination baseline **adds none** (an FK retrofit is a separate, later, additive decision).
- **No raw SQL, no `pg_advisory` use** in `provider-sites`, `provider-domains`, `site-plans`, `provider-site-booking`. All access is through Prisma delegates.
- **Transactions touch only site tables**: `prisma-sites-repo.ts` (`ProviderSiteRevision` + `ProviderSiteLive`), `prisma-registry.ts` (`ProviderDomainBinding`). No transaction mixes a site table with a non-site table, so a separate database does not split an atomic unit.
- **No outbox writes** from the sites modules (no `OutboxEvent` use found). The replicated kernel tables (`OutboxEvent`, `InboxEvent`, `KvState`) are not part of this move; W86 gives Sites its own copy later.
- No autoincrement or sequences: all keys are cuid or text; `number` and `version` are application counters. No sequence resync step is needed.

Soft references that cross owners (these become port or event contracts, never joins):

| From (moving table.column) | To (owner) | Handling after the move |
|---|---|---|
| `ProviderSite.organizationId`, `ProviderSlugReservation.organizationId`, `ProviderSlugReview.organizationId`, `ProviderSiteLaunchRun.organizationId` | tenant/organization (Clinic or platform identity) | validated at write time through the identity/organization port; no read of foreign tables |
| `ProviderSite.branchId`, `*.sub`, `authorSub`, `grantedBy`, `actorSub`, `actor` | identity and staff (Passport, Account) | opaque ids; roles re-read via the existing identity port |
| `ProviderSite.entState`, `entCustomDomain`, `entMaxCustomHosts`, `entGraceUntil` | entitlements (`provider-entitlements`, `SitePlanSetting`) | denormalised mirror, written by the `entitlement.changed` consumer; `provider-entitlements/prisma-directory.ts` today reads `ProviderSite.findMany` directly and must switch to a Sites port (seam work S1) |
| `ProviderSiteRevision.model` JSON (module refs, media and consent refs) | product adapters, media platform | opaque JSON, validated by `site-model` schema |
| `ProviderSiteEvent` rows with VIEW events | `provider-site-discovery/view-counter.ts` reads them | reader moves behind a Sites port |
| `ProviderBookingAttribution.siteId`, `ClinicSite*.siteId` and the other vertical site tables | `ProviderSite` | stay in the provider DB, existence checked via the Sites port, orphan check in reconciliation |

Other readers or writers found in provider-services outside the sites modules: `provider-entitlements` (1 read of `ProviderSite`), `provider-site-discovery` (1 read of `ProviderSiteEvent`), `provider-site-booking` (handoff on `ProviderSiteHandoff`, same store as slot claim and attribution), `provider-site-clinic` (1 reference). The whole data-access seam is therefore about 14 adapter files (`prisma-sites-repo.ts`, `my-website/prisma-ports.ts`, `my-website/prisma-store.ts`, `prisma-registry.ts`, `subdomains/prisma-subdomain-repos.ts`, `prisma-directory.ts`, `provider-site-booking/prisma-store.ts`, `view-counter.ts`, `measurement-source.ts` and their modules).

## 4. Cutover recipe: expand, shadow, fenced cutover, contract-later

Principle: exactly one writer at any instant, enforced by the database, not by convention. Every step is idempotent and re-runnable. Evidence per step in section 6.

### 4.0 Preconditions (all must hold before step 4.1)
- `kiorly_provider_sites` exists with the four roles of section 5, baseline migration applied from the site models only (no data).
- Seam S1 merged: provider-services reads the 14 models through a second Prisma client with `SITES_DATABASE_URL`, default equal to `DATABASE_URL` (so behaviour is unchanged until the URL differs). Both URLs equal on TEST is the "seam-only" state and is deployable on its own.
- Old DB has the capture objects of 4.2 installed (additive: one log table, one fence table, triggers, all droppable).
- A verified backup exists (4.7).

### 4.1 Expand: schema and bulk copy (no behaviour change)
1. Create database, roles, baseline (WS3 template; four roles, one secret each).
2. Take a consistent bulk copy table by table, **chunked by primary-key range**, each chunk in one `REPEATABLE READ` read transaction on the old DB, written to the new DB with `INSERT ... ON CONFLICT (pk) DO UPDATE` (idempotent). Transport is client-side streaming (`COPY TO STDOUT` into `COPY FROM STDIN`) by the copier role pair; no cross-database object.
3. The copy records `run_id`, `table`, `chunk_start`, `chunk_end`, `rows`, `chunk_md5` in `_migration_chunks` on the new DB (resume = skip chunks already recorded with equal md5).
4. Change capture (4.2) is started **before** the bulk copy begins and its `seq` low-water mark is stored, so every change after the copy snapshot is replayed.

### 4.2 Dual write by change capture (cost-free, no restart)
Chosen: **trigger-based change log** on the old DB. Reason: logical replication needs `wal_level=logical` and a replication slot on the shared instance (restart, WAL retention risk; current setting UNVERIFIED). Option kept if the instance already runs `wal_level=logical`: native publication/subscription gives the same result with less code and a reverse subscription for rollback; the rest of the recipe is unchanged, only 4.2 and 4.8 swap implementation.
- Old DB: table `_site_change_log(seq bigserial pk, txid, tbl, op, pk_json, row_json, at)` and a statement-order `AFTER INSERT OR UPDATE OR DELETE` row trigger on each of the 14 tables (`row_json` = `to_jsonb(new)`; DELETE stores the old pk). Triggers are additive and removed by `DROP TRIGGER` only.
- Applier (service job, role `jobs`): reads the log in `seq` order, groups by source `txid`, applies each group in **one destination transaction in the original statement order**. Statement order matters because of the nullable unique keys (`hostKey`, `primaryKey`, `openKey`, `slugKey`, `purposeKey`): a primary swap or a slug release is valid in source order and would violate a unique index if reordered.
- Idempotency: `_apply_ledger(source, seq)` records the highest applied `seq` in the same destination transaction; upserts are by primary key; deletes are no-ops when the row is absent; append-only tables (`ProviderSiteEvent`, `ProviderDomainAudit`) use `ON CONFLICT DO NOTHING`. Re-running the applier from any earlier `seq` yields identical state.
- Lag budget: applier lag p99 under 5 s, alarm at 30 s (proposal, to be measured on TEST).
- The log is pruned only after the reconciliation of 4.4 passes for the covered range **and** the P7 retention rule allows it; until then it is the carry-back source for rollback.

### 4.3 Shadow read (no writes from the new service)
Specification of the comparator (new files in provider-services `tools/sites-db-migration/`, or the Sites repo when it exists):
- Mirrors each read of the five route families (public page, SEO, host resolve, discovery counter, admin reads such as list revisions, list bindings) to both clients. The primary result is returned to the caller; the comparator runs off the request path (sampled 100% on TEST, bounded queue, never blocks).
- Normalisation before compare: sort object keys, sort arrays that have no semantic order, drop `updatedAt` and `at` fields inside a tolerance of the applier lag (default 10 s), treat `null` and absent equally, compare `contentHash` instead of the full `model` JSON when present.
- Output counters: `compared`, `equal`, `diff_semantic`, `diff_lag_explained` (the row's `seq` was not yet applied at read time), `missing_in_new`, `missing_in_old`, `error`. A diff record stores table, pk, field paths only (no values), so it is safe in a public log.
- A diff that is not `diff_lag_explained` pauses promotion automatically (gate 5).

### 4.4 Reconciliation queries (run per table, both sides, final run under the fence)
All run in a `REPEATABLE READ READ ONLY` transaction on each side. Placeholders: `<T>` table, `<PK>` primary key column, `<TS>` is `"updatedAt"` where present, otherwise `"createdAt"` (`ProviderSiteLive` uses `"publishedAt"`, `ProviderSiteHandoff` and `ProviderSiteRedirect` use `"createdAt"`, `ProviderSiteRoleGrant` `"updatedAt"`).

```sql
-- 1. row count
SELECT count(*) FROM "<T>";
-- 2. freshness
SELECT max("<TS>") FROM "<T>";
-- 3. content checksum, 64 buckets so a mismatch localises (jsonb normalises key order)
SELECT mod(abs(hashtext("<PK>"::text)),64) AS bucket,
       count(*) AS n,
       md5(string_agg(to_jsonb(t)::text, '' ORDER BY "<PK>")) AS h
FROM "<T>" t GROUP BY 1 ORDER BY 1;
```
Business invariants (equal on both sides, and individually zero-violation):
```sql
-- at most one open revision per site, one primary binding per site
SELECT "siteId", count(*) FROM "ProviderSiteRevision" WHERE "openKey" IS NOT NULL GROUP BY 1 HAVING count(*)>1;
SELECT "siteId", count(*) FROM "ProviderDomainBinding" WHERE "primaryKey" IS NOT NULL GROUP BY 1 HAVING count(*)>1;
-- live pointer resolves to a published revision of the same site
SELECT l."siteId" FROM "ProviderSiteLive" l LEFT JOIN "ProviderSiteRevision" r
  ON r."siteId"=l."siteId" AND r."number"=l."revisionNumber" WHERE r."id" IS NULL;
-- slug namespace: no slug held by two tables at once
SELECT s."slug" FROM "ProviderSite" s JOIN "ProviderSlugReservation" v ON v."slugKey"=s."slug";
-- orphans (no FKs exist, so count them and require equality, then zero)
SELECT count(*) FROM "ProviderSiteEvent" e LEFT JOIN "ProviderSite" s ON s."id"=e."siteId" WHERE s."id" IS NULL;
```
Cross-database orphan check (run by the comparator, not by SQL): every `siteId` in the vertical site tables and `ProviderBookingAttribution` (provider DB) exists in the new `ProviderSite`; mismatch count must be equal to the same count taken on the old DB before the move (a pre-existing orphan is recorded, not fixed here).

### 4.5 Concurrency and the single-writer fence
Writers are fenced in the database; the app epoch is a second, independent guard.
1. **Epoch row.** Each DB has `_writer_fence(id=1, epoch int, state text)`. A trigger is not needed; the fence is privilege based (next point). The application reads the epoch at start and on every readiness probe and refuses writes if it differs from `SITES_WRITER_EPOCH` in its config (split-brain guard at config level).
2. **Privilege fence (instant, reversible).** `REVOKE INSERT, UPDATE, DELETE ON <14 tables> FROM <old runtime role>` makes writes fail with `42501` from the next statement. Then **drain**: wait until no backend of that role has `xact_start` older than the fence time; terminate remaining sessions of the role with `pg_terminate_backend`; re-check. Rollback of the fence is the matching `GRANT`.
3. **Operator lock.** The migrator takes `pg_advisory_lock` on a fixed key in both databases for the whole window, so two operators or two scripts cannot run a promote and a rollback at once.
4. **Write freeze window (short, announced).** Target 60 s or less on TEST, hard abort at 180 s (then unfence and stay on old). During the window reads keep working from the old DB; site write routes and handoff issue return 503 with `Retry-After` (fail closed, no queueing of writes, so no lost update). Public rendering is read-only and unaffected.
5. **Promote order** (one scripted, logged sequence): take lock, fence old, drain, applier runs until `max(seq)` on the old log equals `applied_seq` on the new DB, final reconciliation (4.4) all 14 tables equal, bump epoch on the new DB, grant writes to the new runtime role, flip `SITES_DATABASE_URL` and epoch in config, restart, smoke, install reverse capture (4.8), release lock. Any failed check before the grant aborts and unfences the old DB.
6. **Exactly-one-writer proof** at the end: old runtime role has no write privilege and no live session (query result stored as evidence); new runtime role is the only role with write privilege on the 14 tables.

### 4.6 Idempotency keys
- Bulk copy: `(run_id, table, chunk_start, chunk_end, chunk_md5)`.
- Applier: `(source_db, seq)`; destination writes by primary key, so replays converge.
- Cutover script: `cutover_id` recorded in both `_writer_fence` rows; re-running a completed step is a no-op; a different `cutover_id` is refused while a window is open.
- Application-level keys already in the models stay authoritative: `publishKey`, `idempotencyKey`, `requestKey`, `refHash`.

### 4.7 Backup and restore drill (required before the writer cutover)
1. Before 4.1: `pg_dump -Fc` of the 14 tables (schema and data) from the old DB, and a full dump of the shared DB, stored in the TEST backup bucket with checksum; record size and duration.
2. Restore the 14-table dump into a **scratch** database `kiorly_sites_restore_drill` on the same instance (never over a live DB); run the 4.4 reconciliation against the old DB. Pass: all counts and bucket checksums equal; invariant queries zero.
3. After the first bulk copy and again after cutover: dump the new DB, restore to scratch, reconcile against the live new DB.
4. Point-in-time stand-in: restore the post-cutover dump, then replay the retained change log from the dump's `seq` onward and reconcile; this proves "backup plus log" recovers the post-cutover state.
5. Record RTO (restore wall time) and RPO (log age). Pass proposal on TEST: RTO at most 15 min, RPO at most 1 min of log, drill repeated in the stability window.
6. Drop the scratch database at the end (it is a drill database, not an old table).

### 4.8 Rollback runbook, including post-cutover writes
Route reversal alone is not accepted. After promote, a **reverse capture** is installed on the new DB (same trigger design, `_site_change_log` there) and the reverse applier writes every post-cutover change **back to the old tables** (fenced for application writers but writable by the applier role only). The old DB therefore never goes stale during the stability window.
Rollback steps (scripted, same lock):
1. Decide: only on a failed gate of section 8.3 or an operator abort. Announce the freeze (503 on site writes).
2. Fence the new DB (revoke writes, drain, terminate as in 4.5).
3. Reverse applier runs until its `applied_seq` equals the new log `max(seq)`.
4. Reconcile new vs old (4.4) on all 14 tables. **Any mismatch: stop, do not flip.** Recover by replaying the log from the last good `seq` (idempotent) or restoring the old tables from the post-cutover backup plus log (4.7 step 4).
5. Grant writes to the old runtime role, set epoch back (epoch is monotonic: rollback uses epoch+1 on the old DB, never reuses an older value, so a stale process with the earlier epoch cannot write), flip `SITES_DATABASE_URL`, restart, smoke.
6. Re-install forward capture if a retry is planned; keep the reverse applier idle but the log retained.
If the reverse applier was down or lagging at rollback time, the rollback is **not allowed** until it has caught up; the alternative is forward-fix on the new DB.
Rollback is rehearsed with post-cutover writes injected during the rehearsal (gate 7).

### 4.9 Contract (deferred, not part of this plan's execution)
Old tables stay fenced. Contract (drop of old tables, triggers, log, drill DB leftovers) belongs to P7 and needs the founder's separate approval (section 7).

## 5. Credentials, roles and runtime privilege matrix

Roles for `kiorly_provider_sites` use the AH-C2 WS3 template with `<db>` = `provider_sites` (names: `kiorly_provider_sites_owner`, `_migrator`, `_runtime`, `_jobs`). Each has its own secret in its own secret entry, never in the shared bag; secret names only are recorded in evidence. Two temporary roles exist only for the move.

| Identity | Database | Rights | Lifetime |
|---|---|---|---|
| `kiorly_provider_sites_owner` | `kiorly_provider_sites` | owns DB, NOLOGIN | permanent |
| `kiorly_provider_sites_migrator` | `kiorly_provider_sites` | DDL on public schema; owns objects; runs baseline migrations | permanent |
| `kiorly_provider_sites_runtime` | `kiorly_provider_sites` | SELECT/INSERT/UPDATE/DELETE on the 14 tables and sequences if any; no CREATE, no TRUNCATE; no CONNECT to any other DB | permanent |
| `kiorly_provider_sites_jobs` | `kiorly_provider_sites` | narrowed list: `_site_change_log`, `_apply_ledger`, `_migration_chunks`, outbox tables when they exist; no access to content tables beyond what the publisher needs | permanent |
| `..._srcreader` (temporary) | old shared DB | SELECT on the 14 tables and `_site_change_log` only | removed at retention end |
| `..._applier` (temporary) | `kiorly_provider_sites` and old DB (reverse) | INSERT/UPDATE/DELETE on the 14 tables, `_apply_ledger`; used only by the applier job | removed at retention end |
| existing `kiorly_provider_runtime` | `kiorly_provider` | no CONNECT to `kiorly_provider_sites` (negative test) | permanent |
| old shared-DB runtime role | shared `platform` DB | after fence: SELECT only on the 14 tables (INSERT/UPDATE/DELETE revoked) | until P7 |

Runtime access by workload after cutover:

| Workload | Reads sites DB | Writes sites DB | Reads provider DB | Notes |
|---|---|---|---|---|
| provider-services (until code moves, S1 seam) | yes via second client | yes via second client | yes | two URLs, two secrets |
| editor-api (Sites, later) | yes | yes | no | ports only |
| renderer (data plane) | no (snapshots) | no | no | reads object storage, W86 |
| publisher job | yes | yes (`jobs` scope) | no | |
| ops/support | read-only role, break-glass logged | no | no | |

Negative tests added to the WS3 matrix: each identity cannot CONNECT to any database it is not listed for; `runtime` cannot CREATE, ALTER, DROP, TRUNCATE; the old runtime role has no write on the 14 tables after fence; the temporary roles are rejected after removal. Preconditions from WS3 v2 apply (ownership transfer script with before/after catalog counts, `REVOKE ... FROM PUBLIC`, default privileges).

## 6. Evidence template (copy per environment and per run)

```
SITES-DB-EVIDENCE  env=<TEST|...>  run_id=<id>  cutover_id=<id>  date=<UTC>
build/commit (provider-services): <sha>   plan doc commit: <sha>
Gate 0 inventory: rows per table (14), size, max updatedAt            -> pass/fail  [attached output id]
Gate 1 roles/privileges: negative matrix results (n/n)                -> pass/fail
Gate 2 backup: dump size, checksum, duration                          -> pass/fail
Gate 2 restore drill: scratch DB reconciliation (counts, 64 buckets, invariants), RTO, RPO -> pass/fail
Gate 3 bulk copy: chunks n, rows, md5 compare, resume test            -> pass/fail
Gate 4 applier: lag p50/p99, replay-from-earlier-seq test (state identical) -> pass/fail
Gate 5 shadow: compared, equal, diff_semantic, diff_lag_explained, window days -> pass/fail
Gate 6 freeze window: duration s, fence-to-grant order log, writers proof query -> pass/fail
Gate 7 rollback rehearsal WITH injected post-cutover writes: writes n, reconcile equal -> pass/fail
Post-cutover: reconciliation at T+1h, T+24h, T+7d; reverse applier lag; zero split-brain proof
Labels: BUILT / FIXTURE_TESTED / DEPLOYED_TEST / VERIFIED_TEST / UNVERIFIED  (no unmeasured percentages)
Independent verifier (not the executor): <name/agent>, result: <>
Stored in: _docs/architecture-hardening/evidence/ (ids and counts only; no values, hosts or secrets)
```

## 7. P7 gate checklist (destructive operations NOT approved now)

> 25 Dec 2026 (reg-ps-8): this gate is recorded as DEFERRED / FUTURE APPROVAL GATE in `FOUNDER_PENDING_DECISIONS.md` (not in the active founder queue, not re-asked until prerequisites are met). Recovery plan: `PROVIDER_SITES_P7_RECOVERY_PLAN_2026-12-25.md` (PLANNED, UNVERIFIED). No script or workflow may delete these tables without the recorded approval.

Nothing below may start without the separate explicit founder approval. This plan only prepares the evidence.

| # | Requirement | Evidence | Proposal |
|---|---|---|---|
| 1 | Successful migration | gates 0 to 7 verified; cutover evidence per environment | |
| 2 | Agreed retention period | founder decision recorded in `FOUNDER_PENDING_DECISIONS.md` | **90 days** after the last environment's writer cutover (covers the 90-day slug quarantine and the 30-day redirect window) |
| 3 | Zero remaining consumers | planner stats on the 14 old tables (`n_tup_ins/upd/del` flat, `seq_scan/idx_scan` only from the auditor role) and a connection-log review showing no application role; repo search shows no code path to the old client; `permission denied` count in logs is zero after SELECT is also revoked for non-auditor roles for 30 days | |
| 4 | Backup and restore drill | fresh drill within 14 days before approval, RTO/RPO inside targets | cold encrypted retention dump kept **12 months**, restore verified, then reviewed with counsel |
| 5 | Post-cutover reconciliation | counts, buckets, invariants equal at T+1h, 24h, 7d, 30d, 60d, 90d; reverse applier lag zero | |
| 6 | Evidence of stable independent operation | 90 days with provider DB unavailable test (provider-services stopped, Sites reads and writes continue), no rollback, error rate and lag within SLO | |
| 7 | Approvals | founder approval record; independent verifier sign-off; rollback plan for the delete itself (restore from the retention dump) | |
Even then the first step is `RENAME`-free: revoke all access and observe, and only after a further agreed period `DROP` in a separate approved change. Fence objects (log, triggers) are dropped only in that change.

## 8. Go/no-go gates (measurable) and phase plan

### 8.1 Readiness test for route B1 (decided at the AH-C2 cutover gate; otherwise fallback L)
All of: seam S1 merged and deployed on TEST in seam-only state for at least 3 days with provider-services unit and integration suites green; copier, applier, comparator, fence scripts merged with unit tests; gates 0 to 4 and 7 passed on a scratch instance (not TEST) at least once; WS3 role SQL for the fourth DB reviewed; WS1 manifest value present. If any is missing at the gate, AH-C2 proceeds unchanged (fallback L) and nothing waits.

### 8.2 Gates before the writer cutover (hard, all required)
| Gate | Requirement | Threshold |
|---|---|---|
| G0 inventory | counts, sizes, max updatedAt per table recorded | all 14 present |
| G1 roles | negative matrix | 100% of cases pass |
| G2 backup/restore | restore drill reconciles | counts equal, 64/64 buckets equal, invariants 0; RTO at most 15 min |
| G3 bulk copy | chunk md5 equal, resume tested | 0 mismatched chunks |
| G4 applier | replay from an earlier seq leaves state identical; lag | p99 at most 5 s; 0 apply errors for 24 h |
| G5 shadow | semantic diffs | 0 `diff_semantic` over at least 3 days and at least 10,000 compared reads or all sites on TEST, whichever is larger; `error` rate under 0.1% |
| G6 fence | freeze window and one-writer proof | at most 60 s (abort at 180 s); writers proof query shows one writer |
| G7 rollback | rehearsal with at least 100 injected post-cutover writes across all 14 tables | reconcile equal after rollback; 0 lost updates |
| G8 independent review | verifier other than the executor reviews evidence | signed |

### 8.3 Post-cutover abort triggers (any one means rollback per 4.8)
Reconciliation mismatch at T+1h or T+24h; reverse applier lag above 60 s for 5 min; split-brain proof fails; elevated 5xx on sites write routes above the agreed baseline for 15 min; any lost-update report.

### 8.4 Phases, owners, and what can start now

| Phase | Work | Owner | Touches AH-C2-claimed files? | Start |
|---|---|---|---|---|
| S0 | This plan; mailbox REQUEST; classification of the 14 + 4 tables recorded | claude W102 | no | **now** |
| S1 | Data-access seam in provider-services: sites-only schema file generated by a new script (does not edit `derive-schema.mjs`), second client, `SITES_DATABASE_URL` defaulting to `DATABASE_URL`, adapters in the ~14 files above switched, unit and integration tests; seam-only deploy | claude (new W-id; claim provider-services site module paths, coordinate with W98 renderer lane) | no (WS1 owns `derive-schema.mjs`; schema is derived output, not hand-edited) | **now** |
| S2 | Tools: copier, change-log DDL, applier, reconciliation SQL runner, comparator, fence/promote/rollback scripts, evidence emitter (new files `tools/sites-db-migration/**`) | claude | no | **now** |
| S3 | Scratch rehearsal on a local or scratch Postgres (not TEST, not shared): G2, G3, G4, G7 | claude, reviewed by deepseek | no | after S2 |
| S4 | Add owner value `PROVIDER_SITES` and destination `kiorly_provider_sites` for the 14 tables to the ownership manifest and the data-split copy list | **deepseek WS1** | yes, theirs | on destination decision |
| S5 | Provision the fourth logical DB and four roles with the WS3 SQL and negative matrix | **deepseek WS3** | yes, theirs | on destination decision |
| S6 | Cutover window on TEST: same window as AH-C2 cutover (B1) or later (L then second move) | deepseek WS7 with claude operator for the sites part | yes | at AH-C2 gate, by 8.1 |
| S7 | Shadow, stability window, post-cutover reconciliation, independent verification | claude executes, deepseek or a third agent verifies | no | after S6 |
| S8 | P7 request package (not execution) | claude, coordinator, founder | no | after the 90-day window |

Finding for AH-C2 (not a Sites change): `AH-C2-db-independence-plan.md` section 3 step 8 rolls back by pointing the three URLs back to `platform`. If writes happened after the switch, the old DB is stale and route reversal loses them. Founder decision 4 applies to all three databases; suggest WS7 adopts the reverse-capture pattern of 4.2 and 4.8 (or an explicit "TEST data after cutover is disposable" statement for TEST only).

## 9. Open decisions and risks

| Id | Item | Owner | Default if unanswered |
|---|---|---|---|
| D1 | Destination: `kiorly_provider_sites` reached directly (B1) with fallback L | deepseek (AH-C2 owners) | 4 h deadline; default: do the additive, reversible parts only (empty DB request, manifest value, seam, tools), decide B1 or L by section 8.1 at the AH-C2 gate, recorded here |
| D2 | `ProviderSlugReservation`, `ProviderSlugReview` and `ProviderSiteHandoff` move with Sites; `SitePlanSetting`, `ProviderSlotClaim`, `ProviderBookingAttribution`, `KiorlyPlanPriceProposal` stay | deepseek and coordinator | as in section 2 |
| D3 | Change-capture technique (triggers vs logical replication) | claude, deepseek | triggers unless the instance already runs `wal_level=logical` (UNVERIFIED) |
| D4 | Retention 90 days and cold dump 12 months | founder at P7 | proposal only |
| R1 | Double move if fallback L is taken | | accepted and recorded; same recipe reused |
| R2 | Seam delays AH-C2 | | seam is independent and optional by 8.1; AH-C2 never waits |
| R3 | Collision migration file `provider_site_models` stays in the old ledger until the old tables leave the shared DB | | history, not edited, no allowlist (AH-C2 plan section 4) |
| R4 | Data volumes and `wal_level` unknown | | G0 measures; D3 default covers it |
