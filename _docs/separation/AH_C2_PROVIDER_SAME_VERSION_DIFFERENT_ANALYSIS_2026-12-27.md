# Provider table: the 6 `SAME_VERSION_DIFFERENT` rows that stopped the TEST database rollback (analysis, 27 Dec 2026)

Author: claude-w600 (read-only analysis, no database touched, no side chosen). Answers REQUEST 2 of the W588 FYI. Public-safe: counts, column names and code paths only, no row values, no ids. Labels: CODE-READ (read from source at provider-services `5ddaa42`), MEASURED (taken from the cited W588 / W549 evidence), UNVERIFIED (needs the read-only rerun below).

## 1. What was measured (W588) and one correction
- `replay dry since=2026-12-25T21:46:29Z` exited 3: 6 `Provider` rows `SAME_VERSION_DIFFERENT`, every other class 0 on that table; nothing written (MEASURED).
- Correction (CODE-READ, `apps/api/prisma/schema.prisma` model `Provider`; W549 already recorded it in `docs/PROVIDER_GROUP_SYNC.md`): the `Provider` table has **no `updatedAt` column**. `classifyTable` in `scripts/provider-group-sync.mjs` therefore takes the "no version" path, and any difference that is not confined to `TOUCH_COLUMNS.Provider = [slotIndexedAt, syncedAt]` is reported as `SAME_VERSION_DIFFERENT`. So "same `updatedAt`" is not what happened: the tool had no version to compare, and it did not look at the real version marker, `sourceVersion` (the owner's ISO `updatedAt`, a string column).
- The dry run prints the key and the differing COLUMN NAMES per row. W588 recorded only the count, so which columns differ on the 6 rows is **UNVERIFIED**. Section 4 gives the read-only step that closes that, and the classes below are keyed on exactly that column set.

## 2. Who writes a `Provider` row (CODE-READ, provider-services)
| Writer | Columns it changes | Moves a version? | Trigger |
|---|---|---|---|
| Slot-index warmer `refreshSlotIndex` (`catalog.service.ts`, every 60 s, also on a search) | `nextSlotAt` and `slotIndexedAt`, together, in one `updateMany` (a transient failure writes `slotIndexedAt` alone) | no | clock: a row is stale when `slotIndexedAt` is null or older than the TTL or its slot is in the past |
| `invalidateSlots` (`catalog.service.ts`; called from `booking.service` alternatives, the catalogue webhook routes, and the sync) | `slotIndexedAt = null` | no | every confirm, release or change of a clinician's slots: the V1, V4 and V8 synthetic runs do this heavily |
| Owner sync `syncOnce` (`catalog.service.ts`, every 5 min) | the whole projection (`raw`, `sourceVersion`, names, fees-derived fields, `status`, `searchText`...) plus `syncedAt = now()` | `sourceVersion` | the owner's listing changed (cursor `updatedSince`) |
| Restriction `restrictListings` / `liftListings` (`listing-restrictions.ts`, operator action) | `status` LIVE to RESTRICTED and back, by tenant | no | credential-led restriction, with a `MarketplaceRestriction` row as the ledger |
| Full sync `syncOnce({full})` | `status` to DELISTED for listings the owner no longer returns | no | operator-triggered full sync |
No test driver script writes this table directly (searched `scripts/` and `.github/`); the synthetic runs reach it only through the service paths above.

## 3. The classes (keyed on the set of differing columns)
Direction reminder: on rollback `replay` reads the frozen Provider database (service stopped by R1) and writes into the Marketplace-side copy, so "the source side" is the Provider's current state.

| Class | Differing columns | What wrote them, and why the "same version" differs | Likelihood for the 6 rows |
|---|---|---|---|
| A. Derived index drift | subset of `nextSlotAt`, `slotIndexedAt`, `syncedAt`, and **at least one is `nextSlotAt`** | The warmer writes `nextSlotAt` and `slotIndexedAt` as a pair; `nextSlotAt` is not in `TOUCH_COLUMNS`, so a row whose next slot moved (after the V1/V4/V8 bookings invalidated and re-derived it, or just because time passed and the old slot is in the past) is a conflict while the same row differing only in the two stamps was a harmless `TOUCH` (7 rows in W549, 7 TOUCH in the W559 rollback). Cause: clock and ordering of the warmer against the copy, no content change by anyone. | HIGH (the only writer that runs continuously and that the synthetic runs move). UNVERIFIED until the columns are listed. |
| B. Local status divergence | `status` (alone or with class A columns) | `status` is written locally by the restriction ledger and the full sync, without a version (`sourceVersion` unchanged). The two copies can hold LIVE vs RESTRICTED or DELISTED for the same listing. Cause: a state change on one side, ordering unknown from the row. | LOW unless a restriction or full sync ran in the window (none recorded in W588). |
| C. Projection drift | any of the sync-written columns (`raw`, `sourceVersion`, names, fees-derived, `searchText`, `latitude`...) | Both sides sync from the same owner; if one side synced a later owner state, `sourceVersion` differs (a real version). If `sourceVersion` is equal yet content differs, the sync cannot have produced it. Note (CODE-READ): the sync skips an older owner row only when the specialty is also equal, so an older owner answer with a changed specialty can overwrite a newer row; a second writer or a replayed older answer would also show here. | LOW to MEDIUM. |
| D. Anything else | `market`, `raw` alone, or columns with equal `sourceVersion` and no writer above | `market` is never rewritten by the sync (founder decision A, a refused change is audited), `tenantId` and `clinicId` are identity columns (would be `IDENTITY_MISMATCH`, not this class). A difference here has no code writer: a manual or foreign write. | LOW. |

## 4. Closing the UNVERIFIED part, read-only
Rerun the same `replay dry since=2026-12-25T21:46:29Z` that W588 ran (it reads both databases, writes nothing) and bucket the 6 rows by their printed column names with the table above; also read `MarketplaceRestriction` row counts and `liftedAt` times for B and the sync cursor value in `KvState` for C (counts and times only). This needs a window owner with TEST read access; I did not do it (task scope: no database access).

## 5. Deterministic resolution rule per class, and whether choosing a side automatically is safe
| Class | Rule (deterministic, no human taste) | Automatic? |
|---|---|---|
| A | Treat `nextSlotAt` and `slotIndexedAt` as ONE unit (never take `nextSlotAt` alone, never per column). Take the unit from the side with the later non-null `slotIndexedAt`; if they are equal, or either is null, write NULL to both (forces a re-index within 60 s). `syncedAt`: the later stamp, as today. | **Yes, safe**: derived cache with no clinical, financial or identity meaning, self-healing, and the NULL fallback loses nothing. Needs a small tool change (extend the TOUCH rule to a unit rule, red-first tests); not made here. |
| B | Do not pick a side: recompute `status` from the owner facts: RESTRICTED iff an unlifted `MarketplaceRestriction` for the tenant exists, else the owner's listing status (what the next sync would write); DELISTED only when the owner no longer returns it. | **Yes only as a recomputation**, and only when the ledger decides it unambiguously. If the ledger and the two statuses disagree, or a restriction `liftedAt` falls inside the window, stop: operator decision. Fail-closed default meanwhile: the more restrictive status stays (patients are never booked against a restricted listing). |
| C | The strictly newer `sourceVersion` wins for the sync-written columns as a whole row; the index columns follow rule A and `status` follows rule B. Equal `sourceVersion` with different content: no rule. | **Yes when `sourceVersion` differs strictly**; **no** when equal (a writer that does not exist in code touched it). |
| D | None. | **No.** Owner of the Provider table decides, the evidence being the printed column names plus the audit log; never `market`, never tenant. |

Overall: whether it is safe to choose automatically depends only on the class, and a side is never chosen by guess. If the 6 rows are all class A (the most likely reading), the answer is yes, with the unit rule above. Any row in class B with a disagreeing ledger or class D stays for the human owner.

## 6. What does not need a decision
- Nothing has been written: R2 stopped before R3, the Provider was released again on the switched database, the baseline is intact (W588).
- A second possible dual writer (the Marketplace side still running its own sync against its copy) is UNVERIFIED; the printed column names of class C rows (`sourceVersion` equal or not) tell.

## 7. Next steps (owner of the Provider table, in order)
1. The read-only rerun of section 4 and the bucket table (counts per class, column names only).
2. If A only: implement the unit rule in `scripts/provider-group-sync.mjs` with red-first tests (equal stamps, either null, later stamp on each side, `nextSlotAt` alone must not win), rerun `replay dry` (expect conflicts 0), then the armed cut and drill step 9b.
3. If B, C or D present: bring only those rows (column names and counts) back to the coordinator; do not apply.

## 8. Measured bucket of the 6 rows (W603, 26 Dec 2026, read-only, TEST only; labels MEASURED, CODE-READ)
Result: **all 6 rows are class A** (derived index drift). Counts and column names only; no ids, no values.

### 8.1 What was run (read-only, verified from the code first)
- CODE-READ (provider-services `5ddaa42`, `scripts/provider-group-sync.mjs`): `replay` without `--apply` sets the source session `default_transaction_read_only = on`, reads the target with SELECT only (`describe`, `readRows`, `seqPos`), and returns at the dry-run branch before the `BEGIN` of the apply branch. Neither database is written. The same holds for `verify`.
- Correction to section 4 (MEASURED): the tool prints the differing column names per row, but the T-11 documents pipe the tool output through a jq filter that deletes every `rows` list (counts and non-row keys stay). So `replay dry` through `kiorly-test-provider-split-replay` can never show per-row columns, which is why W588 recorded only counts. The path that does show column names without a new document: `kiorly-test-provider-split-run action=verify-equal` prints, for a non-kernel table such as `Provider`, the key `columns` = the union of the differing column names over all rows of the table.
- Window (T-11 existing role, session `kx-psplit-w603`, no role created, nothing to delete): freeze apply (the replay document refuses while the Provider runs, exit 8), `replay dry since=2026-12-25T21:46:29Z` and `run verify-equal` (migrate image `1893cae0`) while frozen, then the Provider was released again on the switched database. Done twice (second time to measure on a frozen state, see 8.2).

### 8.2 Evidence
| Item | Result |
|---|---|
| `replay dry` frozen, run 1 (SSM `613a87a3`) and run 2 (SSM `050cc627`) | identical to W588: exit 3 `CONFLICTS`; table `Provider`: `SAME_VERSION_DIFFERENT` 6, `TOUCH` 1, `SAME` 8 (15 rows); totals INSERT 1,247, UPDATE 3 to 4, TOUCH 1, SAME 9,890; no other conflict class; VerticalBooking 0 conflicts |
| `verify-equal`, Provider running, 1 min after release (SSM `a2438ff6`) | `Provider` `DIFFERENT`, 15 vs 15 rows, 0 missing, 0 extra, `columns` = `nextSlotAt`, `slotIndexedAt`, `syncedAt` |
| `verify-equal`, Provider frozen (SSM `e26b5ed0`) | same: `Provider` `DIFFERENT`, 15 vs 15, columns = `nextSlotAt`, `slotIndexedAt`, `syncedAt` |

### 8.3 The bucket table (6 rows)
| Class | Rows | Differing column names | Basis |
|---|---|---|---|
| A. Derived index drift (`nextSlotAt`, `slotIndexedAt`, `syncedAt`) | **6** | `nextSlotAt` (every row), plus `slotIndexedAt` and or `syncedAt` | set argument below |
| B. `status` | 0 | none | `status` is in no row's differing set |
| C. Projection columns (`raw`, `sourceVersion`, names, fees-derived, `searchText`, `latitude`...) | 0 | none | none of them is in any row's differing set |
| D. Other (`market`, identity columns) | 0 | none | same |
Set argument (CODE-READ `classifyTable` plus MEASURED union): a row whose differing columns are all inside `TOUCH_COLUMNS.Provider = [slotIndexedAt, syncedAt]` is `TOUCH`, not `SAME_VERSION_DIFFERENT`. The 6 conflict rows therefore each differ in at least one column outside that pair. The union of differing columns over the whole table is exactly {`nextSlotAt`, `slotIndexedAt`, `syncedAt`}, so that column can only be `nextSlotAt`, for every one of the 6 rows, and no row differs in `status`, a projection column or an identity column. This is the bucket by the key `columns` union; the exact per-row column set (for example whether a row also differs in `slotIndexedAt`) is UNVERIFIED, and it does not change the class.
Limit: B-class data (`MarketplaceRestriction` rows and `liftedAt` times) and the sync cursor in `KvState` (the optional reads of section 4) were not read; with no `status` and no projection column in the union they are not needed to classify these rows.

### 8.4 Consequence
Section 5 rule A applies to all 6 rows and choosing automatically is safe (derived cache, self-healing). Small tool change in `scripts/provider-group-sync.mjs` (provider-services): replace the per-column `TOUCH_COLUMNS.Provider = [slotIndexedAt, syncedAt]` rule by a unit rule: a new constant (for example `UNIT_COLUMNS = { Provider: [['nextSlotAt', 'slotIndexedAt']] }`) so a difference confined to `nextSlotAt`, `slotIndexedAt` and `syncedAt` is `TOUCH` for the table without a version; the pair moves as ONE unit (later non-null `slotIndexedAt` wins both values; equal or either null: write NULL to both), `syncedAt` keeps the later stamp, and the apply SQL must write the unit in one statement (today a TOUCH writes only the stamp columns). Red-first tests (names for the implementer): `Provider nextSlotAt and slotIndexedAt differ, no other column: TOUCH, later slotIndexedAt side wins as a unit`; `Provider nextSlotAt differs with equal slotIndexedAt: NULL pair`; `Provider either slotIndexedAt null: NULL pair`; `Provider nextSlotAt alone is never taken per column`; `Provider nextSlotAt plus status differing stays SAME_VERSION_DIFFERENT`; `Provider nextSlotAt plus sourceVersion differing stays SAME_VERSION_DIFFERENT`; `apply writes the unit in one statement and a second run is UP_TO_DATE`; `mutation: swapping the winning side or taking nextSlotAt per column fails a test`. The reconciliation itself is owned by the DeepSeek lane, not done here.
