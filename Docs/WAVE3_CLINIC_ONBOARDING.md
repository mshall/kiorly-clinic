# Wave 3: Clinic and Nurse onboarding on the shared engine

Status: BUILT, FIXTURE_TESTED. Every behaviour change is behind a launch-locked OFF flag (contracts 1.74.0). The pilot uses ON-04 today and sees no
change until the founder records each gate.

| Row | What | Flag |
|---|---|---|
| OB-22 | ON-04 provider-policy strip and document reading | `clinic.onboarding_provider_policy` |
| OB-23 | Advice through `providerOnboarding.adviceFor` (engines 0.14.0); a solo doctor or nurse is an independent professional; physio pack maps to PHYSIO; market honoured, unknown fails closed | `clinic.onboarding_provider_policy` |
| Engine state | One engines `OnboardingRecord` per organisation (`ProviderOnboardingRecord`, optimistic revision) is the only onboarding state machine. ON-04 shows its status, tasks and gates | `clinic.onboarding_engine` |
| Credential-led restriction | Only prescribing and marketplace listing are restricted, and only for the affected clinician | `clinic.onboarding_engine` |
| Staff invites | A clinical invite needs the licence before clinical privileges | `clinic.onboarding_engine` |
| OB-24 | Credential events to Kiorex | `clinic.credential_events` |
| OB-25 | Platform org-import receiver | `clinic.org_import_receiver` |

## Engine state (no second state machine)
- `ClinicOnboardingWorkflowService` is the only writer. Every change goes through the engine's `apply`, using `OnboardingWorkflow.dispatch` with
  optimistic concurrency and idempotency keys.
- The record is created on first use from the market's policy, with verticals and organisation type as OB-23 classifies them.
- `CredentialLifecycleService` reports every PRVER change: submitted, approved or rejected by the platform reviewer, and lapsed. These are the
  principal clinician's licence changes (the owner, when they are a clinician).
  - Submitted moves the application to SUBMITTED and its tasks to SUBMITTED.
  - Approved verifies the evidence documents and the credential, recorded as verified by that person (the engine refuses any other verifier).
  - Rejected rejects them.
  - A lapse is `CREDENTIAL_LAPSED`.
  - Another clinician never changes the organisation record.
- A failure is logged and audited (`onboarding.workflow_failed`) and never breaks verification.
- Kiorex-held facts (agreements, subscription, payouts) and go-live stay with Kiorex. The Clinic never asserts them.

## Credential-led restriction
Read from the existing PRVER state, with no new state. Prescribing (eRx sign) is refused with `CREDENTIAL_RESTRICTED` for a clinician whose licence:
- lapsed (EXPIRED, or past re-verification);
- was rejected;
- or who joined by invitation and is not verified yet.

Scheduling, notes, billing and every other clinician continue. A clinician who was never invited keeps today's eRx gate setting.

## Staff invites
The existing flow, plus:
- a clinical invite (physician or nurse) returns its credential requirement (licence required; prescribing and listing withheld until verified);
- accepting opens the clinician's licence verification.

## OB-24 credential events
While `clinic.credential_events` is ON, every clinician's licence that is verified, rejected, expired or revoked is queued through the outbox as
`ProviderCredentialStatusChanged` (contracts 1.72.0).
- It carries opaque ids, the credential kind, status, validity date and the source (HUMAN).
- `correlationId` is the organisation's onboarding application; `causationId` is the PRVER event.
- There is no name, no licence number and no document.
- Every event is validated against the contract before it is queued.
- A submission is not an event.

## OB-25 org-import receiver
The receiver was already built (`marketplace/kiorex-import.*`, per kiorex-contracts docs/ORG_IMPORT.md):
- HMAC-signed client with the `ONBOARDING_IMPORT` scope;
- `importBatchId` tags, MRN allocation, dedupe by national id or phone and first name;
- chunk-atomic and idempotent, with rollback that keeps signed clinical records.

The backlog's "unbuilt" was outdated. OB-25 now puts it behind `clinic.org_import_receiver`: OFF answers 403 `FEATURE_DISABLED` for records and
rollback and provisions nothing. An organisation the receiver already provisioned is evaluated as itself; a first chunk is evaluated globally. With no
flag service the receiver is OFF.

## Kiorex saved application and server-side gates (OB-09, OB-11)
`ProviderApplicationPort` mirrors the organisation's record to Kiorex's provider application API (contracts 1.78.0
`openapi/kiorex-provider-onboarding.v1`, product-facing base `/api/v1/partners/v1/provider-applications`), still under
`clinic.onboarding_engine`.

**LIVE adapter.** It signs every call like other Kiorex partner calls (contracts `signKiorlyRequest` plus `X-Kiorly-Org-Ref`; the platform
verifies with `verifyKiorlyRequest`). The Clinic:
- creates the application with an Idempotency-Key;
- submits it once its own record is submitted;
- attaches an opaque evidence pointer per task (`kiorly-clinic:<org>:prver:<task>`; the documents stay in the Clinic);
- reads the server-side activation decision (risk, unmet requirements, restricted capabilities, the five gates).

Only a Kiorex person verifies a task, and only Kiorex decides activation. The adapter is LIVE only with
`KIORLY_PROVIDER_APPLICATIONS_MODE=live` plus the Kiorex API base and the partner key and secret; otherwise it is MOCK (tests and development).

**Sync.** The Clinic syncs after every change, and when ON-04 is opened and the last sync is more than 10 minutes old. It stores the platform
application id, the gates and the sync time. A failure keeps the last known gates and records only an error code; it never breaks the Clinic's own record.

**ON-04.** Shows "Kiorex decision": the five gates, open or not yet.

**Contract test** (`provider-application-contract.node.test.ts`). An in-process Kiorex:
- verifies every signature;
- checks every call is an operation of the OpenAPI;
- validates request and response bodies against its schemas.

It covers create, submit, evidence and gates, a second sync that reads instead of creating, and a wrong secret (401).

**Platform drift found by the signed client, resolved in contracts 1.78.0.** In order:
1. a signed product base `/partners/v1` (the ops routes are not part of the contract);
2. the organisation comes only from the signed header;
3. ProviderApplication gains `orgRef`, `revision`, `expiresAt`, `riskSignals`, `restrictedCapabilities`, and tasks gain `dependsOn` and
   `expiresOn`;
4. activation gates answer `ActivationDecision`;
5. `policyPackVersion` can be up to 255 characters.

The contract test now uses those shapes: the full engine policy version, no `orgRef` in the body, and the signed product base.

## Waiting for close-platform
- **Ops centre (OB-15):** being built by the super-admin session; the Clinic stays on the contracts.
- **LIVE use:** the platform's signed partner controller (close-platform is pushing it after its CI run).

## Tests
- `apps/api/src/onboarding/workflow/wave3-onboarding-engine.integration.test.ts`:
  - OFF parity, and the ON record lifecycle;
  - person-only verification, idempotency and concurrency;
  - the restriction matrix and staff invites.
- `apps/web/e2e/ob22-provider-policy-off.spec.ts`: no application panel while OFF.
