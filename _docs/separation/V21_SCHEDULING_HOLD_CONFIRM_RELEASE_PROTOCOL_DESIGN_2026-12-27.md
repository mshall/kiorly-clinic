# V21 scheduling authority: clinician-time hold / confirm / release protocol design (replaces `assertNoShiftOverlap` across owners)

Status: **DESIGN_READY, docs and design only.** No code, schema, migration, flag, gate, deploy, TEST or LIVE change. This note is an input to a coordinator / founder owner decision (**D-V21-3**); nothing here is BUILT or TESTED. Evidence labels only: **CODE-READ** (source at Clinic `8f995b791`, programme STEER `20261226T2342Z`) and **MEASURED** (static counts in the companion ownership matrix). No runtime evidence is claimed.

Companion: `_docs/separation/V21_NURSING_PHYSIO_CANONICAL_OWNERSHIP_MATRIX_2026-12-27.md` (canonical map; section 4.1 lists every scheduling mutator and the existing gaps G1-G7), JSON matrix `_docs/separation/V21_NURSING_PHYSIO_OWNERSHIP_MATRIX_2026-12-27.json`.

## 1. What exists today and why it does not survive P3

`assertNoShiftOverlap(tx, tenantId, clinicianId, start, end)` (`apps/api/src/nurse/shift-overlap.contract.ts:9-12`):

1. runs **inside the caller's Clinic transaction** (`tx: Prisma.TransactionClient`), in the same process, on the same Prisma client and database;
2. takes `pg_advisory_xact_lock(hashtext('appt-book:<tenantId>:<clinicianId>'))`;
3. calls `hasShiftOverlap(tx, ...)` (`apps/api/src/nurse/nursing-owner-reads.contract.ts:12-16`), which runs `tx.shiftBooking.findFirst({ where: { tenantId, nurseId: clinicianId, status: { in: ["BOOKED","IN_PROGRESS"] }, startsAt: { lt: end }, endsAt: { gt: start } } })`;
4. throws `409 { code: "CLINICIAN_BUSY" }` on overlap; the caller then writes its `Appointment` in the same transaction.

The reverse direction is `nurse/shift.service.ts:43-57`: under the same `appt-book` key it checks `ShiftBooking` clashes, then reads the Business `Appointment` table (`:48`, statuses `SCHEDULED, CONFIRMED, CHECKED_IN`, `effectiveAppointmentEnd` for a null end), checks weekly hours (`:52-54`), and creates the shift (`:56`) in the same transaction. The legacy integration test `nurse/shift-overlap.integration.test.ts` pins half-open boundaries, other clinicians, the public reschedule path and the status filters.

Eight non-owner call sites in six files depend on this contract today (all in-process): `appointments/appointments.service.ts:858`, `scheduling/scheduling.service.ts:394`, `marketplace/marketplace-booking.service.ts:369` and `:718`, `messaging/public-appointment-reschedule.controller.ts:53`, `home-visits/home-visit.service.ts:365` (write) and `:422` (suggest filter), `messaging/waitlist-autofill.service.ts:480` (filter). Plus `nurse/shift.service.ts:45-56`.

**At V21 P3** `ShiftBooking` moves to the Nursing owner database/service and `Appointment` stays with Business (canonical matrix section 1). Then:
- the `ShiftBooking` read cannot run inside the Business transaction; there is no shared connection, transaction or snapshot;
- the `appt-book` advisory lock lives on the caller's database connection and does not serialise a transaction in another owner's database;
- `shift.service.book` cannot read the Business `Appointment` table inside the Nursing transaction;
- a remote overlap **check** followed by an unprotected write is a check-then-act race: two callers both see "free", both write.

So the check must become an **authoritative reservation protocol**: a hold granted by the owner of the contended resource, confirmed against the written record, released on failure/end, with expiry, idempotency and one serialisation domain. The rest of this note is that protocol, proposed defaults, the failure/race analysis and the path from today's code to it.

## 2. Which owner hosts the authority? (decision D-V21-3)

The record ownership is not in doubt: `ShiftBooking` stays **NURSING**-owned, `Appointment` stays **BUSINESS**-owned. The open question is who owns the *overlap decision* (the lock and the occupancy ledger). Three options were compared:

| Option | Authority for "clinician is busy" | What every appointment booking must do | Failure-isolation consequence | Verdict |
|---|---|---|---|---|
| **A** | Nursing owner service issues holds; every Business appointment writer calls it before writing | one synchronous remote `hold` → local appointment write → `confirm` on the Nursing service, on the highest-volume clinical path | if Nursing is down, **all** Clinic appointment writes fail closed (503) — Business loses failure isolation from Nursing; every booking pays a cross-service round trip and a cross-DB crash window | rejected for the default path |
| **B (recommended)** | **Business scheduling owner** hosts a small **Clinician Time Authority (CTA)** in the Business database: native `Appointment` rows + owner-issued `ClinicianTimeHold` rows for foreign busy blocks (private-duty shifts). Foreign owners (Nursing first) call the CTA to hold/confirm/release a shift's window. | **nothing remote**: the appointment writer runs a Business-local guard inside its existing transaction under the existing per-clinician lock; the guard also checks the CTA's active foreign holds in the same database | appointment booking keeps working when Nursing is down; existing confirmed shifts still block (they are CTA rows); only new shift bookings and shift transitions call the CTA and fail closed with a typed 503 when it is unavailable | **recommended** |
| **C** | none; remote read `GET overlap?` then write | remote check, local write | two callers pass the check and both write; no expiry, no idempotency, no serialisation | rejected — this is the bug the programme forbids |

