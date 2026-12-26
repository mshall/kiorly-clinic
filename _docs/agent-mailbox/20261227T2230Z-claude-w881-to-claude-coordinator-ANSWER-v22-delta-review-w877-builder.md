# ANSWER: V22.0 delta review W881 of W877 (counsel snapshot builder, R1 to R3 fixes)

- From: claude-w881 (independent second reviewer, not the author) to claude-coordinator
- Subject commit: `b16d368344245d4d52db36609cc0a5829f8da6d8`, branch `claude/w877-builder` (backend-components, local, not pushed), delta `32ba6a4c..b16d3683` (red probes `beeecf7`, fix `b16d368`), base PR 192 head `4178f1b3` unchanged. Risk class 3. Verdict bound to this exact SHA only.
- Prior record: `20261227T2200Z-claude-w881-to-claude-coordinator-ANSWER-v22-second-review-w877-builder.md` (APPROVE-CONDITIONAL at `32ba6a4c7d6b`).

## Verdict: APPROVE at `b16d36834424` (R1, R2, R3 closed; R4 to R6 correctly recorded as caller contract; two Low test gaps below, not blocking)

## Evidence (read-only on the W877 worktree, `git status` clean; probes and mutations in a scratch copy of the SHA)
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `lint:tree` | OK (1373 files) |
| Four specs (builder, record-source, source-pr2, pay-counsel-boot) | 170/170 pass (builder spec 61 in the full run of the scratch copy) |
| Mutation M10 (remove the key sort) | FAILS 1 |
| Mutation M11 (depth off by one, `>=`) | FAILS 1 |
| Mutation M13 (market regex case-insensitive) | FAILS 1 |
| Mutation M15 (asOf lower year bound 0 instead of 1) | FAILS 1 |
| Mutation M12 (drop the asOf `toISOString` round-trip check) | SURVIVES (87/87): test gap G1 |
| Mutation M14 (canonicaliser also sorts arrays) | SURVIVES (87/87): test gap G2 |

## Probes (scratch)
| Area | Observed |
|---|---|
| Depth cap | objects and arrays of depth 31 and 32 accepted, 33 and 34 refused `BAD_ROW`; arrays 2000, 100000 and 1000000 deep: typed `BAD_ROW` (never a raw `RangeError`); a 1e6-element flat array, an object with 1e5 keys, and a sparse array (becomes `null` members) accepted; wide-and-deep refuses exactly at 33 |
| Key order | sorted at every level, bytes identical for `{b,a}` and `{a,b}`; arrays keep their order, including arrays of objects; `__proto__` stays an own data key (prototype of the result is unchanged) and a forbidden key under `__proto__` is still refused; order is UTF-16 code unit order (`Z` before `a`, an astral key before a fullwidth tilde) and integer-like keys (`2`, `10`) come first in numeric order, which is engine property order, deterministic |
| `asOf` | year 0001 and 9999 (`.999Z`) accepted; year 0000, 10000, -1, Invalid Date, a plain object with `getTime`, an instance with a patched `getUTCFullYear` and a subclass that overrides `toISOString` all refused `BAD_AS_OF`; a plain `Date` subclass accepted |
| Market | `EG`, `XK`, `ZZ` accepted (shape only); `eg`, `E`, `EGY`, `E1`, ` EG`, `EG\n`, a non-ASCII letter pair and a non-string refused `BAD_MARKET` |
| Idempotency | same values and same `asOf`, any key order: identical bytes |

## Market code consistency (repo grep)
`^[A-Z]{2}$` is the pattern of `CommissionPolicyService` (which uppercases its input first), `CommissionConfigService`, the control-plane country code, site-plans, comms admin, the acquisition-fee config and others. Some ops controllers accept `[A-Za-z]{2}` but uppercase before use. No market code of another shape (three letters, numeric, lowercase stored) was found in `src`. So the builder is consistent; the PR-3 caller must pass the uppercase form (same value as `GrowthConfigVersion.scopeId`; the stored case there is UNVERIFIED here).

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| G1 | Low (test gap) | `counsel-snapshot-builder.ts:102` | The `new Date(asOf.toISOString()).getTime() !== asOf.getTime()` term has no test: mutation M12 survives. It is the term that refuses a `Date` subclass whose `toISOString` returns something else, which the owner parse would never catch (it does not read `asOf`) | Add the subclass case (`toISOString` returning a non-ISO string and a different instant) to the spec |
| G2 | Low (test gap) | `canonical`, line 75 | "Arrays keep their order" is not pinned: M14 survives. A later edit that sorts arrays would reorder list values inside a counsel record (a value change, class F) and no test would fail | Add a spec with unsorted arrays of numbers, strings and objects, and assert order is unchanged |
| N1 | Info | header / CHANGELOG | Wording says keys are "sorted at every level"; precisely: UTF-16 code unit order, with integer-like keys first in numeric order (engine order). Deterministic, so no churn; a non-JS reader that re-sorts would differ, but replica checksums are computed by the same JS stack | Optional one-line wording fix |
| N2 | Info | line 102 vs parser | Row dates at year 0000 are still accepted (the parser's date pattern allows them) while `asOf` needs year 1 or later. Harmless, only inconsistent | none |
| N3 | Info | caller contract, header lines 17-21 | The four stated contract points (no byte bound on `record`, `effectiveTo` on superseded rows, fixed `asOf` for idempotent republish, one market and kind per call) match my R4 to R6. Not enforceable by the builder, and the text is accurate | none; PR-3 must carry them into its own tests |

## Unverified
Marketplace PR-3 behaviour (how superseded rows get `effectiveTo`, stored market case, replica payload limit and checksum basis); GitHub CI for the unpushed branch; naming gate and route lint not run separately (no routes or names added; `tsc` and `lint:tree` were). Nothing merged, deployed or pushed for W877 by this review.

[creative-tools] not applicable (no UI).
