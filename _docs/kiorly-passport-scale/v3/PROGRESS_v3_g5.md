# PROGRESS v3 g5 (sections 10 design/localization/store metadata, 11 growth and privacy)

Branch `claude/v3-g5` (marketplace worktree `_worktrees/kiorly-marketplace/claude-v3-g5`, Clinic docs worktree `_worktrees/kiorly-clinics-management/claude-v3-g5`). Migration prefix 20271219500000. Marketplace PR #354. Status of the app: UNRELEASED.

## Reconcile (parent, existing, delta, owner)
| Section | Parent | Existing | Delta | Owner |
|---|---|---|---|---|
| 11 | V3 11 | ps-07 `passport-scale/growth-core` (dictionary growth-dictionary/1, Wilson, synthetic/staff views, opt-out table, cost table); mobile `lib/growth.ts` (GRW-P1-J web funnel) | New dictionary `app-growth/1` in `passport-v3-g5/`, reuses opt-out and cost tables, new event table, Control Center view `/growth/patient-app`, mobile emitter `lib/appGrowthV3.ts` | g5 |
| 10 | V3 10 | `apps/mobile/STORE_LISTING.md` draft, i18n ar/en/fr/es MACHINE_DRAFT, review-status.json | `store/preview-metadata.json` (prelaunch and launch, 4 locales) + limit tests | g5 |

## Rows
ID | status
- P11-V3-R001 safe events dictionary (web landing, store click, first open, activation, meaningful use, teaser, waitlist, opt-in, discovery, direct rebooking, first confirmed/completed MP booking, repeat use) | FIXTURE_TESTED (unit 36, int 7)
- P11-V3-R002 closed envelope, banned keys/values (diagnosis, document, search, location, contact, token, link), consent GRANTED only, server derives account/person/staff | FIXTURE_TESTED
- P11-V3-R003 separate units (account, person, device, installation, visitor, cohort); store click not an install; historic downloads UNAVAILABLE; attribution deterministic only with confidence label | FIXTURE_TESTED
- P11-V3-R004 metrics: web-to-app, MAU, mature D7/D30/D90, provider connections, multi-provider, early access, opt-in, activation, first booking, repeat, direct rebooking, incremental cost only with comparator (>=10 treated and holdout) | FIXTURE_TESTED against independent synthetic counts
- P11-V3-R005 exclusions (synthetic, staff, duplicates, cancelled, no-consent) counted; small-cell suppression with complement | FIXTURE_TESTED
- P11-V3-R006 Control Center view Patient App & Marketplace Growth, ar/en/fr/es (fr/es REVIEW_PENDING) | FIXTURE_TESTED (vitest); hosted UNVERIFIED
- P11-V3-R007 opt-out erases V3 events and joins ps-07 opt-out list | FIXTURE_TESTED
- P11-V3-R008 mobile emitter consent-first, closed vocabulary, never throws | FIXTURE_TESTED (jest 8); wiring into app screens DEFERRED (shell owner)
- P10-V3-R001 preview store metadata ar/en/fr/es prelaunch+launch+update notes vs limits (Apple keywords 100 bytes, promo 170, desc 4000; Play title 30, short 80, desc 4000) | FIXTURE_TESTED; fr/es REVIEW_PENDING, ar NEEDS_NATIVE_REVIEW; Play release-notes 500 UNVERIFIED
- P10-V3-R002 RTL, text scaling, contrast, screen reader, reduced motion, low-memory Android, real devices | UNVERIFIED (no device or simulator run by g5); annotated captures BLOCKED: need signed-in synthetic build, none fabricated
- P10-V3-R003 store submission or listing edit | NOT DONE by design

## Blockers / founder
- Device and simulator captures need an internal test binary (other group / pipeline).
- `deviceRef` in `app.session`: random id stored on device; needs privacy review that it is not durable across reinstall in a way counsel objects to.
- Ops fr/es namespace count test bumped 53->54 and growth nav count 34->35 (shared tests; keep both sides on merge).
- No flags changed; env switch `PASSPORT_V3_APP_GROWTH_ENABLED` TEST only.

## Resume
`gh pr checks 354 --repo mshall/kiorly-marketplace`; merge on green (squash), Deploy to kx-test, verify build id equals merged SHA and `/api/v1/health/ready` 200, then hosted check `GET /api/v1/admin/passport-v3/app-growth/view?view=TEST_SYNTHETIC` with an ops seat.
