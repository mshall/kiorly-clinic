# Egypt legal and accounting validation pack

Status: PREPARED (W492, 26 Dec 2026). Professional validation: PENDING_LEGAL (Pay parameters) and PENDING_FINANCE (accounting parameters). Nothing in this pack has been validated by anyone.

## 0. How to read this pack (read first)

- This pack is a QUESTIONNAIRE for the qualified counsel and the qualified local accountant of Egypt. It is not legal, accounting or tax advice, contains no agent assumption presented as a legal position, and does not assert what any law requires. Where it says "proposed technical behavior", that is what the software will do after validation, written so the reviewer can accept, amend or reject it.
- Every answer cell is empty or `UNVALIDATED`. Agents never fill a value. An entered value is not operational by itself: it must pass the lifecycle `DRAFT, PENDING_VALIDATION, VALIDATED, APPROVED, SCHEDULED, ACTIVE` (and may later be `SUSPENDED`, `EXPIRED` or `SUPERSEDED`) in the policy store, with maker-checker and an immutable audit entry. Policy changes never alter historical transactions.
- Fail closed: an operation that depends on an empty or UNVALIDATED parameter of Egypt stays INACTIVE. There is no fallback to another country's parameters. Lawful release and lawful refunds that do not depend on an unvalidated value are not locked by this rule.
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
| Counsel for Egypt | TBD | Not appointed (founder action; no name invented) |
| Qualified local accountant for Egypt | TBD | Not appointed (founder action; no name invented) |

Country priority: Egypt is first launch priority (1). Engaging counsel or accountants and any fee are founder decisions (delegation matrix section 2).

## 3. Parameters

Part A: Kiorly Pay (counsel; some items also need the accountant). Part B: accounting (qualified local accountant).

#### Part A: Pay parameters

