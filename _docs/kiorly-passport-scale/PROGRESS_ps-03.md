# Progress ps-03 (registration, check-in, activation, no-install, branded portal, patient inbox)

17 Dec 2026. Branch `passport/ps-03`. Code in `apps/api/src/passport-portal/`; flag `clinic.passport_portal_v1` (launch-locked, OFF, not in the unmanaged-default-on set, so it stays OFF on the live pilot until a founder gate is recorded). Migration `20271217100000_passport_portal_foundation` (additive: 3 enums, 4 tables). No message is sent anywhere: the inbox stores items and the delivery decision only.

Format: ROW | STATUS | evidence | note. Evidence labels: FIXTURE_TESTED = node tests plus 9 integration tests on a private throwaway Postgres 16 (migrations applied clean, no schema drift for the new tables). MERGED as 49c00801 (PR #299, `[skip ci]` after a green CI run on the same code; the final merge-with-main commit only touched the handoff file). DEPLOYED to the Clinic API host through `Deploy to AWS` scope=api (run 50019591886, smoke OK: health, login, assistant context, admin users). Flag stays OFF. Hosted check: `clinics.test.kiorly.com` answers 404 on the public portal route for an unknown slug and 401 on the staff route without a token (route exists). Not hosted-verified with an authenticated role journey.

P05-R001 | PARTIAL | existing patient-identity registration links, invites, kiosk, Passport scan | the four entry actions exist as separate flows (registration-links, registration-invites, kiosk, passport); no single reception entry screen was added in this slice
P05-R002 | PARTIAL | existing invites and offline drafts; deep link helper BUILT (`deepLink`) | OTP, email verification and passkeys belong to ps-02; NFC and assisted enrolment ABSENT
P05-R003 | EXISTING | registration submissions are reviewed by staff and nothing is merged automatically | not re-verified by ps-03
P05-R004 | EXISTING | registration-submissions service | preview and side-by-side conflict view not changed here; UNVERIFIED
P05-R005 | PARTIAL | personal code single use under a concurrent double scan (integration test), expiry, re-issue revokes | lost network, accessible fallback and shared device cases are UI work, ABSENT
P05-R006 | FIXTURE_TESTED | `checkin-code.core.ts`, `passport-portal.node.test.ts`, integration "personal code works once", "facility code differs by branch" | facility code is HMAC of tenant and branch, scope FACILITY_CONTEXT_ONLY; personal code is 8 chars, 10 minutes, SHA-256 stored, unknown and wrong code look identical
P05-R007 | PARTIAL | redeem returns the appointment reference and branch only | wiring redemption into the existing front-desk check-in and the pre-arrival steps (questionnaire, upload, payment, private queue) is NOT done
P05-R008 | PARTIAL | repeat scan and wrong branch tested | the 15 s and 60 s timing targets are UNMEASURED (no human timing)
P06-R001 | PARTIAL | the 16 touchpoints are an enum with a decision and a record (`recordInvite`, `POST /passport-portal/invites`) | no existing flow calls it yet: reception, queue, prescription, pharmacy receipt and the others still need a call site
P06-R002 | FIXTURE_TESTED | `sanitiseSource` allows campaign, channel, branchId, locale only; integration test refuses a `diagnosis` key | an allow-list, not a blocklist
P06-R003 | FIXTURE_TESTED | cooldown 14 days, 3 attempts, suppression, quiet hours, same-channel duplicate | per-patient preferences are passed in by the caller; a stored preference model is not built
P06-R004 | BUILT | the decision never blocks: it returns `send:false` with a reason and the calling flow carries on | no call site yet, so nothing can block; asserted by design only
P06-R005 | FIXTURE_TESTED | inbox kinds: PROMOTION is the only optional kind; opt-out does not block transactional kinds | node tests
P06-R006 | FIXTURE_TESTED | decline blocks across channels for the cooldown; an expired invitation may be re-issued | node and integration tests
P07-R001 | PARTIAL | PWA module exists in apps/web (`lib/pwa.ts`, `public/pwa`); `deepLink(appScheme, webBase, path)` BUILT | no patient web portal pages were built in this slice, so the no-install journey is not demonstrable yet
P07-R002 | ABSENT | | needs the portal UI first
P07-R003 | ABSENT | | biometric unlock and cache hygiene need the patient app and portal UI
P07-R004 | ABSENT | | needs the portal UI first
P08-R001 | FIXTURE_TESTED | `PassportPortalProfile` DRAFT by default, slug rules (format, reserved words, double hyphen, one owner per slug), colour and logo validation, `safeReturnUrl` | custom domain ownership checks are ABSENT (slug route only)
P08-R002 | PARTIAL | public projection is an allow-list (name, brand, services with price, hours, directions, contact); only PUBLISHED portals have one | physicians, locations, live availability, approved offers and insurance are not in the projection yet
P08-R003 | ABSENT | | the private patient area (visits, prescriptions, reports, invoices, family) depends on patient sessions from ps-02 and consent from ps-04
P08-R004 | FIXTURE_TESTED | draft and unpublished portals answer the same 404 as an unknown slug; `X-Robots-Tag` noindex on 404 | sitemap and robots files were not touched; private pages do not exist yet
P08-R005 | PARTIAL | `widgetOriginAllowed` (exact origin match) and `publicQrUrl` (slug, source and branch code only) BUILT | no widget endpoint or CORS wiring, no digital card, no print layout
P08-R006 | ABSENT | | entitlement matrix for free and paid portal features not prepared
P11-R001 | PARTIAL | 13 kinds, storage, dedupe, listing as the clinic sees it | the patient-facing inbox needs a patient session (ps-02/ps-04); no real delivery channel
P11-R002 | PARTIAL | state machine QUEUED, DELIVERED, READ, ACTION_COMPLETED kept apart; snooze, quiet hours across midnight, dedupe, expiry BUILT | per-patient language and channel preferences and unsubscribe are caller-supplied, not stored; delivery tracking is states only
P11-R003 | FIXTURE_TESTED | lock-screen text is generated per kind and locale (ar, en, fr, es) and tested to carry no digits; RESULT_AVAILABLE reads as a generic message | fr and es are MACHINE_DRAFT
P11-R004 | PARTIAL | wrong family subject refused, promotion opt-out, duplicate, snooze tested | channel failure and retry have no channel to fail yet; expired action tested at item level only

## Checks run (all local)
- `node --test passport-portal.node.test.ts`: 16 pass. `passport-portal.integration.test.ts`: 9 pass on a private Postgres 16 container (since removed).
- `src/**/*.node.test.ts`: 3,201 tests; the only failures after my fixes are `cl02-rx-safety` (needs seeded data; fails the same way on main).
- `tsc --noEmit` on apps/api: no errors in the new module.
- OpenAPI export script could not complete in this worktree (it exits 1, as other sessions saw); the Clinic repo does not commit an OpenAPI JSON, so no drift file to update. UNVERIFIED in CI.

## Not done, next action
1. Wire redemption to the existing check-in and call `recordInvite` from the reception, queue and payment flows (needs a front-desk UI change).
2. Patient web portal pages and the public `/p/:slug` page (no UI was built here).
3. Open dependencies: ps-02 patient sessions and claim, ps-04 consent for the private area.
4. Merge on green CI with `[skip ci]`, then `Deploy to AWS` (scope api) and smoke; flag stays OFF.
