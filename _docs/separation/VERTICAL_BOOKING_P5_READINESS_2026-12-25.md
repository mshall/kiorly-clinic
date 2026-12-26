# Vertical booking P5 (drop the Marketplace copy): gate-by-gate readiness (W531, 25 Dec 2026)

Author W531 (Claude, coordinator claude-coordinator). Status: **READ-ONLY AUDIT AND PLAN. NOTHING was deleted, no migration was applied or written into any product repo, no TEST or LIVE database was touched, no flag was changed, no gate was set.** Public repo: no hosts, accounts, IPs, secrets, subjects or real data (all data below is synthetic, local).

Labels: **MEASURED** (I ran it, on the stated head), **FIXTURE_TESTED** (local PostgreSQL 18.7 container, synthetic rows), **CODE-READ** (read in `origin/main`, not executed), **UNVERIFIED** (not observed), **PROPOSED** (my design or number, not approved).
Heads read (all `origin/main`): marketplace `5b3e3d58` (PR 573), provider-services `5072cdc` (PR 167), backend-components `ee3a194` (0.27.0), Clinic `94b14ac0`.
Founder decision this serves (25 Dec 2026, register row P5 in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`): APPROVED, CONDITIONAL EXECUTION. Nothing destructive before P4 is done and every gate passes; TEST first; LIVE only after LIVE-specific prerequisites pass independently (TEST evidence alone never authorises LIVE); a failed gate stops P5 only.

## 0. Verdict

**P5 is NOT ready: 0 of 9 gates are PASS.** Two findings change the plan and are not in the earlier plan (`VERTICAL_BOOKING_MOVE_PLAN_2026-12-25.md` section 5, workspace repo):

1. **TEST cannot be a P5 target today.** The Marketplace and the Provider run on ONE database on TEST (W467 MEASURED: three containers share database `platform`; the split databases exist but are unused; W528 same). On one database the "Marketplace copy" and the owner table are the SAME physical table: a drop deletes the owner's data. The parity check below refuses that topology (exit 3, BLOCKED) and the migration guard refuses it inside the migration. P5 on TEST therefore needs the Marketplace on its own database first (AH-C2 cutover; 0 of 15 criteria MET on 26 Dec). The same question must be answered for LIVE before anything else (section 3.5).
2. **The rollback in the plan needs a tool that does not exist.** "Restore from backup then replay the transactions created after the backup" needs a newer-wins upsert. The P3 backfill refuses a changed row under the same id (CONFLICT, exit 3, writes nothing) by design, so it cannot be the replay. The drill in section 4 used a documented SQL statement; no shipped tool exists (owner and ask in section 8).

## 1. Gate table

| # | Gate (founder decision) | State | Evidence | Missing piece | Owner |
|---|---|---|---|---|---|
| G1 | P4 complete | **FAIL** | P3+P4 merged (provider PR 167 `5072cdc`), provider image on TEST (run 51778608066). FIXTURE_TESTED local PG18: 3 integration, 5 unit, 12-step three-database rehearsal. NOT run on TEST: the hold, confirm, release journey with the flag ON and OFF (needs an authenticated synthetic patient session). LIVE not deployed. Marketplace still on pin 0.17.3 (no P2 `PROVIDER_OWNED_DELEGATES` entry; that is 0.17.4, provider only) | TEST P4 smoke (UNVERIFIED), LIVE provider deploy, marketplace pin to the P2 line | coordinator (synthetic session or the T-07 seed role pattern of W510/W512, window), W528 successor |
| G2 | Parity per environment (counts, per-row equality, digest) | **FAIL (TEST BLOCKED by topology)** | Design and script: section 3. FIXTURE_TESTED 15 and 6 tests, 5 mutations killed. TEST: one database, cannot be shown (BLOCKED). LIVE: topology UNVERIFIED | A TEST database split for the Marketplace, then run the script per environment and record the attestation | AH-C2 owner (DeepSeek WS3/WS4 lane) for the split; P5 executor to run |
| G3 | Zero readers, writers and consumers | **FAIL** | Inventory section 2: marketplace still has 27 table-access references in schema, registries, tests and one port-form read; platform lists still name the delegate under both MARKETPLACE tokens; provider still holds the OFF path | Remove in the order of section 2.3 (three repos) | marketplace lane, backend-components owner, W528 successor (provider) |
| G4 | Fresh backup + restore drill with RTO and RPO | **FAIL (local PASS only)** | Local drill section 4 (FIXTURE_TESTED, 50k synthetic rows): backup 0.28 s, restore 0.71 s, replay 0.24 s, RTO 1.12 s, replay set exactly the 2 post-backup transactions. TEST: daily dump only (RPO 1 day, MEASURED by W267), host is write-only to the bucket by design, reader role T-02 exists (W395, assume-verified), hardened module PR 573 (W339) NOT applied; no timed restore of a TEST marketplace backup; pre-P5 snapshot not taken. LIVE: UNVERIFIED | Gate backup of the Marketplace database, timed restore into a scratch container via T-02 or an operator path, replay tool, retention beyond 30 days | W395/W339 role owner, coordinator, replay tool owner (section 8) |
| G5 | Reviewed allowlist migration | **FAIL (designed, not authored)** | Allowlist and design section 2.2; lint FIXTURE_TESTED (3 tests incl. the guard run on a real PostgreSQL; the placement flip generates the drop and is held back on purpose by W528) | The flip PR itself, reviewed, in the marketplace split history only | P5 executor (not W531) |
| G6 | Post-deletion checks (create, update, reschedule, cancel, availability, concurrency, idempotency, history, payment references, tenant isolation) | **FAIL (spec only)** | Section 5. Provider integration tests cover hold (idempotent), confirm, list, release, standalone and one-database (FIXTURE_TESTED, W528). Gaps: no concurrent-hold test, no TEST journey, no cross-tenant read test on the owned table | Concurrency and tenant tests, authenticated TEST smoke driver | provider lane; coordinator for the session |
| G7 | TEST first, LIVE separately | **FAIL** | Nothing run on either. LIVE prerequisites listed in section 6 | Per section 6 | coordinator |
| G8 | Business with the Marketplace unavailable | **FAIL (partly evidenced)** | `marketplaceDenied` standalone suite FIXTURE_TESTED (W528: hold, confirm, release, list from the own table; flag OFF answers a typed 503). Business-only web smoke measured once for other screens (W484/W510/W512). Vertical booking on TEST with the Marketplace down: UNVERIFIED | One TEST run with the Marketplace unavailable after the split | W529/W510 lane, coordinator window |
| G9 | Independent deploy and recovery | **FAIL (UNVERIFIED)** | Provider-first order is the rule (W260 hazard). No independent deploy or recovery of either service was run against the split | Provider alone redeploy, Marketplace alone redeploy and restore, both with the table gone from the Marketplace | AH-C2 owner, coordinator |

PASS 0, FAIL 9, UNVERIFIED sub-items are named in each row. A gate becomes PASS only with TEST (and for LIVE the separate LIVE) evidence recorded by its owner; local FIXTURE_TESTED never promotes a gate.

## 2. Inventory, allowlist, migration design

### 2.1 Every reader and writer (CODE-READ at the heads above; re-run with the script in 2.4)

Table scope: **one table, `VerticalBooking`** (20 columns, primary key, unique `holdRef`, two secondary indexes). The decision text says "tables"; the model map, the only creating migration (`20270508090000_vertical_patient`) and the provider baseline show one. No foreign key, view, trigger or `CREATE ... REFERENCES` names it in any migration (CODE-READ of every migration in marketplace and provider; live objects added by hand are UNVERIFIED, the checks are in 3.4). The siblings `VerticalFormReceipt` and `VerticalPlanAcceptance` are already PROVIDER and are not part of P5.

| Where | file:line | Access | Behind `kiorly.vertical_booking_owned_store` (P4 kill switch)? |
|---|---|---|---|
| **Marketplace** schema model | `apps/api/prisma/schema.prisma:6039` | the table | n/a (removed at P5) |
| Marketplace placement registers | `apps/api/boundaries/generated/model-databases.json:577`, `table-database-map.json:2994`, `table-ownership.json:232` | placement MARKETPLACE (the flip is the drop) | n/a |
| Marketplace care-hub calendar | `apps/api/src/care-hub/care-visits.ts:48` | READ, only as `ZoneReads.of('VerticalBooking')` (signed owner port), typed `UNAVAILABLE`/`DISABLED`, never local | NO: own switch `kiorly.care_hub_vertical_read_owner` (W517). Permitted after P5 (it is the owner read) |
| Marketplace list-driven binding | `apps/api/src/growth/marketplace-reads.providers.ts:7` (`readViews(p, MARKETPLACE_OWNED_DELEGATES)`) and `:12` (`buildAccess(p, MARKETPLACE_OWNED_ACCESS_OPS)`) | READ and WRITE surface by LIST (the name is not in the file): while `verticalBooking` stays in the platform MARKETPLACE lists, the Marketplace serves findFirst, findMany, findUnique, upsert, update, updateMany on its own table to the provider's legacy path | n/a (that is what the legacy path calls). **Hidden dependency: what `readViews` does for a delegate that no longer exists on the Prisma client is UNVERIFIED, so the lists must shrink BEFORE the model goes** |
| Marketplace tests | `apps/api/test/care-hub-vertical-read.int.spec.ts:17` (seeds with `prisma.verticalBooking.create`), `care-visits.unit.spec.ts`, `vertical-booking-boundary-register.unit.spec.ts:83-85` (asserts the pre-move placement MARKETPLACE) | test writer | n/a |
| Marketplace e2e stack | `apps/web/e2e/reliability/stack.mjs:33,43,49` | raw SQL `DELETE`/`INSERT INTO "VerticalBooking"` (test stack seed) | n/a |
| Marketplace docs | `Docs/CONTROL_CENTER.md:257,278-280`, `Docs/SERVICE_SEPARATION_DESIGN.md:131` | text | n/a |
| **Provider** store (owner) | `apps/api/src/verticals/vertical-booking-store.ts` (whole file: `vb()` = primary + best-effort mirror, `useMarketplace`, `own()`), flag at `:8` and read at `:43` | READ and WRITE of both copies | YES (this file IS the switch) |
| Provider service | `apps/api/src/verticals/verticals.service.ts:31` (registers the Marketplace handle `marketAccess.verticalBooking()` into the store), call sites `:73` list, `:120` findUnique, `:123` upsert (hold), `:131` findFirst, `:141` update (confirm), `:143` update (expire), `:151` update (release) | READ and WRITE | YES, all through `store.vb()` |
| Provider partner events | `apps/api/src/verticals/vertical-events.service.ts:62,69,78,84,115` | READ and WRITE (held, hold resolved, matching) | YES, through `store.vb()` |
| Provider onboarding KPIs | `apps/api/src/onboarding-kpis/onboarding-kpis.service.ts:36` | READ `groupBy`: owned table when the flag is ON, `marketOwned.verticalBooking.groupBy` when OFF (`:22` injects `MARKETPLACE_OWNED_READS`) | YES, both branches |
| Provider zone-read adapter | `apps/api/src/verticals/verticals-zone-reads.ts:10` | exposes its own delegate to `ZoneReads` | NO (the owner's own table; stays) |
| Provider registers | `scripts/ratchet/handle-reads-baseline.json:58` (the row `verticalBooking`), `handle-reads-contracts.json:121` (owner field still `MARKETPLACE`, replacement `ownership-move`) | ratchet | n/a; the row and the OFF-path sites leave at P5 (47 sites measured by W528 after P4) |
| Provider tooling | `scripts/vertical-booking-backfill.mjs`, `vertical-booking-rehearsal.mjs` | reads the source copy, writes the owner | not a runtime path; retire after P5 |
| Provider tests | `apps/api/test/vertical-booking-owned-store.int.spec.ts`, `vertical-events.int.spec.ts:50-57`, `reliability.int.spec.ts:326`, `g01-s12-class-separation.int.spec.ts:17,84` | test | n/a |
| **backend-components** lists | `src/common/ports/owner-reads.port.ts:42` (PROVIDER delegates, correct), `:46` (MARKETPLACE delegates, transition entry), `:101` (`MARKETPLACE_OWNED_ACCESS_OPS.verticalBooking`, transition entry) | list entries that create the access surface above | n/a; the two MARKETPLACE entries are removed at the contract release |
| backend-components routing | `src/common/ports/owner-port-catalogue.ts:29` (`ZONE_READ_OWNER` PROVIDER), `src/model-databases.json:577` (PROVIDER), `src/prisma/zone-reads.ts:57` | owner routing, correct | n/a |
| backend-components consumers (shared code, mounted by BOTH services) | `src/ops/control-center-customer-success.service.ts:405,406,1031,1180,1185` (groupBy, findFirst), `src/reliability/reliability.service.ts:116,154,267` (findFirst, findMany) and the fact write `:126` keyed by the booking id | READ through `ZoneReads`; the Marketplace answers through the remote owner read, the provider through its own table | NO (they never used the legacy path) |
| Soft references | `ReliabilityFact.sourceRef` where `sourceType = 'VERTICAL_BOOKING'` (table `ReliabilityFact` is PLATFORM) | ids that must resolve in the owner | n/a; checked by the parity script (`P5_FACTS_URL`) |
| Jobs, workers, projections | none found. Hold expiry is lazy (an `updateMany` in the list path), no cron, interval or consumer in `verticals/` touches the table (only the survey retry interval, unrelated). Analytics and outbox projections: none name the table. Webhook routing specs name only the EVENTS `VerticalBookingHeld`/`VerticalBookingHoldResolved`, never the table | n/a | n/a |
| Other repos | none: Clinic, workspace (events and registries only), dental, radiology, account, contracts: no table access found by the inventory script | n/a | n/a |

Measured by the script in 2.4 (counts of table-access tokens outside migration history and docs; the owner-port form and comment lines are classed apart): marketplace 27, provider 51, backend-components 17, Clinic 0 (re-run with the command in the script header).

### 2.2 Deletion allowlist and the reviewed migration (PROPOSED)

**Allowlist: exactly one object, `"VerticalBooking"` in the Marketplace database** (its three indexes and the primary key go with it). Not allowed: any other table, `CASCADE`, `TRUNCATE`, `DELETE`, schema or database drops.

Where the migration lives: the Marketplace SPLIT history `apps/api/prisma/split/marketplace/migrations/<timestamp>_vertical_booking_p5/migration.sql`. NEVER the legacy single-database history `apps/api/prisma/migrations` (immutable under the G02 Option B guard, it also still applies to the shared database) and never a provider path. This is what keeps a shared database safe (section 0, finding 1).

Two stages instead of one drop (PROPOSED, stricter than the approved text and fully inside it):

| Stage | SQL (after the shared-database guard) | Reversible by | Purpose |
|---|---|---|---|
| P5a quarantine | `ALTER TABLE "VerticalBooking" RENAME TO "VerticalBooking_p5_retired"` | rename back, seconds, no data movement | a forgotten reader fails loudly with "relation does not exist" instead of silently reading a stale copy; the observation period of section 7 runs here |
| P5b contract | `DROP TABLE "VerticalBooking_p5_retired"` | restore the gate backup then replay (section 4) | the permanent removal the founder approved |

Guard block (first statement of both files, FIXTURE_TESTED on PostgreSQL 18.7: refused on a database that also holds provider tables, passed on a Marketplace-only database): refuse when `RegistryFacility` or `BookingIntent` (both PROVIDER placed in `model-databases.json`) exist in the same database, with the message "shared database". Tooling: `scripts/separation/vertical-booking-p5-migration-lint.mjs <file> --stage rename|drop|direct` fails any file that is not in the Marketplace split history, lacks the guard, holds more than one statement after it, uses `CASCADE`, `TRUNCATE`, `DELETE`, `UPDATE`, `INSERT`, or names any other table.

Rules of the design:
- **No historical migration is edited** (G02 Option B). The legacy `prisma/migrations/20270508090000_vertical_patient` stays.
- **Additive-compatible ordering** (expand, then contract; each step alone reversible):
  1. Provider release: remove the mirror, the OFF path, `useMarketplace`, the `marketOwned.verticalBooking` branch and the Marketplace-handle site; contract row owner to PROVIDER; handle-reads baseline falls. Provider before Marketplace (W260 hazard). Flag `kiorly.vertical_booking_owned_store` keeps default ON until removal.
  2. backend-components contract release: remove `verticalBooking` from `MARKETPLACE_OWNED_DELEGATES` and `MARKETPLACE_OWNED_ACCESS_OPS` (`owner-reads.port.ts:46,101`), keep PROVIDER entries, CHANGELOG with the migration note. Needs the 0.17 backport hand-release (the marketplace stays on the 0.17 line, W526/W528).
  3. Marketplace: pin bump; remove the care-hub test seed, e2e seed SQL, register assertions; flip placement (`table-ownership.json` owner PROVIDER, `data-split sync`), remove the model from `schema.prisma`; `data-split migration-new` generates the drop, which is replaced by the reviewed P5a file; regenerate `ownership-registry.json` and `data-split-access.json` with their scripts (never hand-merge).
  4. After the observation period, P5b file in a second PR.
- Risk to check in the flip PR: after P5a the quarantine table exists in the database but not in the schema; if the repo has a drift check (`prisma migrate diff` from history to schema), P5a/P5b must be hand-written in the same PR as the schema removal so history and schema agree. UNVERIFIED which check exists.
- **Rollback = restore from backup + replay, preserving transactions created after the backup.** The transactions created after the backup live in the OWNER table (all writes go there since P4 and the Marketplace mirror is best effort). Procedure: (1) before P5a take the gate backup of the Marketplace database and record its time and checksum; (2) restore into the Marketplace database (or into a scratch container first); (3) replay from the owner every row whose `updatedAt` is later than the backup time with a newer-wins upsert (`INSERT ... ON CONFLICT (id) DO UPDATE ... WHERE EXCLUDED."updatedAt" > "VerticalBooking"."updatedAt"`), so rows created or changed after the backup are kept and no newer row is overwritten; (4) run the parity script (source = restored copy, target = owner): the replay set is exactly the `newerInOwner` and `rowsOnlyInOwner` counts it prints. Before P5b the rollback is the rename back, nothing to restore. Reversal of the code side is the previous images (provider-first order reversed).

### 2.3 Order of the zero-reader gate

`provider contract release` then `backend-components contract release` then `marketplace removal + pin` (P5a) then observation then P5b. The inventory script's `--zero marketplace --lists` is the machine check of G3: it fails while the marketplace has any table-access token outside migration history and docs, or while the platform lists still carry the delegate under the MARKETPLACE tokens.

### 2.4 Tools added (all read-only or dry-run, `scripts/separation/`)

| Script | What it does | Evidence |
|---|---|---|
| `vertical-booking-p5-inventory.mjs` | `git grep` a ref of each repo; classes: path (migration-history, docs, registry, schema, test, code), token (table-access, owner-port, event, label, comment, derived); `--zero <root>`, `--lists`; never checks anything out | FIXTURE_TESTED 4 tests; MEASURED on the five real heads (numbers above) |
| `vertical-booking-p5-parity.mjs` | section 3 | FIXTURE_TESTED 15 tests |
| `vertical-booking-p5-migration-lint.mjs` | section 2.2 | FIXTURE_TESTED 3 tests (one runs the guard on a real PostgreSQL) |

## 3. Data parity verification

### 3.1 Design (`vertical-booking-p5-parity.mjs`)

Source = the Marketplace copy to be dropped. Target = the owner table. Run once per environment (`--env test|live|local`), with `P5_SOURCE_URL`, `P5_TARGET_URL` and optionally `P5_FACTS_URL` (the database with `ReliabilityFact`). The script cannot write: `psql` runs with `default_transaction_read_only=on`, `SHOW transaction_read_only` must answer `on` or the run aborts, connection parts go through `PG*` environment variables (never argv). Output: counts, verdicts, hashed ids, never a value, subject, hold reference or booking reference.

| Check | PASS when | Covers |
|---|---|---|
| Same-database detection | the two sessions are different physical databases (name, postmaster start time, port); otherwise exit 3 BLOCKED, nothing else evaluated | the shared-database trap |
| Column shape and indexes | names, types, nullability equal; target keeps the primary key and the unique `holdRef` index | identifiers, concurrency protection |
| Nothing lost | every source id exists in the owner | records, identifiers |
| No stale owner row | an owner row that differs is accepted only if its `updatedAt` is newer (a legitimate later write); older or equal-but-different fails | per-row equality, booking and financial states |
| Identity and tenant fields | `sub`, `dependantId`, `product`, `registrationId`, `orgRef`, `holdRef`, `holdId`, `createdAt` identical on every shared id, even when the row is newer | tenant isolation, relationships |
| `holdRef` ownership | no source `holdRef` is held by a different id in the owner | identifiers, idempotency |
| State regression | a terminal state (CONFIRMED, EXPIRED, RELEASED) never returns to HELD in a newer owner row | booking states |
| Tenant distribution | counts per (product, orgRef, subject hash) equal over unchanged rows | tenant isolation |
| Financial fields | deposit amount sums per currency equal over unchanged rows (the table holds `depositRequiredMinor`, `currency`, `bookingRef` only: the flow never charges, no payment id is stored) | financial states, payment references |
| Reliability references | every `ReliabilityFact` with `sourceType = 'VERTICAL_BOOKING'` resolves in the owner (UNVERIFIED when `P5_FACTS_URL` is absent) | relationships |
| Information | booking states, rows only in the owner (created after the switch), rows changed later in the owner | context |
| Attestation | 32-hex digest over the unchanged `id:rowhash` set, for the gate record | per-environment digest |

The row hash is `md5(ROW(all 20 columns)::text)`; sums, counts and the digest are computed from fetched hashes, so no raw value is ever held in the report. Freeze: the owner keeps writing, which is why newer owner rows are accepted; for the final attestation take it at the gate backup time and record it with the backup checksum.

### 3.2 FIXTURE_TESTED proof (PostgreSQL 18.7, container `w531-pg`, removed after the work)

15 parity tests: 8 pure (equal tables, lost row, stale owner row, newer owner row, state regression, tenant swap on a newer row, holdRef held by another id, argv hygiene), 1 read-only guard, 6 on two real databases (equal copies pass and the report holds no subject, hold or booking value; the same database on both sides exits 3 with one gate; lost row, tenant swap and dropped unique index each fail; newer and extra owner rows pass while a stale owner row fails; reliability references resolve or fail; the guarded session refuses a `DELETE`). Mutations killed (5 of 5): missing-row gate, tenant gate, same-database block, newer-versus-older rule, read-only guard (killed by the dedicated test; the server option alone had hidden it).

### 3.3 Per environment (what must exist before the script is run)

| Environment | Source and target | State |
|---|---|---|
| local | three containers or databases (the provider `vertical-booking-rehearsal.mjs` or this drill) | PASS, FIXTURE_TESTED |
| TEST | needs a Marketplace database that is NOT the provider's. Today one database: BLOCKED | BLOCKED, owner AH-C2 |
| LIVE | UNVERIFIED whether a LIVE Marketplace database exists at all; if no LIVE Marketplace holds the table, P5 on LIVE is "not applicable" and the gate is recorded as such with a read-only `to_regclass` proof; if it exists, the restore read path (T-02 style, MFA) is needed to run the script against a restored copy first | UNVERIFIED |

### 3.4 Object checks the parity script does not do (read-only SQL, run per environment before P5a)

```sql
SELECT 1 FROM pg_depend d JOIN pg_class c ON c.oid = d.refobjid WHERE c.relname = 'VerticalBooking' AND d.deptype = 'n';   -- objects that depend on the table (views, FKs)
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public."VerticalBooking"'::regclass AND NOT tgisinternal;                 -- triggers
SELECT confrelid::regclass FROM pg_constraint WHERE contype = 'f' AND (conrelid = 'public."VerticalBooking"'::regclass OR confrelid = 'public."VerticalBooking"'::regclass);
SELECT relname, seq_scan, idx_scan, n_tup_ins, n_tup_upd, n_tup_del FROM pg_stat_user_tables WHERE relname IN ('VerticalBooking','VerticalBooking_p5_retired');  -- snapshot at P5a and at P5b
```
Zero rows from the first three and unchanged counters in the last across the observation window is the runtime evidence for "zero hidden readers and writers" (code reading cannot see raw SQL by hand or a tool).

## 4. Backup and restore drill, RTO and RPO

Drill (MEASURED locally, FIXTURE_TESTED, 50,000 synthetic rows, PostgreSQL 18.7 container, not production numbers): seed the Marketplace and owner databases equal; parity PASS (2.08 s for 50k rows); `pg_dump -Fc` of the Marketplace database 0.28 s, 0.9 MB; the owner then takes one update and one insert (the transactions after the backup); guarded rename then drop 0.10 s; restore 0.71 s; replay of the post-backup set 0.24 s (replay set exactly 2); **RTO restore plus replay 1.12 s; RPO for the Marketplace copy is zero loss of owner transactions** because they live in the owner and are replayed; parity PASS after the replay. The script is `scratchpad/w531-drill.sh` (local, synthetic, not shipped).

What TEST and LIVE still need (G4):

| Item | State | Owner |
|---|---|---|
| Restore role for agents | **W467's role is T-05 (analytics smoke SSM documents only, it cannot restore).** The restore read role is T-02 from W395 (created and assume-verified). The hardened optional role module (workspace PR 573, W339, MFA age, one principal, session-name pattern) is merged but NOT applied. I created no role | W395/W339, coordinator (apply window) |
| Backup source | TEST: daily plain-SQL dump per database at 01:36Z (RPO 1 day, MEASURED by W267), host is write-only to the bucket by design (do not grant it read), 30-day object retention. A pre-P5 backup must be a fresh dump of the Marketplace database taken immediately before P5a, with checksum recorded | coordinator (backup job), W267 method |
| Timed restore | rehearsal 2 (W267) restored six TEST databases in 0.5 to 16 s into a PostgreSQL 18.7 container (data is small: not a production RTO). Needed: the same for the Marketplace database right before P5a, timed, then the replay and the parity script | restore-verify.mjs (Clinic PR 561) plus this parity script; operator or T-02 |
| Roles before data | restores fail on GRANTs to roles absent from the dump (`rm_app`, `kd_app` in W267): create the roles first | AH-C2 WS3/WS4 |
| Retention of the gate backup | PROPOSED: copy the gate backup outside the 30-day lifecycle and keep it at least until section 7 ends (LIVE: 90 days) | coordinator (a lifecycle or copy is an infra change, not made here) |
| Replay tool | **BUILT by W532 (provider-services PR 168, FIXTURE_TESTED local PostgreSQL 18.7; not run on TEST or LIVE; G4 stays FAIL until the TEST timed restore and replay are recorded).** Procedure and guarantees: `docs/VERTICAL_BOOKING_P5_REPLAY.md` in that repo. Original ask (kept for the record): MISSING (section 0, finding 2). Ask: a dry-run default `vertical-booking-replay.mjs` in the provider repo with the newer-wins upsert of section 2.2, `--apply` only with `KX_ENV=test` plus an explicit LIVE flag, same conflict report as the backfill | provider lane (W528 successor) |

## 5. Post-deletion verification (automation spec)

Routes (CODE-READ `verticals.controller.ts`): availability `GET /me/care/providers/:id/slots`, create `POST /me/care/holds` (Idempotency by `holdRef`), update `POST /me/care/bookings/:id/confirm`, cancel and release `DELETE /me/care/bookings/:id`, history `GET /me/care/bookings`, partner events `VerticalBookingHeld` and `VerticalBookingHoldResolved`, Marketplace `GET /me/care/calendar`. **There is no reschedule route**: a reschedule is release then a new hold; the check below does exactly that.

| Check | Expected after P5a (TEST first) | Existing automation | Gap |
|---|---|---|---|
| Availability | slots answer unchanged (comes from the partner port, no table) | provider int (verticals) | TEST authenticated run |
| Create (hold) and idempotency | 201, same `holdRef` twice returns the same row, count rises by one | `vertical-booking-owned-store.int.spec.ts` (FIXTURE_TESTED) | TEST |
| Concurrent protection | two parallel holds with one `holdRef` give one row (unique index) | none | **write the test** (provider lane) |
| Update (confirm, hold resolved event) | CONFIRMED with `bookingRef`; event replay idempotent on `eventId` | `vertical-events.int.spec.ts` | TEST |
| Cancel and reschedule | release gives RELEASED; new hold on the freed slot succeeds | owned-store int | TEST |
| History | `GET /me/care/bookings` returns the pre-P5 bookings (all parity ids) | list in owned-store int | TEST with parity ids |
| Payment references | `bookingRef` and deposit fields unchanged; reliability facts still resolve (`P5_FACTS_URL` run of the parity script against the final state) | parity script | TEST |
| Tenant isolation | patient A never sees patient B's booking, org A events never touch org B | `g01-s12-class-separation.int.spec.ts` (provider) | **cross-tenant test on the owned table** (provider lane) |
| Marketplace calendar | `/me/care/calendar` lists care visits through the owner port; with the owner unreachable answers the typed `UNAVAILABLE` (never an empty success) | `care-hub-vertical-read.int.spec.ts` (needs the seed rewritten, 2.1) | TEST authenticated run |
| Business with the Marketplace unavailable | provider vertical journey works with the Marketplace stopped | `marketplaceDenied` standalone suite (FIXTURE_TESTED) | one TEST run, Marketplace stopped (G8) |
| Independent deploy and recovery | provider-only redeploy keeps serving; Marketplace-only redeploy and restore keeps serving; a restore of the Marketplace gate backup leaves the owner untouched | none | G9 run |
| Boot health | Marketplace boots with the delegate removed (the `readViews` question of 2.1), `health/ready` 200 on both | none | first TEST boot after the pin |
| Zero-hit runtime proof | section 3.4 counters flat for the observation window | none | P5 executor |

The authenticated TEST driver needs a synthetic patient session. W526 recorded none as sanctioned; the TEST seed role pattern of W510/W512 (T-07) is the precedent. Owner: coordinator to grant, a provider lane agent to write the driver (extend `scripts/kx-test-smoke.mjs`, synthetic only).

## 6. LIVE-specific prerequisites (independent of TEST)

All of: (1) a read-only `to_regclass` and row count of the LIVE Marketplace database proving the table and the topology (may not exist, then not applicable); (2) the LIVE Marketplace on its own database, never the shared one (the guard and the script both refuse it); (3) the same SHA verified on TEST, a verified restore point immediately before (snapshot plus recorded restore check) per coordinator ruling 1 of 25 Dec 2026; (4) LIVE parity attestation with the script; (5) LIVE provider already on the owned path and the P4 flag ON for the whole observation window; (6) LIVE observation window of section 7 completed on P5a with flat counters; (7) never touch Dr Ahmed's live data (not in this table, but the LIVE pilot stack carries it: no step may run against that database); (8) execution authority: the decision row P5 approves conditional execution, while `DEPLOY_POLICY.md` still lists destructive data operations as founder-only: the coordinator should confirm in the register that the P5 row covers LIVE without a second ask (UNVERIFIED, not decided here). TEST evidence alone never satisfies any of these.

## 7. Observation and retention (PROPOSED, a number with reasoning)

**SUPERSEDED for the quarantine rows by section 7a (founder steer 26 Dec 2026, W548): the 14 day TEST and 35 day LIVE windows are REMOVED; the gate backup retention rows below are retention settings, kept, and block nothing. Sections 1, 6 and 8 keep their gates; read "observation period" in them as "the P5-IVG of section 7a".**

| Window | Where | Number | Reasoning |
|---|---|---|---|
| Quarantine (P5a to P5b) | TEST | **14 days** | covers two weekly cycles of every job and report, plus both services' redeploys and one restore drill; a hidden reader of a table that is read through a 7-day or daily cadence shows within two cycles |
| Quarantine | LIVE | **35 days** | the Control Center adoption and customer-success windows are 30 days (`verticalBookingsInWindow`), and month-end finance and reporting jobs run monthly: a full calendar month plus 5 days margin catches a monthly reader that two weeks cannot |
| Gate backup retention | TEST | until P5b plus 30 days | matches the existing 30-day bucket lifecycle |
| Gate backup retention | LIVE | **90 days after P5b** (outside the 30-day lifecycle) | P5b is irreversible without it; 90 days is three monthly cycles after the last possible reader |
| Evidence during the window | both | daily: section 3.4 counters, errors with "relation ... VerticalBooking ... does not exist" in both services' logs (a zero is the pass), parity attestation at start and end | turns the window into measurement |

If any `VerticalBooking`-does-not-exist error appears: rename back (seconds), fix the reader, restart the window.

## 7a. P5 intensive validation gate, P5-IVG (founder steer 26 Dec 2026; replaces the observation period; W548)

Why a calendar window existed (its engineering purpose): to catch a hidden reader or writer that runs rarely (weekly job, month-end report), a slow failure on redeploy or restart, and an unknown consumer. P5-IVG measures each of those directly. A window of days adds no information that a controlled-clock run of the same jobs, a restart and fault matrix, and runtime counters do not give, and it delays an approved step.

Rules: run per environment (TEST first; LIVE only after its own section 6 prerequisites and its own run, TEST evidence never substitutes), on the exact heads being deployed, after P5a (the reversible rename) and before P5b (the drop). When every check PASSES the P5b file is applied immediately; if any check fails, rename back (seconds), fix, restart the run: no waiting period. Time-dependent checks use a controlled clock and are labelled **SIMULATED**; SIMULATED time is never reported as elapsed time. Synthetic data only; on LIVE the run uses synthetic tenants and never touches the live pilot clinic's rows (section 6 item 7 unchanged). Today's label = state on 26 Dec 2026.

| # | Check | PASS threshold | Method | Today |
|---|---|---|---|---|
| V1 | Concurrent booking | at least 64 concurrent clients, at least 20,000 hold, confirm, release and re-hold operations, 0 lost, 0 duplicated, end-of-run invariants (one active booking per slot, row count equals operation ledger) | provider driver extended from `scripts/kx-test-smoke.mjs`, owner API | one-database integration FIXTURE_TESTED (G6 suite, 45 tests per W538); concurrency at this scale UNVERIFIED |
| V2 | Collisions and idempotency | at least 2,000 deliberate collisions (same `holdRef`, same slot): exactly one winner each; replaying any request returns the same row; partner events replayed twice change nothing | same driver, `eventId` replay | unique-index and event replay FIXTURE_TESTED; at scale UNVERIFIED |
| V3 | Historical replay and parity | 100 percent of owner-table rows and all parity ids read back through the owner API with history equal; `vertical-booking-p5-parity.mjs` PASS (counts, per-row equality, digest) at start and at end; at least 1,000 recorded synthetic P4 journey traces replayed | parity script, recorded traces | parity FIXTURE_TESTED (15 and 6 tests); TEST BLOCKED by topology until the Provider is on its own database |
| V4 | Fault injection | all 9 cases, each with a typed result and no data loss: provider killed during confirm; provider database restarted mid-hold; provider database connection dropped; Marketplace stopped; Marketplace database unavailable; duplicate `VerticalBookingHeld`; out-of-order `VerticalBookingHoldResolved`; outbox relay stalled then recovered; owner port timeout (typed `UNAVAILABLE`, never an empty success) | fault scripts on the target, `marketplaceDenied` suite | `marketplaceDenied` standalone suite FIXTURE_TESTED; the rest UNVERIFIED |
| V5 | Restarts under load | at least 5 SIGKILL and 5 graceful restarts of the Provider and of the Marketplace during V1 load, 0 committed transactions lost, health 200 within the start-up budget | restart loop | UNVERIFIED |
| V6 | Backup and restore drill (G4) | fresh gate backup of the Marketplace database taken immediately before P5a on this head, checksum recorded; timed restore into a scratch database; newer-wins replay (`vertical-booking-replay.mjs`, provider PR 168) of exactly the post-backup transactions; parity PASS after replay; RTO and RPO recorded | restore-verify plus replay tool | local drill MEASURED (RTO 1.12 s, 50,000 synthetic rows, not a production number); TEST timed restore UNVERIFIED |
| V7 | Rollback drill | P5a rename back and forward again, then provider-first image revert and re-release; parity PASS after each; each step timed | runbook of section 2.2; step-by-step TEST drill (not executed): `VERTICAL_BOOKING_P5A_V7_ROLLBACK_DRILL_RUNBOOK_2026-12-26.md` | UNVERIFIED |
| V8 | Scheduled jobs, reports and workers | every job, report and reader named in the section 2 inventory plus the Control Center adoption and customer-success windows (`verticalBookingsInWindow`), month-end finance and reporting jobs, run with a controlled clock over 2 weekly cycles and 1 month-end cycle (SIMULATED, 28 to 35 simulated days): 0 errors naming `VerticalBooking` or `relation ... does not exist`; outputs equal the pre-P5a snapshot | job runner with injected clock | UNVERIFIED |
| V9 | Independent deploy and recovery (G9) | Provider alone redeployed keeps serving; Marketplace alone redeployed and restored from the gate backup keeps serving and leaves the owner untouched; Marketplace boots with the delegate removed (`readViews` question of 2.1) and `health/ready` is 200 on both | two redeploy runs | UNVERIFIED |
| V10 | Hidden readers and writers | section 3.4 SQL returns 0 rows for dependents, triggers and foreign keys; `pg_stat_user_tables` counters for `VerticalBooking` and `VerticalBooking_p5_retired` unchanged across the whole run; 0 matching errors in both services' logs across V1 to V9; `vertical-booking-p5-inventory.mjs --zero marketplace --lists` PASS | read-only SQL and scripts | inventory script FIXTURE_TESTED; runtime counters UNVERIFIED |
| V11 | Tenant isolation | at least 3 tenants x every route of section 5: 0 cross-tenant reads or writes; org A events never touch org B | cross-tenant matrix | `g01-s12-class-separation.int.spec.ts` and W532 tests FIXTURE_TESTED; matrix on the owned table at scale UNVERIFIED |
| V12 | Business without the Marketplace (G8) | full vertical journey and the Business web smoke with the Marketplace stopped after P5a | W529/W510 journey | partly evidenced (W484, W510, W512); on the split target UNVERIFIED |

**7a.1 Status on TEST after W561 (26 Dec 2026; MEASURED unless marked; PARTIAL or better is never MET, LIVE needs its own run).** Details, counts and latencies: AH-C2 plan section 19.

| # | TEST status | Label |
|---|---|---|
| V1 | PASS: 64 clients, 20,080 operations, 0 lost, 0 duplicated, 0 double-booked | MEASURED |
| V2 | PASS: 2,000 collisions, exactly one winner each, replays equal | MEASURED |
| V3 | parity with 9,596 rows PASS (0 missing, 0 differing, 918 owner-only); recorded traces not run | MEASURED, PARTIAL |
| V4 | 4 PASS, 1 FAIL (database unavailable answers 500 INTERNAL_ERROR, not a typed 503: provider-services), 4 NOT_RUN | MEASURED, FAIL |
| V8 | clone clock +7, +14, +31 days SIMULATED: no relation errors; Marketplace readers and lazy expiry NOT exercised | SIMULATED, PARTIAL |
| V11 | PASS: 3 tenants, 247 checks, 0 cross reads or writes | MEASURED |
| V12 | Provider kept serving 870 of 870 holds during a 45 s outage and recovered in 14 s; Business web smoke NOT_RUN | MEASURED, PARTIAL |
| V5, V6, V7, V9, V10 | unchanged by W561 (other lanes) | see W559, W565, W566 |

Order inside a run: V3 and V6 first (data safety), V1, V2, V4, V5, V11 together, V8 and V10 over the whole run, V7, V9, V12, then V3 again as the end parity. Evidence is one JSON per check (counts, thresholds, head SHAs, SIMULATED flag), recorded by the check's owner; G1 to G9 become PASS only with this recorded evidence for the environment. Quarantine ends the moment the run passes. Gate backup retention (section 7 table, rows 3 and 4) is kept and blocks nothing.

Dependencies that remain real (no date, only a predecessor): Provider on its own database (AH-C2, W549), the Pay owner service (W544 port, DeepSeek), the P5 code lane (section 2.3 order), the authenticated TEST driver, and for LIVE the founder-governed MFA path and the LIVE topology fact. Audit: `_docs/governance/PRELAUNCH_EVIDENCE_GATES_AUDIT_2026-12-26.md`.

## 8. Missing pieces and owners

| Piece | Owner | Needed for |
|---|---|---|
| Marketplace on its own TEST database (split cutover, rollback rehearsed) | AH-C2 (DeepSeek WS3/WS4, coordinator windows) | G2, G7, G8, G9 |
| LIVE topology fact (does a LIVE Marketplace database hold the table, is it separate) | coordinator, read-only proof | G7 |
| Replay tool (newer-wins, dry-run default) | DONE as code by W532 (provider-services PR 168); still needed: one timed TEST restore plus replay run (coordinator window) | G4 rollback |
| Provider contract release (mirror and OFF path out, contract row owner PROVIDER) | provider lane | G3 |
| backend-components contract release (lists) and the 0.17 backport hand-release | backend-components owner, coordinator | G3 |
| Marketplace removal PR (model, seeds, e2e SQL, register assertions, pin, reviewed P5a/P5b files) | marketplace lane (the P5 executor) | G3, G5 |
| Concurrency test and cross-tenant test on the owned table; authenticated TEST smoke driver | Tests DONE by W532 (provider-services PR 168, FIXTURE_TESTED, flag ON and OFF); still needed: the authenticated TEST smoke driver (coordinator synthetic session) | G6 |
| Restore role applied (T-02 usable, or PR 573 applied) and a timed Marketplace restore | W395/W339 owners, coordinator | G4 |
| Backup retention copy | coordinator (infra change) | G4 |
| `readViews` behaviour for a missing delegate (UNVERIFIED), drift check existence | marketplace lane | G5, G9 |