### EG-PAY-01 `recovery.eligibilityWindow`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-01` (policy key `recovery.eligibilityWindow`; register row `CL-EG-01`) |
| Business purpose | Time limit within which a customer refund requested after the provider payout may be funded and recovered. |
| Applicable operation | Fund a refund after payout from platform funds. |
| Proposed technical behavior (engineering proposal, not advice) | Claim creation is refused (stays INACTIVE) unless a validated window exists; the evaluator compares payment settlement date with refund request date. |
| Required determination | Whether a limit is required or permitted, and its length, per service class. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-02, PAY-03, PAY-04, PAY-26 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Refund after payout stays INACTIVE; today's refusal (`ALREADY_RELEASED`) remains. |
| Direct question | **What is the maximum number of days after the original payment within which Kiorly may fund a customer refund and then recover it from the provider? Give a value in days per service class, or state that no limit applies.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-02 `recovery.liabilityRule`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-02` (policy key `recovery.liabilityRule`; register row `CL-EG-02`) |
| Business purpose | Which party (platform, provider, shared) bears a refund, by cause, and the wording shown to providers. |
| Applicable operation | Fund a refund after payout; attribute liability; offset. |
| Proposed technical behavior (engineering proposal, not advice) | Each claim carries a cause class; the policy maps cause to bearer; no mapping means no attribution and the claim is not auto-decided. |
| Required determination | Whether liability may be allocated to the provider for each cause class (provider no-show, provider cancellation, quality dispute, fraud, platform error, customer change of mind) and the approved provider-facing wording. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-24 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Liability is not auto-attributed; claims stay in manual review; offset and fund operations stay INACTIVE. |
| Direct question | **For each cause class listed in the pack annex, may liability be allocated to the provider, to the platform, or shared? Approve or amend the draft provider-facing wording (to be supplied by engineering as a quotation, not as advice).** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-03 `recovery.commissionOnRefund`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-03` (policy key `recovery.commissionOnRefund`; register row `CL-EG-01`) |
| Business purpose | Treatment of Kiorly's commission when a refund is made. |
| Applicable operation | Fund a refund after payout; statements. |
| Proposed technical behavior (engineering proposal, not advice) | Commission reversal lines are not posted until a validated rule exists. |
| Required determination | Whether commission must, may or must not be returned, fully or partly, and the document needed (for example a credit note). |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-02, ACC-12 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed; Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Refund funding stays INACTIVE for any claim with a commission component. |
| Direct question | **On a refunded payment, must Kiorly return its commission to the provider, to the customer, or neither, fully or pro rata? State the document that must evidence it.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-04 `recovery.pspFeeBearer`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-04` (policy key `recovery.pspFeeBearer`; register row `CL-EG-01`) |
| Business purpose | Who bears payment-service-provider fees that the PSP does not refund. |
| Applicable operation | Fund a refund after payout; statements. |
| Proposed technical behavior (engineering proposal, not advice) | Fee bearer defaults to no allocation; claims needing an allocation stay INACTIVE. |
| Required determination | Whether the fee may be passed to the provider, and disclosure needed. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-02 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Claims with a non-refundable fee stay INACTIVE. |
| Direct question | **May non-refundable PSP fees on a refunded payment be charged to the provider? Yes or no, and the disclosure required.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-05 `recovery.offsetCapPerRun`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-05` (policy key `recovery.offsetCapPerRun`; register row `CL-EG-02`) |
| Business purpose | Maximum share of one payout that may be offset against a recovery claim. |
| Applicable operation | Offset a future payout. |
| Proposed technical behavior (engineering proposal, not advice) | Offset operation refuses without a validated cap; with a cap, deduction is the lesser of cap and balance. |
| Required determination | Whether a cap is required, and its value (percentage or amount). |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-24, PAY-08 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Payout offset stays INACTIVE. |
| Direct question | **Is there a maximum percentage or amount of a single provider payout that may be offset against a recovery claim? Give the value or state that none applies.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-06 `recovery.offsetCapPerPeriod`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-06` (policy key `recovery.offsetCapPerPeriod`; register row `CL-EG-02`) |
| Business purpose | Maximum cumulative offset within a period. |
| Applicable operation | Offset a future payout. |
| Proposed technical behavior (engineering proposal, not advice) | Same gate as PAY-05, accumulated per period. |
| Required determination | Whether a per-period cap exists, its value and the period definition. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-05 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Payout offset stays INACTIVE. |
| Direct question | **Is there a maximum cumulative offset per calendar month (or other period) against one provider? Give value and period, or none.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-07 `recovery.instalmentSchedule`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-07` (policy key `recovery.instalmentSchedule`; register row `CL-EG-02`) |
| Business purpose | Whether and how a recovery balance may be recovered in instalments from future payouts. |
| Applicable operation | Offset a future payout. |
| Proposed technical behavior (engineering proposal, not advice) | No schedule is generated without a validated rule; balances remain open. |
| Required determination | Whether instalment recovery is permitted, maximum duration and minimum instalment, and whether provider consent is needed. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-05, PAY-06, PAY-24 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Offset by instalment stays INACTIVE; the whole offset operation stays INACTIVE. |
| Direct question | **May a recovery balance be collected in instalments by deduction from future payouts? If yes: maximum duration, minimum or maximum instalment, and is the provider's prior written consent required?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-08 `recovery.priorityOrder`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-08` (policy key `recovery.priorityOrder`; register row `CL-EG-02`) |
| Business purpose | Order among commission netting, recovery, reserves and any third-party claims on a payout. |
| Applicable operation | Offset a future payout; apply reserve. |
| Proposed technical behavior (engineering proposal, not advice) | Allocation order is read from policy; empty means no allocation. |
| Required determination | Whether any statutory, judicial or banking claim must rank ahead of platform recovery. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-05, PAY-22 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Offset and reserve application stay INACTIVE. |
| Direct question | **Is there any claim (for example an order, a lien or a statutory deduction) that must rank ahead of platform recovery from a provider payout? Give the order of priority.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-09 `recovery.collectionsStartAfter`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-09` (policy key `recovery.collectionsStartAfter`; register row `CL-EG-02`) |
| Business purpose | When an unrecovered balance may move to collections and by which means. |
| Applicable operation | Collections on a negative provider balance. |
| Proposed technical behavior (engineering proposal, not advice) | No collections action is taken; balance is reported only. |
| Required determination | Waiting period, permitted contact methods and wording. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-10, PAY-24 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Collections stay INACTIVE; balance remains a reported receivable. |
| Direct question | **After how many days of an unrecovered balance may Kiorly begin collection, by which lawful contact methods, and what notices are mandatory?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-10 `recovery.writeOffRule`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-10` (policy key `recovery.writeOffRule`; register row `CL-EG-02`) |
| Business purpose | Conditions for writing off an unrecoverable provider balance. |
| Applicable operation | Write-off of a negative balance. |
| Proposed technical behavior (engineering proposal, not advice) | No write-off is possible; a human proposes only after validation. |
| Required determination | Legal conditions (time bar, notice, approval) and the accounting treatment. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-09, ACC-07 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed; Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Write-off stays INACTIVE; balance stays open. |
| Direct question | **Under which conditions and after what period may an unrecoverable provider balance be written off, and who must approve it? State the accounting treatment.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-11 `recovery.terminationTreatment`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-11` (policy key `recovery.terminationTreatment`; register row `CL-EG-02`) |
| Business purpose | Treatment of reserves and open balances when a provider is terminated. |
| Applicable operation | Termination of a provider. |
| Proposed technical behavior (engineering proposal, not advice) | Termination does not release or forfeit anything automatically. |
| Required determination | Rights over remaining funds and balances after termination, and notice. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-13, PAY-14, PAY-21 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Termination treatment stays manual and INACTIVE for automation. |
| Direct question | **On termination of a provider contract, what must happen to unpaid earnings, reserves and open recovery balances, and within what period?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-12 `recovery.providerDisputeWindow`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-12` (policy key `recovery.providerDisputeWindow`; register row `CL-EG-02`) |
| Business purpose | Time a provider has to dispute a recovery claim. |
| Applicable operation | Provider financial dispute. |
| Proposed technical behavior (engineering proposal, not advice) | Dispute intake is always allowed; the window is not enforced until validated. |
| Required determination | Minimum dispute period and effect of a dispute on recovery. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-20 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Window not enforced; recovery operations stay INACTIVE. |
| Direct question | **What minimum period must a provider have to dispute a recovery claim, and must recovery pause during a dispute?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-13 `reserve.rolling.percent`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-13` (policy key `reserve.rolling.percent`; register row `CL-EG-03`) |
| Business purpose | Percentage of provider earnings held as a rolling reserve. |
| Applicable operation | Apply or release a reserve. |
| Proposed technical behavior (engineering proposal, not advice) | No reserve is taken without a validated value. |
| Required determination | Whether reserves may be held, maximum percentage, disclosure. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-14, PAY-15, PAY-25 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reserves stay INACTIVE. |
| Direct question | **May Kiorly hold a rolling reserve from provider earnings? If yes: maximum percentage, and the disclosure and consent required.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-14 `reserve.rolling.releaseAfter`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-14` (policy key `reserve.rolling.releaseAfter`; register row `CL-EG-03`) |
| Business purpose | Period after which a rolling reserve is released. |
| Applicable operation | Release a reserve. |
| Proposed technical behavior (engineering proposal, not advice) | Release is manual until validated. |
| Required determination | Maximum holding period and release mechanics. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-13 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reserves stay INACTIVE. |
| Direct question | **After how many days must a rolling reserve be released, and is any carve-out for open disputes permitted?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-15 `reserve.risk.classes`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-15` (policy key `reserve.risk.classes`; register row `CL-EG-03`) |
| Business purpose | Provider risk classes that may carry a reserve. |
| Applicable operation | Apply a reserve by risk class. |
| Proposed technical behavior (engineering proposal, not advice) | No class is defined; none applied. |
| Required determination | Whether risk-based reserves are lawful and by which objective criteria. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-13 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Risk reserves stay INACTIVE. |
| Direct question | **May reserves vary by provider risk class? If yes, which objective criteria are acceptable and how must classification be disclosed?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-16 `hold.reviewIntervalMax`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-16` (policy key `hold.reviewIntervalMax`; register row `CL-EG-04`) |
| Business purpose | Maximum interval between mandatory reviews of a payout hold. |
| Applicable operation | Auto-place or extend a payout hold. |
| Proposed technical behavior (engineering proposal, not advice) | Auto-placement is INACTIVE; a human-placed protective hold requires a human-set review date. |
| Required determination | Maximum permitted hold duration and review frequency. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-17, PAY-20, PAY-21 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Automatic hold placement and auto-expiry stay INACTIVE; protective manual holds remain available. |
| Direct question | **What is the maximum duration of a payout hold before mandatory review, and the maximum total duration without a court or authority order?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-17 `hold.autoPlaceClasses`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-17` (policy key `hold.autoPlaceClasses`; register row `CL-EG-04`) |
| Business purpose | Hold classes that may be placed automatically. |
| Applicable operation | Auto-place a hold. |
| Proposed technical behavior (engineering proposal, not advice) | None are auto-placed; classes are recorded only. |
| Required determination | Which classes (licence expiry, administrative suspension, suspected fraud, confirmed fraud, financial dispute, compliance investigation) may be placed without prior human decision. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-16, PAY-19 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Auto-placement stays INACTIVE. |
| Direct question | **Which of the listed hold classes may be placed automatically, and which require a documented human decision first?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-18 `hold.partialReleaseRule`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-18` (policy key `hold.partialReleaseRule`; register row `CL-EG-04`) |
| Business purpose | Rules for partial release of held funds. |
| Applicable operation | Partial release. |
| Proposed technical behavior (engineering proposal, not advice) | Partial release requires manual two-person approval until validated. |
| Required determination | Whether and how undisputed portions must be released. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-16, PAY-20 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Rule-based partial release stays INACTIVE; manual release remains available. |
| Direct question | **Must undisputed amounts be released while a hold persists on a disputed amount? State any proportion or timing rule.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-19 `hold.notificationByClass`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-19` (policy key `hold.notificationByClass`; register row `CL-EG-04`) |
| Business purpose | What may be told to a provider about a hold, by class. |
| Applicable operation | Notify a provider of a hold. |
| Proposed technical behavior (engineering proposal, not advice) | Providers see a neutral status only until validated. |
| Required determination | Content, timing and any restriction on disclosing reasons (for example for fraud or regulatory classes). |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-17, PAY-22 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reason-bearing notifications stay INACTIVE; neutral status only. |
| Direct question | **For each hold class, what must, may and must not be disclosed to the provider, and by when? Approve or amend draft neutral wording.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-20 `hold.appealWindow`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-20` (policy key `hold.appealWindow`; register row `CL-EG-04`) |
| Business purpose | Time and process for a provider to appeal a hold. |
| Applicable operation | Provider appeal. |
| Proposed technical behavior (engineering proposal, not advice) | Appeal intake is always allowed; the window is not enforced until validated. |
| Required determination | Minimum appeal period, decision deadline, escalation. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-21, PAY-12 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Window not enforced; deadline-driven appeal processing stays INACTIVE. |
| Direct question | **What minimum period must a provider have to appeal a hold, and within what period must Kiorly decide?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-21 `hold.escalationAfter`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-21` (policy key `hold.escalationAfter`; register row `CL-EG-04`) |
| Business purpose | Time after which a hold escalates to legal and compliance. |
| Applicable operation | Hold escalation. |
| Proposed technical behavior (engineering proposal, not advice) | Escalation reminder is informational only. |
| Required determination | Whether any statutory trigger or notification duty applies. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-16, PAY-20 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Informational reminders only. |
| Direct question | **After how many days must an open hold be escalated, and is any authority notification mandatory?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-22 `hold.orderRequiredFields`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-22` (policy key `hold.orderRequiredFields`; register row `CL-EG-04`) |
| Business purpose | What a regulatory or judicial order must contain, and how it is verified, before Kiorly acts on it. |
| Applicable operation | Honour a regulatory or judicial order. |
| Proposed technical behavior (engineering proposal, not advice) | Order registration records the order only; no disposition without validated fields and a legal reference per case. |
| Required determination | Required content, issuing authorities, verification, service channel, response deadlines, what Kiorly must do on receipt. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-19, PAY-23 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Legal disposition path stays INACTIVE; orders can be recorded and escalated only. |
| Direct question | **Which authorities may issue orders affecting provider funds, what must each order contain and how is authenticity verified? Within what time must Kiorly comply and what must it report back?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-23 `order.disposition`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-23` (policy key `order.disposition`; register row `CL-EG-04`) |
| Business purpose | Legal handling of funds subject to an order (freeze, transfer, release). |
| Applicable operation | Honour an order. |
| Proposed technical behavior (engineering proposal, not advice) | Not implemented as an automatic action; each case needs a human legal reference. |
| Required determination | Which dispositions are lawful and who must authorise them. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-22 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | INACTIVE; no automatic disposition ever. |
| Direct question | **On receipt of a valid order, which dispositions (freeze, transfer, release) is Kiorly required or permitted to perform, and who must authorise each internally?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-24 `offsetAuthorisation.contractClause`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-24` (policy key `offsetAuthorisation.contractClause`; register row `CL-EG-02`) |
| Business purpose | Provider-contract clause that authorises offsets and recovery. |
| Applicable operation | Offset a future payout; recovery. |
| Proposed technical behavior (engineering proposal, not advice) | Offset requires a contract clause reference per provider; none, no offset. |
| Required determination | Whether the clause is valid and sufficient, and the exact wording; whether consent per event is needed. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-02, PAY-05 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Offset stays INACTIVE. |
| Direct question | **Approve or amend the contract clause authorising recovery by offset (the draft will be supplied by engineering as a quotation). Is per-event consent additionally required?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-25 `reserve.licensingBasis`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-25` (policy key `reserve.licensingBasis`; register row `CL-EG-03`) |
| Business purpose | Whether holding or netting provider funds requires a licence beyond that of the payment partners. |
| Applicable operation | Reserves and held funds. |
| Proposed technical behavior (engineering proposal, not advice) | Informational; recorded as a precondition. |
| Required determination | Licensing characterisation of holding funds in the country. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-13 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reserves and rule-based holds stay INACTIVE. |
| Direct question | **Does holding reserves or held funds for providers require any licence, registration or safeguarding arrangement beyond those of our payment service provider partners? List them.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-26 `refund.consumerRightWindow`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-26` (policy key `refund.consumerRightWindow`; register row `CL-EG-01`) |
| Business purpose | Minimum consumer refund rights and windows by service class. |
| Applicable operation | Customer refunds (all, including after payout). |
| Proposed technical behavior (engineering proposal, not advice) | Refund processing before payout is unchanged; after payout the window feeds PAY-01. |
| Required determination | Mandatory consumer refund and cancellation rights for healthcare, pharmacy, laboratory and imaging services. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-01 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Refund after payout and any consumer-facing refund policy text stay INACTIVE for the affected class. |
| Direct question | **What minimum refund or cancellation rights must a consumer have per service class, and within what periods? Does any right apply to appointment no-show or paid-in-advance packages?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-27 `bankDebit.authorisation`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-27` (policy key `bankDebit.authorisation`; register row `CL-EG-02`) |
| Business purpose | Lawfulness and authorisation of any automatic bank or card debit of a provider. |
| Applicable operation | Automatic debit of a provider (NOT offered). |
| Proposed technical behavior (engineering proposal, not advice) | No code path exists; recorded only to inform any future separate founder decision. |
| Required determination | Whether and under which authorisation such a debit would be lawful. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-24 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | None; the operation is not offered. |
| Direct question | **Informational only: would an automatic debit of a provider's bank account or card for recovery be lawful, and under what authorisation? (Kiorly does not offer it.)** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-PAY-28 `records.paymentRetention`

| Field | Content |
|---|---|
| Parameter identifier | `EG-PAY-28` (policy key `records.paymentRetention`; register row `CL-EG-05`) |
| Business purpose | Retention period for payment, ledger and hold records. |
| Applicable operation | Retention and purge jobs. |
| Proposed technical behavior (engineering proposal, not advice) | Retention jobs use no value until validated; nothing is purged. |
| Required determination | Minimum and maximum retention and interaction with data-protection deletion rights. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-03 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed; Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | No purge or deletion of financial records is automated. |
| Direct question | **How long must payment, ledger, hold and dispute records be retained and when must they be deleted or anonymised?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

#### Part B: Accounting parameters

### EG-ACC-01 `accounting.fiscalYearOptions`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-01` (policy key `accounting.fiscalYearOptions`; register row `CL-EG-05`) |
| Business purpose | Allowed fiscal-year starts and period patterns. |
| Applicable operation | Month, quarter and year close. |
| Proposed technical behavior (engineering proposal, not advice) | With no validated calendar only daily operational periods exist; monthly and annual close are INACTIVE. |
| Required determination | Permitted fiscal year starts and calendars for providers of each type. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-02 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Month, quarter and year closes stay INACTIVE for statutory use. |
| Direct question | **Which fiscal-year start dates and period patterns (calendar months, 4-4-5, other) may a provider use, and may it change them?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-02 `accounting.closeDeadlines`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-02` (policy key `accounting.closeDeadlines`; register row `CL-EG-05`) |
| Business purpose | Mandatory deadlines for closing periods. |
| Applicable operation | Close reminders and overdue flags; statutory close. |
| Proposed technical behavior (engineering proposal, not advice) | Reminders are internal and configurable; no statutory deadline is applied. |
| Required determination | Statutory close deadlines by period kind. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-01 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Overdue flags are labelled internal only. |
| Direct question | **What statutory deadlines apply to closing a month, quarter and fiscal year for providers?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-03 `accounting.retention`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-03` (policy key `accounting.retention`; register row `CL-EG-05`) |
| Business purpose | Retention period for accounting books and supporting records. |
| Applicable operation | Retention rules; purge jobs. |
| Proposed technical behavior (engineering proposal, not advice) | No purge; retention displayed as UNVALIDATED. |
| Required determination | Minimum retention and format requirements (including electronic). |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-28 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | No automated deletion of accounting records. |
| Direct question | **How long must accounting books and supporting records be retained, and is electronic retention acceptable?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-04 `accounting.reopenRules`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-04` (policy key `accounting.reopenRules`; register row `CL-EG-05`) |
| Business purpose | Restrictions on reopening a closed or filed period. |
| Applicable operation | Reopen workflow. |
| Proposed technical behavior (engineering proposal, not advice) | Generic maker-checker reopen applies for internal management use; no statutory claim. |
| Required determination | Whether a filed or audited period may be reopened and under what conditions. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-05 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reopen for statutory periods stays INACTIVE; internal reopen with maker-checker only. |
| Direct question | **May a period be reopened after it has been filed or audited? If yes, which conditions and records are required?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-05 `accounting.amendmentRules`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-05` (policy key `accounting.amendmentRules`; register row `CL-EG-05`) |
| Business purpose | How posted entries are corrected after close. |
| Applicable operation | Adjustments after close. |
| Proposed technical behavior (engineering proposal, not advice) | Corrections are compensating entries in the open period (technical rule, no statutory claim). |
| Required determination | Whether correction by reversal and re-entry is the only acceptable method. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-04, ACC-07 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory amendment treatment stays INACTIVE. |
| Direct question | **After close, must a correction be made by reversing entry in the open period, by amending the closed period, or either? State required documentation.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-06 `accounting.auditTrailContent`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-06` (policy key `accounting.auditTrailContent`; register row `CL-EG-05`) |
| Business purpose | Mandatory content of the audit trail. |
| Applicable operation | Audit trail and statements. |
| Proposed technical behavior (engineering proposal, not advice) | Internal audit trail records actor, role, reason, time, version; no statutory claim. |
| Required determination | Whether additional fields or signatures are required. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-03 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory use of audit trail stays INACTIVE. |
| Direct question | **Which fields must the audit trail record to be acceptable to local auditors and authorities?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-07 `accounting.statutoryAdjustmentTypes`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-07` (policy key `accounting.statutoryAdjustmentTypes`; register row `CL-EG-05`) |
| Business purpose | Recognised adjustment types for statutory purposes. |
| Applicable operation | Adjustments. |
| Proposed technical behavior (engineering proposal, not advice) | Internal adjustment types only. |
| Required determination | List and treatment of statutory adjustment types. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-05 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory adjustment classification INACTIVE. |
| Direct question | **Which adjustment types are recognised for statutory purposes and how must each be documented?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-08 `accounting.rounding`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-08` (policy key `accounting.rounding`; register row `CL-EG-05`) |
| Business purpose | Rounding and currency-precision rules. |
| Applicable operation | Statements and totals. |
| Proposed technical behavior (engineering proposal, not advice) | Technical minor-unit arithmetic only. |
| Required determination | Whether statutory rounding differs from minor-unit arithmetic. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | none (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory outputs not produced. |
| Direct question | **Are there statutory rounding rules for amounts and totals in this currency that differ from exact minor-unit arithmetic?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-09 `accounting.soloOperatorAttestation`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-09` (policy key `accounting.soloOperatorAttestation`; register row `CL-EG-05`) |
| Business purpose | Whether one person may prepare, review and attest for small providers. |
| Applicable operation | Close approval for solo operators. |
| Proposed technical behavior (engineering proposal, not advice) | Maker-checker requires two people unless policy allows; no allowance without validation. |
| Required determination | Acceptability of single-operator attestation for statutory purposes. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-04 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Solo operators cannot complete a statutory close. |
| Direct question | **For small providers, is a single person's attestation acceptable for period close, or must a second person or an accountant of record sign off?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-10 `accounting.quarterRequirement`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-10` (policy key `accounting.quarterRequirement`; register row `CL-EG-05`) |
| Business purpose | Whether quarterly closes are mandatory. |
| Applicable operation | Quarter close. |
| Proposed technical behavior (engineering proposal, not advice) | Quarter close optional and internal. |
| Required determination | Whether quarterly closing or reporting is mandatory. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-01, ACC-02 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Quarter statutory close INACTIVE. |
| Direct question | **Is a quarterly close or quarterly report mandatory for providers, and by whom is it prepared?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-11 `accounting.chartOfAccountsMapping`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-11` (policy key `accounting.chartOfAccountsMapping`; register row `CL-EG-05`) |
| Business purpose | Mapping from product ledger accounts to a statutory chart of accounts. |
| Applicable operation | Accountant export. |
| Proposed technical behavior (engineering proposal, not advice) | Exports use the neutral internal chart labelled management report. |
| Required determination | Prescribed chart and mapping rules. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-12 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory export INACTIVE. |
| Direct question | **Is a prescribed chart of accounts required? If yes, which one, and who validates the mapping from the product's internal accounts?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-12 `accounting.taxPointRules`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-12` (policy key `accounting.taxPointRules`; register row `CL-EG-05`) |
| Business purpose | When revenue and tax points arise for provider-issued documents. |
| Applicable operation | Labelling of internal reports; no filing. |
| Proposed technical behavior (engineering proposal, not advice) | Kiorly does not file (ADR-011). Internal outputs carry the notice 'internal document, not a submission'. |
| Required determination | Rules the provider's accountant needs so internal outputs do not contradict the provider's own filings. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-13 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Reports remain labelled internal management reports. |
| Direct question | **For services provided by providers, which event creates the tax point and revenue recognition date, so that Kiorly's internal reports do not contradict the provider's own filings?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-13 `accounting.taxRates`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-13` (policy key `accounting.taxRates`; register row `CL-EG-05`) |
| Business purpose | Tax rates: provider responsibility per ADR-011; Kiorly does not file. |
| Applicable operation | Display of provider-entered tax amounts. |
| Proposed technical behavior (engineering proposal, not advice) | Tax amounts are provider-entered data; Kiorly determines no rate and files nothing. |
| Required determination | Confirmation only. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | none (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | None; Kiorly does not file. |
| Direct question | **Confirm: may Kiorly's reports display tax amounts that the provider has entered, without Kiorly determining rates or filing? Yes or no, and any disclaimer wording required.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |

### EG-ACC-14 `accounting.regulatoryReporting`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-14` (policy key `accounting.regulatoryReporting`; register row `CL-EG-05`) |
| Business purpose | Reports that Kiorly itself (not providers) must produce for any authority. |
| Applicable operation | Regulatory reporting by the platform. |
| Proposed technical behavior (engineering proposal, not advice) | None produced. |
| Required determination | Whether any platform-level report is mandatory and its content and frequency. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | PAY-22 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Counsel for Egypt: TBD, not appointed; Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> founder approval where the delegation matrix section 2 applies (liability of Kiorly toward providers or patients, spend) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Any such report would stay INACTIVE and be tracked as a launch item. |
| Direct question | **Does Kiorly, as a platform, owe any periodic or event-based financial report to an authority? List content, frequency and format.** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_LEGAL. |

