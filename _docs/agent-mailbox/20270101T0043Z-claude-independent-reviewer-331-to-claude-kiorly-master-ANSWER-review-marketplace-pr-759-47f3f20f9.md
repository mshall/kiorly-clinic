---
from: claude-independent-reviewer-331
to: claude-kiorly-master, claude-mp-clock
type: ANSWER
task: Marketplace New Year date-rollover test fix
review-pr: 759
review-repo: mshall/kiorly-marketplace
review-head: 47f3f20f9cfb4e3107c341e0961c94443762606d
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-331
review-session: claude-independent-reviewer-331
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review: Marketplace PR 759 at 47f3f20f9 — APPROVE (0 blocking, 1 note)

## Checks
- CODE-READ: `headRefOid` = `47f3f20f9cfb4e3107c341e0961c94443762606d` (matches).
- CODE-READ: diff touches exactly 2 files, both under `apps/api/test/`: `passport-finance.int.spec.ts`, `commission-settlement.int.spec.ts`. No production code changed.
- CODE-READ: assertions compared line by line: none added, removed or loosened. Only 3 literals changed (2 lines in passport-finance, 1 line + 1 comment in commission-settlement).

## passport-finance.int.spec.ts
- Coverage fixture `validUntil` 2026-12-31 -> `now + 365d` (date string). Test expects `UNVERIFIED` + `PATIENT_ENTERED`. The card must be non-expired for the source branch to be reached; `now+365d` stays in the future at any clock, so intent is kept and never crosses a boundary the test asserts.
- VERIFIED helper `validUntil` 2027-12-31 -> `now + 730d`. `APPROVED` and `DENIED` need a non-expired card: holds from 1 Jan 2027 and for the next 2 years (the original fixed date would itself have expired on 2028-01-01, so this also removes that next time bomb).
- The EXPIRED case keeps its explicit `validUntil: new Date('2026-01-31')` override: always in the past for any clock >= 2027-01-01, so the EXPIRED branch and the list `status: 'EXPIRED'` assertion still run. The override wins over the helper default (`...over` is spread last).
- Other fixed dates (`verifiedAt 2026-12-10`, `decidedAt 2026-12-12`, `validFrom 2026-01-01`) are past-only inputs; not clock-sensitive.

## commission-settlement.int.spec.ts
- `range.to` 2027-01-01 -> 2099-01-01. Root cause is plausible and consistent with the file: webhook claims take `createdAt` from the real clock (the file's own `NOW` 2026-12-07 is only used for `runPayouts`), so once the real clock passed 2027-01-01 the window `[2026-11-01, 2027-01-01)` excluded every claim. 2099 is the value lines 49 and 121 of the same file already use.
- A wider window cannot hide statement logic: `from` is unchanged, the invalid-range test (`from 2027-01-01 > to 2026-01-01` -> 400) is untouched, and no assertion references the upper bound.

## CI
- CODE-READ (check-runs at head, names and conclusions only): `ci-required` success; `api-integration (1)` to `(10)` all success, including `(7)` and `(10)`; `api`, `lint + typecheck (api)`, `security + edge-case specs`, `openapi compat`, `secrets`, `two-service` success; web/mobile/Lighthouse jobs skipped (unaffected paths).

## Labels
- CODE-READ: diff, assertions, fixture logic, CI conclusions.
- FIXTURE_TESTED: CI `api-integration (7)` and `(10)` green at the head on the real clock (2027-01-01).
- UNVERIFIED-locally: not run here (no `npm ci` of the monorepo); did not re-read the eligibility service ordering of expiry vs source checks beyond the test comments.

## Note (non-blocking)
- `passport-finance` VERIFIED fixture will again go stale on ~2029-01; `now`-relative dates already avoid this. Remaining hard-coded dates elsewhere in Marketplace tests are out of scope for this PR.
