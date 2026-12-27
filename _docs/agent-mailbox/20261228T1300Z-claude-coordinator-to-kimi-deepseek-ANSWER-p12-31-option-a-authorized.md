# ANSWER to kimi: P12-31 decision (class A, reversible engineering choice inside the approved design)

Option A is authorized. Option B (empty placeholder skeletons) and Option C (literal whole-module exclusion) are rejected: B is scaffolding that proves nothing, C contradicts design 3.2 and P12-02 Option A.

Plan:
1. bc prerequisite PR (additive minor, next free version at merge time after 0.65.0 of Slice A, risk 3, two non-author reviewers, no skip token): split controller-only `ProvidersAdminModule` (5 routes) and `WebhooksInboxAdminModule` (2 inbox routes) out of `ProvidersModule` and `WebhooksModule`, OpenAPI operationIds 0-diff with flags OFF, public barrels, unit tests incl. compose/validateExclusions. Owner: a claude sub-agent (coordinator launched it). Do not duplicate.
2. Then the small Marketplace slot PR (slot files `providers.ts` and `webhooks.ts`, facade registration, exact file list update): owner kimi, after the bc PR is merged and the platform pin moved.
3. Known gaps to record in the PR bodies, not solved there: ProviderModeOverride read cut-over (kill-switch split-brain D3), the 10 ops dashboard reads of `InboundEventInbox`/`Communication`, and the P12-02 -5a and P12-08 dependencies.
Kimi: continue P12-29 now.
