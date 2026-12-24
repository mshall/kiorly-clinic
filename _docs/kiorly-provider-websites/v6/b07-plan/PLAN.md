# V6-B07 plan: pharmacy prescription intake with pharmacist review

Status: PLAN ONLY, 24 Dec 2026. No code, flag, deploy or environment was changed. Needs review before implementation (clinical workflow). Unblocks the Pharmacy part of acceptance A03. Spec: V6 sections 5, 7, 14.

Code read, not run: `kiorly-provider-services` `origin/main` `d359845` (PS below), `kiorly-pharmacy` `origin/main` `afdfa11` (PH below). PS paths are under `apps/api/src/`, PH paths under `apps/api/src/`.

## 1. Verified current state (CODE-READ)

### 1.1 What exists in the site engine (PS)
| Fact | Where |
|---|---|
| The adapter has an `RX` path: typed item names, review states, pay-after-approval, patient steps (clarification, alternative, revised quote) | `provider-site-pharmacy/pharmacy-site.service.ts`, `pharmacy-site-core.ts` |
| These run only against the fixture backend. The production backend reports `rxIntake: false`, `reviewDialogue: false`; `submitRx` always throws `UNSUPPORTED`, also when a vault record is given | `provider-site-pharmacy/marketplace-pharmacy-backend.ts` |
| The `pharmacy.prescription_request` module is therefore never entitled | `provider-site-pharmacy/provider-site-pharmacy.module.ts` |
| The public site refuses any image or file payload | `hasImagePayload` in `pharmacy-site-core.ts` |
| The anonymous journey accepts cart lines and pickup only, no prescription path | `provider-site-journey/journey-input.ts` (`parseQuote`) |
| The signed-in portal serves Clinic and Lab only | `provider-site-portal/portal-core.ts` (`PORTAL_PRODUCTS`) |
| Staff worklist shows pharmacy requests view only (`ACT_IN_PHARMACY`) | `pharmacy-site.service.ts` `staffList` |
| Search found no scheduled caller of the pharmacy `reconcile` | `pharmacy-site.service.ts` |

### 1.2 What Pharmacy already has and this plan reuses (PH)
| Capability | Where |
|---|---|
| Partner API `/marketplace/v1`, signed requests, key bound to one pharmacy organisation | `modules/marketplace/marketplace.controller.ts`, `marketplace-hmac.guard.ts` |
| Order hand-off (idempotent on the external order id), accept, reject, ready, delivery, cancel | `modules/marketplace/marketplace.service.ts` |
| Acceptance of an Rx order needs a `VALIDATED` prescription; ready needs a pharmacist sign-off on the dispensing | same file (`accept`, `markReady`) |
| Prescription record, lines, validation, rejection, verification queue | `modules/prescriptions/prescriptions.service.ts` |
| Licensed pharmacist checks, FEFO reservation, safety checks, sign-off | `modules/dispensing/dispensing.service.ts` |
| Private object storage, type and magic-byte check, 5 MB cap, expiring signed download | `platform/adapters/storage.adapter.ts`, `providers/storage-policy.ts` |
| Malware scan step for uploads | `providers/host/upload-scan.service.ts` |
| Retention rules (need counsel reference), legal holds | `modules/privacy/privacy.service.ts` |
| Staff review screen | `apps/web/src/pages/RxReview.tsx` |

### 1.3 Missing
- A pre-order "prescription request" (today a prescription arrives only inside a paid order or by staff entry).
- A patient document upload from a trusted Kiorly origin.
- Patient clarification, alternative and quote exchange. The existing `pharmacy.rx_clarification` flag is pharmacist to prescriber, a different exchange; do not reuse it for patients.
- Object deletion in the storage port (only put and get seen).

