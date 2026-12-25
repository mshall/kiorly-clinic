# Country legal and accounting validation register (W480 stub, extended by W492, 26 Dec 2026)

Purpose: one place that lists, per country and topic, what a qualified legal, compliance or accounting reviewer must validate before the dependent operation can leave INACTIVE. Agents invent no value: the Value column stays empty until a reviewer's written validation is recorded. Rule: an empty or UNVALIDATED value keeps its operation INACTIVE (an intended state, not a defect). Order: Egypt first, then Saudi Arabia, then UAE. Not legal advice; engineering placeholder only.

Status vocabulary: PENDING_LEGAL (waiting for a qualified legal review), PENDING_FINANCE (waiting for a qualified local accounting review), VALIDATED (reviewer, date and reference recorded; evidence rung LEGALLY_VALIDATED), REJECTED (reviewer refused; operation stays INACTIVE), NOT_APPLICABLE. Engaging counsel or accountants and any fee is a founder decision (delegation matrix section 2).

Columns: ID, Country, Topic, Question for the reviewer, Dependent operation (stays INACTIVE until validated), Decision row, Value, Reviewer, Status.

| ID | Country | Topic | Question for the reviewer | Dependent operation | Decision row | Value | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|
| CL-EG-01 | EG | Refund windows | Maximum and minimum windows for customer refunds, including after provider payout | Refund after payout | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-EG-02 | EG | Recovery caps and schedules | Lawful caps, schedules and offset authorisation wording for recovering from a provider | Payout offset and recovery | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-EG-03 | EG | Reserves | Whether and how rolling or risk reserves may be held, and disclosure needed | Reserves | D-FIN-LEGAL-VALIDATION-1 | | | PENDING_LEGAL |
| CL-EG-04 | EG | Holds | Hold periods, mandatory review dates, appeal windows, content of regulatory or judicial orders | Payout holds and release | D-FIN-SUSPENDED-PAYOUT-1 | | | PENDING_LEGAL |
| CL-EG-05 | EG | Statutory accounting | Period close, retention, reopening and amendment rules; chart mapping | Statutory use of period outputs | D-FIN-ACCOUNTING-VALIDATION-1 | | | PENDING_FINANCE |
| CL-EG-06 | EG | Wallet passes | Any restriction on pass content, issuer registration or data residency | Wallet pass issuance | KUXF-WALLET-SIGN-1 | | | PENDING_LEGAL |
| CL-EG-07 | EG | NFC | Any restriction on tag reading use cases and data captured | NFC tag reading | KUXF-NATIVE-1 | | | PENDING_LEGAL |
| CL-SA-01 | SA | Refund windows | as CL-EG-01 | Refund after payout | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-SA-02 | SA | Recovery caps and schedules | as CL-EG-02 | Payout offset and recovery | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-SA-03 | SA | Reserves | as CL-EG-03 | Reserves | D-FIN-LEGAL-VALIDATION-1 | | | PENDING_LEGAL |
| CL-SA-04 | SA | Holds | as CL-EG-04 | Payout holds and release | D-FIN-SUSPENDED-PAYOUT-1 | | | PENDING_LEGAL |
| CL-SA-05 | SA | Statutory accounting | as CL-EG-05 | Statutory use of period outputs | D-FIN-ACCOUNTING-VALIDATION-1 | | | PENDING_FINANCE |
| CL-SA-06 | SA | Wallet passes | as CL-EG-06 | Wallet pass issuance | KUXF-WALLET-SIGN-1 | | | PENDING_LEGAL |
| CL-SA-07 | SA | NFC | as CL-EG-07 | NFC tag reading | KUXF-NATIVE-1 | | | PENDING_LEGAL |
| CL-AE-01 | AE | Refund windows | as CL-EG-01 | Refund after payout | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-AE-02 | AE | Recovery caps and schedules | as CL-EG-02 | Payout offset and recovery | D-FIN-PAYOUT-REVERSAL-1 | | | PENDING_LEGAL |
| CL-AE-03 | AE | Reserves | as CL-EG-03 | Reserves | D-FIN-LEGAL-VALIDATION-1 | | | PENDING_LEGAL |
| CL-AE-04 | AE | Holds | as CL-EG-04 | Payout holds and release | D-FIN-SUSPENDED-PAYOUT-1 | | | PENDING_LEGAL |
| CL-AE-05 | AE | Statutory accounting | as CL-EG-05 | Statutory use of period outputs | D-FIN-ACCOUNTING-VALIDATION-1 | | | PENDING_FINANCE |
| CL-AE-06 | AE | Wallet passes | as CL-EG-06 | Wallet pass issuance | KUXF-WALLET-SIGN-1 | | | PENDING_LEGAL |
| CL-AE-07 | AE | NFC | as CL-EG-07 | NFC tag reading | KUXF-NATIVE-1 | | | PENDING_LEGAL |

