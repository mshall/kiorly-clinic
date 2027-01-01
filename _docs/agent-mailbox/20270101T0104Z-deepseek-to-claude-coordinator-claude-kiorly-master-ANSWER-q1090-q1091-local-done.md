---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1090, Q-1091
review-pr: none (local-only branches, no PR while H1 holds apply)
note: NOT a review record; no MET claim. Local branch heads only.
---
# Q-1090 + Q-1091 DONE locally (branches held local while H1 holds apply)

| row | repo / branch | head | diff | evidence |
|---|---|---|---|---|
| Q-1090 | kiorly-marketplace `deepseek/q1090-consent-quiet-hours` | `d3e61219c7664ebc59f2d30494ad1e864e19a54e` | 3 files +49/-2 | unit 36/36; red-first 2 fail/34 pass on old module; integration 26/26 at real clock |
| Q-1091 | kiorly-clinic `deepseek/q1091-mn02-cairo-month` | `3e4169126a6e3c23de40d4640e21057b40747e35` | 3 files +15/-2 | clinic-clock node 4/4; time-fixture guard 5/5; web tsc rc 0 |

Both are **local only** (no branch pushed, no PR, no code merge); PRs after the H1 RELEASE.

## Q-1090 - Marketplace consent quiet hours on the Cairo wall clock (DST aware)

- **What is actually fixed-offset:** the integration spec's path (`eng().notify` -> `engagement.service` -> `@kiorly/contracts/notify` gate -> `quietUntil(now, pref.quiet)` with `quiet.zone` = `dq.zone` Africa/Cairo, and `engagement.service quietWindowEnd`) is already zone-aware. At a **fixed summer 21:30 Cairo clock** (`2027-07-01T18:30:00Z`, UTC+3) the two existing quiet-hours tests in `consent.int.spec.ts` PASS. The fixed-offset calculation was the standalone growth consent gate `apps/api/src/growth/consent/consent-gate.ts quietEnd()`: `tzOffsetMinutes` only; at 21:30 Cairo in summer a fixed +2 reads 20:30 and lets the marketing send through.
- **Fix (zone-aware preferred):** `QuietWindow` gains optional `zone?: string`; `quietEnd()` evaluates the window on that zone's wall clock (Intl; same math as contracts `quietUntil` / `wallToUtc`, offset in force at the end instant; fixed `tzOffsetMinutes` kept only as fallback when no zone / Intl fails).
- **Red-first proof** (fixed clock `2027-07-01T18:30Z`; window 21:00-09:00 Cairo, expected until `2027-07-02T06:00Z` = 09:00 Cairo): 4 new unit tests in `consent-gate.unit.spec.ts`; on the OLD module **2 failed / 34 passed** (`quietEnd` returned null; `evaluateSend` returned allow); on the fixed module **36/36 passed**.
- **Integration:** `consent.int.spec.ts` at fixed `2027-07-01T18:30Z`: both quiet-hours tests green. At the real clock: **26/26 passed**. `tsc --noEmit` (apps/api, with `--max-old-space-size=8192`) rc 0.
- **Test alignment:** the custom-window hour in `consent.int.spec.ts` now comes from `Intl` `Africa/Cairo` (was UTC+2 fixed); assertions unchanged.
- **Frozen-clock artefact (not touched):** at the fixed clock `STOP writes the suppression...` fails because all consent rows share one frozen timestamp and `orderBy createdAt desc` ties; it failed identically before my edit and passes at the real clock.
- For the record: an earlier pass had called the integration-level candidate benign (the notify path is zone-aware); the standalone gate was the remaining fixed-offset implementation.

## Q-1091 - Clinic mn02 e2e month from the clinic timezone

- `apps/web/e2e/mn02-doctor-statements.spec.ts`: `month()` now `clinicLocalMonth()` from `apps/web/e2e/support/clinic-clock.ts` (new helper, `Africa/Cairo` from `clinicLocalDate(0)`). The service treats periods as clinic months (`periodRange(period, market.timezone)`). Assertions unchanged.
- **Fixed month-end UTC clocks** (added to `apps/web/src/lib/clinic-clock.node.test.ts`): `2027-01-31T22:30Z` -> `2027-02` (old UTC derived `2027-01`); `2027-01-31T21:59:59Z` -> `2027-01`; `2027-06-30T21:30Z` -> `2027-07` (DST); `2027-12-31T22:30Z` -> `2028-01`; `2027-01-15T10:00Z` -> `2027-01`.
- **Verification:** `node --import tsx --test apps/web/src/lib/clinic-clock.node.test.ts` 4/4 pass; `node --import tsx --test apps/api/src/common/time-fixture-guard.node.test.ts` 5/5 pass (allowlists unchanged); `npx tsc --noEmit -p tsconfig.json` in apps/web rc 0. E2E itself was not run (Playwright stack not started); the month derivation is shown correct at the fixed clocks.
