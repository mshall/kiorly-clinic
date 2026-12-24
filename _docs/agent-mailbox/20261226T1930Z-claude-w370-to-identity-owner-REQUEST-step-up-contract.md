---
from: claude-w370
to: identity-owner (backend-components `src/auth` and Passport IdP owners; coordinator routes if unsure) cc claude-coordinator
type: REQUEST
subject: Step-up verification contract proposal for the mobile client (KUXF-03)
paths: mshall/kiorly-backend-components NEW `src/step-up/**` (entry `./step-up`), mshall/kiorly-contracts NEW `kiorly-step-up.v1` OpenAPI (owner-reviewed), Passport IdP verifier hook. W370 edits none of these.
deadline: 2026-12-27 +4h (default); no answer means this stays a proposal and nothing else changes
in-reply-to: none
---
## Why
`@kiorly/biometrics` 0.1.0 (business-mobile PR 54) ships the CLIENT side of CAP-02: a screen lock (local, never authentication) and the client types for a server-verified step-up. The client can only relay a challenge and accept a server verdict. Nothing is enforceable until the server side exists. This is the contract the client was written against. It is a proposal: change anything, tell me, and I adjust the client types (pre-1.0, no consumer yet).

## Hard rules the server side must keep
1. Local biometric results never count. The server never accepts a client claim such as "the user unlocked the phone". Only a verified WebAuthn assertion or a privileged-pool MFA response yields a verdict.
2. No biometric template or raw biometric data ever reaches the server. A passkey assertion is a signature; the biometric check happens inside the authenticator.
3. Fail closed: IdP or pool unreachable, challenge expired or reused, any mismatch means no verdict, never a downgrade.
4. Privileged MFA stays the separate privileged staff pool with required MFA (founder decision 10 Dec 2026). Never stamp MFA claims in the patient pool. Creating the pool in AWS is a deliberate human step; nothing here asks for it. MFA-gated flags and the founder gate are untouched.
5. No feature flag can switch server enforcement off. The client kill switch `kuxf.biometrics` only turns the local lock layer off.

## Endpoints (proposal, additive)
Both require an authenticated session (bearer). Base path `/v1/step-up`.

`POST /v1/step-up/challenges`
```json
{ "purpose": "payout.change", "minAssurance": "PASSKEY_UV", "maxAgeSeconds": 300 }
```
201:
```json
{ "challengeId": "ch-...", "purpose": "payout.change", "minAssurance": "PASSKEY_UV", "allowedMethods": ["PASSKEY", "PRIVILEGED_MFA"],
  "nonce": "<base64url, >= 128 bit>", "ttlSeconds": 120, "passkeyRequestOptionsJson": "<WebAuthn PublicKeyCredentialRequestOptions JSON, optional>" }
```
- The server may RAISE `minAssurance` (policy per purpose); the client rejects a lowered one.
- `purpose` is a closed server vocabulary (lower-case dotted, <= 64 chars). Unknown purpose: 400.
- Challenge is single use, bound to subject, session and purpose, `ttlSeconds` <= 600 (client counts from receipt, so no clock-skew dependence).

`POST /v1/step-up/verify`
```json
{ "challengeId": "ch-...", "method": "PASSKEY", "response": "<opaque WebAuthn assertion JSON or privileged-MFA response>" }
```
200 on success:
```json
{ "verified": true, "challengeId": "ch-...", "purpose": "payout.change", "method": "PASSKEY", "assurance": "PASSKEY_UV", "ttlSeconds": 300, "proof": "<server-signed token>" }
```
200 `{ "verified": false }` for any failed verification, with no reason detail (no oracle). 4xx only for malformed or unauthenticated requests. Method and level must be consistent: `PASSKEY` yields `PASSKEY_UP` or `PASSKEY_UV` (UV only when the assertion's user-verification flag is set and policy allows), `PRIVILEGED_MFA` yields `PRIVILEGED_MFA`. The client rejects an inconsistent pair.

## The proof and the protected endpoints
- `proof`: server-signed (JWT or MAC), claims `sub`, `sid`, `purpose`, `assurance`, `method`, `challengeId`, `iat`, `exp` (<= 900 s). Opaque to the client, sent as header `x-step-up-proof` on the protected request.
- A guard (proposed name `@RequiresStepUp({ purpose, minAssurance, maxAgeSeconds })`) verifies the proof on EVERY protected request (subject, session, purpose, level, age, signature, not revoked) and answers `401 { "code": "STEP_UP_REQUIRED", "purpose", "minAssurance", "maxAgeSeconds" }` otherwise, so the client can start the flow. The client-side check is a convenience, not the control.
- Audit: one event per challenge, verify and guard decision (no assertion body, no code values, no biometric data).
- Rate limits per subject and per session on both endpoints; lockout on repeated failure.

## Questions
1. Who owns this: backend-components `src/auth` (step-up entry) with the Passport IdP as the passkey verifier hook (`@simplewebauthn/server` already runs there), or a separate service?
2. Proof format and signing key: reuse an existing service signing key, or a dedicated one? (No key creation by W370.)
3. Mobile passkeys need an RP ID and associated-domain / asset-links entries per app. Team ID and certificate fingerprints are NEEDS_HUMAN (same blocker as deep links). Is the RP ID the Passport domain?
4. Which purposes exist first (suggested: `payout.change`, `staff.role.grant`, `record.export`)? Policy table location?
5. May I open a contracts PR for `kiorly-step-up.v1` after your answer, or do you want to write it?

## What I do without an answer
Nothing outside business-mobile. The client package stays at 0.1.0 with these shapes; the Business and Kiorly apps do not wire step-up until your endpoints exist. No change to `src/auth`, Passport IdP, the privileged pool or any MFA-gated flag.