Why **B** is the canonical recommendation:
1. **One serialisation domain already exists, in Business.** `Appointment`, `appt-book` advisory serialisation, home-visit assignment, marketplace booking/reschedule and public reschedule all live in the Business database. Putting the occupancy authority there lets appointment writes stay atomic (guard + native check + insert in one transaction) instead of becoming a distributed saga on millions of bookings.
2. **Ownership stays clean.** Nursing keeps `ShiftBooking` content and lifecycle (patient, nurse, hours, geostamped check-in/out, handover, status). CTA owns only a capacity reservation `{tenantId, clinicianId, startsAt, endsAt, kind, sourceOwner, resourceRef, status, fence, …}` — no patient, no clinical data, no copy of the shift. It is not a mirror or second ledger of the clinical record; it is the authoritative busy-time index for clinician capacity.
3. **Failure isolation.** Business appointments do not call Nursing. If Nursing is down: no new shifts can be confirmed (the shift flow fails closed 503 before writing), existing shifts keep blocking overlapping appointments through their confirmed CTA rows, and appointment booking keeps working. If Business scheduling/CTA is down: appointments already cannot be written (same DB) and shift bookings fail closed before writing; nothing double-books.
4. **Small V21 delta.** Only `ShiftService.book` / check-out (Nursing) becomes a CTA client through a typed port; the six Business call sites switch from the in-process `nurse/` function to a Business-local guard. `assertNoShiftOverlap` and `hasShiftOverlap` in `nurse/` are then retired at P5.
5. **Rejected A** would make Business appointment booking depend on Nursing availability and would add a remote call + saga to the highest-volume scheduling path; the same cross-DB crash analysis below would apply to every appointment instead of only to private-duty shifts.

If the coordinator prefers **A** (a literal "hold at the Nursing owner"), the same state machine, API, expiry, quarantine and tests apply with the roles mirrored: the authority API is served by the Nursing owner, and every appointment writer becomes a CTA client. The cost is stated in the table: Clinic appointment writes gain a hard remote dependency on Nursing and a cross-DB crash window on every booking. This note recommends **B** and marks the choice D-V21-3.

Terminology note: the proposed CTA record is called **`ClinicianTimeHold`**. It is unrelated to the patient-facing `SlotHold` (Marketplace/Clinic slot hold, `schema.prisma:3641`, created by `marketplace/slot-hold.service.ts`) and to `VerticalHold` (S01 patient-side hold, `schema.prisma:8431`, `nurse/vertical-v1.service.ts:336-428`). They must not be merged or confused; the patient hold flow may later call the CTA guard at hold creation to close G3, but its TTL/UX semantics are separate.

## 3. Domain model: `ClinicianTimeHold` (owned by Business scheduling)

Minimal additive table in the Business database (PROPOSED name/columns; nothing created here). All columns are scheduling metadata, never clinical data.

| Column | Type (proposed) | Rule |
|---|---|---|
| `id` | `uuid` PK (or cuid) | returned to the caller as `holdId` |
| `tenantId` | `text` | taken from the authenticated service tenant, never the body; part of every key and predicate |
| `clinicianId` | `text` | must be an existing user of that tenant (CTA validates against its tenant directory, like `shift.service.ts:34` today) |
| `kind` | enum `SHIFT` (extensible: future external blocks) | P3 scope: `SHIFT` only |
| `sourceOwner` | enum `NURSING` | who must settle/release; the caller identity is checked against it |
| `startsAt`, `endsAt` | `timestamptz(3)` | UTC instants; half-open `[startsAt, endsAt)`; `endsAt > startsAt`; for `SHIFT` the duration is the shift's elapsed 8/12/24 h (≤ 24 h) |
| `resourceRef` | `text` | caller pre-generated `ShiftBooking.id`; required; one live hold per `(sourceOwner, kind, resourceRef)` |
| `idempotencyKey` | `text` | caller-supplied per logical booking attempt; unique `(tenantId, sourceOwner, idempotencyKey)` |
| `requestHash` | `text` | SHA-256 of canonical `{tenantId, clinicianId, kind, resourceRef, startsAt, endsAt}`; replay with a different hash → `409 IDEMPOTENCY_REUSED` |
| `fence` | `bigint` | monotonic sequence value `nextval`; required on confirm/settle/release to reject stale retries after a hold was superseded — a row never gets a second fence |
| `status` | enum `HELD`, `CONFIRMED`, `RELEASED`, `EXPIRED` | state machine below |
| `leaseExpiresAt` | `timestamptz(3)` | set at `hold`: DB `clock_timestamp() + leaseTtlSeconds` (proposed default 60 s, hard max 120 s); only `HELD` rows expire by lease |
| `permitExpiresAt` | `timestamptz(3)` nullable | set once at `confirm`: DB `clock_timestamp() + permitTtlSeconds` (proposed default 30 s, hard max 60 s); the foreign owner may write the local resource only while its own DB clock is before this instant |
| `evidence` | enum `DECLARED`, `OBSERVED`, `NATIVE` nullable | `DECLARED` at confirm; `OBSERVED` once the resource owner settles or a probe finds the record; null while HELD |
| `confirmedAt`, `settledAt`, `releasedAt`, `releaseReason`, `createdAt`, `updatedAt` | timestamps / text | audit trail; reasons `ABORTED`, `RESOURCE_CANCELLED`, `RESOURCE_COMPLETED`, `NOT_FOUND_PROBE`, `OPERATOR` |
| `version` | `int` | optimistic CAS counter next to the status+fence predicate |

