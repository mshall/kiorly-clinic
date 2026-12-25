# Country Financial Policy Management (central design)

Owner: W493 (26 Dec 2026), Track C. Status: DESIGN plus one pure engine unit (CP-U1, section 14, workspace PR 617). Nothing deployed, no real funds moved, no legal or accounting value entered anywhere.
Decisions covered: D-FIN-LEGAL-VALIDATION-1 and D-FIN-ACCOUNTING-VALIDATION-1 (founder 26 Dec 2026: inactive-until-validated, Control Center policy management, Egypt first, then Saudi Arabia, then UAE).
Evidence labels: CODE-READ (read in source, not executed), MEASURED (counted by a command), DESIGN (a proposal), UNVERIFIED. No row here is DEPLOYED.
Related designs: `KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` (W477, sections 6, 7, 10.3), `ACCOUNTING_PERIOD_ENGINE_DESIGN.md` (W483, section 12), `PROVIDER_MARKET_AVAILABILITY_SPEC.md` (W481, section 4), `_docs/governance/COUNTRY_LEGAL_VALIDATION_REGISTER.md` (register of questions, W480/W492).

## 0. Rules that bind this design

1. Extend, never replace. The existing Control Center, `kiorly-markets`, the approvals ledger, the flag catalogue, entitlements and the commission maker-checker stay. No new service, repository or central runtime dependency.
2. One shared lifecycle and evaluator. Pay recovery and holds, the Accounting Period Engine and any later financial or legal parameter consume one pure core. No third policy engine (section 3).
3. A value typed by an admin is never operational by itself. Operational means: VALIDATED by the right professional record, APPROVED by governance, inside its effective window, and not suspended (section 5).
4. Fail closed for the dependent operation only. Unrelated Pay capabilities, lawful release, refund, reconciliation and remediation stay available (section 7).
5. Never fall back to another country's parameters. Country is part of every lookup key; a missing country is a refusal, not a default.
6. Historical transactions never change. Versions are immutable; every decision stores the version ids it used; a replay at time T reproduces the original answer (section 6.3).
7. Agents never invent legal values, appointments, opinions or approvals. All parameter values ship empty and UNVALIDATED. Interim Finance Governance Owner approval is administrative and never counts as professional validation (types keep the two apart).
8. No PHI, no legal opinion text, no secrets in the policy store. Documents are referenced by opaque ids into restricted storage.
9. Kiorly names only; additive migrations only; no deploy by this page.

## 1. Audit of what exists (CODE-READ, `origin/main` of each repo, 26 Dec 2026)

Sources: kiorly-backend-components `main`, kiorly-marketplace `apps/ops`, kiorly-workspace `platform/engines` (W487 working tree for unmerged items), kiorly-pay-contract (W479 working tree), Clinic design docs listed above.

| Capability needed | What exists (evidence) | Verdict | Gap |
|---|---|---|---|
| Admin console host | Control Center pages are in marketplace `apps/ops/src/pages/ControlCenter*Page.tsx` (approvals inbox, audit, compliance, commercial, business calendar, `CommissionPolicyPage`, `kiorly-markets` page, `pay-control`) | EXTEND (host) | New "Country policy" section only; see section 2 for the independence finding |
| Market and legal registry | backend-components `src/kiorly-markets`: thin audited proxy over the Clinic `MARKET_ADMIN` route (create, launch, pause, tax pack, legal config, second approver); keeps only its own audit row | REUSE | It is the country and legal-entity source of truth (market code, timezone, currency, data region). Policy sets reference it; it is not a policy store |
| Approvals ledger | `src/control-plane/approvals.service.ts` + `approval-gate.ts`: `ApprovalRecord` with ticket numbers, kinds `LAUNCH_GATE`/`FLAG_CHANGE`/`OTHER`, scopes GLOBAL/MARKET/ORG/COHORT, justification categories (COUNSEL_MEMO, FOUNDER_DECISION...), expiry, revoke with reason, `ApprovalAudit` | EXTEND | Add kind `POLICY_VERSION` and justification `ACCOUNTANT_OPINION` additively; reuse ticket and revoke mechanics. It records an approval, not a professional validation: a separate record type is needed |
| Business policy overrides | `src/policy` `PolicyService`: ORG > MARKET > GLOBAL override > PROPOSED_DEFAULT, cached, no versions, no lifecycle, no effective dates | NOT SUFFICIENT | Different purpose (tunable business defaults). Do not store legal or financial-legal values there |
| Commission config maker-checker | `commissions/commission-config.service.ts`: `propose`, `decide`, two-person rule, MARKET and ORG scope, fresh MFA for the checker | REUSE pattern | No versions with effective dates, no validation records |
| Pure country policy lifecycle | `@kiorly/engines` `country-policy.ts` (eRx, WP7/POL-01): `PolicyRegistry`, `proposeVersion`, `approveVersion`, `rollbackTo`, `activeVersion`, `pinPolicy`, `impactAnalysis`, fail-closed `decidePolicy`, audit entries, `LegalValidation PENDING/VALIDATED`; uses `decideMakerChecker` | REUSE patterns, NOT the types | It is typed to the eRx regulatory document, has 4 states and no expiry, suspension, validation records or parameter-level state. Its ideas (pin, impact, rollback, audit-per-mutation, fail closed) are carried into the generic core |
| Maker-checker primitive | `@kiorly/engines` `maker-checker.ts` `decideMakerChecker(item, checker, pendingState)` (maker cannot check, qualified role) | REUSE | Core composes it; three-party rule added on top |
| Pay policy schema and legal gate | pay-contract `src/policy/*` (W479 working tree, unmerged): `PayParameterKey` list, `PayParameter {value, status UNVALIDATED/VALIDATED, evidenceRef}`, `PayPolicyVersion {DRAFT/PUBLISHED/RETIRED}`, `OPERATION_PARAMETERS`, `evaluateGate`, `evaluateApproval` (function-based approvers, fresh MFA), `validateParameterValue` | REUSE as the Pay domain registry | Only 2 parameter states, 3 version states, no effective expiry, no suspension, no validation records, no historical resolution, no time input. Section 3 maps it onto the core |
| Period country policy | W487 working tree `accounting-period-policy.ts`: `CountryAccountingPolicy`, `COUNTRY_PARAMETERS`, `validateCountryEntry`, `isCountryRuleActive(todayLocal)`, `reportLabel` STATUTORY/NON_STATUTORY | REUSE as the Period domain registry | Same gaps as Pay; its `reportLabel` is the management-vs-statutory switch the core must feed |
| Market availability policy | W481 spec, DeepSeek D-AR (in flight): `ProviderAvailabilityPolicy` rows (scope, dimension, effect, effectiveFrom/To, status ACTIVE/RESCINDED/DRAFT, `setVersion`, signed projection with LKG and stale states) | ALIGN, do not merge | Operational config with its own precedence (restrictive wins), no professional validation. Shares vocabulary: scope, effective dating, immutable versions, monotonic set version, reason codes, `UNKNOWN_FAIL_CLOSED`. Section 12 |
| Flag catalogue and kill switches | `src/control-plane/flag-catalogue.ts`, `safety-controls.ts`, `gate-catalogue.ts`; signed snapshot, anti-rollback, LKG, breaker per consumer | REUSE | Kill switches (`country_policy.*`) are ordinary flag entries; snapshot machinery is the distribution pattern for policy |
| Entitlements | Clinic `PlanEntitlement` / `EntitlementsService`; plans port `product-plans.port.ts` | REUSE for the commercial activation fact | Product applicability can read the tenant's entitlement; no new entitlement store |
| Audit | Control Center audit page, `ApprovalAudit`, `kiorly-markets` audit, `@kiorly/engines` audit hash chain (listed in package description) | REUSE | Policy transitions get an append-only hash-chained table |
| Roles and finance scopes | `src/auth/finance-scopes.ts` (GLOBAL_FINANCIAL_GOVERNANCE), `@Roles('super_admin','finance',...)`, `PMA_*` roles proposed by W481 | EXTEND | New role names mapped through the existing role-assignment model (section 8) |
| UI kit | `kiorly-ui-components` (dashboard engine, tables, status pills, steppers, forms, dialogs) | REUSE | Additive module only |
| Policy storage tables | none generic. Pay U3 (W477) and period `CountryAccountingPolicy` (W483) each planned their own | GAP | One generic store (section 4) replaces both plans |
| Historical policy resolution | none. `activeVersion(reg, country, at)` exists for eRx only | GAP | Core `resolveAt` over a transition log (section 6.3) |
| Counsel and accountant validation records | none; W483 has `validatedBy` and `evidenceRef` strings on a parameter | GAP | First-class `PolicyValidationRecord` (section 4) |

