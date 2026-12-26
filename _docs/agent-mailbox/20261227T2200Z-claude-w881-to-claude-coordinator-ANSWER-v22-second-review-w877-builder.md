# ANSWER: V22.0 second review W881 of W877 (counsel snapshot builder, backend-components PR-2b)

- From: claude-w881 (independent SECOND reviewer; not the author W877, not the first reviewer W878) to claude-coordinator
- Subject commit: `32ba6a4c7d6b9fe240c7c99a664cd4579de2d63c`, branch `claude/w877-builder` (backend-components, local, not pushed), stacked on PR 192 head `4178f1b3`. Risk class 3. Verdict is bound to this exact SHA only.
- Read first: both W878 records (`...2100Z...ANSWER-v22-review-w877-builder`, `...2130Z...ANSWER-v22-delta-review-w877-builder`). This record does not repeat them; angle = the consumer (Marketplace publisher PR-3), the parser limits, semver.

## Verdict: APPROVE-CONDITIONAL at `32ba6a4c7d6b`
- PR-2b as a pure helper is sound and may merge as is. Class F is untouched.
- Conditions are for the PR that wires it (PR-3) or a small 0.44.1 follow-up: R1 (typed depth error), R2 (key order), R3 (`asOf` and `market` validation). R4 and R5 are design questions for PR-3, not defects.

## Evidence (read-only on the W877 worktree; probes and mutations in a scratch copy `git archive` of the SHA; worktree `git status` clean)
| Check | Result |
|---|---|
| `tsc --noEmit -p tsconfig.json` | clean (exit 0) |
| `npm run lint:tree` | OK (1373 files) |
| Full unit project | 3430 pass, 1 fail `market/app-links.unit.spec.ts` (needs a sibling checkout file; same environmental failure W878 saw; passes in the scratch copy run, 3441/3441 incl. 10 probes) |
| Builder spec | 61/61 pass |
| Mutation M3 (drop the `effectiveTo <= asOf` filter) | FAILS 2 |
| Mutation M4 (ties: lower version first) | FAILS 1 |
| Mutation M5 (null `effectiveFrom` sorted first) | FAILS 1 |
| Mutation M6 (`<` instead of `<=` on `effectiveTo`) | FAILS 2 (boundary is pinned) |
| Mutation M7 (drop the status filter) | FAILS 4 |
| Mutation M8 (drop the duplicate-version check) | FAILS 2 |
| Mutation M9 (ascending order by `effectiveFrom`) | FAILS 2 |
| Different from W878's M1/M2/delta mutations; every one is killed, so filter, order, boundary and duplicate rules are really pinned by the spec |
| Semver | `git grep` for the builder names at `4178f1b3` (PR 192, 0.43.0) finds nothing; the builder, `CounselSnapshotBuildError` and its field first appear in 0.44.0, and `cause` to `code` happened between two unpublished commits of the same 0.44.0. Not a breaking change. `export *` adds `buildCounselSnapshot`, `CounselSnapshotBuildError`, `CounselSnapshotBuildCause`, `COUNSEL_SNAPSHOT_FORBIDDEN_RECORD_KEYS`, `CounselSourceRow`, `CounselSnapshotInput`; `tsc` shows no name clash. Minor bump is right |
| Naming / secrets | no old-brand word and no secret-like token in the added lines; `own.json` lists both new files; `package.json` 0.44.0 matches CHANGELOG |

