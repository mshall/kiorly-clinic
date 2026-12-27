# ANSWER: independent exact-head review, backend-components PR 177 (0.76.0, P5b lists, VerticalBooking owner port)

review-head: 7cb995d346aeab5d83e6021554b021a950f09c43
review-verdict: CHANGES_REQUESTED

Reviewer: Claude independent reviewer (not the author), V22.0. Method: `gh pr diff 177` read in full (94 lines, 4 files), file tree at the head listed. Evidence label: CODE-READ. No suites run.

## Checks
| Check | Result |
|---|---|
| No export removed | PASS. All exported names remain; only array/object entries removed. |
| Additive only | FAIL (wording and semver, see F1). Entries removed from `MARKETPLACE_OWNED_DELEGATES` and `MARKETPLACE_OWNED_ACCESS_OPS`; the CHANGELOG itself says BREAKING. |
| Version and CHANGELOG | PASS. `package.json` 0.75.0 to 0.76.0, CHANGELOG 0.76.0 sits on top of 0.75.0 (main). Note: `package-lock.json` is at 0.31.0 at the head and the PR does not touch it (stale before this PR, not introduced here). |
| `own.json` | PASS. Not in the diff (exists at head, unchanged). The PROVIDER entry and `ZONE_READ_OWNER.VerticalBooking = 'PROVIDER'` are untouched. |
| Fail-closed and tests | PARTIAL (F2). |
| No DROP | PASS. No SQL, migration or drop statement anywhere in the diff. |
| `app-links.unit.spec.ts` | Not in the diff; `src/market/app-links*` untouched. Consistent with an unrelated sibling-checkout path issue; not run. |

## Findings
- F1 (`CHANGELOG.md:5-11` in the diff, new lines 9-11): the file header on line 7 says "additive unless a major bump says otherwise", but this entry is a minor bump marked BREAKING. Pre-1.0 so a minor is acceptable, but the header rule and the entry contradict. Fix: say explicitly in the entry that the 0.x line carries contract steps in a minor bump, or state that the header rule is relaxed for CONTRACT steps. Not blocking by itself.
- F2 (`src/common/ports/vertical-booking-owner.unit.spec.ts:19-24`): the new test only asserts list membership. The fail-closed claim (a client without the delegate fails at call time, not at boot, via `readOnlyView`) is asserted only in the CHANGELOG as CODE-READ. Request: add one test that calls the resolution for a delegate absent from the MARKETPLACE lists and expects a refusal (throw or empty-deny), and that `PROVIDER_OWNED_ACCESS_OPS` still has no write op for `verticalBooking` (the latter is already asserted at line 23, good).
- F3 (`src/common/ports/owner-reads.port.ts:40-41` in the diff): comment says the Marketplace table "is quarantined and dropped in its own database". That promises a drop that belongs to P5b behind the intensive validation gate; reword to "is removed in P5b after the gate" so the source does not read as an approved drop.
- F4 (`CHANGELOG.md` new line 13): release order (provider, this release, Marketplace pin) is stated, but there is no guard in the package that stops a Marketplace on the new pin from reading the table; fine as an ordering note, keep draft status until the gate passes.

## Verdict
CHANGES_REQUESTED, small: add the behavioural fail-closed test (F2), align the header wording (F1), reword F3. No blocker found on data safety: nothing drops or widens a write surface. Re-review the delta only.