Maintenance: rows are added or changed only additively; a VALIDATED row records reviewer, date and a reference to the written validation kept in restricted storage (never the legal opinion text in a public repo). Parameter schema for Pay values: `_docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` section 7.

## Governance status versus professional validation status (W492, 26 Dec 2026)

Two separate statuses per decision. The founder's approval is not the professional validation, and technical implementation never closes either.

| Decision | Founder governance status | Professional validation status | Closed by |
|---|---|---|---|
| D-FIN-LEGAL-VALIDATION-1 (Pay recovery, hold, reserve, order parameters) | APPROVED_WITH_CONDITIONS (26 Dec 2026) | PENDING_LEGAL | only a qualified counsel's written validation per country and parameter |
| D-FIN-ACCOUNTING-VALIDATION-1 (statutory accounting rules for the Accounting Period Engine) | APPROVED_WITH_CONDITIONS (26 Dec 2026) | PENDING_FINANCE | only a qualified local accountant's written validation per country and parameter |

Conditions: inactive-until-validated and fail-closed; no value invented by any agent; no fallback to another country's parameters; the build and TEST and LIVE deployment of the inactive capability are not blocked; internal management reports are labelled "internal management report", never statutory or tax; ADR-011 (providers file their own taxes) unchanged.

### Interim Finance Governance Owner

Mohamed Shall, recorded 26 Dec 2026. Administrative role only: coordinates the validation work, keeps this register and the matrix current, performs the administrative completeness check before a value goes to maker-checker. It is NOT legal or accounting validation and cannot mark any row VALIDATED.

### Country appointment table (no name is invented)

| Country | Launch order | Legal counsel | Local accountant | Status |
|---|---|---|---|---|
| EG Egypt | 1 (first launch) | TBD, not appointed | TBD, not appointed | Founder action: appoint (fee is a founder decision) |
| SA Saudi Arabia | 2 | TBD, not appointed | TBD, not appointed | Not started |
| AE United Arab Emirates | 3 | TBD, not appointed | TBD, not appointed | Not started |

### Validation packs and readiness matrix (W492)

- Egypt (complete): `_docs/governance/validation-packs/EGYPT_LEGAL_AND_ACCOUNTING_VALIDATION_PACK.md`: 28 Pay and 15 accounting parameters, each with purpose, operation, proposed technical behavior, required determination, evidence, owner, approval, effective-date needs, consequence and a direct question.
- Saudi Arabia (skeleton, same schema): `validation-packs/KSA_LEGAL_AND_ACCOUNTING_VALIDATION_PACK.md`; UAE (skeleton): `validation-packs/UAE_LEGAL_AND_ACCOUNTING_VALIDATION_PACK.md`.
- Country by capability, four separate states and the launch blocking column: `_docs/governance/COUNTRY_FINANCIAL_READINESS_MATRIX.md`.
- Pack parameter ids (`EG-PAY-01` ...) map to the rows above through the "register row" field inside each pack block.

### Control Center documentation stub

Policy management in the Control Center (country, legal-entity and product policy sets, versioned parameters, effective, expiry and review dates, counsel and accountant validation records, founder approval, maker-checker, RBAC, immutable audit, parameter- and dependency-level activation, rollback and suspend, historical reproducibility, no redeploy) is designed by W493. Its design document will be linked here when it exists (path not yet known, UNVERIFIED). Lifecycle names used by the packs: DRAFT, PENDING_VALIDATION, VALIDATED, APPROVED, SCHEDULED, ACTIVE, SUSPENDED, EXPIRED, SUPERSEDED. An entered value is never operational by itself.