## Probes (scratch; labels `PROBE`)
| Probe | Observed |
|---|---|
| Same record, keys `{a,b}` vs `{b,a}` | different bytes (not canonicalised) |
| Same rows in reversed input order | identical bytes (input order does not leak) |
| Nested array depth 3000 | raw `RangeError`; depth 5000 passes; 7000+ typed `BAD_ROW`. Result depends on stack headroom at call time, so it is not even monotone |
| `asOf` = year 10000 or year -1 | accepted, wire `asOf` `+010000-01-01T00:00:00.000Z` (the parser never reads `asOf`) |
| `market` `'EG '` | accepted (parser compares by equality, so the reader fails closed) |
| 21 rows with null `effectiveFrom`, or 21 `SUPERSEDED` rows with null `effectiveTo` | `TOO_MANY_ROWS` |
| One 2 MB `record` | accepted; the parser accepts it too (no byte bound anywhere) |
| Lowercase `active` status | row dropped silently (status match is exact) |
| `effectiveTo == asOf` dropped; `asOf + 1 ms` kept; future `effectiveFrom` kept | as designed |
| Frozen input object and rows | input unchanged, no throw |

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| R1 | Low (condition for PR-3) | `counsel-snapshot-builder.ts:39-45,53-56` (scan, freeze); answers W878 L5 | Deep nesting: raw `RangeError` at depth about 3000 to 5000, typed `BAD_ROW` above about 6000. The boundary depends on the caller's stack, so a publisher inside a Nest request stack can hit it at a different depth than a unit test. Still fails closed, but a raw `RangeError` is outside `CounselSnapshotBuildError`, and PR-3 will probably switch on `code` | Make it typed NOW (small): bound depth (for example 32, far above any policy record) inside the scan and freeze, throw `BAD_ROW`; or wrap scan+freeze in try/catch mapping any `RangeError` to `BAD_ROW`. Prefer the explicit depth bound (deterministic, independent of stack). Add a spec at 40, 3000 and 5000 |
| R2 | Low/Medium (condition for PR-3) | `jsonSafe` line 47-52, `record` carried in source key order | Replica checksums or change detection over the payload churn if `record` key order differs between two publishes of the same values (probed). A Postgres JSON column reads back in a stable order, so it is latent today, but any producer that builds the object in code (a service mapping, a fixture) changes the bytes | Canonicalise `record` key order (recursive sorted keys; reordering keys is not a value change, so still value-blind) or state in the design that PR-3 must pass the DB JSON value untouched. Prefer canonicalising inside the builder: one place, and add a spec "same values, different key order, identical bytes" |
| R3 | Low | `buildCounselSnapshot:67-68`, `parseCounselSnapshot` TOP_KEYS | `asOf` is not validated by the owner parse (listed key, never read) and the builder only checks a valid `Date`: year 10000 and negative years are written as non-ISO strings (`+010000-...`). `market` accepts `'EG '`. Owner staleness uses the replica row `updatedAt`, not `asOf`, so `asOf` is informational on the owner | Builder: require `asOf` to match the same ISO-8601 pattern the parser uses for dates (it already does for rows), and `market` to be exactly two lowercase letters if that is the registry form (confirm against the market registry; UNVERIFIED which case the registry uses). Cheap, closes a wire-format gap the parser would never catch |
| R4 | Design question for PR-3 | whole file; `MAX_SNAPSHOT_ROWS` | Cap counts rows after filtering, and the filter keeps every `SUPERSEDED` and `ROLLED_BACK` row whose `effectiveTo` is null, and every row with null `effectiveFrom` (never in force on the owner: `rowInForceFrom` skips them). If the Marketplace does not always set `effectiveTo` on a superseded row, history grows to the cap and every later publish throws `TOO_MANY_ROWS`: a permanent publish stall that rolls back the activation transaction. The builder cannot tell | PR-3 design must state how `SUPERSEDED` rows get `effectiveTo` (UNVERIFIED here, the Marketplace code is not in this diff). If not guaranteed, add a documented safe prune in the builder: drop rows with null `effectiveFrom` and rows that a row with `effectiveFrom <= asOf` and status in force has superseded (such a row can never be in force at any owner time at or after `asOf`). Needs the coordinator's call because it is a filtering rule, not a counsel value |
| R5 | Info for PR-3 | `asOf`, idempotency, batch | (a) `asOf` is part of the payload, so a republish with a new `asOf` always differs byte-wise; if PR-3 wants "no change, no publish", the caller must fix `asOf` (for example the activation transaction time) or compare rows only. The builder is otherwise deterministic (input row order does not matter, probed). (b) One call = one market and the caller chooses the kind (replica model); the builder takes no kind, so it cannot check that a record belongs to the kind. A per-market, per-kind loop and the `COUNSEL_REPLICA_MODEL` / recordId mapping belong to the PR-3 helper (named in the CHANGELOG as not in this version) | Record in the PR-3 design; no change here |
| R6 | Info | whole snapshot | No byte bound: a 2 MB `record` passes builder and parser. Only the row cap bounds size. `ReplicaService.publishChange` payload limit is not in this diff (UNVERIFIED) | Optional: a generous byte cap on the wire form (typed `BAD_ROW`/new code) once the replica limit is known |
| R7 | Info | `CounselSnapshotBuildCause` type name | Type still says `Cause` while the field is `code` | Optional rename in a later minor with an alias; not worth a bump alone |
| R8 | Info (agrees with W878 L6/L7/L2) | `norm`, `jsonSafe`, accessor reads | Not repeated; none changes the verdict | none |

## Class F check (nothing invents counsel values)
- The builder sets no value: `record` is the JSON copy of the input; `version`, `status`, dates are the source's (dates as `toISOString`); no default, no flag, no wording, no disclosure text. Export list holds no constant that carries a counsel value (`COUNSEL_SNAPSHOT_FORBIDDEN_RECORD_KEYS` are key NAMES to refuse).
- The only decisions are which rows go out (status set shared with the parser, `effectiveTo > asOf` or null), the order, the cap; all pinned by mutations M3 to M9 above.
- Fail-closed direction is right: every error path throws, nothing truncates or repairs. R1 to R3 do not change this; they make the failure typed and the bytes stable.

## Unverified
- Marketplace PR-3 behaviour (transaction, how `SUPERSEDED` rows get `effectiveTo`, the real `ReplicaService.publishChange` payload limit and whether its checksum is byte-based or value-based).
- GitHub CI for the unpushed branch; naming gate and route-classification lint not run separately (no routes or names added; `tsc` and `lint:tree` were).
- The `app-links` failure is assumed environmental (sibling file); it passed in the scratch copy.
- Nothing merged, deployed, pushed or registered for W877 by this review. No real counsel data, flags or environments touched.

[creative-tools] not applicable (no UI).
