# United Arab Emirates legal and accounting validation pack (skeleton, same schema as the Egypt pack)

Status: PREPARED (W492, 26 Dec 2026). Professional validation: PENDING_LEGAL (Pay parameters) and PENDING_FINANCE (accounting parameters). Nothing in this pack has been validated by anyone.

## 0. How to read this pack (read first)

- This pack is a QUESTIONNAIRE for the qualified counsel and the qualified local accountant of United Arab Emirates. It is not legal, accounting or tax advice, contains no agent assumption presented as a legal position, and does not assert what any law requires. Where it says "proposed technical behavior", that is what the software will do after validation, written so the reviewer can accept, amend or reject it.
- Every answer cell is empty or `UNVALIDATED`. Agents never fill a value. An entered value is not operational by itself: it must pass the lifecycle `DRAFT, PENDING_VALIDATION, VALIDATED, APPROVED, SCHEDULED, ACTIVE` (and may later be `SUSPENDED`, `EXPIRED` or `SUPERSEDED`) in the policy store, with maker-checker and an immutable audit entry. Policy changes never alter historical transactions.
- Fail closed: an operation that depends on an empty or UNVALIDATED parameter of United Arab Emirates stays INACTIVE. There is no fallback to another country's parameters. Lawful release and lawful refunds that do not depend on an unvalidated value are not locked by this rule.
- Taxes (ADR-011): providers file their own taxes and Kiorly files nothing. Tax rates are listed only as `provider responsibility per ADR-011: Kiorly does not file`.
- No real company, person, patient or payment data belongs in this pack or in any answer. Quotations of draft wording are supplied separately by engineering as quoted text for review.
- Answer format for each question: yes or no, or a value with unit and scope (service class, provider class, product), plus the instrument relied on (named by the reviewer), plus effective-from and review-by dates, plus any condition. "Not required", "no limit applies" and "not permitted" are valid answers and are recorded as such.

## 1. Context for the reviewer (facts about the software, CODE-READ, 26 Dec 2026)

- Kiorly Pay is a central payment and ledger module reused by every product (Clinic, Pharmacy, Lab, Dental, Radiology, Business apps, Marketplace). Funds movement runs through payment service provider (PSP) partners (their licensing status is not assessed in this pack); Kiorly's ledger is append-only and corrected only by compensating entries. Design: `_docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` (sections 6 and 7).
- The shared Accounting Period Engine gives providers periods, readiness checks, maker-checker close and reopen, and internal management reports. Design: `_docs/architecture-hardening/ACCOUNTING_PERIOD_ENGINE_DESIGN.md` (section 12).
- Cause classes for PAY-02 annex: provider no-show; provider cancellation; quality or clinical dispute; fraud (suspected, confirmed); platform error; customer change of mind. Hold classes for PAY-16 to PAY-19 annex: licence expiry; administrative suspension; suspected fraud; confirmed fraud; financial dispute; compliance investigation.
- Not offered at all: automatic bank or card debit of a provider; forfeiture or transfer of provider funds to Kiorly without a legal basis; Kiorly filing taxes.

## 2. Appointments and ownership

| Role | Name | Status |
|---|---|---|
| Interim Finance Governance Owner (administrative, not a substitute for qualified validation) | Mohamed Shall | Recorded 26 Dec 2026 |
| Counsel for United Arab Emirates | TBD | Not appointed (founder action; no name invented) |
| Qualified local accountant for United Arab Emirates | TBD | Not appointed (founder action; no name invented) |

Country priority: United Arab Emirates is priority 3. Engaging counsel or accountants and any fee are founder decisions (delegation matrix section 2).

## 3. Parameters

Schema, answer format and every field per parameter are exactly as in `EGYPT_LEGAL_AND_ACCOUNTING_VALIDATION_PACK.md` section 3 (identifier prefix `AE-` instead of `EG-`). Egypt is the first launch country and its pack is complete; this skeleton lists each parameter with its direct question so counsel and the accountant of United Arab Emirates can start, and carries the United Arab Emirates-specific fields below that the Egypt text does not decide. Jurisdiction fixed to United Arab Emirates; no fallback from Egypt or any other country; Egypt answers are never reused here.

