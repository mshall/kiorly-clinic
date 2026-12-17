# Progress ps-02 (identity lifecycle, claim, identifiers, recovery: sections 02, 03, 04, 21)

17 Dec 2026. Evidence labels: MERGED = merged to the repository default branch; FIXTURE_TESTED = pure library tests with synthetic data; nothing here is DEPLOYED, because the engine is a library that no product consumes yet.

## What was built
- `@kiorly/patient-identity` 0.6.0 (mshall/kiorly-patient-identity, PR 4, merged as b1e1842f, CI green, 343/343 tests = 319 existing + 24 new). New pure modules, additive, existing API unchanged:
  - `lifecycle.ts`: ten independent dimensions with an allowed-transition table, append-only history (time, actor, source, reason, policy version), reversal by compensating entry, closure that keeps institutional history and never restores marketing, derived metrics with separate denominators.
  - `identifiers.ts`: `IdentifierRegistry` with account binding by (issuer, subject) and recovery-only rebinding, organization-scoped local record numbers (same number in two organizations is two records), rotating public alias with grace period, link history, `assertPublicSafe` (internal KUPID never in a public value).
  - `claim.ts`: `ClaimEngine`. Historical import creates local records only and returns a reconciliation report (accountsActivated, marketingAudiencesCreated, personsLinked are always 0). Six claim methods, possession of the message is required but never a knowledge factor, phone or name alone never links, identical neutral response for every outcome, masked minimal confirmation, explicit affirmative link through the existing `evaluateLinkingAuthorization` (IA3), restricted review for competing claims, duplicate files, weak matches and sensitive records (two distinct reviewers), dispute, freeze, unlink with a revocation order for six surfaces and a safe-channel notification intent (no PHI), reversible restore.
  - `recovery.ts`: `RecoveryService`. Trusted devices, lost-device logout, account freeze, alternate verification (IA3 and independent of the contact being replaced), 72 h cooling period after a contact change with the old contact told and owner cancel, restricted manual cases for deceased and contested representation with no automatic inheritance, local assisted care never blocked, revalidation queue after recovery or unmerge.
- `mshall/kiorly-migration-hub` PR 8: `guardHistoricalImport` in target-adapter-sdk, a product-agnostic guard that turns any activation, marketing audience, automatic link or unreconciled count into a BLOCKER (3 node tests, 20,000-row reconciliation).

## Rows
P02-R001 | MERGED | patient-identity 0.6.0 b1e1842f | ten dimensions in lifecycle.ts; FIXTURE_TESTED
P02-R002 | MERGED | same | history entry has time/actor/source/reason/version; reversal tested
P02-R003 | MERGED | same | ALLOWED_TRANSITIONS table and deriveLifecycleMetrics
P02-R004 | MERGED | same | closure keeps history, reactivation does not restore marketing
P02-R005 | MERGED | same | tests: portal active with marketplace declined, contact verified at IA0, revoked link, reactivation
P03-R001 | BUILT | hub PR 8 open, claim.ts importHistoricalRecords | Hub guard plus library import; not yet wired to a product receiver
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

## Not done / blockers
- No product persistence or API consumes the library yet: Passport/Clinic tables, claim endpoints, Control Center review queue and reception UI. Needs a product integration slice (account service for bindings and recovery, Clinic for local records) and the ps-03 and ps-04 surfaces. Next action for ps-02: pin 0.6.0 in kiorly-account, add additive tables and the claim and recovery API behind OFF flags, deploy to AWS TEST, hosted claim journey.
- Hub PR 8 not merged until its CI is green.
- Real device, SIM-swap signals and delivery channels are unverified (synthetic sinks only).
- Human review of the evidence thresholds (which factors suffice, cooling period length) is pending; they are policy values in code.
