# Manual release sequence (owner executes; nothing here submits anything)

Preconditions: founder gate recorded; Apple and Google consoles read by the owner (store state is UNKNOWN until then, D9); store copy stage matches the real state of each market (`eligibleCopy`).

1. Freeze: config at a signed version with the market `hidden` or `teaser`; stage A metadata only.
2. Metadata review: validate all locale/platform combinations (V4-B), claim-to-test matrix, privacy declarations (owner reviews `STORE_PRIVACY_INVENTORY.md`).
3. Binary review: signed build from the surviving identifiers (D1). Owner uploads; track review status.
4. Staged rollout per store (percentage), starting with the Egypt teaser. Monitor crash-free rate, sign-in and direct-care success, support tickets, store clicks (distinct from verified installs).
5. Widen state one step at a time (waitlist, limited, active) through Control Center preview, second approver for widening; each step needs its evidence row (GEOGRAPHY_AND_ROLLOUT section 3).
6. Pause: set `paused`; acquisition stops, obligations continue. Roll back: re-issue the previous signed config as a new version.
7. Withdraw stale claims: if a market regresses, the store text still promising services is changed through a new metadata submission (hours to days of review). Until then in-app copy follows config, and the stale store claim is logged as an open item. Remote flags do not edit the store.
8. Bad binary: halt the staged rollout in the console, ship a compatible forward-version build; minBuild raises only after it is available.

Stop conditions (readiness blocked): identity loss, duplicate patient app, wrong-tenant access, signing mismatch, accidental release, false store claim, unverified required check.