| Identifier | Policy key | Validation owner | Direct question | Value | Status |
|---|---|---|---|---|---|
| AE-PAY-01 | `recovery.eligibilityWindow` | Counsel TBD | What is the maximum number of days after the original payment within which Kiorly may fund a customer refund and then recover it from the provider? Give a value in days per service class, or state that no limit applies. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-02 | `recovery.liabilityRule` | Counsel TBD | For each cause class listed in the pack annex, may liability be allocated to the provider, to the platform, or shared? Approve or amend the draft provider-facing wording (to be supplied by engineering as a quotation, not as advice). | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-03 | `recovery.commissionOnRefund` | Counsel and accountant TBD | On a refunded payment, must Kiorly return its commission to the provider, to the customer, or neither, fully or pro rata? State the document that must evidence it. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-04 | `recovery.pspFeeBearer` | Counsel TBD | May non-refundable PSP fees on a refunded payment be charged to the provider? Yes or no, and the disclosure required. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-05 | `recovery.offsetCapPerRun` | Counsel TBD | Is there a maximum percentage or amount of a single provider payout that may be offset against a recovery claim? Give the value or state that none applies. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-06 | `recovery.offsetCapPerPeriod` | Counsel TBD | Is there a maximum cumulative offset per calendar month (or other period) against one provider? Give value and period, or none. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-07 | `recovery.instalmentSchedule` | Counsel TBD | May a recovery balance be collected in instalments by deduction from future payouts? If yes: maximum duration, minimum or maximum instalment, and is the provider's prior written consent required? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-08 | `recovery.priorityOrder` | Counsel TBD | Is there any claim (for example an order, a lien or a statutory deduction) that must rank ahead of platform recovery from a provider payout? Give the order of priority. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-09 | `recovery.collectionsStartAfter` | Counsel TBD | After how many days of an unrecovered balance may Kiorly begin collection, by which lawful contact methods, and what notices are mandatory? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-10 | `recovery.writeOffRule` | Counsel and accountant TBD | Under which conditions and after what period may an unrecoverable provider balance be written off, and who must approve it? State the accounting treatment. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-11 | `recovery.terminationTreatment` | Counsel TBD | On termination of a provider contract, what must happen to unpaid earnings, reserves and open recovery balances, and within what period? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-12 | `recovery.providerDisputeWindow` | Counsel TBD | What minimum period must a provider have to dispute a recovery claim, and must recovery pause during a dispute? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-13 | `reserve.rolling.percent` | Counsel TBD | May Kiorly hold a rolling reserve from provider earnings? If yes: maximum percentage, and the disclosure and consent required. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-14 | `reserve.rolling.releaseAfter` | Counsel TBD | After how many days must a rolling reserve be released, and is any carve-out for open disputes permitted? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-15 | `reserve.risk.classes` | Counsel TBD | May reserves vary by provider risk class? If yes, which objective criteria are acceptable and how must classification be disclosed? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-16 | `hold.reviewIntervalMax` | Counsel TBD | What is the maximum duration of a payout hold before mandatory review, and the maximum total duration without a court or authority order? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-17 | `hold.autoPlaceClasses` | Counsel TBD | Which of the listed hold classes may be placed automatically, and which require a documented human decision first? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-18 | `hold.partialReleaseRule` | Counsel TBD | Must undisputed amounts be released while a hold persists on a disputed amount? State any proportion or timing rule. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-19 | `hold.notificationByClass` | Counsel TBD | For each hold class, what must, may and must not be disclosed to the provider, and by when? Approve or amend draft neutral wording. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-20 | `hold.appealWindow` | Counsel TBD | What minimum period must a provider have to appeal a hold, and within what period must Kiorly decide? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-21 | `hold.escalationAfter` | Counsel TBD | After how many days must an open hold be escalated, and is any authority notification mandatory? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-22 | `hold.orderRequiredFields` | Counsel TBD | Which authorities may issue orders affecting provider funds, what must each order contain and how is authenticity verified? Within what time must Kiorly comply and what must it report back? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-23 | `order.disposition` | Counsel TBD | On receipt of a valid order, which dispositions (freeze, transfer, release) is Kiorly required or permitted to perform, and who must authorise each internally? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-24 | `offsetAuthorisation.contractClause` | Counsel TBD | Approve or amend the contract clause authorising recovery by offset (the draft will be supplied by engineering as a quotation). Is per-event consent additionally required? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-25 | `reserve.licensingBasis` | Counsel TBD | Does holding reserves or held funds for providers require any licence, registration or safeguarding arrangement beyond those of our payment service provider partners? List them. | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-26 | `refund.consumerRightWindow` | Counsel TBD | What minimum refund or cancellation rights must a consumer have per service class, and within what periods? Does any right apply to appointment no-show or paid-in-advance packages? | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-27 | `bankDebit.authorisation` | Counsel TBD | Informational only: would an automatic debit of a provider's bank account or card for recovery be lawful, and under what authorisation? (Kiorly does not offer it.) | `UNVALIDATED` | PENDING_LEGAL |
| AE-PAY-28 | `records.paymentRetention` | Counsel and accountant TBD | How long must payment, ledger, hold and dispute records be retained and when must they be deleted or anonymised? | `UNVALIDATED` | PENDING_LEGAL |
| AE-ACC-01 | `accounting.fiscalYearOptions` | Accountant TBD | Which fiscal-year start dates and period patterns (calendar months, 4-4-5, other) may a provider use, and may it change them? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-02 | `accounting.closeDeadlines` | Accountant TBD | What statutory deadlines apply to closing a month, quarter and fiscal year for providers? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-03 | `accounting.retention` | Accountant TBD | How long must accounting books and supporting records be retained, and is electronic retention acceptable? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-04 | `accounting.reopenRules` | Accountant TBD | May a period be reopened after it has been filed or audited? If yes, which conditions and records are required? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-05 | `accounting.amendmentRules` | Accountant TBD | After close, must a correction be made by reversing entry in the open period, by amending the closed period, or either? State required documentation. | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-06 | `accounting.auditTrailContent` | Accountant TBD | Which fields must the audit trail record to be acceptable to local auditors and authorities? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-07 | `accounting.statutoryAdjustmentTypes` | Accountant TBD | Which adjustment types are recognised for statutory purposes and how must each be documented? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-08 | `accounting.rounding` | Accountant TBD | Are there statutory rounding rules for amounts and totals in this currency that differ from exact minor-unit arithmetic? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-09 | `accounting.soloOperatorAttestation` | Accountant TBD | For small providers, is a single person's attestation acceptable for period close, or must a second person or an accountant of record sign off? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-10 | `accounting.quarterRequirement` | Accountant TBD | Is a quarterly close or quarterly report mandatory for providers, and by whom is it prepared? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-11 | `accounting.chartOfAccountsMapping` | Accountant TBD | Is a prescribed chart of accounts required? If yes, which one, and who validates the mapping from the product's internal accounts? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-12 | `accounting.taxPointRules` | Accountant TBD | For services provided by providers, which event creates the tax point and revenue recognition date, so that Kiorly's internal reports do not contradict the provider's own filings? | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-13 | `accounting.taxRates` | Accountant TBD | Confirm: may Kiorly's reports display tax amounts that the provider has entered, without Kiorly determining rates or filing? Yes or no, and any disclaimer wording required. | `UNVALIDATED` | PENDING_FINANCE |
| AE-ACC-14 | `accounting.regulatoryReporting` | Counsel and accountant TBD | Does Kiorly, as a platform, owe any periodic or event-based financial report to an authority? List content, frequency and format. | `UNVALIDATED` | PENDING_LEGAL |
| AE-ACC-15 | `accounting.statutoryLabelling` | Accountant TBD | What conditions (validated chart, signatures, formats, accountant sign-off) must hold before a Kiorly output may be called statutory? | `UNVALIDATED` | PENDING_FINANCE |

