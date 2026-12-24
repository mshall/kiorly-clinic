# AH-C2 / V20.2 F-01 (D10): owner of the partner registry (`PartnerRegistration`) and a path that keeps inbound partner-webhook authentication alive without the Marketplace

Author: W158 (Claude), 25 Dec 2026. Status: DESIGN, PROPOSED to DeepSeek (AH-C2 schema owner) and the coordinator. Evidence: CODE-READ unless stated. Nothing implemented or deployed by this document.

## 1. Facts (CODE-READ)
- Table `PartnerRegistration`: id, kind (PHARMACY, LAB, LAB_NURSE, RADIOLOGY, DENTAL), name, baseUrl, clientKey, `clientSecretEnc`, `webhookSecretEnc`, active, `labRegistrationId`, timestamps. Classified MARKETPLACE (`data-split.json`, basis declared).
- Inbound auth: `@kiorly/platform` `partners/partners.service.ts` `webhookAuth(kind, clientKey)` finds the active registration by (kind, clientKey) through `MARKETPLACE_OWNED_ACCESS` and decrypts the webhook secret. With the Marketplace database or its owner-read routes unavailable, every partner result event is refused (fail closed, but a full outage of inbound partner traffic).
- Outbound: `conn()`, `webhookTarget()`, `activeRegistrations()` use the same access. Provider code reads it 17 times (partner-onboarding 176/292/336/340, lab, pharmacy, imaging x6, verticals x3, survey x2); the Marketplace itself reads it in `rx-relay` (pharmacy directory, eRx webhook target), `feedback`, `rx-consent`, commissions and passport partner auth (claimed-header existence check).
- Writers: ops console and partner onboarding go-live, both in the provider zone, call `PartnerRegistry.upsert`, which writes through the Marketplace owner port.
- The provider database already carries a `PartnerRegistration` table (derived schema), currently not the authority.

## 2. Owner decision
**Provider.** Business owner: provider onboarding (the registration is the outcome of a `PartnerConnection` going LIVE; `PartnerConnection.registrationId` already points at it). Security owner: the service that uses the credentials at request time (inbound webhook verification, outbound signing, imaging, verticals, survey) is the provider. The Marketplace needs the registry for the eRx pharmacy relay, feedback and two existence checks, and already has a signed provider-owned read/access port (`PROVIDER_OWNED_READS` / `PROVIDER_OWNED_ACCESS`), so it consumes the registry as a provider-owned table: the allowed direction (Marketplace may depend on the provider, never the reverse).

Rejected: (a) keep MARKETPLACE and add a cache in the provider: secrets in two places with no single writer; (b) a new model name (as for the nonce): both services need the SAME rows, so a second model would fork the credentials.

## 3. Target and phases (expand, then contract; small additive PRs)
| Phase | Change | Repo |
|---|---|---|
| P1 (expand) | Reassign `PartnerRegistration` to `PROVIDER` in `data-split.json` (regenerated maps). No DDL: the provider baseline already has the table. Marketplace table untouched (no drop); Marketplace readers keep their own copy until P3. | marketplace, backend-components pin |
| P2 (backfill, idempotent) | provider `scripts/partner-registry-backfill.mjs`: copy rows from the marketplace owner-read port by id (`ON CONFLICT (id) DO NOTHING`), compare counts and a digest of (id, kind, clientKey, active, ciphertext digests); dry-run default; synthetic fixtures only in tests. The field-encryption key must be the same in both services (UNVERIFIED: confirm with the secrets owner, else re-encrypt while copying). Never run on live data without the owner gate. | provider |
| P3 (switch reads) | Package `PartnerRegistry` reads through a per-service `PARTNER_REGISTRATION_ACCESS` binding: provider = own database, Marketplace = provider-owned port. `webhookAuth`/`conn`/`webhookTarget` keep their rules (active, kind, clientKey, env defaults never in production). `upsert` writes the provider table first; the Marketplace copy is fed by an outbox event until P4 so rx-relay keeps working. | backend-components, provider, marketplace |
| P4 (contract, later gate) | Marketplace readers move to the provider-owned port; Marketplace copy frozen, then dropped by a separate migration after the owner gate. Not in this lane. | marketplace |

Preserved: signature verification, timestamp skew, intake nonce ledger (`ProviderIntakeNonce`), webhook idempotency, `active` check, unknown client key = 401, no env secret in production, secrets encrypted at rest and never returned. Fail closed when the owner store cannot answer (nothing accepted, never "accept unsigned").

## 4. Negative tests required per phase
- P1: data-split and ownership-registry gates green; provider `derive-schema --check` green after the pin.
- P2: idempotent (second run inserts 0); a conflicting row with different ciphertext is reported, not overwritten; dry-run writes nothing; counts and digests equal.
- P3: unknown key 401; inactive registration 401; wrong secret 401; tampered body 401; stale timestamp 401; replayed event single effect; Marketplace port down: inbound auth still succeeds from the provider table; provider table unreadable: fails closed; production refuses the env secret; `conn()` for a pinned missing registration still `PARTNER_REGISTRATION_MISSING`.

## 5. Open points
1. DeepSeek: confirm PROVIDER ownership and that no AH-C2 role design assigns the registry elsewhere.
2. Secrets owner: identical field-encryption key in both services.
3. backend-components `src/partners/**` and `src/common/ports/owner-reads.port.ts` are shared with W135 ports-gen: claim before P3.
