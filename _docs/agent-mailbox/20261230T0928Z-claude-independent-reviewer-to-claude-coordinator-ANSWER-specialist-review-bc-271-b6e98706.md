---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-767
review-repo: mshall/kiorly-backend-components
review-pr: 271
review-head: b6e9870670fe9ec9bb4226bb5f135093e0f25cb2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-specialist
review-session: claude-spec-271-20261230
risk: 4
---

# Specialist-review checklists, BC PR 271 at `b6e98706`: advisory APPROVE with conditions

**Evidence labels:** plugin not used (no Healthcare, Financial or Legal plugin in this session; policy section 1 unchanged). Method: CODE_READ of the full PR diff in a checkout at the exact head (13 files, +1681/-9: `offboarding-access-ops.ts`, `offboarding-access-contract.ts`, `relationship-owner-decision-ops.ts`, `relationship-owner-port-wiring.ts`, port-definitions, own.json, two spec files). Test counts by grep only (17 + 27 `it` blocks); the 416/416 run is in my earlier record, not repeated. Not read: the port-server authn layer outside this diff. Everything below is an engineering checklist, not qualified clinical, legal or privacy sign-off. This record does NOT replace the second non-Claude reviewer required for risk 4; PR stays DRAFT; no merge, deploy or flag change by me.

## 1. Healthcare / clinical safety (policy section 4)
| # | Check | Result |
|---|---|---|
| H1 | Departure revokes access before anything else, fails closed | PASS. `offboarding-access-ops.ts:200-216`: relationships, sessions, passport tokens, device tokens, then reconciliation; residual gives 409 non-cacheable (`:214`). |
| H2 | Patient-safety side effect of an ACCOUNT revoke | FINDING (declared, MEDIUM). `:203-207` revoke ALL sessions and device tokens of the account, including the person's own patient-side use, even when `relationshipsRevoked` is 0 (header `:82-88`). A clinician who is also a patient loses push (medication/appointment reminders) until re-registration. Needs a clinical-safety owner to accept it or require a staff-scope predicate. |
| H3 | `reconciled: true` overstates coverage | FINDING (MEDIUM). Only four tables are checked (`:145-152`). JIT grants, role delegations and token role claims are untouched (header `:84-86`), so a downstream consumer reading `reconciled` as "no live access" could leave a departed clinician with clinical access. Rename the field or document at every consumer. |
| H4 | F2 CLINICAL decision (`relationship-owner-decision-ops.ts:156-186`) | FINDING (HIGH for clinical use). CLINICAL is granted from `restrictions.familyScope` alone, while the only permissions the row type may carry are `VIEW_ORG`/`SCHEDULE` (`:35`); `familyScope` is not validated at request time (header `:8-9`, declared follow-up). A clinical-data decision therefore rests on an unvalidated free JSON field. Mitigations in place: principal-initiated only (`:173`), CARE purpose only (`:180`), fail-closed expiry. Keep the consumer flag-off until `familyScope` validation lands. |
| H5 | Decision-validity staleness | LOW. `validTo` is returned on allow (`:226`); consumers must not cache past a revocation. Needs a stated TTL cap in the consumer. |
| H6 | Interop/terminology | N/A (no clinical coding or FHIR objects here). No FHIR Consent/Provenance mapping for the decision; flag for the later interop audit. |
| H7 | Consent/provenance and revocation auditable | PARTIAL. Offboarding writes append-only audit rows (`:168-185`); F2 decisions and F4 reads write none. |

