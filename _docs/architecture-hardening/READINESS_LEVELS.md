# Readiness levels (shared: W64 cloud, W65 Pay, W66)

Never write "Production Ready" because a mock or fixture passed. Every capability carries exactly one label, with its evidence.

| Level | Meaning | Evidence needed |
|---|---|---|
| Code Ready | Implemented, type-checked, unit tested | merged or PR code and unit tests |
| Mock Validated | Passes contract, integration and failure-simulation tests against mocks or simulators | test names and run |
| Sandbox Validated | Passed against the provider's own sandbox with test credentials | dated sandbox run record |
| Production Configuration Pending | Needs production configuration (secrets, endpoints, accounts, regions) that does not exist yet | named config items |
| Commercial Activation Pending | Needs a contract, onboarding or purchase with a provider or vendor | named external step |
| Production Verified | Verified in production with real traffic under the founder gate | production evidence |

## Kiorly Pay (W65, 23 Dec 2026)
Decision: Kiorly Pay is provider-agnostic; no live credentials or real transactions in TEST; Egypt PSP onboarding happens when Egypt Production is prepared on Huawei Cloud Cairo.

| Capability | Level | Note |
|---|---|---|
| Adapter SDK, manifests, contract kit, simulator | Mock Validated | no real adapter has a sandbox run |
| Initiation, authorize/capture/void, refunds, recurring, payment links | Mock Validated | |
| Webhooks (signature, replay, dedupe, inbox) | Mock Validated | |
| Idempotency (intent and provider level) | Mock Validated | |
| Canonical state machines | Code Ready | orchestrator uses its own states; mapping test missing |
| Routing and failover | Mock Validated | failover is implicit, an explicit approved-failover policy is missing |
| Payment-level duplicate-charge guard (pay-contract PR #6) | Mock Validated | not yet wired into the orchestrator |
| Reconciliation and settlement import | Mock Validated | |
| Egypt PSP sandboxes (Paymob, Fawry, Kashier) | Commercial Activation Pending | availability to verify with each provider's docs |
| Egypt PSP production | Production Configuration Pending and Commercial Activation Pending | |
| Cloud independence of Pay | Code Ready | secret references are cloud-neutral; cloud-pinned refs refused |