Conclusions: (1) the pure patterns, the approval ledger, the market registry, the snapshot distribution and the console host all exist; (2) the missing parts are a generic lifecycle with 9 states, parameter-level validation records, effective, expiry and review dating with historical resolution, an operation registry with readiness states, and the admin screens; (3) two near-duplicates must be avoided: a Pay-only policy store (W477 U3) and a period-only country registry (W483), and one false friend: `PolicyService` (tunable defaults).

## 2. Finding: where the Control Center lives, and Business independence

CODE-READ facts:
- The Kiorly Admin Control Center web app is `apps/ops` in kiorly-marketplace (page files above). D-AR OI-1 (DeepSeek U0) and W482 reached the same answer.
- The control plane API (flags, approvals, product registration, snapshot) is the backend-components `ControlPlaneModule`, mounted by the marketplace platform API and also by provider-services (W196, S11 section 1). The snapshot origin served from a Marketplace-free process exists in capability; which origin each product polls on TEST is UNVERIFIED (S11 gap 5, owner W84 B7/B8).
- Business products never read the Control Center UI at runtime. They consume the signed snapshot with last-known-good, anti-rollback, expiry bound and per-host breaker (AH-C4, S11 section 2). Entitlements come from the product's own database.

Finding, recorded as the answer to the host question: the conflict is real only for the admin web UI, which is staff-only. Business runtime independence depends on where policy data is authored and how it is read, not on where the staff UI is hosted. Therefore:
1. Authority and API live in a shared module mountable in any host: backend-components new `src/country-policy/**`, registered in `ControlPlaneModule` (same pattern as flags and approvals). Not in the Marketplace app.
2. Runtime read path is the signed policy snapshot with LKG, never a synchronous call to the Marketplace or to the admin UI. Each product evaluates locally with the pure core (section 11).
3. Screens are built as page modules from `kiorly-ui-components` and mounted by the existing `apps/ops` host today. A Marketplace-free admin host can mount the same modules later without rework. No new admin app now.
4. With the Marketplace absent, Business keeps evaluating on its last snapshot (valid within each version's own effective window and the stale bound); editing policy is the only thing that needs the control plane, and that is acceptable for a staff function. This must be proven in the independence run (CP-U10 scenario S-IND, section 13).

## 3. Placement decision (one engine)

| Layer | Home | Why |
|---|---|---|
| Pure core: lifecycle state machine and transition authoriser, parameter and validation-record types, effective-window resolver, history log, evaluator and result contract, readiness derivation, conformance vectors | `@kiorly/engines`, new module `policy-governance` (files `platform/engines/policy-governance*.ts` in kiorly-workspace, source of truth), dependency-free, no I/O, semver minor | W483 already placed the period engine in `@kiorly/engines` and `decideMakerChecker` lives there; Pay runtime (backend-components) already depends on `@kiorly/engines`; every product vendors it (CODE-READ: backend-components `package.json`, marketplace vendor tarball) |
| Domain registries (data, no logic): Pay keys and `OPERATION_PARAMETERS`; period `COUNTRY_PARAMETERS`; later domains | Stay where W479 and W487 are building them (pay-contract `./policy`, `accounting-period-policy.ts`), expressed as `OperationRegistry` and `ParameterRegistry` values the core accepts | Their authors own the domain semantics; the core owns lifecycle and evaluation |
| Runtime: store, admin API, snapshot endpoint, event publisher, validation workflow, scheduler (expiry, review, activation) | `kiorly-backend-components` new `src/country-policy/**` registered in `ControlPlaneModule` | Same home as flags and approvals; mountable in any host; replaces W477 U3's private store and W483's `CountryAccountingPolicy` table plan |
| Snapshot consumer (LKG, anti-rollback, breaker, stale states) | `@kiorly/platform` new module reusing the `flag-snapshot` consumer pattern (storage port, clock, fetch) | Do not write a fifth consumer; extend the shared one (W201) or reuse its ports |
| Wire shapes: events, snapshot, evaluation result, reason codes, flag keys | `kiorly-contracts`, additive | Existing contract home |
| Screens | `kiorly-ui-components` new additive module, mounted in `apps/ops` | Existing kit and host |
| Migrations | Control-plane schema owner (UNVERIFIED after the split: same open item as W477 section 14 item 2; CP-U3 confirms before writing) | Additive, own prefix |

Pay-contract exception (accepted, explicit): `kiorly-pay-contract` is dependency-free and consumed as a vendored SDK, so it cannot import `@kiorly/engines`. Its `./policy` keeps (a) types, (b) the key registry and `OPERATION_PARAMETERS` data, (c) a pure synchronous PREVIEW `evaluateGate` for SDK consumers. Enforcement in the Pay runtime always calls the core. To keep the two from drifting, the core publishes JSON conformance vectors (inputs and expected activation) and the pay-contract tests consume a vendored copy; a vector mismatch fails CI in both repos. W479's current 2-state parameter shape maps onto the core as: `UNVALIDATED` = no validation record, `VALIDATED` = valid record present; the preview gate stays correct for the case "version is ACTIVE", and the core adds the remaining states.

Rejected: a new "policy service" or repository (a second deploy unit with no consumer need); policy tables inside each product (copies, no central audit); extending `PolicyService` (tunable defaults, no lifecycle); extending the eRx `country-policy.ts` types (domain-specific); putting the core in pay-contract (period and other domains would pull Pay); a runtime call to the Marketplace per decision (breaks Business independence).

## 4. Concepts and data model (additive migrations, control-plane schema)

Vocabulary: a **policy set** is the container for one domain in one scope; a **version** is an immutable snapshot of its parameters with a lifecycle state; a **parameter** has a kind that decides who must validate it; an **operation** is a thing a product does (for example `FUND_REFUND_AFTER_PAYOUT`) and lists the parameters it needs.

| Table | Purpose | Key columns |
|---|---|---|
| `CountryPolicySet` | one per domain and scope | id, domain (`PAY_RECOVERY`, `PAY_HOLDS`, `ACCOUNTING_PERIOD`, later others), countryCode (required, ISO 3166-1 alpha-2, must exist in `kiorly-markets`), legalEntityId?, productCode?, providerClass?, createdBy. Unique (domain, country, legalEntity, product, providerClass) |
| `CountryPolicyVersion` | immutable content plus derived state | id, setId, versionNo (monotonic per set), supersedesId?, effectiveFrom, effectiveTo?, reviewDueAt, schemaVersion, contentHash, makerId, createdAt. State is NOT a mutable column: it is derived from `PolicyTransition` (a cached `currentState` column is allowed, maintained by the same transaction, and verified by a sweep) |
| `CountryPolicyParameter` | one row per key per version | versionId, key, kind (`STRUCTURAL`, `COMMERCIAL`, `LEGAL`, `ACCOUNTING`, `COMPLIANCE`), valueJson (null until entered), unit, activation (`ENABLED`, `SUSPENDED`), suspendedReason? |
| `PolicyValidationRecord` | a counsel, accountant or compliance reviewer's written validation, recorded by staff | id, versionId, parameterKeys[], validatorKind (`COUNSEL`, `ACCOUNTANT`, `COMPLIANCE`), validatorRef (an opaque directory id, never a name or email), countryCode, outcome (`VALIDATED`, `REJECTED`, `REVOKED`), validFrom, validUntil?, documentRefs[], recordedBy, recordedAt, revokedBy?, revokedAt?, revokedReason? |
| `PolicyDocumentRef` | pointer to restricted storage | id, storageRef (opaque), sha256, label (reference only, no text), classification; the repository and database never hold the opinion text |
| `PolicyApprovalRecord` | governance approval (administrative) | id, versionId, approverId, approverFunction (`GOVERNANCE`, `FOUNDER`, `FINANCE`, `RISK`, `COMPLIANCE`, `LEGAL`), mfaFresh, approvalTicketNo (links to the existing `ApprovalRecord`), approvedAt |
| `PolicyTransition` | append-only event log, hash chained | id, versionId, seq, fromState, toState, event, actorId, actorRole, reasonCode, reasonText (max 500, no personal data), at, prevHash, hash; UPDATE and DELETE refused by trigger (same pattern as `pay_ledger_append_only`) |
| `PolicyOperationActivation` | commercial activation per operation, country and product | id, operation, countryCode, productCode?, legalEntityId?, state (`INACTIVE`, `ACTIVE`, `SUSPENDED`), activatedBy, approvalTicketNo, effectiveFrom, effectiveTo?; needs the operation's parameters VALIDATED at activation time |
| `PolicyReviewSchedule` | scheduled review dates | versionId, dueAt, ownerRole, status (`OPEN`, `DONE`, `OVERDUE`), doneAt?, doneByTransition? |
| `PolicyEvaluationAudit` | optional record of decisions that were BLOCKED or ALLOWED for gated money operations | evaluationId (deterministic hash), operation, country, scope, asOf, versionIds[], outcome, reasonCodes[]; consumers also store `evaluationId` and `versionIds` on their own transaction row, which is the authoritative reproducibility link |

Constraints (DB level, tested on real Postgres): exclusion constraint so at most one version per set is OPERATIONAL over an overlapping window (`tstzrange(effectiveFrom, effectiveTo)` among versions in states SCHEDULED/ACTIVE/SUSPENDED); `effectiveTo > effectiveFrom`; `PolicyTransition` append-only; version content immutable after leaving DRAFT (trigger refuses UPDATE of parameter rows once the version is not DRAFT); country code FK-checked against `kiorly-markets`; `PolicyValidationRecord.countryCode` must equal the set's country (a record never validates another country's parameter).

