# Q-810 analysis: free-text legal fields in the F4 relationship reviewer projection

Status: DECISION-READY ANALYSIS (docs only). Evidence label: UNVERIFIED for any legal conclusion. No decision is taken here; the decision belongs to privacy counsel (question list in section 6) and then the founder per class D/G rules. Risk 4. Repo `kiorly-backend-components` (BC), baseline `e7522c8` (main after PR 271, F4 at `src/service-ports/relationship-owner-decision-ops.ts`, `relationshipReviewerProjection`).

## 1. What F4 returns today

`relationshipReviewerProjection` returns a fixed 22-field row to an authorised owner-side identity reviewer only (role check before the read; unauthorised and unknown id answer identically). Free-text legal fields are copied through with `textOrNull` (type check only; no length bound, no pattern, no redaction). `restrictions` is mapped to two keys: `familyScope` (filtered to the closed `DELEGATION_SCOPES`) and `purposes` (every string kept, de-duplicated; no allow-list, no length, no count). Reviewer reads add no audit row. No consumer is wired (serve off).

## 2. Field by field

| Field | Written by (BC) | Write-time bound | Projection bound | What could leak |
|---|---|---|---|---|
| `reason` | `decide`, `change` (DTO `Length(1,300)`), lifecycle `end` (merge/split reason, caller supplied), offboarding revoke (fixed `OFFBOARDED`) | 300 chars on HTTP DTOs; lifecycle path not DTO-checked in the files read | none | Clinical or family narrative typed by staff or patients ("estranged husband", diagnosis, court case, abuse context), names, phone numbers, national IDs. Highest risk: it is prose. |
| `evidenceRef` | `request`, lifecycle carry-over; family-hub verify has pattern `^[A-Za-z0-9:_./-]{3,120}$` ("a reference, not the document") | `Length(1,256)` on relationship DTO; no pattern on this path | none | Meant as a pointer, but a free string can hold a filename with a person name, a national ID number, a URL with a token, or the evidence content itself. |
| `agreementRef` | `request`, lifecycle carry-over | `Length(1,128)` | none | Contract number is low risk; free string can still hold party names or contract text. |
| `requestedBy` | `request` (`u.sub`) | system value | none | Passport subject id of a patient, guardian or staff; a stable identifier that links the relationship to a person across systems (pseudonymous, still personal data). |
| `decidedBy` | `decide` (`u.sub`) | system value | none | Same: identifies the deciding staff or counterparty. Employee personal data. |
| `suspendedBy` | `change` (`u.sub`) | system value | none | Same; also reveals who suspended a (possibly family or delegation) relationship. |
| `purposes` (in `restrictions`) | `request` validates against `PURPOSES = ADMIN, CARE, FINANCE, OPERATIONS`; other write paths (lifecycle carry-over, direct DB) are not re-validated | allow-list at one write path only | any string, no length, no count | Rows written before or outside that path can carry arbitrary strings; F4 forwards them. Unbounded size also a response-size and log-injection concern. |

Related, not in scope of the six fields: `requestedSide`, `type`, `sourceId`, `targetId`, `branchId` are closed or id-shaped but also unbounded beyond `hasText` length checks; ids are personal data of the same class as `*By`.

Cross-cutting leak paths: (a) reviewer read is unaudited, so a legitimate reviewer cannot later be shown to have read a field and misuse is undetectable; (b) the same strings are also copied into the identity support history (`support.record` stores `reason`), so a redaction at F4 alone does not clean history; (c) once a consumer is wired, the projection can end up in logs, caches, tickets or exports outside the owner boundary; (d) cross-border or multi-market reviewers (market is excluded from the projection but the content may not be).

## 3. Options (per field class)

