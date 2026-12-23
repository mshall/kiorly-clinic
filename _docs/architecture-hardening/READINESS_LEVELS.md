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

## Cloud independence (W66, 23 Dec 2026)
Decision: Egypt Production = Huawei Cloud Cairo; TEST = AWS (unchanged); UAE Production = AWS (unchanged); other countries configurable. No product depends directly on one cloud, with abstraction only where needed (no shared platform that products wait for). Infrastructure code may be provider-specific inside provider modules; applications are configured through environment.

| Capability | Level | Note |
|---|---|---|
| eRx signing key (AWS KMS or Huawei KMS) | Code Ready | both adapters exist; Huawei SDK not installed, no live key |
| Secret references (`secret:`, `aws-sm:`, `huawei-csms:`, `env:`) in the workspace engines | Mock Validated | |
| Application secrets in Clinic (`SECRETS_PROVIDER=aws-sm\|env`) | Code Ready | `env` is new; a CSMS adapter is the next port |
| Upload and audit-digest storage via S3-compatible options (`S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`, `S3_SSE`) | Code Ready | not run against Huawei OBS: SigV4, SSE header mapping and conditional PUT are unverified; native OBS adapter is the fallback behind the same port |
| Boot path that reads the database secret from AWS Secrets Manager (Clinic, marketplace entrypoints) | Code Ready (AWS only) | Huawei needs `DATABASE_URL` injected; change pending |
| Identity (Cognito or Keycloak mode) | Code Ready | Keycloak adapter unverified live |
| Email, SMS, WhatsApp vendors | Mock Validated | vendor-neutral HTTP providers; Commercial Activation Pending |
| Infrastructure modules for Huawei (network, ECS, RDS, OBS, CDN, ELB, KMS, CSMS, LTS, CTS) | Code Ready | `tofu validate` and mock plan only, never applied |
| Huawei Cairo service availability (RDS, OBS, KMS, CSMS, ELB, CDN) | Production Configuration Pending | verify in the Huawei console and docs for the Cairo region |
| Huawei account, quotas, certificates, deploy identity | Commercial Activation Pending | founder step |
| Production on Huawei Cairo | Not started | no level above Code Ready for the runtime |

Full coupling matrix (private): `_private-findings/cloud-agnostic-audit-2026-12-23.md`.
