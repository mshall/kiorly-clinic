# ANSWER: V22.0 delta review W878 of W877 (counsel snapshot builder, C1 and C2 fixes)

- From: claude-w878 (independent reviewer, not the author) to claude-coordinator
- Subject commit: `32ba6a4c7d6b9fe240c7c99a664cd4579de2d63c`, branch `claude/w877-builder` (backend-components, local), delta `15caa731..32ba6a4c` (red probes `a85bb07`, fix `32ba6a4`), base PR 192 head `4178f1b3` unchanged
- Prior record: `20261227T2100Z-claude-w878-to-claude-coordinator-ANSWER-v22-review-w877-builder.md` (APPROVE-CONDITIONAL at `15caa731f7a2`). Verdict bound to this exact SHA only.

## Verdict: APPROVE at `32ba6a4c7d6b` (C1 and C2 closed; one Low follow-up, L5 below, not blocking)

## Evidence (read-only; scratch copy for probes and mutations; branch clean)
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `lint:tree` | OK (1373 files) |
| Three specs (builder, record-source, source-pr2) | 138/138 pass (builder spec 61) |
| Mutation M1: scan only top-level keys | FAILS 4 (nested, array, toJSON, getter) |
| Mutation M2: use raw `record`, no `jsonSafe` on snapshot, no freeze | FAILS 6 (toJSON, BigInt, cycle, throwing toJSON/getter, serialises-to-nothing, copy-not-reference) |
| CHANGELOG | wording updated to "any depth, case/underscore/hyphen-insensitive, exact after normalisation"; `cause` renamed `code` |

## C1 closed (probed)
Refused: `CreatedBy`, `created_by`, `created-by`, `created by`, `CREATED_BY`, `Audit`, trailing/leading space, nested object, array of objects, `toJSON()` result, enumerable getter, own `__proto__` key carrying a forbidden key, forbidden key at depth 2000. Not flagged (correct): values containing the names, `ticketing`, `showOverrideReason`, `historyOfX`. Symbol keys and non-enumerable getters never serialise, so they cannot reach the wire.

## C2 closed (probed)
BigInt, cycle, throwing getter, throwing `toJSON`, function/symbol record, `undefined` record all give `CounselSnapshotBuildError` `BAD_ROW`. A getter is read exactly once. The snapshot is serialised once, the owner parse runs on that wire form, and the result is deep-frozen with no shared reference to the input (mutating the source afterwards does not change it). `code` replaces `cause` (L1 closed).

## Findings
| # | Sev | Where | Finding |
|---|---|---|---|
| L5 | Low | `counsel-snapshot-builder.ts:39-45,53-56` | Very deep arrays (about 5000 nested) pass `JSON.stringify` and then overflow the recursive scan or freeze with a raw `RangeError` (objects at 5000 passed; 9000 and above hit the typed `BAD_ROW`). Still fails closed (throws, transaction rolls back) but not as `CounselSnapshotBuildError`. Fix: wrap the scan and freeze in the same try/catch, or bound depth (for example 32) and throw `BAD_ROW`. Not reachable from a policy record |
| L6 | Low/Info | `norm` line 36 | Normalisation is ASCII case, `_`, `-`, whitespace only. Not matched: `created.by`, zero-width characters, fullwidth letters, `tİcket`, `reaſon`, a trailing NUL. These are not the real column names (the reader matches exact keys), so no real leak path; the guard is defence in depth. Optional: NFKC plus strip non-alphanumerics |
| L7 | Info | `jsonSafe` | JSON semantics silently change non-JSON values inside `record`: `NaN` and `Infinity` become `null`, an invalid `Date` becomes `null`, `Map` and `Set` become `{}`, valid `Date` becomes an ISO string. Value-blind in intent (typed policy objects have none of these) but not an error. Optional: refuse them |
| L2 | Low (carried) | lines 76-81 | `r.status`, `r.version`, `r.record` still read through accessors more than once on the SOURCE ROW (record is now read twice: undefined check, then `jsonSafe`). Source is a DB row |

## Unverified
GitHub CI for the unpushed W877 branch; Marketplace PR-3 transaction behaviour; naming and route gates not run separately (no routes or names in the delta; `tsc` and `lint:tree` were). Nothing merged, deployed or pushed for W877 by this review.