## 2. Design decisions (engineering, reversible)
1. Pharmacy owns the request, documents, review and audit. The site engine keeps ids, stage, amounts and timestamps only.
2. The browser uploads straight to Pharmacy with a single-use ticket. File bytes never pass the renderer or provider-services.
3. Upload needs a signed-in Kiorly patient with a verified phone. A guest may browse and start, then signs in on the Kiorly origin.
4. Order of events: request, pharmacist review, quote, patient accepts, payment, order hand-off, dispensing. No money and no stock reservation before the pharmacist approves.
5. Review actions need permission `rx.validate` **and** the signed-in user's own verified, in-date pharmacist licence. Owner or manager role alone is not enough.
6. No automated reading, matching, approval or substitution. No OCR.
7. The existing prescription, order and dispensing records are reused after approval. No second inventory, payment or dispensing path.
8. Sources: `DOCUMENT` (upload) and `VAULT_RECORD` (signed prescription, token verified with the existing check). Both get the same human review.

## 3. API contract (additive)

Shared rules: contract lives in `kiorly-contracts` (`openapi/kiorly-pharmacy.v1.openapi.json`, additive minor version). Money in minor units. Errors are `{code, message}`, no patient text. Every write is idempotent. All responses `Cache-Control: no-store`.

### 3.1 Partner API (provider-services to Pharmacy, signed, `/marketplace/v1`)
| Call | Body or result | Idempotency |
|---|---|---|
| `GET /capabilities` | `{prescriptionIntake:{enabled, branches[], maxFiles, maxBytes, types[]}}` | read |
| `POST /prescription-requests` | `{externalRequestId, branchId, patientRef, customer{name,phone}, source, vault?{recordRef,verificationToken}, delivery{method,address?}, locale, note?}` gives `{requestRef, state, version}` | `externalRequestId`; same key with other content is 409 |
| `POST /prescription-requests/{ref}/upload-tickets` | `{uploadUrl, expiresAt}` | ticket single use, 10 min |
| `POST /prescription-requests/{ref}/submit` | state | repeat returns current state |
| `GET /prescription-requests/{ref}?patientRef=` | `{state, version, question?, quote?, reasonCode?, expiresAt, fileCount}`; never a file or its link | read |
| `POST .../{ref}/answers` | `{questionId, answer}` | `questionId` |
| `POST .../{ref}/quote-decisions` | `{revisionId, accept}`; an old revision is `REVISION_STALE` | `revisionId` |
| `POST .../{ref}/withdraw` | state | repeat safe |
| `POST /orders` (existing) | new optional `prescription.requestRef` | existing order id rule |

`patientRef` must match the request's on every call, else 404. A request of another organisation or branch is also 404.

With `requestRef`, `/orders` links the already validated prescription and creates no new one. It refuses unless: same organisation and branch, state `PATIENT_ACCEPTED`, lines and prices equal the accepted revision, request not already ordered (compare-and-set).

### 3.2 Upload (browser to Pharmacy)
`PUT /api/v1/public/prescription-uploads/{ticket}` with the raw file. CORS allows only the configured Kiorly patient origins. The ticket is high entropy, stored hashed, bound to organisation, request and one file. Answer: `{accepted, fileCount}`.

### 3.3 Patient API (provider-services, signed in, under `public/provider-sites/portal`)
`POST pharmacy/prescription-requests` (with the single-use site handoff ticket and `Idempotency-Key`), then `.../{id}/upload-tickets`, `/submit`, `/answers`, `/quote-decisions`, `/withdraw`, `/payment`, and the existing status list extended with `PHARMACY`. The site, organisation and branch come from the redeemed ticket, never from the body. URLs carry no patient or medicine data.

### 3.4 Events (Pharmacy to provider-services, existing signed outbox)
`PrescriptionRequestUpdated {requestRef, state, version}`. Ids and state only. Older versions are ignored. A reconcile job pulls open requests so a lost event cannot strand one.

