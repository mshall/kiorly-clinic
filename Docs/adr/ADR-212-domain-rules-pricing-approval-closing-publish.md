# ADR-212: Domain rules for effective-dated pricing, provider approval of commercial changes, daily closing lock and policy publish

**Status: Proposed (23 Dec 2026). Founder approved the four rules on 23 Dec 2026 (D-G); this ADR designs them. Rule 4 slice 1 is built (Clinic PR, not merged).**

## Context
Four approved rules (D-G): (1) effective-dated pricing, (2) provider approval of material pricing or commercial-term changes, (3) a daily financial closing lock, (4) publishPolicy uniqueness and idempotency. The AH-V10a audit and the price-publish flake showed where write ordering and uniqueness were left to application timing. Defect analysis stays in the private findings folder; this ADR is design level only.

## Decision
### Ownership (write once, versioned contract, no mandatory runtime coupling)
| Rule | Rule logic owner | Persistence and enforcement | Consumers |
|---|---|---|---|
| 1 Pricing | `@kiorly/commerce-kernel` `price-book` (already owns `resolvePrice`, `nextPrice`, append-only versions); extended additively with scope, currency, tz and overlap checks | Each product, over its own tables, through the kernel `SubscriptionStore` port; DB exclusion or partial unique index per product | Clinic `PlanPrice`, Lab, Pharmacy, Radiology, Dental |
| 2 Approval | Provider (control plane): `site-plans/plan-price-proposals` extended to versioned offers | Provider tables; Clinic only receives the signed, already-approved price (existing signed port) | Clinic, other products via the same signed event |
| 3 Closing | Done; accepted 23 Dec | PR 4 Clinic #472 and PR 5 slice 1 (read-only reconcile) #475 open, not merged (BUILT); reopen role tightening, PSP-event dating, reconciliation vs PSP settlement not started | LOCAL-RUN (private docker postgres:16, migrations+seed): lock suite 7/7, fin04 9/9, j01/fin05 14/14, reconcile unit 5/5; CI pending (platform queue) | none |
| 4 Publish | Done | PR 1 Clinic #470 open, not merged (BUILT) | LOCAL-RUN (same DB): policy-publish 7/7 plus held-lock helper 3/3; unit 3/3; CI pending | none (needs TEST deploy and replay/duplicate check) |
No new service or package is created. Products integrate through versioned contracts only; none imports another's source or database.

### Rule 1: effective-dated pricing
- Data (additive): `validFrom` becomes mandatory with no default in new write paths (column keeps its default for old rows); `validTo` optional; `currency` (ISO 4217) and market/country scope already exist on `PlanPrice`; add `timezone` of the market for date-only boundaries; `supersedesId`, `createdBy`, `reason`.
- Resolution (kernel, pure, deterministic): scope match (tenant, market/country, cohort), then the single version whose `[validFrom, validTo)` contains the instant; ties are impossible by the invariant below; none found returns null, never zero.
- Invariant: no two versions of one segment overlap. Enforced in the kernel (`PRICE_NOT_AFTER_LATEST`, plus scheduled-insert rule: a new version may be inserted only in a gap or must close the open predecessor at its own start) and in the DB with a per-segment lock and an exclusion constraint on `tstzrange(validFrom, validTo)` (additive, partial where `validTo` is set or open).
- History is append-only; edits create a new version and an audit event; invoices store the resolved price version id and amount at issue time and are never recalculated.
- Out-of-order explicit `validFrom`: refuse (409) unless it fits a gap; never silently close a later scheduled row.

### Rule 2: provider approval
- Model: `CommercialOffer` (versioned, immutable once sent) with `effectiveFrom`, `terms` and `priceChange` payload, `status` (DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED, WITHDRAWN); `OfferDecision` rows (who, when, channel, IP/session evidence hash, offer version hash); `AdminException` rows (actor, reason, second approver, expiry) for audited overrides.
- Rules: a material change never applies to an existing accepted contract before its renewal date unless accepted; notification is sent through the single communication layer (MessagingHub), with mock providers until launch; renewal conditions are part of the offer; reject keeps the old terms; acceptance evidence is stored and never edited.
- Existing contracts: backfill each active contract with an implicit "accepted baseline offer v1" referencing its current terms (no behaviour change).

### Rule 3: daily closing lock
- Period = tenant business day in the clinic/tenant timezone (`OpsDailyClose.day`, YYYY-MM-DD). Closing is idempotent (`@@unique(tenantId, clinicId, day)` plus Idempotency-Key) and runs in one transaction under an advisory lock: ledger rows, the previous close record and the fingerprint are read inside the lock, then written.
- Once closed, writes dated into the day are refused at the service layer and by a DB trigger on money tables (additive); corrections are `FinancialPeriodAdjustment` entries on the open day referencing the original; reversals are new signed entries, never edits or deletes.
- Late payments, refunds and async PSP events are dated by event time to the open day with a reference to the original; duplicates are rejected by provider event id plus idempotency key; timezone boundary cases are table tests (DST, UTC rollover).
- Reconciliation: closing stores per-currency totals and the fingerprint; a reconciliation job compares ledger sums to PSP settlement; differences become adjustment proposals.
- Reopen: role-based (finance officer plus a second approver), reason required, allowed only where the market pack permits, creates a new close version; the history is immutable and audited.