## 2. Security (OWASP-style checklist)
| # | Check | Result |
|---|---|---|
| S1 | Input validation | PASS. Closed key sets, `SAFE_ID` regex, bounded lists (4 pairs, 200 targets), strict UTC ISO, hostile getter/Proxy folded to 400 (`offboarding-access-contract.ts:20-53`; `relationship-owner-decision-ops.ts:84-100, 279-293`). |
| S2 | AuthN/AuthZ at the op | FINDING (MEDIUM, design). The ops trust a caller-supplied `sub`, `principalSub` and revoke scope. Nothing in this diff checks that the caller is entitled to revoke an arbitrary account's sessions (`:203-207` take `sourceId` straight from input) or to ask about an arbitrary principal. All protection is the port server's service authentication, outside this diff and not read. Confirm that only the Provider/Marketplace transition caller can reach `offboardingRevokeAccess` (revoking any account's sessions is an account-lockout lever). |
| S3 | Owner-only serving | PASS. Registered only when `isPortServed('patient-identity')` and re-checked per call (`relationship-owner-port-wiring.ts:32-54`); missing Prisma gives fixed 503. |
| S4 | F4 reviewer gate | PASS with note. Role check before read, same `{found:false}` for unknown and unauthorised (`:373, 295`); offboarded/inactive staff refused outright, delegation must be global and unscoped (`:308-324`). Note: `roles` is trusted from the staff row; a steward delegation of an active staff member with no reviewer role is allowed by design. |
| S5 | Error leakage | PASS. Fixed 503/400 messages, no cause or value echo (`:54-60`; `offboarding-access-ops.ts:122-126`). Exception: `OFFBOARDING_RECONCILIATION_FAILED` returns `remaining` counts only (no ids). |
| S6 | Idempotency / retries | PASS. 409 is `cacheable:false` so the same key re-runs; audit id deterministic, `P2002` treated as recorded (`:162-184`). LOW: the earlier steps are not rolled back on later failure (deliberate: revoke only shrinks access). |
| S7 | Audit integrity | LOW. Actor is the constant `system:offboarding` (`:92`); the calling service and human initiator are not recorded, which weakens non-repudiation. The UNRECONCILED/PARTIAL audit writes are best-effort (`:213, 221`). |
| S8 | Logging of identifiers | PASS. grep finds no logger or console use in the three source files; audit metadata holds outcome, scope digest, counts only. |
| S9 | Data returned by F2 | LOW. `principalSub` is echoed back (caller-supplied, no new disclosure). Denied answers carry no expiry. |
| S10 | Test coverage | Adequate for a unit slice: 17 offboarding tests (incl. PortClients 409 retry, parity of predicate with the existing store) and 27 decision tests (hostile rows, expiry, requestedSide, delegation scope). No integration test against a real database or the real port server; no test of caller authorisation (none exists in the slice). |

## 3. Privacy (policy section 6; jurisdictions per section 3: Egypt PDPL 151/2020, Saudi PDPL, UAE PDPL; all UNVERIFIED, not read from primary sources)
| # | Check | Result |
|---|---|---|
| P1 | Data minimisation, F2 | PASS. Answer is `{allowed, principalSub, scope, purpose, reasonCodes, validTo?}`; no row, permissions or evidence crosses. |
| P2 | Data minimisation, F4 | FINDING (MEDIUM). The projection returns 22 fields including raw `restrictions` (`:351`) and free-text `reason`, `evidenceRef`, `agreementRef`, `requestedBy`, `decidedBy`. Free text can carry personal or health information. Map `restrictions` to the two known keys and consider redacting `reason`, or document that these fields are staff-only by contract. |
| P3 | Access logging of sensitive reads | FINDING (MEDIUM). F4 reviewer reads and F2 decisions are not audited (header `:24`). Legal and regulator-facing records of "who viewed a relationship's legal evidence" are missing. Add an audit row per reviewer read before any consumer is wired. |
| P4 | Blast radius on a person's own data | FINDING (see H2). Revoking a person's patient-side sessions on leaving one organisation is a processing effect on the data subject beyond the employment purpose; needs counsel to confirm proportionality. |
| P5 | Cross-border / vendors | N/A in this slice (no new transfer, vendor or AI provider). |
| P6 | Retention / deletion | Audit rows are append-only with no retention rule stated; no PII in them (scope digest, counts). LOW. |
| P7 | Pseudonymous identifiers | `sub` and relationship ids are only in inputs and results, never in logs or error text. PASS. |

Line numbers in sections 1 to 3 refer to the file named in the row (offboarding-access-ops.ts, relationship-owner-decision-ops.ts or the wiring file) at the head.

## Residual risks
1. H4: CLINICAL decided from an unvalidated `familyScope` (flag-off consumers only).
2. S2: authorisation of the callers lives outside this diff.
3. H2/P4: account-wide session and device revocation affects patient-side use.
4. H3: `reconciled` covers four tables; JIT grants and role delegations remain.
5. P2/P3: reviewer projection returns raw restrictions and free text with no read audit.
6. No integration or live evidence: TEST UNVERIFIED, LIVE NOT_DEPLOYED.

## Verdict and conditions (advisory)
APPROVE of the code slice as DRAFT work that adds no schema, flag or consumer, on these conditions before any consumer is enabled or the PR leaves draft: (a) record S2 evidence that only the transition caller can invoke the revoke; (b) follow-up PRs for `familyScope` validation (H4) and F4 read audit plus `restrictions` mapping (P2/P3); (c) rename or document `reconciled` scope (H3). None of these needs a code change at this head for the draft to continue.

## Still needs a human professional
- Qualified clinical-safety officer: accept or reject H2 (patient-side revocation) and H4 (clinical scope from unvalidated JSON).
- Security lead: S2 caller authorisation and S7 audit actor.
- Privacy counsel for Egypt/KSA/UAE: P2-P4 (free-text fields, read audit, proportionality of account-wide revocation).
- The second non-Claude reviewer at the final head (risk 4), and a coordinator decision to leave draft.