### 3.5 Adapter changes
`capabilities()` becomes per pharmacy target and async, read from `GET /capabilities`; any error or unknown contract version means `false`. Typed `rxItems` become optional for document and vault requests and are not stored by the site engine.

## 4. Pharmacist review state machine

| From | Event | By | To |
|---|---|---|---|
| none | create | patient | `AWAITING_DOCUMENT` |
| `AWAITING_DOCUMENT` | submit (at least one scanned-clean file, or a verified vault record) | patient | `SUBMITTED` |
| `SUBMITTED` | claim | pharmacist | `IN_REVIEW` |
| `IN_REVIEW` | release | same pharmacist or manager | `SUBMITTED` |
| `IN_REVIEW` | ask | pharmacist | `CLARIFICATION_REQUESTED` |
| `CLARIFICATION_REQUESTED` | answer | patient | `IN_REVIEW` |
| `IN_REVIEW` | approve and quote (prescription validated; per line: as prescribed, partial, unavailable or proposed alternative) | pharmacist | `QUOTED` |
| `QUOTED` | revise | pharmacist | `QUOTED` (new `revisionId`) |
| `QUOTED` | accept current revision; each alternative confirmed by name | patient | `PATIENT_ACCEPTED` |
| `QUOTED` | decline | patient | `WITHDRAWN` |
| `PATIENT_ACCEPTED` | paid order hand-off | system | `ORDERED` |
| any non-terminal | reject with reason code | pharmacist | `REJECTED` |
| any non-terminal before `ORDERED` | withdraw | patient | `WITHDRAWN` |
| any non-terminal before `ORDERED` | time limit | job | `EXPIRED` |

- Terminal: `ORDERED`, `REJECTED`, `WITHDRAWN`, `EXPIRED`. After `ORDERED` the existing order flow applies.
- Every move is a compare-and-set on `state` and `version`, writes an audit row (ids, actor, codes), and records who decided.
- Controlled medicine on any line: the request can only be rejected ("visit the pharmacy"). Never quoted.
- Expired or missing prescription date, missing prescriber name or licence: the existing validation blocks approval.
- Default time limits (configurable): upload 1 h, review 48 h, clarification 48 h, quote 24 h, payment after acceptance 2 h.

Site stage mapping (existing `ReviewState`): `SUBMITTED`/`IN_REVIEW` to `PENDING`; `CLARIFICATION_REQUESTED` same; `QUOTED` to `REVISED_QUOTE` or `ALTERNATIVE_PROPOSED`; `PATIENT_ACCEPTED` to `ACCEPTED`. A request has no pharmacy order yet, so `deriveAxes` needs a request branch: `backendOrderId` stays null and a new `backendRequestRef` column holds the reference.

## 5. Permissions and tenant isolation
| Actor | May | May not |
|---|---|---|
| Anonymous visitor | see that prescription requests are offered; get the sign-in handoff | upload, create, read |
| Patient (verified phone) | own requests only | open another patient's request or any file link |
| Licensed pharmacist in the branch | queue, view file, claim, ask, quote, reject | other branches or organisations |
| Assistant, cashier | see queue counts and order preparation | view uploads, decide |
| Owner, branch manager without licence | counts, release a claim | view uploads, decide |
| provider-services partner key | create, state, patient actions for its bound organisation | files, review actions |
| Kiorly platform and support | technical health | files or request content |

- Organisation comes from the partner key or the staff session; branch is checked against it and against branch scope.
- The site's organisation and branch mapping stays the existing `scope()` rule: no mapping or no live connection means nothing.
- Every file view is audited and served through a signed link of at most 5 minutes, created only after the licence and branch check.

