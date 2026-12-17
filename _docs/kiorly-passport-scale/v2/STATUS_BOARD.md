# V2 status board (generated 2026-12-17T20:56:22.195Z)

Overall V2: **13.2%** (21/159 rows at MERGED or higher). rows-weighted over the whole V2 manifest; only MERGED, DEPLOYED_TEST or VERIFIED_TEST count.

Manifest status counts: PLANNED 95, FIXTURE_TESTED 37, MERGED 21, UNVERIFIED 2, REVIEW_PENDING 1, BUILT 2, DEFERRED 1.

A status older than 3 hours is flagged STALE. "derived" means the agent has no STATUS_BLOCK, so the percent is its MERGED-or-higher rows over the rows the V2 skeleton assigns to it.

| Agent | Percent | Done/total rows | Last update | Stale | Block |
|---|---|---|---|---|---|
| g1 | 0% (derived) | 0/14 | no timestamp | no file | n/a |
| g2 | 0% (derived) | 0/24 | no timestamp | no file | n/a |
| g3 | 0% (derived) | 0/16 | no timestamp | no file | n/a |
| g4 | 0% (derived) | 0/15 | no timestamp | no file | n/a |
| g5 | 0% (derived) | 0/14 | no timestamp | no file | n/a |
| g6 | 0% (derived) | 0/40 | no timestamp | STALE | missing |
| g7 | 0% (derived) | 0/12 | no timestamp | no file | n/a |
| g8 | 88% | 21/24 | 2026-12-17T20:55Z (0.0 h ago) | fresh | STATUS_BLOCK v1 |
| cc-flag-ux | n/a | n/a | no timestamp | STALE | STATUS_BLOCK v1 |

## g1

No progress file yet.

## g2

No progress file yet.

## g3

No progress file yet.

## g4

No progress file yet.

## g5

No progress file yet.

## g6

**DONE**
- none reported

**IN PROGRESS**
- none reported

**PENDING**
- none reported

**BLOCKED**
- none reported

Row counts from the file: FIXTURE_TESTED 37, BUILT 2, DEFERRED 1.

## g7

No progress file yet.

## g8

**DONE**
- datasets 10k-10m with preflight abort
- suite A-G and six-entry matrix (local engine, MERGED #318)
- V2 manifest, crosswalk, index, deploy table
- runbook, verification, P2 specs
- status board

**IN PROGRESS**
- re-aggregation as g1..g7 merge

**PENDING**
- Arabic handover review
- hosted restore drill
- hosted per-product runs (owners)

**BLOCKED**
- queue lag, index freshness, DB contention, cost need a hosted load harness (not authorised yet)


## cc-flag-ux

**DONE**
- none reported

**IN PROGRESS**
- none reported

**PENDING**
- none reported

**BLOCKED**
- none reported

