# P12-05 ReferenceCatalogue: static reader measurement and recommendation (W778, 27 Dec 2026)

Status: **DESIGN NOTE, docs only.** Nothing run, deployed, flagged or merged. No secret, no PHI. Public-safe.
Labels: STATIC (git grep on origin/main of each repo), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.
Inputs: task row P12-05 in `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`; W730 row 11 ("reference-catalogue (+5 staying readers)").
Revisions read: backend-components `800d4e0` (0.37.2), marketplace `0b860deb`, Clinic `b5a971899`.

## 1. Question

P12-05 assumes 5 readers of `ReferenceCatalogue` stay on the Marketplace process after the owner moves, so it adds a `ReplicaRecord` read adapter (shape S3). Is that true?

## 2. Measurement (STATIC)

| Search (fixed string) | Repo | Hits outside the `reference-catalogue` module | Hits inside |
|---|---|---|---|
| `referenceCatalogue.` (Prisma delegate) | backend-components `src` | **0** | 9 call sites: `reference-catalogue.service.ts` (6: `ensure` x3, `overview`, export switch, feed), `reference-import.service.ts` (3) |
| `"ReferenceCatalogue"` raw SQL | backend-components `src` | **0** (only `model-databases.json` row, `PLATFORM`) | 1 (`reference-import.service.ts` snapshot sequence read) |
| `ReferenceCatalogueService`, `reference-catalogue-public` | backend-components `src` | **0** (only the namespace export in `entry/core.ts`) | module wiring |
| same names, delegate and raw SQL | marketplace `apps`, `libs` (not `apps/ops`) | **0** (only `app.module.ts` imports `ReferenceCatalogueModule`) | none |
| delegate and raw SQL | Clinic `apps`, `scripts`, `packages`, `libs` | **0** | none |

The model is one row per catalogue kind (4 to 5 rows: licence, attribution, `exportAllowed`, `currentSnapshotSeq`, `itemCount`). The other products (pharmacy, lab) read catalogue content through the signed HTTP feed (`reference-feed.controller.ts`, contract `kiorly.reference-feed.v1`), not through the table.

**Result: the number of in-process readers outside the module is 0, not 5.** Every table read is inside the module that moves to the owner with the routes. The "+5 staying readers" figure in W730 row 11 is not supported by the source (label: STATIC; W730's list was not available to me, so a hidden reader by another access path, such as a view or a different repo, is UNVERIFIED).

## 3. Consequence for the shape

| Item | Was | Now (PROPOSAL) |
|---|---|---|
| Shape | S3 plus S5 | **S5 only** (route the 2 route groups to the owner) |
| P12-05 (replica publish and adapter) | needed, risk 2, size M | **not needed**; replica path would add a write hook and a count-parity health check for 0 readers |
| P12-06 | needs P12-05 | needs only P12-08; add: Marketplace process mounts neither `ReferenceCatalogueModule` nor the 3 reference controllers, and a 4-line checker that fails if any non-module code references the delegate (0 hits) |
| Fixed obligations that stay | | `/reference/v1/catalogues` (feed) and `/admin/reference-catalogues` answered by the owner; the ops console keeps calling the same admin path |

I did not open a code PR for P12-05: building a replica adapter with no reader would be dead code, and the task row's own test lines (reader parity on a fixture) have nothing to compare. No backend-components version bump is needed (0.38.0 stays PR 186's).

## 4. Check before closing P12-05 as "not needed" (UNVERIFIED items)

1. Ask W730 or the row owner for the 5 names. If a reader exists that the greps above cannot see (a reader in the Provider repo, a SQL view, a scheduled job), name its repo and file; then P12-05 stays, scoped to those readers.
2. Add the grep as a boundary test in P12-06 (owner of the route move) so a future reader fails CI instead of silently needing a replica.
3. Reviewer need if the decision stands: risk 2, one reviewer (documentation of a no-op); P12-06 keeps its own reviewer from the task list.

## 5. Decision needed

Class A (engineering, inside approved architecture): coordinator may mark P12-05 `NOT NEEDED (0 readers, STATIC)` and re-point P12-06 to S5. No founder question.
