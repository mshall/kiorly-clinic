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
| Routing | Mock Validated | |
| Payment-level duplicate-charge guard (pay-contract PR #6, unmerged) | Mock Validated | enforced in confirm() by backend PR #103 (unmerged, pinned to the contract PR head) |
| Concurrent confirm: one order, one submitted attempt (backend PR #98) | Mock Validated | in-memory store with an advisory-lock model and a negative control; not run on real Postgres |
| RETRYABLE never fails over; backend and contract parity test (backend PR #99) | Mock Validated | |
| Approved failover policy, default none; UNKNOWN never failed over (contract #6, backend #103) | Mock Validated | deployments that relied on implicit failover need a policy entry |
| STARTED-attempt sweeper to UNKNOWN, flag off by default (backend PR #104) | Mock Validated | enabling the flag is an ops decision |
| Reconciliation and settlement import | Mock Validated | |
| Egypt PSP sandboxes (Paymob, Fawry, Kashier) | Commercial Activation Pending | availability to verify with each provider's docs |
| Egypt PSP production | Production Configuration Pending and Commercial Activation Pending | |
| Cloud independence of Pay | Code Ready | secret references are cloud-neutral; cloud-pinned refs refused |

## Messaging Hub (W64, 23 Dec 2026)
Decision: the platform hub (`@kiorly/platform` in `kiorly-backend-components`: `src/comms`, `src/messaging`, `src/common/providers`, `src/channel-config`) is the only sender; providers are adapters; no commercial service is bought or activated before Egypt Production on Huawei Cloud Cairo. Evidence is by file and test in the code repo; nothing here has met a real vendor.

| Capability | Level | Note |
|---|---|---|
| Channels SMS, e-mail, WhatsApp, push (FCM, APNs, Expo) | Mock Validated | adapters tested against local HTTP/SMTP mocks (`provider-contract.messaging.unit.spec.ts`) |
| Browser web push | Code Ready | simulated sender behind launch-locked flag |
| In-app channel | Mock Validated (PR #101, open) | open channel registry plus `InAppAdapter`; not wired in; the closed `MSG_CHANNELS` tuple is unchanged |
| Provider adapter contract (`MessagingAdapter`, vendor `MessagingMapping`) | Code Ready | add a provider by config plus one mapping file |
| Adapter conformance kit, scripted failure double | Mock Validated | backend-components PR #96 (open, CI not run) |
| Country/market provider selection, per-market overrides | Code Ready | `MESSAGING_CHANNELS` config, market scoped |
| Tenant > country > default provider precedence | Mock Validated (PR #101, open) | pure resolver with approved-catalogue check; not wired into `provider-select.ts` |
| Tenant config (sender profile, org rate limit, org flag) | Code Ready | maker-checker sender and template approval |
| Routing, fallback chain, quiet hours, consent and suppression | Mock Validated | `comms-routing.unit.spec.ts`; marketing never falls back |
| Idempotency (product, org, key) and duplicate guard | Mock Validated | ingress and adapter level (PR #96) |
| Delivery tracking, signed webhooks, SES/Meta/Twilio/aggregator parsers | Mock Validated | no live callback ever received |
| Retries, dead letter ledger | Code Ready | ledger is the engagement path; the comms path retries through its outbox |
| Rate limiting (per org, per channel budget) | Code Ready | in-process channel budgets are per instance |
| Shared rate-budget port with local fallback | Mock Validated (PR #102, open) | in-memory default only; no store implementation yet |
| Circuit breaker per provider | Mock Validated (PR #100, open, stacked on #96) | fake-clock tests; disabled by default; optional in `FailoverAdapter`; not configured anywhere yet |
| Send-intent state, no blind resend after crash or unknown outcome | Mock Validated (PR #97, open, stacked on #96) | crash simulation tests; not wired in; database store not written |
| Cost tracking (rate card, SMS segments) | Code Ready | no invoice reconciliation |
| Template management, ar/en/fr/es | Code Ready | fr/es are machine drafts, sensitive copy needs native review before rendering |
| Secret references, no secrets in repo | Code Ready | AWS and Huawei CSMS resolvers tested against mocks |
| Control Center management (ops console comms page, flags) | Code Ready | roles `ops_admin` read, `super_admin` decide |
| Product degradation when the hub is down (Clinic durable outbox) | Mock Validated | Clinic path flag OFF, launch-locked |
| Huawei-native SMS or messaging adapter | Not built | generic aggregator mapping is the Egypt route |
| Any real provider sandbox run | Sandbox Validated: none | |
| Egypt SMS, WhatsApp Business, e-mail accounts and sender approval | Commercial Activation Pending | |
| Production secrets, endpoints, sender ids, Cairo network | Production Configuration Pending | |
| Anything in production | Production Verified: none | |

## Cloud independence (W66, 23 Dec 2026)
Decision: Egypt Production = Huawei Cloud Cairo; TEST = AWS (unchanged); UAE Production = AWS (unchanged); other countries configurable. No product depends directly on one cloud, with abstraction only where needed (no shared platform that products wait for). Infrastructure code may be provider-specific inside provider modules; applications are configured through environment.

| Capability | Level | Note |
|---|---|---|
| eRx signing key (AWS KMS or Huawei KMS) | Code Ready | both adapters exist; Huawei SDK not installed, no live key |
| Secret references (`secret:`, `aws-sm:`, `huawei-csms:`, `env:`) in the workspace engines | Mock Validated | |
| Application secrets in Clinic (`SECRETS_PROVIDER=aws-sm\|env`) | Code Ready | `env` is new; a CSMS adapter is the next port |
| Upload and audit-digest storage via S3-compatible options (`S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`, `S3_SSE`) | Code Ready | not run against Huawei OBS: SigV4, SSE header mapping and conditional PUT are unverified; native OBS adapter is the fallback behind the same port; pass/fail checklist with Huawei doc references: `OBS_S3_COMPATIBILITY_CHECKLIST.md` (3 of 10 items blocking and likely to fail: SigV4, conditional PUT, ListObjectsV2) |
| Boot database secret (`DATABASE_URL` injection, or `SECRETS_PROVIDER=aws-sm\|huawei-csms\|env`) in the Clinic entrypoint | Mock Validated | 6 tests with fake SDKs; defaults unchanged; Huawei CSMS SDK class names and a live fetch UNVERIFIED; marketplace equivalent proposed by mailbox, not edited |
| Identity (Cognito or Keycloak mode) | Code Ready | Keycloak adapter unverified live |
| Email, SMS, WhatsApp vendors | Mock Validated | vendor-neutral HTTP providers; Commercial Activation Pending |
| Infrastructure modules for Huawei (network, ECS, RDS, OBS, CDN, ELB, KMS, CSMS, LTS, CTS) | Code Ready | `tofu validate` and mock plan only, never applied |
| Cell registry `platform/data-cells.json`: cairo = Huawei Cloud AF-Cairo (`af-north-1`), uae = AWS `me-central-1`, frankfurt = AWS | Mock Validated | schema adds `provider` and `region` (AWS cells keep `awsRegion`); consumers updated, CDK and `deploy-aws.sh` refuse a Huawei cell; EG production binding stays frankfurt (residency gate); `af-north-1` is DOC_VERIFIED from the Huawei OBS endpoint table (service availability still to confirm in the console); marketplace keeps its own copy, change proposed not made |
| Huawei Cairo service availability (RDS, OBS, KMS, CSMS, ELB, CDN) | Production Configuration Pending | verify in the Huawei console and docs for the Cairo region |
| Huawei account, quotas, certificates, deploy identity | Commercial Activation Pending | founder step |
| Production on Huawei Cairo | Not started | no level above Code Ready for the runtime |

Full coupling matrix (private): `_private-findings/cloud-agnostic-audit-2026-12-23.md`.