Fields to complete for United Arab Emirates before this skeleton becomes a full pack (all empty today): applicable instruments named by the reviewer; regulator and issuing authorities for orders (PAY-22); service classes in scope; whether provider classes differ; data-residency or localisation constraints on records (PAY-28, ACC-03); language of required notices.

## 4. After the reviewer answers (engineering procedure)

1. Engineering enters the reviewer's value in the Control Center policy store as DRAFT, then PENDING_VALIDATION with the reference id; the reviewer's record moves it to VALIDATED.
2. A second person (checker) approves; the founder approves where the delegation matrix requires it; the value is SCHEDULED with an effective-from date and review-by date, then ACTIVE.
3. The dependent operation leaves INACTIVE only when every parameter it lists is ACTIVE for this country. Evidence is recorded in the register row (`COUNTRY_LEGAL_VALIDATION_REGISTER.md`) and the readiness matrix (`COUNTRY_FINANCIAL_READINESS_MATRIX.md`); the state PROFESSIONALLY_VALIDATED is separate from DEPLOYED and COMMERCIALLY_ACTIVATED.
4. A reviewer who changes or withdraws a value moves it to SUSPENDED or SUPERSEDED; history stays reproducible.

## 5. Document control

Prepared by agent W492 (docs only). Version 1.0, 26 Dec 2026. Changes are additive and recorded in the register. UNVERIFIED: nothing here has been reviewed by a human professional.
