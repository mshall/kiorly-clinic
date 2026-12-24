# Consent service unification: proposal (CAP-11, KUXF-12, W376)

Status: PROPOSAL, 26 Dec 2026. Documents and types only: no service, no migration, no change to any consent service, no data touched. Evidence labels: CODE-READ (files read on `origin/main` of each repo), UNVERIFIED (not run). Counsel review of wording and of any legal effect is a human step and is not claimed here.

Companion package: `@kiorly/signature` 0.1.0 in `kiorly-business-mobile` `packages/signature` (receipt shape, canonical content hash, one-way revocation, append-only reference ledger).

## 1. What the registry called "three copies" (CODE-READ)

Registry row D9 lists `consent.service.ts` in backend-components, pharmacy and lab as copies. Reading them shows three services for three different jobs that share a name and a few ideas. They are not byte copies, and a file-level merge would be wrong.

| | backend-components `src/patient/consent/consent.service.ts` | pharmacy `apps/api/src/platform/adapters/consent.service.ts` | lab `apps/api/src/modules/consent/consent.service.ts` |
|---|---|---|---|
| Job | Patient preference consent centre (marketing channels, analytics, record sharing, AI) | Consent proof for e-prescription dispensing and customer registry flags, mirrored to a consent registry port | Purpose-bound consent for cross-tenant lab referral sharing |
| Subject key | `sub` | `subjectRef` plus `patientId`, per `orgId` | `patientId` per `orgId`, with a `granteeId` (another organisation) |
| Shape | Append-only `ConsentRecord` rows, `granted` boolean, latest row wins; version = text version id; source; channel; IP hash; evidence (64 chars) | One row per consent with `status` ACTIVE, REVOKED, EXPIRED, updated in place; `expiresAt`; `tokenHash` for e-Rx; `providerRef`; `revokeReason` (free text, 200 chars); registry sync error | Append-only `ConsentLedgerEntry`, kinds GRANTED and REVOKED, `grantId`, `scopes[]`, `expiresAt`; database trigger forbids update and delete; decision by the shared `@kiorly/engines` `consent.ConsentLedger` |
| Revocation | New row `granted=false` | Status update in place, side effects on customer flags and prescriptions | New REVOKED row for the grant; second revoke is a conflict |
| Event out | Outbox `PatientConsentUpdated` in the same transaction | Webhooks in and out with the registry | Audit record only |
| Switch | none read | `CONSENT_MODE` | `LAB_CONSENT_CHECK` (inert when off) |
| Controller | preference-centre controller | `consent.controller.ts` (grant, list, status, revoke) | `consent.controller.ts` |

Observations (CODE-READ, for the owners; none is an incident):
- Only the lab ledger is append-only at the database level. Pharmacy updates in place, so the history of a changed status is not a ledger.
- Pharmacy keeps a free-text revoke reason; the other two do not. A free-text field is a place personal data can land. The receipt model uses reason codes only.
- Pharmacy `onEvent` can move an EXPIRED record back to ACTIVE on a registry "granted" event, while REVOKED is never reactivated. Whether an expired consent may be revived without a new act should be a stated rule, not an accident (the package model: only a new receipt revives).
- None records the exact text that was shown. Backend-components stores a text version id (with a placeholder `TODO_NEEDS_HUMAN_v0` until counsel approves wording); the others store none. Without a content hash, "which words did the person agree to" cannot be shown later.
- Four layers of consent exist already: these three, plus the shared engine `consent.ConsentLedger` (workspace `platform/engines`), plus per-feature capture (`clinic.passport_consent_v1`, marketplace `consent.ts`, `growthConsent.ts`). INI/DUP rows in CAP-11 are about the same things.

## 2. What to unify, and what not to

Unify (one contract, one reference implementation, many stores):
1. The **event shape**: an append-only entry with kind GRANTED or REVOKED, an opaque subject, a purpose code, scopes, a document reference (id, version, locale, content hash), actor role, times, a reason code on revocation, and a hash chain link.
2. The **rules**: revocation is one-way; a new grant is a new entry; expiry is derived, never written; withdrawal is effective at once; withdrawal needs a connection; no free text; no personal data beyond opaque ids.
3. The **verification function**: recompute hashes, check chain links, check the text hash.

Do not unify:
- Each product's **business effects** of a revocation (pharmacy blocks dispensing and clears customer flags; lab blocks referral sharing; backend-components stops sends). They stay in the product, triggered by the ledger state or by the event.
- The **registry port** of pharmacy (an external consent registry stays an adapter behind the ledger).
- The marketplace and Clinic per-feature capture screens: they call the shared contract later; they are not rewritten here.

## 3. Proposed contract (types only, not a service)

Home: backend-components, new entry `consent` (owner: backend-components owner, as the registry says), importing nothing from a product. The client side is `@kiorly/signature` (already built). The wire shape equals the package receipt and revocation record, so a receipt built on a device is the row a store keeps.