Seeds: for each domain, one empty DRAFT version per country in scope (EG, SA, AE) with every key present, value null, no validation record. Nothing else is seeded. The repository holds the key lists only (already in W479 and W487 code).

## 5. Lifecycle (version level) and the explicit transition table

States: `DRAFT`, `PENDING_VALIDATION`, `VALIDATED`, `APPROVED`, `SCHEDULED`, `ACTIVE`, `SUSPENDED`, `EXPIRED`, `SUPERSEDED`. `EXPIRED` and `SUPERSEDED` are terminal and immutable. Every pair not in the table is refused with `TRANSITION_NOT_ALLOWED`. Each transition is one transaction: state change, `PolicyTransition` row, outbox event.

| # | From | Event | To | Who (role) | Guards (all required) |
|---|---|---|---|---|---|
| T1 | DRAFT | `SUBMIT` | PENDING_VALIDATION | author (maker) | every entered value passes the registry's value validation; `effectiveFrom` set; `reviewDueAt` set; at least one non-empty parameter; no empty required key is silently dropped |
| T2 | PENDING_VALIDATION | `RECORD_VALIDATED` | VALIDATED | validation recorder | every parameter that is to become operational has a valid `PolicyValidationRecord` of the kind its `kind` requires (LEGAL needs COUNSEL, ACCOUNTING needs ACCOUNTANT, COMPLIANCE needs COMPLIANCE; STRUCTURAL and COMMERCIAL need none); record country equals set country; record window covers `effectiveFrom`; at least one document ref; recorder is not the author (distinct people) |
| T3 | PENDING_VALIDATION | `RETURN` | DRAFT | validation recorder or author | reason; used when a reviewer rejects or the author withdraws |
| T4 | VALIDATED | `APPROVE` | APPROVED | approver (governance) | approver is not the author and not the recorder; fresh MFA step-up; ticket in the approvals ledger; all records still valid now |
| T5 | APPROVED | `SCHEDULE` | SCHEDULED | approver | `effectiveFrom` is in the future or now; optional `effectiveTo` after it; no overlapping operational version in the set unless it is the immediate predecessor (then its `effectiveTo` is set to this `effectiveFrom` in the same transaction) |
| T6 | SCHEDULED | `ACTIVATE` | ACTIVE | system clock (or approver if `effectiveFrom` is now) | `now >= effectiveFrom`; every validation record still valid at `now`; the version is not suspended by a revoked record; predecessor, if any, is superseded in the same transaction (T10) |
| T7 | SCHEDULED | `VALIDATION_LAPSED` | PENDING_VALIDATION | system | a validation record expired or was revoked before activation; activation is never forced |
| T8 | ACTIVE | `SUSPEND` | SUSPENDED | any holder of the suspend role (single person), or system | reason code; takes effect immediately for NEW gated operations; also fired by the system when a validation record is revoked or expires |
| T9 | SUSPENDED | `RESUME` | ACTIVE | two distinct approvers (one may be the founder) | all required records valid now; now inside the effective window; fresh MFA |
| T10 | ACTIVE | `SUPERSEDE` | SUPERSEDED | system, with T6 of the successor | successor is ACTIVE in the same transaction; no gap or overlap (`predecessor.effectiveTo = successor.effectiveFrom`) |
| T11 | ACTIVE | `EXPIRE` | EXPIRED | system clock | `now >= effectiveTo`; also evaluated lazily (section 6.2) so a late scheduler never extends a policy |
| T12 | SUSPENDED | `EXPIRE` | EXPIRED | system clock | `now >= effectiveTo` |
| T13 | SUSPENDED | `SUPERSEDE` | SUPERSEDED | system | a successor became ACTIVE |
| T14 | VALIDATED, APPROVED, SCHEDULED | `WITHDRAW` | DRAFT | approver | reason; approvals and records remain in the audit trail but no longer count |
| T15 | any non-terminal | `ROLLBACK_REQUEST` | (creates a new DRAFT version copying an earlier validated version) | author | Rollback never mutates: it clones. The clone follows T1 to T6 again. Emergency path: if every clone parameter is covered by a still-valid validation record, T2 is automatic and T4 needs one approver with fresh MFA, so a rollback can be active within minutes. The change never alters past transactions |

