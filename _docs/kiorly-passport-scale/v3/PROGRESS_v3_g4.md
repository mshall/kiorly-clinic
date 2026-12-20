# PROGRESS v3 g4 (section 09: universal links, App Links, single route registry, opaque expiring intents, notifications)

Branch `claude/v3-g4` (marketplace worktree `_worktrees/kiorly-marketplace/claude-v3-g4`, PR #365; Clinic docs `claude/v3-g4-docs`). Migration prefix 20271219400000. Env switch `KX_PASSPORT_V3_G4_LINKS` (default OFF in code, ON in the kx-test template; not a registry flag). App status: UNRELEASED. Evidence: unit 33, integration 17 (own Postgres), mobile jest 511 pass, API lint, naming gate, OpenAPI regenerated. Hosted: UNVERIFIED until deploy.

## Reconcile (parent, existing, delta, owner)
| Area | Existing (reused, not forked) | Delta | Owner |
|---|---|---|---|
| Association files | `market/app-links.ts` + controller (placeholders until Team ID and fingerprint, 404 in prod) | one optional `extraPaths` argument; `/l/*` added only while the switch is on | g4 |
| Link parsing | mobile `lib/deepLink.ts` closed table, `+native-intent` | one `case "l"` (kind `intent`) | g4 |
| Personas, delegation, partitions | V2 g4 `PersonaService.grants`, `pv2ActingSession`, `partitionKey` | read only | V2 g4 |
| Messaging | MessagingHub single sender, `pushChannelFor` | plan only; dispatch behind `KX_PASSPORT_V3_G4_PUSH_DISPATCH` (OFF) | hub owner |
| Quiet hours | `common/market-time` `quietWindowEnd`, `NotificationPreference` | reused | platform |

## Rows
- P09-V3-R001 one registry: 11 mapped intents (pharmacy receipt, lab result, imaging report, clinic appointment, dental plan, nursing visit, sharing consent, payment checkout, arrival check-in, provider invitation, marketplace invitation), self-audit, ops route | FIXTURE_TESTED
- P09-V3-R002 association paths derived from the registry; equals what the controller serves; switch off = file unchanged | FIXTURE_TESTED
- P09-V3-R003 per-flavor (production, pilot, test, dev) app id / package and separate verification of a served file | FIXTURE_TESTED; real fetch of served files per flavor UNVERIFIED; Team ID and signing fingerprints NEEDS_HUMAN (BLOCKED)
- P09-V3-R004 opaque expiring intent: hash only stored, supersede on re-issue, TTL capped by registry, partner issue limited to the product's kinds, foreign revoke is 404 | FIXTURE_TESTED (int)
- P09-V3-R005 public preview constant, no-store, noindex, no database touch (bots and link previews cannot claim or learn anything) | FIXTURE_TESTED
- P09-V3-R006 redeem: signed out (reference preserved), wrong person (same answer as unknown), delegated (scope, validity, delegate context, confirmation), persona switch required, expired, revoked, replay idempotent, already redeemed, unsupported build to secure web route | FIXTURE_TESTED
- P09-V3-R007 opening never pays, grants or checks in: payment, consent, check-in, invitations are confirmation screens; one-time claim consumed only by a confirmed call; two-device race has exactly one winner | FIXTURE_TESTED. Destination screens are still each owner's job and must re-authorise.
- P09-V3-R008 notification policy: unique-key dedupe incl. concurrent, quiet hours defer (Cairo DST aware), dropped if the link would expire first, person push-off honoured, neutral lock-screen text identical across verticals, payload only `{i, v}`, fr/es fall back to English until reviewed | FIXTURE_TESTED; real send NOT DONE (sink only, dispatch OFF)
- P09-V3-R009 push bindings per persona partition; personal push never reaches a delegate context; cleared on logout and persona change; client drops pending reference | FIXTURE_TESTED (server int, mobile jest); wiring of the persona-change call into the persona switcher UI DEFERRED (shell owner g1)
- P09-V3-R010 mobile `/l/[ref]` landing, closed destination shape, 4 locales (fr/es REVIEW_PENDING, held), unreadable build = 0 so never mistaken for a browser | FIXTURE_TESTED (jest); on-device UNVERIFIED
- P09-V3-R011 native destinations: only the clinic appointment exists natively; other 10 destinations return the secure web route to native clients (nativeBuild null) | DEFERRED, owners: g1 shell and product module owners
- P09-V3-R012 uninstalled client: web completion page behind `/web/*` routes and `/l/<ref>` web landing | DEFERRED (web app owner); post-install continuation NOT claimed
- P09-V3-R013 Android path pattern `/l/.*` in app.config | BUILT; needs a NEW native build, none made

## Blockers / founder
- Apple Team ID and Play signing SHA-256 (no signing in this programme); verify association files only after supplied.
- kiorly-account `config/domains.json` appLinks.patient and `config/app-links` mirror need `/l/*` (separate repo, additive; not touched).
- Legacy `kiorly` scheme and `kiorly-*` Android channel ids remain in existing code (purge programme); registry uses neutral template ids so pushChannelFor picks the channel.
- Flags needing founder gate: none created.

## Resume
`gh pr checks 365 --repo mshall/kiorly-marketplace`; merge on green; Deploy to kx-test; verify build id; then `GET /api/v1/ops/passport-v3/route-registry` (ops login) and `/.well-known/apple-app-site-association` contains `/l/*`.