| Option | Mechanism | Pros | Cons / residual risk |
|---|---|---|---|
| A. Drop | Remove the field from the F4 projection (return only presence boolean or nothing) | Zero leakage through F4; simplest to prove by test | Reviewer loses information they may legitimately need; a legal duty to show reason/evidence to a reviewer would be unmet |
| B. Hash or opaque reference | Return a salted/keyed hash or a stable opaque handle; reviewer resolves via an audited lookup at the owner | Pointer value not exposed; supports equality checks and joins | Hash of low-entropy text is guessable; adds a lookup path; hash of a person id is still pseudonymous |
| C. Structured enum or shape | Replace free text by a closed reason-code set (`reason`), a validated pattern and length for refs (as family-hub already does), allow-list for `purposes` with max length and max count | Provable by tests; no free text crosses; matches how `reasonCodes` already work | Needs product agreement on code sets; legacy rows need mapping or a fallback `LEGACY_UNCLASSIFIED`; loses nuance |
| D. Redaction at write | Reject or scrub at every writer (DTO, lifecycle, carry-over) so stored values are already safe | Fixes all readers and the support history; strongest long-term | Writer-side change across paths; does not fix existing rows without a backfill (migration, additive only); risk 4 data change |
| E. Read-time redaction | Pattern masking in the projection (names, digits, emails) | Quick; no schema | Heuristic, will miss; false assurance. Not recommended as the only control |
| F. Keep as is with controls | Keep fields, add F4 read audit, role scoping, retention | Preserves reviewer utility | Does not close the free-text risk; relies on trust |

Identifier fields (`requestedBy`, `decidedBy`, `suspendedBy`) are a different problem from prose: they are system values, so B (opaque actor handle, resolved only by an audited owner lookup) or A fit better than C.

## 4. Recommendation (engineering recommendation only, subject to counsel)

1. `reason`: C for the projection (closed reason-code set plus an optional bounded note only if counsel allows) combined with D at the writers going forward. Until the code set exists, A (drop) at F4.
2. `evidenceRef`, `agreementRef`: C (pattern as in family-hub verify, max length 120/128, "reference not document"), D at writers; legacy values that fail the pattern project as `null` plus a reason code.
3. `requestedBy`, `decidedBy`, `suspendedBy`: B (opaque actor handle) or A; return the raw `sub` only if counsel confirms a documented need.
4. `purposes`: C immediately. Allow-list `ADMIN, CARE, FINANCE, OPERATIONS`, max length 16 per value, max count 4; non-conforming values dropped. This is purely technical and does not depend on counsel.
5. Always: F4 read audit row (reviewer sub, relationship id, field set returned, time; no values), and a test proving free-text or oversized values do not cross.
6. Gate: no F4 consumer is wired and the serve flag stays off until counsel sign-off is recorded (queue row Done criteria). A and the `purposes` fix are safe to ship earlier because they only reduce exposure.

## 5. Acceptance (matches queue row Done)

Each field has either redaction or a closed value set; `purposes` has allow-list, max length, max count; unit tests prove free-text and oversized values do not cross (including Proxy/getter and non-string cases already covered by the guard helpers); counsel sign-off recorded with date and scope; evidence labels stay BUILT/FIXTURE_TESTED until reviewed.

## 6. Questions for privacy counsel (decisions not made here)

1. Classification: are `requestedBy`, `decidedBy`, `suspendedBy` (opaque Passport subject ids) personal data of patients, guardians and staff in each launch jurisdiction, and are they special-category when they identify a party to a guardianship or family-authority relationship?
2. Is `reason` or `evidenceRef` plausibly health data or other special-category data when staff enter it free-form? Does the answer change the lawful basis or require a DPIA before any consumer?
3. Purpose and necessity: what is the documented reviewer purpose for seeing each field, and is a closed reason code sufficient to meet it (data minimisation)?
4. May the actor identifiers be shown to a reviewer in clear, or must they be pseudonymised with resolution only through an audited lookup? Who may resolve?
5. Retention and erasure: how long may free-text values stay in the relationship row and in the support history, and how are erasure and rectification requests handled for text that cannot be edited (immutable history)? Is a backfill redaction of existing rows permissible and what record must it leave?
6. Audit: is a read audit (who, what field set, when, no values) required, recommended or sufficient, and what retention applies to the audit itself?
7. Cross-border: may reviewers in one market read relationship fields written in another; any localisation or transfer conditions?
8. Evidence handling: is a reference string acceptable if it can point to a document outside the system, or must references be system-generated ids only?
9. Notice and rights: does exposure to reviewers require a notice change or an access-request exclusion for third-party data inside free text?
10. Sign-off form: what written form, scope and expiry make the sign-off valid for the queue row, and which changes (new field, new consumer) re-open it?

## 7. Not done here

No code, schema, migration, flag, deploy, consumer wiring or legal conclusion. Sources read at `e7522c8`: `relationship-owner-decision-ops.ts`, `relationships.service.ts`, `relationships.dto.ts`, `lifecycle.service.ts`, `offboarding-relationship-store.ts`, `family-hub.service.ts`, `platform-zone-read-policy.ts`. Lifecycle reason bounds were not traced to every caller (UNVERIFIED).