Parameter-level activation: each parameter row has `activation ENABLED/SUSPENDED`. Suspending one parameter (single person, reason) makes every operation that lists it INACTIVE without suspending the version. It resumes by two people. Resuming never changes the validation state.

Dependency-level activation: `PolicyOperationActivation` is a separate switch per operation, country, product and legal entity. An operation is operational only if its parameters are operational AND its activation row is ACTIVE (when the operation requires commercial activation), AND the product's own flag and entitlement allow it. Activation needs all the operation's parameters VALIDATED at the time, and suspends automatically if they stop being operational.

Review dates: `reviewDueAt` is mandatory. An overdue review raises an alert and an open `PolicyReviewSchedule` row; it does NOT by itself block (a lapsed internal date is not a lapsed legal validity). A validation record's own `validUntil` does block: when it passes, T8 (system suspend) fires for the parameters it covered. Whether a missed review should also block is a governance setting per domain (`reviewLapseBehavior: ALERT | SUSPEND`, default `ALERT`); this is configuration, not a legal value.

Maker-checker and segregation summary: LEGAL, ACCOUNTING and COMPLIANCE parameters need three distinct people (author, validation recorder, approver). COMMERCIAL parameters need author and approver. STRUCTURAL parameters need author and approver. Suspend needs one. Resume, parameter resume, rollback activation and operation activation need two (rollback one with fresh MFA, as in T15). The system actor performs only clock-driven transitions (T6, T7, T10 to T13) and protective suspension.

## 6. Evaluation contract, algorithm and historical resolution

### 6.1 Contract (SPEC; wire schema in `kiorly-contracts`)

```
EvaluationContext { operation, country (required), legalEntityId?, productCode?, providerClass?, asOf (instant, required), subject?: opaque ref }
PolicyEvaluation {
  evaluationId            // deterministic hash of (operation, scope, asOf, versionIds, parameter hashes)
  operation, country, scopeResolved { setIds[], legalEntityId?, productCode?, providerClass? }
  decision: 'ALLOWED' | 'BLOCKED' | 'ALWAYS_AVAILABLE' | 'NOT_OFFERED'
  activation: 'ACTIVE' | 'INACTIVE_NO_POLICY' | 'INACTIVE_UNVALIDATED' | 'INACTIVE_NOT_APPROVED' | 'INACTIVE_NOT_YET_EFFECTIVE'
            | 'INACTIVE_EXPIRED' | 'INACTIVE_SUSPENDED' | 'INACTIVE_PARAMETER_SUSPENDED' | 'INACTIVE_NOT_ACTIVATED' | 'INACTIVE_CONFLICT'
            | 'INACTIVE_COUNTRY_UNKNOWN' | 'INACTIVE_STALE_SNAPSHOT' | 'NOT_OFFERED'
  values: { [key]: { value, parameterKind, parameterState, versionId } }   // only for ALLOWED, only the operation's keys
  policyVersions: [{ setId, versionId, versionNo, stateAtAsOf }]
  reasonCodes: ReasonCode[]       // every contributing code, ordered
  failClosedReason?: ReasonCode   // the first blocking code
  missing: string[]               // parameter keys that block
  readiness: { technicallyImplemented, deployed, professionallyValidated, commerciallyActivated }  // each 'YES'|'NO'|'UNKNOWN' with evidence ref
  reportLabel: 'INTERNAL_MANAGEMENT' | 'STATUTORY'
  evaluatedAt, asOf
}
```

Reason codes (contracts enum, first set): `COUNTRY_UNKNOWN`, `POLICY_NOT_FOUND`, `PARAMETER_EMPTY`, `PARAMETER_UNVALIDATED`, `VALIDATION_RECORD_MISSING`, `VALIDATION_RECORD_EXPIRED`, `VALIDATION_RECORD_REVOKED`, `VERSION_NOT_APPROVED`, `VERSION_NOT_YET_EFFECTIVE`, `VERSION_EXPIRED`, `VERSION_SUSPENDED`, `PARAMETER_SUSPENDED`, `OPERATION_NOT_ACTIVATED`, `VERSION_CONFLICT`, `SNAPSHOT_STALE`, `SNAPSHOT_COLD`, `NOT_OFFERED`, `REVIEW_OVERDUE_ALERT` (informational, never blocks by itself). Codes carry no personal data.

