<!-- STATUS_BLOCK v1 -->
Agent: V3 g3 | Updated: 2026-12-18T13:00Z | Overall: FIXTURE_TESTED (9 rows), none hosted
DONE (merged/deployed/verified): - MERGED marketplace PR #353 as bfb37c7c (18 Dec); DEPLOYED_TEST in build 42dbdee3 (contains bfb37c7c, Deploy to kx-test run 50328068595); api readiness 200; app-control routes answer 401 unauthenticated (exist, guarded)
IN PROGRESS: - none
PENDING: - hosted journey with an admin session; web/mobile consumers of the config endpoint (g1, g2); ops UI page for versions and preview (DEFERRED)
BLOCKED: - hosted preview/approve/kill journey needs an admin session (MFA step-up gate belongs to the founder); no real device or signed build exists to prove a native client reads the config
<!-- /STATUS_BLOCK -->

# PASSPORT V3 g3 progress (sections 07 and 08)

Marketplace worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/claude-v3-g3 (branch claude/v3-g3, PR mshall/kiorly-marketplace#353). Clinic docs worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/claude-v3-g3 (branch claude/v3-g3). Migration prefix 20271219300000 (used once).
Resume: `cd /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/claude-v3-g3 && git fetch && git merge origin/main && npm run openapi:export -w apps/api && npm run naming:inventory && node scripts/naming-gate.mjs && gh pr checks 353 --repo mshall/kiorly-marketplace`.

## Reconciliation (parent, existing, delta, owner)
| Section | Parent | Existing | Delta (g3) | Owner |
|---|---|---|---|---|
| 07 | V2 s18 modes (`passport-v2-g5/shadow-core`), ps-07 launch scopes (`passport-scale/launch-core`), `control-plane` flags | 8 market modes mapped to launch states, most-restrictive resolution, kill switch for launch scopes, flag evaluator with any-OFF-wins | New per-MODULE visibility (9 states) over the market mode as a ceiling, one decision table, versioned checksummed config with safe default and uncertainty handling, deterministic rollout by pseudonymous cohort key, synthetic preview, second approver for widening, kill, rollback, server recheck | g3 (one export line added to passport-v2-g5-public) |
| 08 | ps-05 `passport-care` (activation, listings, booking), ps-07 waitlist, V2 g4 catalogue and personas | marketplace standing and opt out in passport-care, atomic reserve and payment callback in passport-care booking | Per region AND service participation record (own choice, current terms, missing fields only, delegation recheck), Egyptian TEST overlay fixture, reservation source and agreement record, commission eligibility rule, checkout failure model, pause continuity reconciliation | g3 (decides; booking and payment owners persist) |

Not forked: no second calendar, ledger, identity or waitlist. Participation reuses `PatientProfile` and pseudonymises the account key. Market mode comes from ps-07 launch scopes; with no applicable scope the mode is DISABLED (commerce stops, teaser allowed).

## Truth statement
All results below are FIXTURE_TESTED: 47 pure unit tests and 9 integration tests against a private local Postgres 16 (container v3g3-pg, port 55793), plus the repository gates (typecheck, prisma validate, module boundaries, admin route classification, naming gate, OpenAPI regeneration, full API unit suite 437 of 438 suites before the boundary fix, 438 after). Nothing is deployed. No hosted journey ran. No native client reads this configuration yet. The Egyptian overlay is a TEST fixture only; no production state changed.

## Rows (short form, parsed by the manifest)
`P07-V3-R001 | FIXTURE_TESTED | apps/api/src/passport-v3-g3/visibility-core.ts, visibility-core.unit.spec.ts | nine visibilities, one decision table (DECISION_TABLE, GET admin/passport-v2/app-control/decision-table), market mode ceiling, DISABLED forbids commerce, SHADOW never exposes simulated supply`
`P07-V3-R002 | FIXTURE_TESTED | visibility-core.ts evaluateModule, tests scope, rollout, cross-market | env/country/governorate/city/district/vertical/service/platform/min build/cohort, deterministic percentage that only grows, strict then restrictions then rollout, most restrictive wins, cross-market denied, direct care independent`
`P07-V3-R003 | FIXTURE_TESTED | preview-core.ts, app-control.service.ts, test/passport-v3-g3.int.spec.ts | synthetic preview (3000 people plus 11 personas), impacted count, version diff, owner and reason, effective time, expiry cap 30 days, second approver when widening, kill switch at once, rollback as new version, append-only audit; hosted run with admin session NOT RUN`
`P07-V3-R004 | FIXTURE_TESTED | config-core.ts resolveConfig, config-core.unit.spec.ts | strict schema (unknown fields and code rejected), checksum, max age 15 min, missing, corrupt, expired, stale, conflicting, out-of-order, wrong env, not yet effective; safe default keeps core open and stops commerce`
`P07-V3-R005 | FIXTURE_TESTED | recheck(), POST me/passport-v2/app-control/recheck | server re-evaluates every sensitive action and link, never performs it, obligations stay open; client claims of internal or invited ignored (int test); no executable behavior in config`
`P08-V3-R001 | FIXTURE_TESTED | activation-core.ts EG_OVERLAY_RULES, preview-activation.unit.spec.ts, int test | doctors and dental ACTIVE, lab INVITE_ONLY, imaging/pharmacy/nursing COMING_SOON, second district HIDDEN, UAE and Saudi HIDDEN, independent per vertical; TEST fixture only`
`P08-V3-R002 | FIXTURE_TESTED | optIn(), AppControlService.optIn, int test | own choice only (automatic refused), verified identity, current terms shown then accepted, only missing fields, delegation recheck refuses dependents until the owning service answers, pseudonymous account key, refusal keeps direct care`
`P08-V3-R003 | FIXTURE_TESTED | activation-core.ts SlotBook, onQuoteChange, onPaymentCallback, onProviderSuspended, onVisibilityRollback | last slot race, price or eligibility change, delayed and duplicate callback, provider suspension, rollback mid booking; pure decision model, the booking owner (passport-care) does not call it yet (DEFERRED, owner g3 follow-up or booking owner)`
`P08-V3-R004 | FIXTURE_TESTED | pauseEffects, reconcile, recordReservationSource, commissionEligible | pause stops acquisition and preserves appointments, rescheduling, statements, refunds, results, complaints; ledger reconciles; source and agreement stored once per booking; historic direct relationships never earn a commission`
`P13-V3-R002 | DEPLOYED_TEST | marketplace PR #353 merge bfb37c7c, TEST build 42dbdee3 (run 50328068595) | deployed and routes guarded; hosted journeys UNVERIFIED (admin MFA session); not VERIFIED_TEST`

## Deferred or blocked (owner, next command)
- Hosted journey (propose, approve by a second person, kill, rollback, client config) needs an admin session with MFA step-up: BLOCKED on the founder gate. Next: `node tools/passport-qualify/hosted-verify.mjs` once a session exists.
- Admin UI page for versions and preview in `apps/ops` (DEFERRED, owner Control Center web). The API is complete and documented in OpenAPI.
- Mobile and web clients consuming `GET /api/v1/me/passport-v2/app-control/config` (owners g1 shell, g2 navigation). Contract: decisions per module with `visibility`, `nav`, `allowNewCommerce`, `entitled:false`, `configVersion`, `checksum`, `maxCacheSeconds`.
- Booking and payment services calling the checkout model and `recordReservationSource` at reservation time (owner passport-care booking, DEFERRED).
- Translations of the four-language user copy (REVIEW_PENDING; this group ships codes, not user text).
- No new registry flag, so nothing for FLAGS_NEEDING_FOUNDER_GATE.md.
