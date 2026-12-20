# PROGRESS v3 g2: navigation by stage (05) and Coming Soon / early access (06)

Branch `claude/v3-g2` (marketplace PR #355). Worktrees `_worktrees/kiorly-marketplace/claude-v3-g2`, `_worktrees/kiorly-clinics-management/claude-v3-g2`. Migration `20271219200000`. Status label: FIXTURE_TESTED (not merged, not deployed).

## Dependencies
- g1 ADR (consolidation): not on origin/main at start (no `v3/` folder, g1 worktree empty). Not blocking: the patient app already hosts Passport (marketplace `apps/mobile`, com.kiorly.app), so extension in place (case A). Open observation for g1: `kiorly-v2/kiorly` (kiorly-business-mobile) also carries bundle id com.kiorly.app in app.json.
- g3 module visibility table (s07): not available. Interim single adapter `visibilityFromLaunch` in `passport-v3-g2/stage-core.ts` maps the ps-07 launch ladder to the V3 vocabulary; g3 replaces that one function.

## Reconciliation
| Section | Existing | Delta |
|---|---|---|
| 05 tabs | `apps/mobile/app/(tabs)/_layout.tsx` always showed five tabs (Home, Explore, Care, Passport, Profile); Explore = services catalogue | Four core tabs by default; Explore becomes Discover, shown only when the server opens it and the placement setting is on; services catalogue stays reachable from Home and /services |
| 05 Home card | none | `DiscoverTeaser`, dismissible, server-limited (14 days, 3 dismissals, new stage shows again) |
| 05 states | partial screens | `resolveSituation` (11 situations, every one with a next step) in API core; UI wiring of every situation DEFERRED |
| 06 waitlist | ps-07 `PassportMarketWaitlist` (anonymous, contact based, token) | New account-bound `Pv3G2Subscription`, one record per (person, scope), no contact stored, NOTIFY_ME vs EARLY_ACCESS, separate marketing choice; legacy anonymous waitlist untouched |
| 06 dispatch | ps-07 `decideDelivery` dry run | `decideDispatch` re-reads withdrawal, suppression, verification, place, eligibility just before; delivery only to `Pv3G2TestSinkMessage` and only when SITE_ENVIRONMENT is test/dev/local |
| 05/06 settings | launch ladder (ps-07) | `Pv3G2AreaSetting` teaser (HIDDEN, COMING_SOON, WAITLIST, MAINTENANCE) per market/city/district and fifth-tab placement, versioned, reason, audited |

## Acceptance rows (compact)
| ID | Expected | Test | Label |
|---|---|---|---|
| P05-V3-R001 | default four tabs, never more than five, fixed order | stage-core.unit (full state space), int | FIXTURE_TESTED |
| P05-V3-R002 | tab placement alone never opens commerce; old build keeps core tabs | int | FIXTURE_TESTED |
| P05-V3-R003 | Discover vanishing: Home + reason + safe links; in-flight work not reset | unit (server + mobile reconcile) | FIXTURE_TESTED |
| P05-V3-R004 | corrupt/expired/missing config: safe default, stale keeps tabs without commerce | mobile stage-nav.test | FIXTURE_TESTED |
| P05-V3-R005 | Home card dismiss and frequency, per person | int | FIXTURE_TESTED |
| P06-V3-R001 | one record per scope under 5 parallel joins; cross-person ids are 404 | int | FIXTURE_TESTED |
| P06-V3-R002 | honest states: no booking button unless open for the person; HIDDEN not listed | unit + int (Egypt overlay: doctors/dental active, lab invite-only, others coming soon, district unavailable) | FIXTURE_TESTED |
| P06-V3-R003 | withdraw/suppression effective before dispatch; marketing separate; one message per person; no real Message rows | int | FIXTURE_TESTED |
| P06-V3-R004 | no contacts upload, no health-like interests, unknown fields refused | unit + int | FIXTURE_TESTED |
| P05/06-V3-R005 | RTL, text scaling, screen reader, low-end device, store captures | not run | UNVERIFIED |
| P05/06-V3-R006 | hosted kx-test deploy and smoke | not done | UNVERIFIED |

## Not done / blockers
- No device or simulator run of the new screens (UNVERIFIED). fr/es REVIEW_PENDING.
- Mobile typed client is hand-declared until the next `npm run gen:api`.
- Situation states (new/invited/guardian/revoked/offline) have the decision core only; screen wiring DEFERRED.
- Deploy to kx-test after PR #355 merges: coordinator workflow, verify build id.

## Resume
`gh pr checks 355 --repo mshall/kiorly-marketplace`, merge on green, Deploy to kx-test, then verify `GET /api/v1/me/passport-v3/navigation?market=EG` with a TEST patient token.