### 6.2 Algorithm (pure, deterministic)

1. Refuse with `INACTIVE_COUNTRY_UNKNOWN` if `country` is empty or not in the registry the caller supplies. No default country exists anywhere.
2. Look up the operation. Unknown operation: refusal. Class `NOT_OFFERED`: `NOT_OFFERED`, no code path.
3. Class `ALWAYS_AVAILABLE` (reconciliation, reports, lawful release and refund, remediation, protective hold placement with a human-set review date, read-only evaluation, simulation): decision `ALWAYS_AVAILABLE`. The evaluator still returns the policy values it can resolve, but never blocks, and never reaches for a value that is missing (the operation uses its structural default, documented per operation).
4. Class `GATED` (money-moving or commitment operations that depend on a legal or accounting parameter): select candidate sets by exact (domain, country) then narrow by legal entity, product, provider class: for each key, the most specific set that has an entry for the key applies; sets of a different country or tenant are never candidates; `STRUCTURAL` keys may be inherited from a domain-wide structural set; LEGAL, ACCOUNTING, COMMERCIAL and COMPLIANCE keys are never inherited across countries or from a more general scope than the operation's declared minimum scope.
5. For each candidate version compute `stateAtAsOf` from the transition log (6.3), then derive the effective state: a stored SCHEDULED with `effectiveFrom <= asOf` is operational if every record is valid at `asOf` (lazy activation); a stored ACTIVE with `effectiveTo <= asOf` is EXPIRED (lazy expiry). Two operational versions of one set overlapping at `asOf`: `INACTIVE_CONFLICT`.
6. For each key the operation needs: value present; parameter state operational (validation records valid at `asOf` for its kind, parameter ENABLED); otherwise add the key to `missing` and its reason code.
7. If the operation requires commercial activation: an ACTIVE `PolicyOperationActivation` for (operation, country, product, legalEntity) at `asOf`.
8. All pass: `ALLOWED` with values and version refs. Any miss: `BLOCKED` with the first blocking code as `failClosedReason`. Only this operation is blocked; the evaluator never reads or changes another operation's result.
9. Snapshot input: if the caller's snapshot is COLD or beyond its stale bound, GATED operations return `INACTIVE_STALE_SNAPSHOT` / `SNAPSHOT_COLD`; ALWAYS_AVAILABLE operations are unaffected; a stale snapshot can never lift a suspension (anti-rollback, sticky suspend, as flags).
10. The result is a pure function of (registry, history log, operation registry, context). No clock reads: `asOf` and `now` are inputs.

### 6.3 Historical reproducibility

- Versions and their parameter rows are immutable after DRAFT. Corrections are new versions.
- State at time T is derived from the append-only transition log: the last transition with `at <= T`, plus the lazy rules for effective and expiry dates. Later edits, suspensions, expiries and rollbacks therefore cannot change the answer for an earlier `asOf` (a later SUSPEND has `at > T`).
- A consumer stores `evaluationId` and `policyVersions` on its own transaction row at decision time. Replay: `evaluate(context with asOf = transaction time)` over the same log must return the same `evaluationId`; the replay test is mandatory per domain (section 13, H-1 to H-4).
- A validation record that is revoked later does not rewrite history: its revocation is a transition at a later time; the report for the earlier period shows the version that was operational then, and a flag "validation later revoked" that finance and counsel see.
- "A config change never alters historical transactions": nothing in the store updates a consumer transaction; the evaluator is read-only; the migration adds no foreign key from policy tables into any product ledger.

## 7. Operation classes, fail-closed scope and readiness

Every operation in a domain registry declares: `class` (`GATED`, `ALWAYS_AVAILABLE`, `NOT_OFFERED`), required parameter keys, minimum scope (country only, or country plus legal entity), whether commercial activation is required, and a `statutory` flag if its output may carry the statutory label.

| Class | Examples (from W477 and W483) | Behaviour when policy is missing, unvalidated, expired, suspended or stale |
|---|---|---|
| GATED | fund refund after payout from platform funds, offset a future payout, apply reserve, write-off, termination treatment, auto place or expire a hold, partial release rule, notify a provider of a hold reason, honour a legal order, statutory use of period outputs | BLOCKED with reason; the product returns a typed refusal `POLICY_INACTIVE` with the reason codes and does nothing else |
| ALWAYS_AVAILABLE | lawful release, customer refund the platform funds itself where no legal parameter is needed, reconciliation, reporting, internal management reports, close simulations, protective hold placement with a human-set review date, remediation, read-only evaluation, recording events | Never blocked by policy state. Release and refund keep working when every legal parameter is empty |
| NOT_OFFERED | automatic bank or card debit of a provider | No code path; evaluator returns `NOT_OFFERED` |

Readiness (derived per parameter and per operation, shown in the Control Center and in the validation packs):

| State | Meaning | Source | Who can set it |
|---|---|---|---|
| TECHNICALLY_IMPLEMENTED | code and tests exist for the capability | registry entry plus release evidence id | engineering evidence, never a human toggle |
| DEPLOYED | the capability runs in an environment (TEST, LIVE tracked separately) | deploy evidence id per environment | release process |
| PROFESSIONALLY_VALIDATED | every required parameter has a valid validation record for the country | derived from records | validation recorder, never derivable from an admin value |
| COMMERCIALLY_ACTIVATED | operation activation row ACTIVE and all gates above satisfied | `PolicyOperationActivation` | approvers per matrix |

The four are shown side by side; the first two never imply the last two. An operation that is TECHNICALLY_IMPLEMENTED and DEPLOYED but not PROFESSIONALLY_VALIDATED shows INACTIVE (an intended state, not a defect).

Management versus statutory output: every report or export produced under a domain carries `reportLabel`. The default is `INTERNAL_MANAGEMENT` and the text "internal management report, not a statutory or tax document". The label becomes `STATUTORY` only if every parameter the report relied on is operational for the country (W483 `reportLabel`, fed by this evaluator). Nothing here files or submits to an authority (ADR-011 stands).

## 8. Control Center: screens, roles and the maker-checker matrix