```ts
// Port every product store implements. Append-only: no update, no delete, in the interface and in the database (trigger, as the lab migration already does).
export interface ConsentLedgerStore {
  append(entry: ConsentReceipt | RevocationRecord): Promise<void>;           // rejects CHAIN_BREAK, DUPLICATE_ENTRY, UNKNOWN_RECEIPT, ALREADY_REVOKED (same codes as the package)
  headHash(key: ConsentKey): Promise<string | undefined>;
  entries(key: ConsentKey): Promise<Array<ConsentReceipt | RevocationRecord>>;
}
// Decision: the same pure function the package ships, run over entries(key).
export type ConsentDecision = { status: "NONE" | "ACTIVE" | "REVOKED" | "EXPIRED"; receiptId?: string; documentVersion?: string; scopes?: string[] };
// The backend adds what a device cannot be trusted for:
export interface StoredEntryMeta { receivedAt: string /* server clock */; ingestSource: "APP" | "WEB" | "STAFF_TERMINAL" | "IMPORT"; }
```

Table sketch (additive, per product database, name prefixed by product to keep separation):

```
consent_entry(id, tenant_ref, subject_ref, purpose, kind[GRANTED|REVOKED], entry_id[receiptId|revocationId],
              receipt_id, entry_hash, prev_hash, body jsonb /* the receipt or revocation exactly as received */,
              received_at, ingest_source)
UNIQUE (tenant_ref, entry_id, kind); INDEX (tenant_ref, subject_ref, purpose, received_at);
trigger: forbid UPDATE and DELETE.
```

The backend stores `body` unchanged (so the hash can be re-verified), recomputes the hash on write, and sets `received_at` from its own clock. The device `recordedAt` is kept but is not trusted time.

## 4. Mapping and migration (additive, reversible, no rewrite)

| Service | Step 1 (shadow) | Step 2 (read through) | Step 3 (retire) |
|---|---|---|---|
| lab | Closest to the target already: map `ConsentLedgerEntry` to `consent_entry` by view or dual write; keep the `@kiorly/engines` decision as the oracle and compare outputs | Gate uses the shared decision | Drop nothing; the lab table is the store |
| backend-components | Dual write `ConsentRecord` rows as GRANTED or REVOKED entries; map `textVersion` to a document reference; no hash for history before the change (stays `UNKNOWN_TEXT`) | `hasConsent` reads the decision; keep the outbox event | Old table frozen read-only, not deleted |
| pharmacy | New writes go to the ledger; `ConsentRecord` keeps `status` as a derived cache; registry port called from the ledger append hook | Dispensing check reads the decision | Free-text `revokeReason` stops being written; existing values stay as they are |

Rules for every step: additive migrations only; a restore point before any LIVE data step (coordinator ruling 1, 25 Dec); no backfill, rewrite or delete of existing consent rows without a founder gate; each step is shipped behind its own switch and compared against the old decision on synthetic data before anything reads from the new path. Consent history before the change is not given a content hash it never had.

## 5. Rules the contract must keep (from the founder KUXF directive)

- No legal-equivalence claim: label `RECORDED_ACKNOWLEDGEMENT`, field `legalEquivalence: NOT_ASSESSED`; the provider e-sign port (`provider-esign`, mock only, every result `NOT_ASSESSED`) stays the route if a market needs a legally effective signature, after counsel.
- The hash proves content integrity only. A stored receipt is evidence of what the system recorded, not of identity.
- No personal data beyond opaque ids; strokes never stored in the ledger; if a product must keep the drawn mark, it is a separate encrypted artifact referenced by `strokeDigest`, decided with counsel and security, not by default.
- Withdrawal is online only (offline class E) and is never behind the `kuxf.signature` switch.
- No sensitive data in links, notifications, logs or telemetry; the ledger never emits subject details.
- ar, en, fr, es everywhere; consent wording is counsel-owned; no silent fallback to another language; draft wording cannot back a production receipt.

## 6. Open decisions (owners and a human)

| # | Question | Proposed answer | Owner |
|---|---|---|---|
| 1 | Who owns the `consent` entry in backend-components | The backend-components owner (registry row D9) | coordinator |
| 2 | One purpose vocabulary or per-product | One code list in contracts, products extend by prefix | contracts owner |
| 3 | Do old records get a document reference | Yes as `UNKNOWN_TEXT`, never an invented hash | backend-components, pharmacy, lab owners |
| 4 | Retention of entries and of any stroke artifact | Entries follow the record retention rule; strokes not stored by default | founder with counsel |
| 5 | Legal effect per market | Not assessed; counsel only | human (counsel) |
| 6 | Should a shared tiny hashing package replace the private SHA-256 copies (document-capture and signature) | Yes, later, additive | KUXF owners |

## 7. Acceptance for the first increment (when owners accept)

1. The `consent` entry with the port, the pure decision function and the verification function, exported from `@kiorly/signature` logic by import, never copied (open decision 6 covers the hashing helper).
2. A store test suite (the package ledger tests as a conformance suite) that lab, backend-components and pharmacy stores must pass on synthetic data.
3. Lab shadow comparison green; nothing else changed. Then backend-components, then pharmacy, each as its own PR with its own owner.

Nothing in this proposal was deployed, enabled or executed.