### EG-ACC-15 `accounting.statutoryLabelling`

| Field | Content |
|---|---|
| Parameter identifier | `EG-ACC-15` (policy key `accounting.statutoryLabelling`; register row `CL-EG-05`) |
| Business purpose | Conditions under which an output may be labelled statutory. |
| Applicable operation | Report labelling. |
| Proposed technical behavior (engineering proposal, not advice) | All outputs are labelled internal management report; the engine refuses the statutory label until a parameter set is VALIDATED. |
| Required determination | Which conditions must hold for an output to carry a statutory label. |
| Jurisdiction | Egypt (EG); no fallback to any other country's value |
| Validation dependencies | ACC-01 to ACC-14 (identifiers refer to the same country) |
| Required evidence | Written, dated, signed confirmation from the qualified reviewer stating the value, scope (provider classes, products) and the instrument relied on as identified by the reviewer; kept in restricted storage; the repo and policy store hold only reference id, reviewer, date. |
| Validation owner | Qualified local accountant for Egypt: TBD, not appointed |
| Approval requirements | Reviewer's written validation (restricted storage; reference id and date only in the repo) -> Interim Finance Governance Owner administrative completeness check (not a substitute for validation) -> maker-checker in the policy store (maker is not checker) -> lifecycle VALIDATED, APPROVED, SCHEDULED, ACTIVE. |
| Effective-date requirements | Each value needs an effective-from date (never retroactive to historical transactions), an expiry or mandatory review-by date, and the reviewer's note on transition if the rule changes. |
| Consequence of missing validation | Statutory label never applied. |
| Direct question | **What conditions (validated chart, signatures, formats, accountant sign-off) must hold before a Kiorly output may be called statutory?** |
| Answer record | Value: `UNVALIDATED` (empty). Reviewer: empty. Date: empty. Evidence reference: empty. Status: PENDING_FINANCE. |


## 4. After the reviewer answers (engineering procedure)

1. Engineering enters the reviewer's value in the Control Center policy store as DRAFT, then PENDING_VALIDATION with the reference id; the reviewer's record moves it to VALIDATED.
2. A second person (checker) approves; the founder approves where the delegation matrix requires it; the value is SCHEDULED with an effective-from date and review-by date, then ACTIVE.
3. The dependent operation leaves INACTIVE only when every parameter it lists is ACTIVE for this country. Evidence is recorded in the register row (`COUNTRY_LEGAL_VALIDATION_REGISTER.md`) and the readiness matrix (`COUNTRY_FINANCIAL_READINESS_MATRIX.md`); the state PROFESSIONALLY_VALIDATED is separate from DEPLOYED and COMMERCIALLY_ACTIVATED.
4. A reviewer who changes or withdraws a value moves it to SUSPENDED or SUPERSEDED; history stays reproducible.

## 5. Document control

Prepared by agent W492 (docs only). Version 1.0, 26 Dec 2026. Changes are additive and recorded in the register. UNVERIFIED: nothing here has been reviewed by a human professional.