New section "Country policy" inside the existing Kiorly Admin Control Center (host `apps/ops`; modules from `kiorly-ui-components`; four languages ar/en/fr/es; RTL for ar with amounts, dates and parameter keys left-to-right; WCAG 2.2 AA; no hardcoded strings; each mutating action has a confirm step and approval trail).

| # | Screen | Purpose |
|---|---|---|
| 1 | Country overview | Rows: country x domain; status chips for the effective version (ACTIVE, SCHEDULED next, none), counts of unvalidated parameters, review due, suspended items; the four readiness states per operation |
| 2 | Policy sets and legal entities | Create a set for a country and optionally a legal entity or product (country must exist in `kiorly-markets`); scope tree |
| 3 | Version workspace | Edit a DRAFT: parameter table with key, kind, value editor from the registry schema, per-parameter status pill (EMPTY, UNVALIDATED, VALIDATED, SUSPENDED); diff against the previous version; submit |
| 4 | Validation records | Record a counsel, accountant or compliance validation: validator reference, covered keys, window, document refs (restricted-storage pickers); revoke with reason. The screen never shows opinion text |
| 5 | Approvals and schedule | Approve, schedule, set effective and expiry dates, review dates; two-person resume and rollback; links to the existing approvals inbox |
| 6 | Operation activation | Per operation: required parameters and their states, activation state per country and product, dependency view (operations that share a parameter) |
| 7 | Timeline and history | Per set: version timeline with states over time; "as of" picker that shows what was in force at any instant |
| 8 | Evaluation explainer | Pick a context (operation, country, entity, product, date) and see the result contract plus why (read-only, audited when it touches provider-scoped data) |
| 9 | Suspend and rollback | One-click protective suspend (single person), parameter suspend, rollback request |
| 10 | Audit | Hash-chain verified transition log, filters, export (CSV, internal) |
| 11 | Review calendar and alerts | Overdue reviews, expiring validations, scheduled activations, snapshot staleness per consumer |
| 12 | Readiness matrix | Country x operation grid of the four states, exportable for the validation packs (W492) |

Roles (new names, mapped through the existing role-assignment model, markets-scoped; no new MFA flag, no MFA-gated flag touched):