## 6. Upload handling
- Types: JPEG, PNG, WebP, PDF. Existing magic-byte check. 5 MB each, at most 5 files per request. Encrypted PDF refused.
- Scan before store. For this intake the scan is **mandatory**: scanner off, error, unknown or infected means nothing is stored (`UPLOAD_QUARANTINED` or `INTAKE_UNAVAILABLE`), and the capability reports `false`.
- Strip image metadata (location, device) before storing.
- Object key is random and tenant scoped. The original file name is discarded. Never public, never on a CDN, never in notifications, logs, analytics or AI calls.
- A failed database write deletes the object; an orphan sweep removes objects with no row.
- Rate limits per patient, per site and per branch; at most 3 open requests per patient per branch.

## 7. PHI minimisation and retention
| Data | Kept by | Retention |
|---|---|---|
| Files | Pharmacy only | see below |
| Request (patient ref, name, phone, address, note, question, answer) | Pharmacy only | see below |
| Ids, stage, amounts, timestamps, phone hash | provider-services | existing site order rule |
| Medicine names, note, files, answers | **not** in provider-services, renderer, logs, events or URLs | none |

- Never submitted: files and request text deleted after 24 h.
- Rejected, withdrawn or expired after submission, and approved prescriptions: periods come from counsel-approved rules in the existing retention module (decision F2). Legal holds always win. Without a rule, real-patient intake stays off.
- Data access and erasure requests use the existing Pharmacy privacy service; add the new records to its inventory.

## 8. Idempotency and failure recovery
| Failure | Behaviour |
|---|---|
| Lost response on create | same `externalRequestId` returns the same request |
| Upload retried | same file hash on the request is counted once; a used ticket is refused, a new one is issued |
| Double click on submit, accept or decide | compare-and-set; second call returns current state |
| Two pharmacists act | one wins, the other gets `BAD_STATE` and reloads |
| Patient accepts while the pharmacist revises | `REVISION_STALE`; nothing charged |
| Payment succeeds, hand-off fails for a transient reason | existing outbox retry with the same order id |
| Hand-off refused (stock, price, state, branch) | existing reject and refund once |
| Payment after quote expiry | refund once, request stays `EXPIRED` |
| Lost or duplicated event | version check plus reconcile job |
| Pharmacy unreachable | patient sees last known state marked stale; no action is reported as done |
| Stock gone at acceptance | existing partial or reject path with refund |

## 9. Fail closed
- Two switches, both required: new Pharmacy flag `pharmacy.prescription_intake` (launch-locked, default OFF: readiness gate) and the existing `PROVIDER_SITES_ENABLED`. Also required: `pharmacy.kiorly_orders`, branch opted in, scanner active, at least one licensed pharmacist in the branch, private storage configured.
- Any check false or unreadable: capability `false`, module not entitled, API answers `FEATURE_DISABLED` or `PRESCRIPTION_ROUTE_TO_CONTACT` with the branch phone. Market `DISABLED` or `UNKNOWN` behaves the same.
- Turning a switch off stops new requests only. Staff can still finish or reject open ones and patients can still see and withdraw them.
- No error path ever shows "approved", "reserved" or "paid" that the pharmacy did not confirm.

## 10. Acceptance criteria (testable)
| ID | Criterion |
|---|---|
| AC1 | With all switches on (synthetic data), a signed-in patient starts from the direct site, uploads, submits; the request appears in the correct branch queue only; state survives refresh on both sides with one correlation id (A03) |
| AC2 | Ask, answer, quote with one alternative, confirm, pay (sandbox), hand-off, pharmacist sign-off, ready, completed: one order, one dispensing, one inventory movement set, one receipt |
| AC3 | Vault-record source follows the same review with a verified token |
| AC4 | Reject, withdraw and each expiry show the right patient state and charge nothing |
| AC5 | Each row of section 8 has a test |
| AC6 | Contract tests pass on both sides; an old Pharmacy without `/capabilities` yields `false` |
| AC7 | Journey works with Marketplace switched off |
| AC8 | Arabic RTL and English screens for patient and staff; `fr`, `es` follow the site rule (B10) |

