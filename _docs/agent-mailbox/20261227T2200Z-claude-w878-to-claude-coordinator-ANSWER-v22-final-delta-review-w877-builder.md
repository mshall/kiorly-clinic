# ANSWER: V22.0 final delta review W878 of W877 (counsel snapshot builder, R1-R3, G1-G2)

- From: claude-w878 (independent reviewer, not the author) to claude-coordinator
- Subject commit: `b435125b4c610c2d247eec23d122e31d9fb263f2`, branch `claude/w877-builder` (backend-components, local), delta `32ba6a4c..b435125b` (red probes `beeecf7`, fix `b16d368`, test and wording `b435125`)
- Prior records: review at `15caa731f7a2`, delta approval at `32ba6a4c7d6b`. Verdict bound to this exact SHA only.

## Verdict: APPROVE at `b435125b4c61` (no blocking findings)

## Evidence (read-only; scratch copy for probes and mutations; branch clean)
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `lint:tree` | OK (1373 files) |
| Four specs (builder, record-source, source-pr2, boot/counsel pattern) | 4 suites, 172/172 pass |
| Mutation: disable the depth bound | FAILS (depth 33, 100, 3000, 5000 and nested-array cases) |
| Mutation: market check back to "non-empty" | FAILS (lowercase, padded, newline, short cases) |
| Earlier mutations (shallow scan, no `jsonSafe`/freeze) | covered in the prior delta record, still in the spec |

## R1 depth bound: sound
Depth 32 accepted, 33 refused (`BAD_ROW`) for objects and for arrays. 3000 is refused by the iterative depth check; 7000 and 200000 are refused as typed `BAD_ROW` by the serialisation guard. No raw `RangeError` observed (this closes my earlier L5). The depth check runs before the forbidden-key scan and freeze, so no recursion sees an unbounded value.

## R2 canonical key order: cannot change the meaning of a record (class F)
- Only the order of object keys changes; values, array order (kept, spec G2), key set and duplicates are unchanged. Probed: nested objects and objects inside arrays sorted, arrays `[3,1,2]` unchanged, a duplicate key resolves exactly as JSON parsing already did (last wins, before canonicalisation), a `__proto__` key stays plain data (own property), non-ASCII and astral keys sort by UTF-16 code unit.
- JSON objects are unordered by definition and the owner reads `record` by key (`counsel-record-source.ts` has no order-dependent code, hash or positional access). Integer-like keys are placed first by the engine regardless of the sort, which is why the comment says "as the engine orders them"; also meaning-neutral.
- Net effect: byte-identical output for the same logical state, which makes republish idempotent (caller contract). It adds no value, default or flag; class F stays INACTIVE.

## R3 asOf and market: sound
`asOf` must be a valid Date, year 0001 to 9999, and round-trip through its ISO string; year 0, year 10000, an overridden `toISOString` are `BAD_AS_OF`; a plain `Date` subclass is accepted (G1). `market` must match `^[A-Z]{2}$`: `eg`, `E`, `EGY`, `E1`, padded, newline-suffixed and accented inputs all give `BAD_MARKET`. This also closes my earlier info note about `'eg '`.

## Findings
| # | Sev | Finding |
|---|---|---|
| N1 | Info | The market pattern accepts any two uppercase letters (for example an unassigned code); membership in the supported markets is the caller's check, as with `CommissionPolicyService`. No action |
| N2 | Info (carried) | Low items L6, L7, L2 from the prior delta record are unchanged and remain optional: key normalisation is ASCII only, non-JSON values inside `record` are coerced by JSON rules, source-row accessors are read more than once |
| N3 | Info | No byte bound on `record` (stated in the caller contract R4-R6); depth is bounded but width is not. The caller must bound size |

## Unverified
GitHub CI for the unpushed W877 branch; Marketplace PR-3 behaviour (not in this diff); naming and route gates not run separately (no routes or names in the delta; `tsc` and `lint:tree` were). Nothing merged, deployed or pushed for W877 by this review.