| Role | Can |
|---|---|
| `POLICY_VIEWER` | read everything except document contents |
| `POLICY_AUTHOR` | create sets, edit DRAFT, submit, request rollback |
| `POLICY_VALIDATION_RECORDER` | record or revoke validation records (staff function that records an external professional's written validation) |
| `POLICY_APPROVER` | approve, schedule, withdraw, resume (second approver), activate operations (founder, Interim Finance Governance Owner and delegates; administrative approval only) |
| `POLICY_SUSPENDER` | protective suspend of version, parameter or operation (single person) |
| `SUPPORT_READONLY` | status and counts only, no values |

| Action | Author | Recorder | Approver | Suspender | Second person | Fresh MFA |
|---|---|---|---|---|---|---|
| Create or edit DRAFT, submit | yes | no | no | no | no | no |
| Record validation | no (not the author) | yes | no | no | no | yes |
| Approve | not the author or recorder | no | yes | no | no | yes |
| Schedule, withdraw | no | no | yes | no | no | yes |
| Suspend (version, parameter, operation) | any of them | any | any | yes | no | no |
| Resume, parameter resume, operation activation | no | no | yes | no | a second approver | yes |
| Rollback activation (clone path) | request only | auto-covered if records valid | yes | no | one approver | yes |

Provider-facing views are not part of this section; providers see only the resulting statuses (for example "this operation is not currently available") through their products.

## 9. Audit design

- Every state change, refusal, validation record, revocation, approval, activation, suspension and resolution of a stale-bound event writes a `PolicyTransition` or a dedicated audit row with actor, role, reason code, version, timestamp, previous hash and hash (hash over canonical content plus previous hash, per set). A nightly job verifies each chain; a break raises an alert and suspends nothing by itself (the chain is an integrity signal, not a switch).
- The existing admin audit log and the approvals ledger receive a pointer row (ticket number) so the Control Center audit page shows one timeline.
- Integrity tests: tampering with any field, reordering, deleting a row, replaying an old row or a gap in `seq` fails verification (section 13, AU-1 to AU-4).
- Retention: transition logs are never deleted by application code; a purge path exists only through the data-protection owner and is out of scope (W483 open item).

## 10. Events (outbox, additive to `kiorly-contracts`)

`country_policy.version.submitted.v1`, `.validated.v1`, `.approved.v1`, `.scheduled.v1`, `.activated.v1`, `.suspended.v1`, `.resumed.v1`, `.expired.v1`, `.superseded.v1`, `.withdrawn.v1`, `country_policy.validation.recorded.v1`, `.revoked.v1`, `country_policy.operation.activation_changed.v1`, `country_policy.snapshot.changed.v1` (carries only ids, versions and the new `setVersion`; no values, no document refs). A suspension also triggers an emergency push so consumers refresh at once (the poll stays the source of truth). Flag keys (ordinary, default ON per the founder order): `country_policy.admin`, `country_policy.snapshot`, kill switches `country_policy.enforce` (OFF means every gated operation of the domains that adopted enforcement stays blocked: the safe side). The kill switch can only restrict.

## 11. Distribution to products and independence

- Authority: the control plane store. Distribution: a signed policy snapshot per product and domain (`setVersion` monotonic, HMAC or the existing snapshot signature scheme, anti-rollback, sticky suspensions), pulled with ETag and pushed by `country_policy.snapshot.changed.v1`, same as the flag snapshot.
- Consumer: the shared snapshot consumer (CP-U4) with LKG file or DB storage, per-host breaker, stale bound (configuration, default aligned to flags; a technical bound, not a legal value).
- Evaluation is local in the product process with the pure core. A product can evaluate with the Marketplace down. When the snapshot is COLD or beyond the bound, GATED operations return `INACTIVE_STALE_SNAPSHOT`; ALWAYS_AVAILABLE operations continue.
- A version's own effective window keeps working offline: the snapshot carries `effectiveFrom/To`, so scheduled activation and expiry happen on the consumer clock without a refresh, except that a suspension can only be learned online (documented, bounded by the stale rule; for money movement the bound is the safety margin).

## 12. Alignment with Provider Market Availability (W481 / DeepSeek D-AR)

| Topic | PMA | This design | Decision |
|---|---|---|---|
| Scope axes | country, region, product, providerOrgId, branch, capability | country (required), legalEntity, product, providerClass | Same names where the meaning matches; no shared table |
| Effective dating | `effectiveFrom/To`, immutable rows | same | Aligned |
| Versioning | per-policy `version`, global `setVersion` | per-set `versionNo`, snapshot `setVersion` | Aligned wire naming; separate counters per authority |
| Lifecycle | ACTIVE, RESCINDED, DRAFT, immediate | 9 states, validation records | Not merged: PMA is operational availability with restrictive precedence; this is professionally validated policy |
| Result contract | `EffectiveAvailability` with reason codes and `UNKNOWN_FAIL_CLOSED` | `PolicyEvaluation` with reason codes and fail-closed reason | Shared vocabulary: reason-code naming style, `retryability`-like fields may be added; no shared enum |
| Projection | signed pull with LKG, stale states | same machinery | Reuse the same consumer pattern (CP-U4 and PMA U2 must not diverge: one REQUEST to DeepSeek) |
| Host | `apps/ops` Control Center section | same host, another section | Same host, same roles mapping approach |
| Interaction | a country DENY blocks availability | an unvalidated policy blocks the financial operation | Independent: an operation needs both PMA availability and policy ACTIVE; neither reads the other |

## 13. Test plan, mapped to the founder's mandatory list

Layers: pure unit and property tests (core), mutation runs (3 or more, bar below), store integration tests on real Postgres (CP-U3), contract tests, consumer fixtures (CP-U4), scenario suite (CP-U10). Pure tests need no network or database.

| ID | Founder item | Test (core unless stated) |
|---|---|---|
| M-1 | Missing values | every GATED operation with empty parameters returns BLOCKED `PARAMETER_EMPTY`; ALWAYS_AVAILABLE operations still pass |
| M-2 | Unvalidated values | value present, no record: BLOCKED `PARAMETER_UNVALIDATED`; wrong validator kind (COUNSEL on an ACCOUNTING key): BLOCKED; record of another country: BLOCKED |
| M-3 | A value typed is not operational | DRAFT, PENDING_VALIDATION, VALIDATED, APPROVED, SCHEDULED all BLOCKED; only ACTIVE inside the window allows |
| U-1 | Unauthorized changes | each transition refused for the wrong role, for author = recorder, author = approver, recorder = approver, missing MFA, missing ticket; table-driven over all 9 x 9 state pairs (every pair outside the table refused) |
| I-1 | Cross-country isolation | context EG never sees SA or AE rows; empty or unknown country refused; no fallback property test over random registries |
| I-2 | Cross-tenant and entity isolation | a set scoped to entity A never applies to B; provider class mismatch; shared structural key only |
| E-1 | Expired policy | `effectiveTo` passed: BLOCKED `VERSION_EXPIRED`; lazy expiry works with a late scheduler; ALWAYS_AVAILABLE unaffected |
| E-2 | Revoked validation | record revoked: system suspend; BLOCKED; earlier `asOf` still ALLOWED (reproducibility) |
| E-3 | Future-dated | `asOf` before `effectiveFrom`: `VERSION_NOT_YET_EFFECTIVE`; at the instant: ALLOWED |
| E-4 | Conflicting versions | two operational versions overlap: `INACTIVE_CONFLICT`; DB exclusion constraint rejects the second (CP-U3) |
| X-1 | Unauthorized recovery, holds, offsets | operations that use recovery or hold parameters return `POLICY_INACTIVE` in the Pay adapter and post nothing; ledger unchanged (CP-U5, real DB) |
| D-1 | Duplicates | duplicate `SUBMIT`, `APPROVE` and validation record with the same idempotency key apply once |
| C-1 | Concurrency | two approvers race; two activations of successors race; suspend during activation; row locks and the exclusion constraint leave one consistent state (CP-U3, real Postgres) |
| H-1 | Historical reproducibility | for random histories, `evaluate(asOf = T)` after later edits equals the original; `evaluationId` equal |
| H-2 | Config never alters past transactions | adapter test: change policy, replay N prior transactions: unchanged outcome and unchanged ledger |
| H-3 | Rollback | clone path produces a new version; the original stays; past answers unchanged |
| H-4 | Supersession | boundary instant: exactly one version operational, no gap, no overlap |
| R-1 | Reconciliation | reconciliation and reports return the same results whatever the policy state; labelled INTERNAL_MANAGEMENT |
| R-2 | Authorized release and refund | with all legal parameters empty and every policy suspended: lawful release and refund remain allowed |
| AU-1..4 | Audit integrity | tamper, reorder, delete, replay, seq gap all detected; every transition and refusal has a row |
| L-1 | Management versus statutory | report labelled STATUTORY only if every used parameter is operational; otherwise INTERNAL_MANAGEMENT; wording present |
| S-IND | Independent deployment and rollback | consumer fixtures with the control plane unreachable: LKG evaluation continues, stale bound refuses GATED only; policy store rollback by flag OFF restores the prior behaviour; a consumer deploys without the Marketplace |
| F-1 | Fail closed scope | blocking one operation's parameter never changes another operation's result |
| N-1 | Not offered | automatic bank debit has no allowed path |
| P-1 | No invented values | static test: no seed file or fixture under non-test paths contains a non-null legal or accounting value; test fixtures carry the `TEST-ONLY` evidence prefix and are refused when `allowTestOnly` is false |
| T-1 | Time zones | effective instants are UTC; country-local display uses the market's IANA zone; a DST boundary test |

Mutation bar: the core's lifecycle table, guards, effective-window resolver and evaluator must kill at least 90 percent of mutants in 3 or more runs (flip comparison, remove guard, swap roles, off-by-one on windows, drop country check); survivors are explained or tested.

## 14. Work breakdown (units, order, owners)

Owners: Claude (core, store, contracts, adoption), DeepSeek (consumer, screens from the kit, ratchets), Kimi (independent verification, docs, validation-pack tie-in). The coordinator dispatches. Each unit claims exact paths first; migrations use own prefixes; generated files are regenerated, never hand-merged.

| Unit | Scope | Repo and owned paths | Depends on | Owner | Acceptance |
|---|---|---|---|---|---|
| CP-U1 | Pure core `policy-governance`: types, parameter and validation-record model, transition table and authoriser, effective-window and history resolver, evaluator and result contract, readiness derivation, conformance vectors | kiorly-workspace NEW `platform/engines/policy-governance*.ts`, NEW `platform/test/policy-governance*.test.ts` (version and README bump by W487's release or a follow-up) | none | Claude (W493) | M-1..M-3, U-1, I-1, I-2, E-1..E-3, H-1, H-4, P-1 pure parts, mutation bar. STATUS: BUILT and FIXTURE_TESTED on kiorly-workspace PR 617 (40 tests, strict tsc clean, 3 local mutation runs 226 of 226 killed); not merged, not released, no version bump |
| CP-U2 | Contracts: events (section 10), snapshot schema, evaluation result, reason codes, flag keys, OpenAPI shapes | kiorly-contracts additive; follows W486 (2.23.0) and W488 (2.24.0) version order | CP-U1 shapes | Claude | contract tests, catalogue drift gate |
| CP-U3 | Store, admin API, validation workflow, scheduler (activate, expire, review, lapse), snapshot endpoint, event publisher, migrations and constraints | backend-components NEW `src/country-policy/**`, one registration line in `ControlPlaneModule`; migrations in the control-plane schema owner repo (confirm owner first) | CP-U1, CP-U2 | Claude | E-4, C-1, D-1, AU-1..4, real Postgres; replaces W477 U3 and W483's table plan |
| CP-U4 | Policy snapshot consumer on the shared consumer ports (LKG, anti-rollback, sticky suspend, breaker, stale bound) and the `evaluate` facade for products | `@kiorly/platform` new module next to `flag-snapshot` | CP-U1, CP-U2 | DeepSeek (Claude reviews) | S-IND, stale tests, anti-rollback |
| CP-U5 | Pay adoption: bind W479's keys and `OPERATION_PARAMETERS` as the Pay registry; conformance vectors in pay-contract tests; replace W477 U3 with this store; call the core in the payout route gate and refund-after-payout call site | backend-components `src/pay/**` registry glue only; pay-contract tests consume vectors | W479 U1 merged, CP-U1, CP-U3 | Claude | X-1, R-2, H-2 on real DB |
| CP-U6 | Period adoption: express `COUNTRY_PARAMETERS` and `reportLabel` through the evaluator; CountryAccountingPolicy table plan retired in favour of the store | workspace `accounting-period-policy.ts` (W487 owner edits it; this is a REQUEST), backend-components adapter | W487 U1 merged, CP-U1 | W487 owner (Claude) or DeepSeek | L-1, R-1 |
| CP-U7 | Control Center screens 1 to 12, i18n ar/en/fr/es, RTL, a11y, screenshot review | `kiorly-ui-components` NEW module, marketplace `apps/ops` NEW page files and routes only | CP-U2 stubs, CP-U3 API for live data | DeepSeek (Claude reviews) | a11y, four languages, no hardcoded text; `[creative-tools]` plan below |
| CP-U8 | Validation-pack tie-in: readiness matrix export feeds W492 packs; document-ref picker contract for restricted storage; runbook for recording a validation and a revocation | Clinic NEW docs, backend-components export endpoint | CP-U3 | Kimi | export equals matrix; runbook reviewed |
| CP-U9 | Observability and drills: metrics (blocked by reason, stale, overdue reviews, chain breaks), alerts, rollback and suspend drill on TEST (simulated), kill-switch rehearsal | backend-components metrics, Clinic `_docs/runbooks/` NEW | CP-U3, CP-U4 | Claude | alert fires in a drill; rollback drill |
| CP-U10 | Scenario suite: S-IND, I-1/I-2 across products, H-1..H-3 replay, independent verification, mutation review | test directories only, per repo | CP-U3..CP-U6 | Kimi (independent) | all of section 13 green |
| CP-U11 | PMA alignment: shared snapshot-consumer pattern and reason-code style; no merge of models | DeepSeek D-AR units (REQUEST only) | CP-U4 design | DeepSeek | no divergence recorded |

Order: CP-U1 first (this task). Then CP-U2 and CP-U4 shapes in parallel with CP-U3. Then CP-U5 and CP-U6 (after W479 U1 and W487 U1 merge). CP-U7 starts from CP-U2 stubs with fixtures. CP-U8 and CP-U9 after CP-U3. CP-U10 closes. Critical path: CP-U1, CP-U3, CP-U5, CP-U10. No unit moves funds or enables a country; every legal value stays empty.

## 15. Collisions and boundaries

| Work | Their files | This design |
|---|---|---|
| W479 (Pay U1, in flight) | pay-contract `src/policy/**`, `src/recovery/**`, `src/holds/**` | No edit. Their types and key registry are consumed as the Pay domain registry; section 3 describes the preview gate and conformance vectors; REQUEST sent so U1 exports the registry shape the core accepts |
| W477 design | Pay design section 12 U3 (policy store) | CP-U3 replaces U3's private store; REQUEST to the coordinator to mark U3 as superseded in the Pay design (no edit of that file here) |
| W487 (period U1, in flight) | workspace `platform/engines/accounting-period*.ts`, the engines package manifest version and README | No edit. New files only under `policy-governance*`; no version or README edit by me; coordination by mailbox on the release |
| W488 (period contracts) | kiorly-contracts events and flags | Not touched; CP-U2 queues behind it |
| W481 / DeepSeek D-AR | provider-services, backend-components `src/provider-availability`, contracts | Alignment only (section 12) |
| W492 (validation packs, register) | `COUNTRY_LEGAL_VALIDATION_REGISTER.md` and country packs | No edit; a REQUEST gives the readiness-matrix and record shapes so packs reference the same keys |
| W484 / W454 (Business independence) | business products | Consistent with section 2; independence scenario S-IND |
| Shall Control Center, Aesthetics | outside scope | Untouched |

## 16. Open items

| Item | Owner | Notes |
|---|---|---|
| Control-plane schema owner repo after the split | CP-U3 with W433 and W469 owners | same open item as W477 section 14 item 2 |
| Which origin serves the policy snapshot on TEST (provider-served versus marketplace-served) | W84 B7/B8 | UNVERIFIED (S11 gap 5) |
| `@kiorly/engines` real version and release path (tarball 1.0.0 versus description 0.27.0) | W487 U1 | CP-U1 follows their release; no bump by this lane |
| Default for `reviewLapseBehavior` | governance (Interim Finance Governance Owner) | engineering default `ALERT`; configuration only |
| Who may be a validation recorder before counsel and accountants are appointed | founder | roles exist; nobody holds them by default; no appointment is invented |
| Document storage service for restricted references | coordinator | reference contract only here |
| Whether the founder wants the readiness matrix visible to providers | founder | not built |

`[creative-tools]` (for CP-U7, no tool used in this task): considered all six (21st.dev, UI8, HorizonX, UberDesigner, Spline, Forge by UI8) for the later screens. Plan: `kiorly-ui-components` and the creative lookup cache first (W252 already logged data-table and tabs references; 21st table pattern as a reference only); 21st.dev for an approval-inbox or timeline pattern only if the kit lacks one; UI8 only if licensed and only as reference; UberDesigner, Spline and HorizonX not applicable (dense admin tables and timelines, no marketing or 3D surface); Forge by UI8 only if a matching project exists. Each new lookup is appended to the cache. Creative tools are never legal or financial evidence.