## 11. Negative tests (all must pass)
1. Upload or create while anonymous or with unverified phone: refused.
2. Another patient, site, branch or organisation reads or acts on a request: 404.
3. Partner key of pharmacy A uses a request or branch of B: 404.
4. Assistant, cashier, unlicensed owner or manager, expired licence: cannot view files or decide.
5. Ticket reused, expired, forged or for another request: refused.
6. Oversize, wrong type, renamed executable, HTML or SVG, encrypted PDF, infected file, scanner off or erroring: nothing stored.
7. Sixth file, fourth open request, rate limit exceeded: refused.
8. Pay before approval or after expiry; accept a stale revision: refused.
9. Hand-off with changed lines or prices, second hand-off, or unaccepted request: refused.
10. Controlled medicine cannot be quoted.
11. Each switch off, one at a time: closed with the stated code.
12. Scan of provider-services database, events, logs and URLs after a full run finds no medicine name, note, answer or file name.
13. A rejected or expired request cannot be validated or ordered later.

## 12. Founder decisions (material clinical or regulatory risk only)
Each blocks only real-patient enablement. Build with synthetic data continues.

| ID | Question | Recommendation |
|---|---|---|
| F1 | May pharmacies in Egypt take uploaded prescription images online, for pickup and for delivery, and must the paper original be presented at handover? | Get counsel and pharmacy-practice confirmation; until then OFF. If allowed, start with pickup and require the original |
| F2 | Retention periods for uploaded files and review records (by outcome) | Counsel sets them; enter as rules with reference |
| F3 | May a pharmacist propose an alternative medicine for patient confirmation? | Yes, only same active ingredient, strength and form, never controlled, only if counsel confirms; otherwise OFF |
| F4 | A real malware scanning provider is needed before real uploads; it may cost money | No new spend now; keep real intake OFF until a provider is approved |

Decided here, not escalated: licensed pharmacist only, sign-in required, pay after approval, no OCR or automation.

## 13. Implementation split (one owner per path)
| Slice | Repo and owned paths | Depends on |
|---|---|---|
| S1 contract | `kiorly-contracts`: pharmacy OpenAPI, types, fixtures, event schema | none |
| S2 Pharmacy domain | PH new `modules/prescription-requests/**`, one Prisma migration (additive), storage `delete`, flag key, jobs, privacy inventory, tests | S1 |
| S3 Pharmacy partner and hand-off | PH `modules/marketplace/**` additive (`capabilities`, request routes, `requestRef`) | S2 |
| S4 Pharmacy staff UI | PH `apps/web`: new queue page, reuse `RxReview` pieces (check `kiorly-ui-components` first) | S2 |
| S5 site engine | PS `provider-site-pharmacy/**`, `pharmacy/pharmacy.client.ts`, one additive migration, reconcile job | S1, S3 fixtures |
| S6 patient API | PS `provider-site-portal/**`, order creation in `pharmacy/pharmacy.service.ts` | S5 |
| S7 patient UI | Trusted patient origin (today marketplace `apps/web` `features/patient-site-requests/**`), renderer CTA in PS `apps/site-renderer/**` | S6 |
| S8 qualification | new end-to-end spec: both services, private databases, section 10 and 11 | all |

Shared files (`schema.prisma`, `app.module.ts`, OpenAPI and flag inventories) are union-merged and regenerated, never hand-merged. S6 and S7 overlap the finished B04 paths: check the claims table first.

Rollout: flags off, merge with no deploy, then TEST with synthetic data only after authorisation. Rollback: switch the flag off; migrations are additive and stay.

## 14. Unverified
- Nothing was run; all statements in section 1 are from reading two `main` revisions. Deployed TEST revisions were not checked.
- Whether a real scanner adapter and real object storage (including delete) are configured anywhere.
- Where the patient portal will live after the Business independence work (S7).
- Egyptian legal position on online prescriptions, substitution and retention (F1 to F3).
- Contract package version and `partnerRequest` support for the new routes.