### Rule 4: publishPolicy (slice 1, built)
- DB: unique `(policyId, idempotencyKey)`; partial unique `(tenantId, kind)` where `scopeNodeId IS NULL` (Postgres treats NULLs as distinct, so the existing composite unique does not protect the tenant-wide scope); partial unique `(policyId, effectiveFrom)` where `status = 'PUBLISHED'`. Existing unique `(policyId, version)` stays. Jurisdiction is not a policy attribute today (scope node covers branch and legal entity), so it is not in the key; revisit when country-scoped policies exist.
- Service: advisory lock per (tenant, kind, scope) before any read; optional `Idempotency-Key` header; replay returns the original version with `Idempotent-Replay: true` and no new audit event; same key with a different payload is 409 `IDEMPOTENCY_KEY_REUSED`; same `effectiveFrom` already published is 409 `POLICY_VERSION_EXISTS`.
- Migration is additive and creates the partial indexes only when existing data has no duplicate, otherwise it raises a NOTICE (review needed) and the code-level rule still applies.

## Idempotency, concurrency, tests (all rules)
- Every write endpoint takes an Idempotency-Key, stores a request hash, replays the first result, and 409s on a changed payload.
- Per-segment or per-scope advisory lock first, reads second (AH-V10a rule); DB constraints as the second line.
- Tests per rule: negative (overlap, missing validFrom, unapproved offer applied, write into a closed day, duplicate publish), race (held-lock helper `apps/api/test/helpers/held-lock.ts` and parallel calls), replay, timezone boundary, rollback.

## Rollout and rollback
- Feature flags follow the D-C policy: stable and validated rules default ON; rule 2 (customer-visible, commercial) and rule 3 reopen stay OFF until validated; no flag may override a launch, regulatory or clinical gate. Rule 4 needs no flag (stricter validation of an existing endpoint); rollback is a revert of the PR, the added columns and indexes are harmless to older code.
- Migrations are additive and never edit applied ones. Rollback of an index is `DROP INDEX`; data is untouched.

## PR plan
| # | PR | Repo / owner | Depends on |
|---|---|---|---|
| 1 | Rule 4 publish uniqueness and idempotency (built) | Clinic, W49 | none |
| 2 | Rule 1 kernel: scope, tz, overlap checks, deterministic resolve, tests | commerce-kernel (workspace) | none |
| 3 | Rule 1 Clinic adoption: mandatory validFrom, exclusion constraint, invoice stores price version | Clinic | 2 |
| 4 | Rule 3 daily close: read inside the lock, idempotent close, closed-day write guard | Clinic | none |
| 5 | Rule 3 reconciliation, late/refund/PSP-event dating, reopen role and audit | Clinic | 4 |
| 6 | Rule 2 offers, decisions, exceptions data model and API | provider-services | none |
| 7 | Rule 2 notification, renewal conditions, Clinic signed-port acceptance | provider-services, Clinic | 6, 3 |
| 8 | Rule 1 and 3 adoption in Lab, Pharmacy, Radiology, Dental | each product | 2, 4 |

## Stage tracker (acceptance = tests green on the exact head AND TEST verification evidence; "PR merged" alone is never acceptance)
| Rule | ADR | Implementation PRs | Test evidence (negative, concurrency, race) | Acceptance on TEST |
|---|---|---|---|---|
| 1 Pricing | Done (this ADR) | PR 2 open (workspace #522, commerce-kernel 0.1.5, not merged); PR 3, 8 not started | in PR 2: mandatory validFrom, range, overlap, gap, scheduled-insert, replay, currency, scope precedence, order-independence, ambiguity, lost-race model, DST boundaries (41/41 kernel tests, FIXTURE_TESTED local; CI pending). DB lock and exclusion constraint are PR 3 | none yet |
| 2 Approval | Done (this ADR) | PR 6 open (provider-services #66, head 2bbbb716, not merged, flag OFF); PR 7 not started | in PR (local run green): negative, parallel create/send/decide races, held-lock wait, idempotency replay/reuse, expiry, two-person exception, DB trigger bypass; CI pending | none yet (needs TEST deploy and an offer/accept/reject check against the TEST API) |
| 3 Closing | Done; accepted 23 Dec | PR 4 Clinic #472 and PR 5 slice 1 (read-only reconcile) #475 open, not merged (BUILT); reopen role tightening, PSP-event dating, reconciliation vs PSP settlement not started | LOCAL-RUN (private docker postgres:16, migrations+seed): lock suite 7/7, fin04 9/9, j01/fin05 14/14, reconcile unit 5/5; CI pending (platform queue) | none |
| 4 Publish | Done | PR 1 Clinic #470 open, not merged (BUILT) | LOCAL-RUN (same DB): policy-publish 7/7 plus held-lock helper 3/3; unit 3/3; CI pending | none (needs TEST deploy and replay/duplicate check) |
Slice 1 (PR 1) is an initial increment only; D-G is not complete until every rule reaches acceptance.

## Startable now by a second agent without conflicts (disjoint paths)
- PR 2 (commerce-kernel `price-book`, workspace repo) and PR 6 (provider-services offers) and PR 4 (Clinic `ops-depth-daily-close.service.ts` and its tests) have no dependency on each other or on PR 1. PR 4 must not touch `enterprise-org/**`. PR 3 waits for 2, PR 5 for 4, PR 7 for 6 and 3, PR 8 for 2 and 4.
- Each PR: additive migration with its own prefix, flag per D-C, negative plus race tests with the held-lock helper, and a TEST verification note before the tracker moves to accepted.

## Alternatives
- A new pricing or billing service: rejected, the kernel already owns the rule logic and a service would add runtime coupling.
- Application-only checks: rejected, races were found; DB constraints are the second line.

## Consequences
Stricter publish and price writes (409 instead of silent duplicates); clients should send Idempotency-Key; a few additive columns and indexes.
