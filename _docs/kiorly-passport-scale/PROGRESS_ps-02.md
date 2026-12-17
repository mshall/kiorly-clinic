# Progress ps-02 (identity lifecycle, claim, identifiers, recovery: sections 02, 03, 04, 21)

17 Dec 2026. Evidence labels: MERGED = merged to the repository default branch; FIXTURE_TESTED = pure library tests with synthetic data; nothing here is DEPLOYED, because the engine is a library that no product consumes yet.

## What was built
- `@kiorly/patient-identity` 0.6.0 (mshall/kiorly-patient-identity, PR 4, merged as b1e1842f, CI green, 343/343 tests = 319 existing + 24 new). New pure modules, additive, existing API unchanged:
  - `lifecycle.ts`: ten independent dimensions with an allowed-transition table, append-only history (time, actor, source, reason, policy version), reversal by compensating entry, closure that keeps institutional history and never restores marketing, derived metrics with separate denominators.
  - `identifiers.ts`: `IdentifierRegistry` with account binding by (issuer, subject) and recovery-only rebinding, organization-scoped local record numbers (same number in two organizations is two records), rotating public alias with grace period, link history, `assertPublicSafe` (internal KUPID never in a public value).
  - `claim.ts`: `ClaimEngine`. Historical import creates local records only and returns a reconciliation report (accountsActivated, marketingAudiencesCreated, personsLinked are always 0). Six claim methods, possession of the message is required but never a knowledge factor, phone or name alone never links, identical neutral response for every outcome, masked minimal confirmation, explicit affirmative link through the existing `evaluateLinkingAuthorization` (IA3), restricted review for competing claims, duplicate files, weak matches and sensitive records (two distinct reviewers), dispute, freeze, unlink with a revocation order for six surfaces and a safe-channel notification intent (no PHI), reversible restore.
  - `recovery.ts`: `RecoveryService`. Trusted devices, lost-device logout, account freeze, alternate verification (IA3 and independent of the contact being replaced), 72 h cooling period after a contact change with the old contact told and owner cancel, restricted manual cases for deceased and contested representation with no automatic inheritance, local assisted care never blocked, revalidation queue after recovery or unmerge.
- `mshall/kiorly-migration-hub` PR 8 (merged 780bc4f0): `guardHistoricalImport` in target-adapter-sdk, a product-agnostic guard that turns any activation, marketing audience, automatic link or unreconciled count into a BLOCKER (3 node tests, 20,000-row reconciliation).

## Rows
P02-R001 | MERGED | patient-identity 0.6.0 b1e1842f | ten dimensions in lifecycle.ts; FIXTURE_TESTED
P02-R002 | MERGED | same | history entry has time/actor/source/reason/version; reversal tested
P02-R003 | MERGED | same | ALLOWED_TRANSITIONS table and deriveLifecycleMetrics
P02-R004 | MERGED | same | closure keeps history, reactivation does not restore marketing
P02-R005 | MERGED | same | tests: portal active with marketplace declined, contact verified at IA0, revoked link, reactivation
P03-R001 | MERGED | hub PR 8 merged 780bc4f0, claim.ts importHistoricalRecords | Hub guard plus library import; not yet wired to a product receiver
P03-R002 | FIXTURE_TESTED | claim.ts | six methods enforced in the engine; no UI, API or delivery channel yet (ps-03 and ps-04 surfaces)
P03-R003 | FIXTURE_TESTED | claim.ts | sensitive records need document plus national id
P03-R004 | FIXTURE_TESTED | claim.ts | identical neutral response asserted across ok, wrong, missing and throttled
P03-R005 | FIXTURE_TESTED | claim.ts | masked confirmation only for the claimant when confirmable
P03-R006 | FIXTURE_TESTED | claim.ts | competing, duplicate files, weak, sensitive go to review
P03-R007 | FIXTURE_TESTED | claim.ts | revocation orders list SESSIONS, SHARES, DOWNLOADS, CACHES, EXPORTS, BACKGROUND_JOBS; consumers must act on them (not wired)
P03-R008 | FIXTURE_TESTED | passport-identity.test.ts | 20,000 rows, blanks and repeated numbers rejected, duplicate groups, shared mobiles, 200 orphan attachments, zero activations, counts reconcile
P04-R001 | MERGED | identifiers.ts | person, account binding, alias, local record, relationship/delegation ids already in relationships.ts; ephemeral tokens stay in tokens.ts
P04-R002 | MERGED | identifiers.ts | assertPublicSafe
P04-R003 | MERGED | identifiers.ts | bind and recovery-only rebind
P04-R004 | FIXTURE_TESTED | identifiers.ts | market on every local mapping; the library holds no clinical data
P04-R005 | MERGED | identifiers.ts | origin, confidence, source version, previous persons; merge lineage already in EmpiRegistry
P04-R006 | MERGED | passport-identity.test.ts | identical numbers across orgs, one account managing two people
P21-R001 | FIXTURE_TESTED | recovery.ts | devices, freeze, alternate verification, notices, audit
P21-R002 | FIXTURE_TESTED | recovery.ts | cases typed; name change, relocation, age transition are open cases only (age transition already in relationships.ts)
P21-R003 | FIXTURE_TESTED | recovery.ts | cooling period and independent evidence; assisted care allowed
P21-R004 | FIXTURE_TESTED | recovery.ts + EmpiRegistry.unmerge | frozen account, share revalidation queue; reversible unmerge uses the existing registry method