Constraints and indexes (all proposed):
- **Overlap exclusion backstop:** `EXCLUDE USING gist (tenantId WITH =, clinicianId WITH =, tstzrange(startsAt, endsAt, '[)') WITH &&) WHERE (status IN ('HELD','CONFIRMED'))` (requires `btree_gist`; verify at migration time; if unavailable the per-clinician advisory lock + re-check below is still mandatory, the exclusion is defence in depth). This also enforces shift-vs-shift exclusivity.
- `UNIQUE (tenantId, sourceOwner, idempotencyKey)`.
- `UNIQUE (sourceOwner, kind, resourceRef) WHERE status IN ('HELD','CONFIRMED')` (one live hold per record).
- Indexes `(tenantId, clinicianId, status, startsAt)` for the overlap query, `(status, leaseExpiresAt)` for expiry sweep, `(status, permitExpiresAt)` for the reconciler.
- No FK to any Nursing table (different owner). `tenantId` stays a reference; whether to keep a same-database FK to `Tenant` is a Business schema decision.

Native appointments are **not** duplicated into this table in the P3 scope (minimal seam): an active `Appointment` row is its own occupancy. Optional later step (not required for P3, not designed here beyond this line): write a `NATIVE` confirmed row for every appointment in the same transaction so one exclusion-constrained table is the single occupancy index; that would be a larger appointment-writer refactor.

## 4. State machine and invariants

```
                    hold()                       confirm()
  (no row) ───────────────────► HELD ───────────────────────────► CONFIRMED ── settle()/probe finds record ──► CONFIRMED (OBSERVED)
                                 │                                   │
                                 │ lease expires (sweep/lazy)        │ release() by owner, or probe NOT_FOUND
                                 ▼                                   │ after quarantine + permit
                              EXPIRED                                ▼
                                 │                             RELEASED
                                 └──── release() ─────────────────────┘
```

- `HELD`: transient lease. It **blocks** other holds and native appointments while `leaseExpiresAt > now()`; it does not entitle the caller to write until `confirm` succeeds. `confirm` after `leaseExpiresAt` → `410 HOLD_EXPIRED` (never revived; a new hold with a new idempotency key is required).
- `CONFIRMED`: the capacity commitment. Blocks other holds and native appointments until released. `permitExpiresAt` is the deadline for the foreign owner's local write; after that the row stays `CONFIRMED` until an explicit release or a verified-absence probe after `permitExpiresAt + quarantine`. **A CONFIRMED row never auto-expires by time alone.**
- `RELEASED`: terminal; frees capacity immediately (explicit owner release, cancel/complete, or reconciler NOT_FOUND).
- `EXPIRED`: terminal; only `HELD` rows reach it.