## Integration slice (17 Dec 2026, later)
- Clinic PR 301 merged as 78ccd358 (CI green): pins `@kiorly/patient-identity` 0.6.0; additive migration `20271217120000_passport_identity_claims` (PassportClaim, PassportClaimEvent, PassportRecoveryCase, PassportAccountSecurity); module `apps/api/src/passport-identity` with staff endpoints under `/passport-identity` behind the launch-locked flag `clinic.passport_identity_v1` (OFF): neutral claim, masked confirmation, affirmative confirm, two-person review and restore, dispute/freeze/unlink (revocation orders and safe-channel intents recorded as events, nothing sent), recovery cases with 72 h cooling, owner cancel, account freeze, restricted deceased/contested cases, `assertMayShare` guard for share paths. Raw factors are never stored (asserted).
- 10 integration tests on real Postgres (private DB) pass: FIXTURE_TESTED.
- DEPLOYED: Clinic `Deploy to AWS` scope=api run 50034626102 on 78ccd358 succeeded; smoke OK (health ready with database, login, admin users). Route registered (401 unauthenticated, 404 for an unknown path). The flag is OFF, so no behaviour is enabled. HOSTED journey with the flag ON: UNVERIFIED (the enablement is a founder-gated MFA step-up; not flipped).
- Note: the Patient table has a unique national id per tenant, so duplicate files can only occur for records without an id; duplicate-file review then comes from shared mobile and birth date.

## Not done / blockers
- Clinic persistence and staff API are built and deployed (flag OFF). Not built: reception and portal UI (ps-03), Control Center review queue screen, lifecycle-dimension persistence (history table), account binding and trusted-device persistence (kiorly-account was NOT changed: it is IdP configuration and holds no patient identity; bindings need an account-service decision), delivery of the recorded notification intents and revocation orders to the share, session and cache paths (ps-04 must call `assertMayShare` and consume REVOCATION_ORDER events), Migration Hub receiver wiring.
- Hosted claim journey with the flag ON on AWS: UNVERIFIED, needs the founder-gated enablement or an approved synthetic organisation.
- Real device, SIM-swap signals and delivery channels are unverified (synthetic sinks only).
- Human review of the evidence thresholds (which factors suffice, cooling period length) is pending; they are policy values in code.

## Qualification fixes F-01 / F-02 (17 Dec 2026)
| Item | Status | Evidence |
|---|---|---|
| F-01 national id alone no longer reveals masked details; CONFIRMABLE needs a second matching factor, otherwise UNDER_REVIEW (WEAK_MATCH) and confirmation answers 404 | DEPLOYED (flag OFF), FIXTURE_TESTED | Clinic PR 312, squash `2e038d88`; integration test on real Postgres 12/12 |
| F-02 optional idempotencyKey (body or Idempotency-Key header), unique per tenant; retry returns first claim; other claimant 409; concurrent retries resolve to one claim | DEPLOYED (flag OFF), FIXTURE_TESTED | additive migration 20271217160000 (1 nullable column, 1 unique index); same PR |
| Deploy | DEPLOYED | Deploy to AWS scope api run 50091113400 success; smoke OK (health+db, login, assistant context, admin users); POST claims unauthenticated 401. Web build id unchanged (api scope): a0b6716f89e9 |
| Hosted claim journey with flag ON | UNVERIFIED | needs founder-gated enablement |