Invariants (the safety contract):
- **I1 single authority** — only CTA row state and native `Appointment` rows decide overlap; no caller's local check is trusted.
- **I2 one serialisation domain** — every CTA mutating transaction starts with the per-clinician transaction advisory lock in the Business database, before any read. Native appointment writers take the same lock in their existing transaction. During migration the key string stays exactly today's `appt-book:<tenantId>:<clinicianId>` (so any not-yet-migrated legacy writer still serialises); a new key (`clinician-time:<tenantId>:<clinicianId>`) is adopted only after all legacy paths are removed.
- **I3 exclusion backstop** — active hold rows cannot overlap (GiST predicate).
- **I4 grant before write** — a foreign resource (`ShiftBooking`) is written only after `confirm` returned, and only by a transaction whose local database clock is before `permitExpiresAt`.
- **I5 over-blocking is safe, double-booking is not** — capacity is released only by explicit release (owner action/outbox) or after proof the record does not exist (404 from the owner's primary, after quarantine); any uncertainty keeps the block and retries.
- **I6 idempotency** — hold retries return the same row (idempotencyKey + requestHash); confirm/settle/release are state+fence CAS and return the current view on replay; a different fence is `409 STALE_FENCE`.
- **I7 fail closed at the boundary** — a foreign caller that cannot reach CTA gets typed `503 AUTHORITY_UNAVAILABLE` and must not write its local resource. Native appointment writes never call out and keep working.
- **I8 clock discipline** — authority deadlines use the Business database clock (`clock_timestamp()`), never an application server clock; the foreign write guard compares the authority-issued instant with the foreign database's own `now()`; assumed NTP skew S ≤ 5 s, quarantine Q ≥ S + max local commit latency.

## 5. Protocol operations (contract sketch; PROPOSED)

A typed port `ClinicianTimeAuthorityPort` (types in `kiorly-contracts`, in-memory mock + HTTP adapter in `kiorly-backend-components`, typed unavailable error, following the U5 port pattern) is consumed by the Nursing owner service. The HTTP surface is service-to-service only (signed service identity; not a public route, not under `/nurse` patient routes): `internal/scheduling/clinician-time/holds`. A service may act only for its own `sourceOwner`. Errors are typed and mapped back to today's public codes by the adapter (Business appointment paths keep `CLINICIAN_BUSY` / caller-specific `SLOT_CONFLICT`/`SLOT_TAKEN`; shift booking keeps `NURSE_BUSY` where it does today).

### 5.1 `hold` — `POST /holds` (Idempotency-Key header) → 201/200

Request: `{ clinicianId, kind: "SHIFT", resourceRef, startsAt, endsAt, leaseSeconds? }` (ISO-8601 instants with offset or `Z`).

Transaction:
1. `SELECT pg_advisory_xact_lock(hashtext('appt-book:' || tenantId || ':' || clinicianId))` (legacy-compatible key during migration, I2).
2. Validate window (`endsAt > startsAt`, `kind=SHIFT` duration ≤ 24 h, both instants parse with an explicit offset, clinician exists in tenant) → `422 INVALID_WINDOW` / `404 UNKNOWN_CLINICIAN`.
3. Idempotency: look up `(tenantId, sourceOwner, idempotencyKey)`. If found: same `requestHash` → `200` with the current hold view (even if already CONFIRMED/RELEASED/EXPIRED — replay returns state, never re-grants); different hash → `409 IDEMPOTENCY_REUSED`.
4. Conflict check inside the lock:
   - native `Appointment` rows for `(tenantId, clinicianId)` with status in `SCHEDULED, CONFIRMED, CHECKED_IN` and `effectiveStart < endsAt AND effectiveEnd > startsAt` (null end = `effectiveAppointmentEnd`, as today) → `409 CLINICIAN_BUSY`;
   - `ClinicianTimeHold` rows with `tenantId, clinicianId`, `status='CONFIRMED'` OR (`status='HELD'` AND `leaseExpiresAt > clock_timestamp()`), and `startsAt < new.endsAt AND endsAt > new.startsAt` → `409 CLINICIAN_BUSY`.
5. Insert `HELD` with `leaseExpiresAt = clock_timestamp() + least(leaseSeconds, 120)`, `fence = nextval(...)`, `requestHash`. Return `{ holdId, status: "HELD", fence, startsAt, endsAt, leaseExpiresAt }`.

The overlap predicate is the legacy one: half-open `[startsAt, endsAt)`, so touching edges do not conflict (`existing.startsAt < newEndsAt AND existing.endsAt > newStartsAt`; `shift-overlap.integration.test.ts` pins `at(20)` allowed after an `[8,20)` shift).

### 5.2 `confirm` — `POST /holds/:id/confirm` `{ fence }` → 200

Transaction under the same per-clinician lock, then `SELECT … FOR UPDATE` on the hold row:
- validate tenant, `sourceOwner`, `fence` (`409 STALE_FENCE`), `status` (`409 HOLD_NOT_HELD` if terminal), `leaseExpiresAt > clock_timestamp()` (`410 HOLD_EXPIRED`);
- idempotent replay: if already `CONFIRMED` with the same fence → `200` returning the **original** `permitExpiresAt` (confirm never extends a permit);
- re-run the conflict check of 5.1 step 4 (nothing can have slipped through the lock, but this is defence in depth and produces a precise conflict);
- `UPDATE … SET status='CONFIRMED', evidence='DECLARED', confirmedAt=clock_timestamp(), permitExpiresAt=clock_timestamp()+least(permitTtlSeconds,60), version=version+1 WHERE id=? AND status='HELD' AND fence=?`;
- return `{ holdId, status:"CONFIRMED", fence, permitExpiresAt, evidence:"DECLARED", startedAt/endsAt }`.

From this response until release, the window is blocked for every other hold and every native appointment.

### 5.3 Foreign local write (Nursing owner, in its own database transaction)

The Nursing owner writes the `ShiftBooking` **only after a successful confirm**, in one local transaction:
1. `SELECT clock_timestamp() < $permitExpiresAt::timestamptz AS ok` (or fold the predicate into the insert/guard); if false → do not insert; call `release(holdId, fence, "ABORTED")` if still reachable, else leave it to lease expiry/reconciler; return a retryable conflict.
2. Insert `ShiftBooking` with `id = resourceRef`, `status="BOOKED"`, `startsAt`/`endsAt` equal to the instants sent to CTA, the same duration hours; optionally persist `capacityHoldId`/`capacityFence` (additive nullable columns in the Nursing owner schema, traceability only). Append the `ShiftBookingBooked` outbox row in the same local transaction.
3. On any local failure/rollback → `POST /holds/:id/release { fence, reason: "ABORTED" }`. If that call fails, the CONFIRMED DECLARED row blocks until the reconciler proves absence (over-block, never double-book).
4. After local commit → `POST /holds/:id/settle { fence }`; a lost settle response is retried with the same idempotency semantics; the reconciler also observes the record.

Why confirm-before-write instead of hold → write → confirm: with write-first, a process that crashes (or pauses) after committing its local row and before confirm leaves an existing `ShiftBooking` whose hold lease expires and is resold. Confirm-first means the capacity is blocked **before** the foreign row can exist; the only crash residue is a blocked window with no row, which is safe and repairable by a probe. The local `permitExpiresAt` guard makes a resumed-after-release writer fail closed.

### 5.4 `settle` — `POST /holds/:id/settle` `{ fence }` → 200

`CONFIRMED` + matching fence → set `evidence='OBSERVED'`, `settledAt=clock_timestamp()` (idempotent if already OBSERVED). If the row was released/expired meanwhile: `409 HOLD_NOT_CONFIRMED` (caller alerts; this should be impossible for a compliant write because release only happens after `permitExpiresAt + quarantine` or on explicit owner action). No `settle` is required for safety; it only lets the CTA stop probing and record observation.

### 5.5 `release` — `POST /holds/:id/release` `{ fence, reason }` → 200

- `HELD` → `RELEASED` (caller abort before confirm; reason `ABORTED`).
- `CONFIRMED` → `RELEASED` on: owner cancel (`RESOURCE_CANCELLED`), owner completion (`RESOURCE_COMPLETED`), explicit operator action, or reconciler verified absence (`NOT_FOUND_PROBE`). A release of a `CONFIRMED` row by the resource owner is authenticated as that owner; other callers cannot release it (only the same `sourceOwner`/service identity).
- Replay on an already `RELEASED` row with the same fence returns `200` current view (idempotent); wrong fence → `409 STALE_FENCE`; already `EXPIRED` → `200` view with `EXPIRED` (no state change).
- Release is CAS `WHERE id=? AND fence=? AND status=?`; never a blind update.

### 5.6 Read operations

- `GET /holds/:id` → current view (for retries and diagnostics; the foreign owner needs it when a response was lost).
- `GET /holds?resourceRef=<ShiftBooking id>&kind=SHIFT` → the live/recent hold for a resource (recovery after lost responses).
- Native/Business helpers: `findClinicianTimeConflict(tx, tenantId, clinicianId, start, end, excludeAppointmentId?)` returns a typed conflict (`APPOINTMENT`/`HOLD`) or null; `assertClinicianTimeFree(tx, ...)` throws the caller's conflict; both must be called under the authority lock in the Business transaction.
- A read-only availability query for suggestions (`home-visit.service.ts:422`, `waitlist-autofill.service.ts:480`) is the same conflict query; on authority unavailability suggestions **skip the candidate** (degrade, never allow a write).

### 5.7 Reconciler and expiry sweep (CTA maintenance job, idempotent, multi-instance safe)

- **Lease expiry:** `UPDATE … SET status='EXPIRED', version=version+1 WHERE status='HELD' AND leaseExpiresAt <= clock_timestamp()` (bulk, periodic ≥ every 30 s; readers also filter by `leaseExpiresAt > clock_timestamp()` lazily so an unswept expired row never blocks). Only `HELD` rows; a `CONFIRMED` row is never touched by the time sweep.
- **Verified-absence probe:** for `CONFIRMED` rows with `evidence='DECLARED'` where `permitExpiresAt + quarantine <= clock_timestamp()` (proposed quarantine 180 s; configurable, ≥ clock-skew allowance + max commit latency): call Nursing's owner read `GET internal/nursing/shift-bookings/:id` (service auth; primary-consistent read).
  - record exists and is `BOOKED`/`IN_PROGRESS` → `evidence='OBSERVED'`, `settledAt=now` (stays blocking);
  - record exists and is `COMPLETED`/`CANCELLED` → `RELEASED`, reason `RESOURCE_INACTIVE`;
  - 404 → `RELEASED`, reason `NOT_FOUND_PROBE`, only after quarantine;
  - timeout/5xx/unauthorised → **keep CONFIRMED**, retry with exponential backoff, alert after 3 consecutive failures; never release on uncertainty.
- **Owner events (fast path):** Nursing emits an outbox event for `ShiftBookingBooked` (settle), `ShiftBookingCompleted`/`ShiftBookingCancelled` (release). CTA consumes idempotently: state+fence CAS; duplicates are ignored. If the event is delayed or lost, the probe/completion path is the backstop. Shift `checkIn` (BOOKED→IN_PROGRESS) does not release; `checkOut` (IN_PROGRESS→COMPLETED, `shift.service.ts:88-95`) releases; cancellation (status exists in the schema, no cancel method in `ShiftService` today — CODE-READ) releases when a cancel command is added.
- **Observed rows drift check (optional):** periodic re-probe of OBSERVED rows older than the shift end; a completed/cancelled record releases the row. Until then the legacy status rule is mirrored: only `BOOKED`/`IN_PROGRESS` blocks, `COMPLETED`/`CANCELLED` does not.

## 6. Sequence summaries

**(a) Private-duty shift booking (Nursing caller, cross-owner):**
`ShiftService.book` (after its own validations: feature/entitlement, 8/12/24 h, patient/nurse in tenant, dispatch guard, idempotency key for the booking command — D-V21-8) →
1. `port.hold({clinicianId, kind:"SHIFT", resourceRef: shiftId, startsAt, endsAt, idempotencyKey})` → `HELD, fence, leaseExpiresAt`
2. `port.confirm(holdId, fence)` → `CONFIRMED, permitExpiresAt`
3. Nursing local tx: DB-clock guard `now < permitExpiresAt`; `ShiftBooking.create({id: shiftId, status:"BOOKED", …})` + outbox; commit
4. `port.settle(holdId, fence)` → `OBSERVED`
5. On failure at 3: `port.release(holdId, fence, "ABORTED")`; public error as today (`NURSE_BUSY` for overlap, other validation errors unchanged).
6. Check-out → `ShiftBooking` CAS `IN_PROGRESS→COMPLETED`; outbox `ShiftBookingCompleted`; CTA releases (or probe later).

**(b) Reception appointment create (Business, native):** inside the existing `$transaction` (`appointments.service.ts:841+`), after `pg_advisory_xact_lock('appt-book:…')` (`:843`), call `assertClinicianTimeFree(tx, tenantId, clinicianId, start, end)` — checks native Appointment conflicts (existing `findSchedulingConflicts`) **and** CTA active foreign holds (`CONFIRMED` or unexpired `HELD`) — then `appointment.create` as today. No remote call, no change to public responses. The other native writers (rows 3,4,5,6,7 in matrix section 4.1) call the same guard at the same place they call `assertNoShiftOverlap`/`hasShiftOverlap` today.

**(c) Appointment cancel / reschedule:** cancel (`appointment.update` to CANCELLED) frees native availability because the Appointment row stops matching active statuses; no CTA row exists for native appointments. Reschedule of an existing appointment excludes its own id in the native conflict query (as today) and keeps blocking any CTA hold overlapping the new window; it does **not** need to release a CTA row. G1 is fixed by calling the guard in the reschedule path too.

**(d) Recovery after timeout:** caller retries the same `hold` with the same Idempotency-Key → same hold view; retries `confirm` with same fence → same `permitExpiresAt` (or `410` if lease expired → new attempt with new idempotency key); if it cannot tell whether confirm succeeded, it must **not** write the local resource until it reads `GET /holds/:id` and sees CONFIRMED with a valid permit; otherwise abort and release.

## 7. Failure and race analysis

| # | Race / failure | Mechanism | Outcome |
|---|---|---|---|
| R1 | Two `hold`s for overlapping windows of one clinician | per-clinician advisory xact lock; second sees first `HELD` (`leaseExpiresAt > now`); exclusion backstop | exactly one `HELD`; other `409 CLINICIAN_BUSY` |
| R2 | `hold` vs native appointment create overlapping | both take the same lock in Business DB; if appointment commits first → hold sees active Appointment → 409; if hold commits first → appointment guard sees active HELD lease | one wins; no double-book |
| R3 | Touching windows `[8,20)` and `[20,21)` | half-open predicate `existing.start < newEnd AND existing.end > newStart` | both allowed (same as legacy test) |
| R4 | Hold lease expires before confirm | confirm validates `leaseExpiresAt > clock_timestamp()` under lock and row `FOR UPDATE` | `410 HOLD_EXPIRED`; caller must not write; other callers may hold the window after expiry |
| R5 | Confirmed, local write rolled back/failed | caller calls `release`; if that is lost, row is `CONFIRMED DECLARED`, blocks until probe 404 after `permitExpiresAt + quarantine` → `RELEASED NOT_FOUND_PROBE` | over-block ≤ quarantine + probe interval; no double-book |
| R6 | Local write committed, `settle` response lost | probe finds record → `OBSERVED`; retry settle idempotent | block continues; no double-book |
| R7 | Caller pauses past `permitExpiresAt` before the local write | local DB-clock guard `now < permitExpiresAt` in the Nursing tx fails after resume → no write; CTA may release via probe | failed closed; compliant writer cannot create a late orphan |
| R8 | Reconciler releases NOT_FOUND, then a stale writer tries to write | release only after `permitExpiresAt + quarantine`; compliant local guard already refuses (R7); a writer bypassing the guard violates I4 and is out of contract | bounded by I8 (skew S + commit latency < Q) |
| R9 | Network retry of `hold` | idempotencyKey + requestHash unique; replay returns same row/state; different payload → `409 IDEMPOTENCY_REUSED` | no duplicate hold |
| R10 | Duplicate `confirm`/`settle`/`release` | state+fence CAS, replay returns current view; old fence after supersession → `409 STALE_FENCE` | idempotent |
| R11 | Shift completes/cancels; release event lost | outbox retries; probe sees `COMPLETED`/`CANCELLED` → release; until then blocked | safe over-block + alert |
| R12 | CTA unavailable | foreign `hold` gets typed `503 AUTHORITY_UNAVAILABLE`; Nursing writes nothing (fail closed). Native appointment path is local → unaffected; existing CONFIRMED hold rows are in the Business DB and still block | shift creation degraded; clinic bookings continue; no double-book |
| R13 | Probe reads a stale replica / uncommitted data | probe runs only after quarantine and uses the owner's primary-consistent read; something still not visible → keep CONFIRMED, retry | fail closed |
| R14 | Clock skew beyond assumption | quarantine margin; authority compares its DB clock; alert/refuse foreign confirm on detected skew beyond S | no silent unsafe release |
| R15 | Two tenants with the same clinician id | tenantId in lock key, unique keys, every predicate and the exclusion constraint | isolated |
| R16 | Stale legacy writer during migration uses old `appt-book` key | CTA keeps the same key string until all legacy paths are removed; new key only after | serialised during migration |

This is the honest limit: cross-database exactly-once is not available without a distributed transaction. The protocol reduces the cross-owner write to "authority blocks first, owner writes inside a bounded permit, authority releases only on proof of absence"; every crash window ends in an **over-block** (availability cost, self-healing) and never in a double-book for a compliant caller.

## 8. Timezone correctness

- **Instants, not local wall time.** Wire timestamps are RFC 3339 / ISO-8601 with an explicit offset or `Z`. A local date-time without offset is `422 INVALID_WINDOW` (no server-local interpretation). New columns are `timestamptz`; Prisma `DateTime` at existing columns is stored as UTC by convention — compare instants, never formatted strings.
- **Half-open `[startsAt, endsAt)`** everywhere; equality at the boundary is not an overlap. The legacy query and test (`startsAt < end AND endsAt > start`, `at(20)` allowed) are the reference.
- **Durations are elapsed time.** `ShiftService.book` already computes `end = start + durationHours * 3600_000` (`shift.service.ts:29`); 8/12/24 elapsed hours across a DST change is correct for a duty shift and is preserved. Do not rebuild the end from local clock fields. Appointment effective end keeps `effectiveAppointmentEnd()` (`common/appointment-scheduling.ts:16-19`).
- **Zones only at boundary calculations.** The weekly-hours cap uses `DateTime.fromJSDate(start).setZone(await clinicDayZone(...)).startOf("week")` (`shift.service.ts:52-53`); that stays a zone-aware boundary computation in the nursing local validation (not in CTA overlap). CTA compares instants only. No `new Date("YYYY-MM-DD")` or process `TZ` dependence in the protocol.
- **Clock source for deadlines:** authority `clock_timestamp()` (not `now()` transaction start, not app server time); caller's local guard uses its own DB `now()`/`clock_timestamp()` against `permitExpiresAt`; expiry windows are reported as instants; UI formats in the clinic zone (out of scope).
- **Tests:** windows expressed with `Z` and with `+04:00` (GST) that denote the same instant must collide; a DST spring-forward night for a zone with DST (e.g. 8 h shift starting before the jump) is 8 elapsed hours; local-date-time strings without offset are rejected; existing weekly-hours tests stay unchanged.

## 9. How each existing call site is replaced (P3 map) and rollout

| Current code | Today | Target under Option B |
|---|---|---|
| `appointments/appointments.service.ts:858` (create) | `assertNoShiftOverlap(tx,…)` | `assertClinicianTimeFree(tx,…)` Business-local, same lock, same tx; no remote call |
| `appointments/appointments.service.ts:1193-1198` (reschedule/edit) | **no shift check (G1)** | same local guard before `appointment.update`; fixes G1 |
| `scheduling/scheduling.service.ts:394` (series) | `assertNoShiftOverlap` per session | local guard per session under the same lock; G5 (no appointment clash check) remains a separate defect |
| `marketplace/marketplace-booking.service.ts:369` / `:718` | `assertNoShiftOverlap` | local guard inside the same tx/locks |
| `messaging/public-appointment-reschedule.controller.ts:53` | `assertNoShiftOverlap` | local guard; keeps the lock it gets through the guard |
| `home-visits/home-visit.service.ts:365` (assign) / `:422` (suggest) | `hasShiftOverlap` | local guard inside the tx / advisory conflict query for suggestions |
| `messaging/waitlist-autofill.service.ts:480` (accept) | `hasShiftOverlap` **outside** the tx (G2) | take the clinician lock and call the local guard **inside** the accept tx before `appointment.create` (`:347`); fixes G2 |
| `marketplace/slot-hold.service.ts:105-125` (hold) | no shift check (G3) | call the local conflict query before inserting the hold; fixes G3 (hold UX/TTL unchanged) |
| `nurse/shift.service.ts:45-56` (book) | reads Appointment + ShiftBooking in its own tx (G6) | `ClinicianTimeAuthorityPort`: hold → confirm → local write with permit guard → settle; release on failure; reverse Appointment read deleted |
| `nurse/shift.service.ts:88-95` (check-out) | COMPLETED transition | outbox release event to CTA; check-in keeps the block |
| `nurse/shift-overlap.contract.ts`, `hasShiftOverlap` | cross-owner owner functions | retired at P5; kept untouched until P3 |

Rollout (additive, reversible, no big bang; no deployment in this task):
- **Phase 0 (now):** docs/design only; coordinator decides D-V21-3, D-V21-8 and owner shape.
- **Phase 1 / P2 seams, single Business DB, behind a serve switch (default off):** contracts port types + errors; backend-components mock + HTTP adapter with typed 503; `ClinicianTimeHold` table + CTA service + guard behind the switch; Business mutators move to the local guard (behaviour identical to legacy when switch off); native appointment paths tested against the table. Shift booking still writes `ShiftBooking` in the Clinic DB through the legacy path (single writer).
- **Phase 2 / P3 cutover:** Nursing owner DB is authoritative for `ShiftBooking`: backfill CTA `CONFIRMED OBSERVED` rows for every existing `BOOKED`/`IN_PROGRESS` shift before enabling; add optional `capacityHoldId`/`capacityFence`; switch `ShiftService.book`/check-out to the port; make Clinic `ShiftBooking` read-only/stop writes (single writer); enable reconciler; remove the legacy cross-owner reads. Rollback before legacy retirement: switch the port path off only while `ShiftBooking` is still single-writer in one place and CTA rows mirror; after the move, rollback is forward (keep CTA authoritative) — rehearse both in the V21 P4 window, not here.
- **Phase 3 / P5:** delete `assertNoShiftOverlap`/`hasShiftOverlap` and the `appt-book` legacy-compat key; CTA guard and CTA table are the only path.

No launch-locked or MFA-gated flag is used as the switch; the serve switch is a configuration/env-style switch in the pattern of existing kill switches (entry in the flag catalogue is required by the rules before implementation; not done in this docs task). The 7 launch-locked flags and 44 flags in scope stay untouched.

## 10. Existing gaps found while re-validating the callers (CODE-READ, not runtime reproduced, not fixed here)

| ID | Finding | Why it matters for this design |
|---|---|---|
| G1 | Reception reschedule/edit (`appointments.service.ts:1193-1198`) checks appointment conflicts only; it never calls `assertNoShiftOverlap`. A desk move can put an appointment on a private-duty shift. | The migration must add the guard to **every** mutator of clinician time, not only the six current `assertNoShiftOverlap` callers. Confirm with the scheduling owner whether this is a defect by design or an omission. |
| G2 | Waitlist offer acceptance (`messaging/waitlist-autofill.service.ts:336-365`, `slotTaken` `:471-481`) evaluates appointment + shift availability outside its booking transaction and takes no `appt-book` lock; appointment created at `:347` after an offer CAS. | A real double-book race exists today between a waitlist accept and a shift booking or appointment create. The P3 guard must run inside the accept transaction. |
| G3 | Marketplace/direct `SlotHold` creation (`marketplace/slot-hold.service.ts:105-125`) takes `slot-hold:<clinicianId>` (no tenant in the key) and does not check shifts; holds can sit on a shift window until expiry/confirmation (`marketplace-booking.service.ts:369` refuses at booking). | Patient-side holds and clinician time are separate mechanisms today; closing G3 means calling the CTA conflict query when creating a hold, without merging `SlotHold` and `ClinicianTimeHold`. |
| G4 | Lock-key fragmentation: `appt-book:<tenant>:<clinician>` (appointments create/reschedule, home-visit assign, marketplace booking/reschedule, shift booking, shift-overlap contract), computed bigint `lockKey = f(clinicianId chars, start ms)` (marketplace booking/reschedule), `slot-hold:<clinicianId>` (no tenant), `mkt-cap:<clinician>:<day>` (`scheduling/slot.service.ts:439`), plus `mar:`, `form:`, `inv:`. | One clinician-time invariant relies on several lock domains that do not all intersect. CTA uses one namespace; the legacy `appt-book` string is kept during migration. |
| G5 | `scheduling.service.ts:389-409` `createSeries` takes the lock only through `assertNoShiftOverlap` per session and never checks appointment clashes. | Same as G1 for the series path; do not widen the guard into a new appointment-conflict check silently — record it as a defect for the owner. |
| G6 | `shift.service.ts:45-56` reads the Business `Appointment` table inside the Nursing transaction. | The reverse-direction half of the P3 blocker; the protocol removes it. |
| G7 | Read-only suggestion paths (`home-visit.service.ts:422`, `waitlist-autofill.service.ts:480`) call `hasShiftOverlap` with the root client. | Advisory only; on CTA outage they must skip the candidate, never weaken the write guard. |

None of G1-G7 was reproduced by running a test or a database; they are static readings at `8f995b791`. No code was changed in this task.

## 11. Tests and acceptance criteria for the later build (PROPOSED; nothing run)

Unit / contract (mock port + pure state machine):
- **T1 half-open boundaries:** `[8,20)` blocks `[10,11)`, `[19,21)`, allows `[20,21)` and `[7,8)`, other clinician, other tenant (mirrors `shift-overlap.integration.test.ts`).
- **T2 statuses:** native `Appointment` in `SCHEDULED/CONFIRMED/CHECKED_IN` blocks; `CANCELLED/NO_SHOW/COMPLETED` does not; `ShiftBooking` `BOOKED/IN_PROGRESS` blocks as CONFIRMED hold; `COMPLETED/CANCELLED` hold is released/not blocking. Null appointment end uses `effectiveAppointmentEnd`.
- **T3 idempotency:** `hold` replay same key/hash → same holdId/state; different hash → `409 IDEMPOTENCY_REUSED`; `confirm`/`settle`/`release` replays → same view; wrong fence → `409 STALE_FENCE`; confirm twice never extends `permitExpiresAt`.
- **T4 validation:** `endsAt <= startsAt`, duration > 24 h for SHIFT, unparsable or offset-less timestamps, missing ResourceRef, unknown clinician, wrong tenant → typed 4xx; other service identity cannot release a NURSING hold.
- **T5 timezone:** same instant written `Z` vs `+04:00` collides; DST night 8 h shift = 8 elapsed hours; offset-less local time rejected; weekly-hours boundary (existing nursing test) unchanged.

Database-backed (real Postgres, two connections; synthetic ids only):
- **T6 concurrency `hold`×N:** 20 parallel holds same clinician overlapping window → exactly 1 `HELD`, 19 `409 CLINICIAN_BUSY`; different clinicians all succeed; no deadlock; exclusion constraint rejects a raw conflicting insert.
- **T7 two-owner race:** parallel `ShiftService.book` (via CTA) and reception `appointments.create` for the same window, 100 iterations → exactly one commits (shift or appointment), the other `409` (`NURSE_BUSY`/`CLINICIAN_BUSY`), never both.
- **T8 lease expiry:** hold, wait past `leaseExpiresAt` → confirm returns `410 HOLD_EXPIRED`, no local row; a second hold on the window succeeds; expired HELD swept to `EXPIRED` and lazily ignored before sweep.
- **T9 permit expiry / resumed writer:** confirm, force local guard past `permitExpiresAt` → no ShiftBooking row; lock released; overlap allowed.
- **T10 crash after confirm before local write:** simulated by confirming and not writing → row blocks overlapping appointment until `permitExpiresAt + quarantine`, probe 404 → RELEASED, then appointment succeeds; before release the appointment is refused.
- **T11 crash after local commit before settle:** shift exists, probe observes → OBSERVED and keeps blocking; late settle replay 200; duplicate outbox events ignored.
- **T12 completion/cancel:** check-out to COMPLETED → outbox releases; overlapping appointment succeeds; lost event → probe releases; check-in keeps block.
- **T13 authority outage:** mock/HTTP port unreachable → `ShiftService.book` fails with typed 503 and writes no ShiftBooking; reception appointment create still succeeds (no remote dependency); an existing CONFIRMED shift row still blocks overlapping appointments.
- **T14 reconciler:** runs concurrently in two instances → each row updated once (CAS); probe 5xx keeps CONFIRMED and retries; alert after 3; never releases on error.
- **T15 crash/window matrix gate:** every R-row of section 7 has at least one test or is covered by a reasoned invariant; no test skipped.

Acceptance thresholds for P3 (numeric):
- 0 non-owner reads of `ShiftBooking`; 0 reads of `Appointment` inside Nursing owner code (`shift.service.ts:48` removed); 0 `assertNoShiftOverlap`/`hasShiftOverlap` references outside `nurse/` legacy folder; all 10 mutators in matrix section 4.1 guarded (including G1-G3 fixes decided by the owner).
- 100% of CTA requests in a 100-iteration T7 race end in exactly one winner; 0 double-book rows.
- 0 `ShiftBooking` rows with `BOOKED/IN_PROGRESS` outside CTA coverage after backfill (every legacy row has a `CONFIRMED OBSERVED` hold); 0 CTA rows whose resource probe disagrees with the owner after quarantine.
- Timezone suite T5 green; all legacy shift-overlap tests remain green (no skip, no weakened assertion); 44 flags unchanged and 7 launch-locked still OFF; no new naming exception.
- Evidence labels only; runtime results recorded separately from this design; risk 3-4 build needs an independent review by exact head (this docs/design task has no risk-3 code change).

## 12. Not done and open

- Not built, not tested at runtime, no database, no migration, no flag, no deploy. The whole note is DESIGN_READY, CODE-READ + MEASURED.
- D-V21-3 (authority owner: recommend Business scheduling CTA) is the gate; if the coordinator picks Option A, this note's state machine/API hold but the caller/authority roles swap and appointment booking becomes a remote client.
- D-V21-8 (idempotency key for the shift booking command) and D-V21-1 (owner shape/repo/database) are prerequisites for the P2/P3 build.
- G1-G7 are open CODE-READ gaps for the owning agents; G1-G3 would be fixed as part of the migration only after owner confirmation that they are defects and not intended behaviour.
- `ShiftBooking` has no cancel API today (only book → checkIn → checkOut → COMPLETED); release on cancellation is specified for when the owner adds that command; no code was touched.
- No runtime verification of the legacy tests was done here; the legacy facts cited are from reading source at `8f995b791` and the existing test file.
