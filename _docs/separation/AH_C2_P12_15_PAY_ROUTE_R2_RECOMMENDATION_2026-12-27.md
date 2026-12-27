# AH-C2 P12-15: recommendation on Pay route R2 for the `PaymentIntent` read path (W797, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data, no card data; public-safe (no hosts, accounts or row values). Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched or proposed to change.
Labels: **STATIC** (source or document read, no execution), **PROPOSAL**, **UNVERIFIED**, **ESTIMATE**. Numbers quoted from W643, W661, W769 and W783 are not re-measured here. Nothing here marks an AH-C2 criterion MET.

Inputs read (Clinic `origin/main` and read-only reads of backend-components `main`): `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md` (W643), `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (W661), `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (W769, tasks P12-15 to P12-17 and P12-08), `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` (F-G), `AH_C2_R1_R2_REGISTRY_AND_SCANNER_ALIASES_2026-12-27.md` (W783), `architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` (W477), `FOUNDER_PENDING_DECISIONS.md` (rows `D-FIN-PAYOUT-REVERSAL-1`, `D-FIN-SUSPENDED-PAYOUT-1`, `D-FIN-LEGAL-VALIDATION-1`), backend-components `src/common/ports/pay-owner-port.ts` and `owner-port-catalogue.ts`.

## 0. Answer in two lines

1. **Adopt R2 (class C, coordinator), refined as R2 = the signed `pay-owner` port for every command and point read, plus additive owner-side read operations for lists and aggregates. Do not replicate money rows into the Marketplace database and never give the Marketplace a credential for the platform database (R1 stays rejected).**
2. **Falls in class C for the adoption and class A for the build; no founder-only class (E, F, G) is triggered by the recommendation itself.** Triggers that would move it are in section 9.

## 1. What is being decided, and two corrections to the record

The decision: after the Marketplace business process moves to its own database (`kiorly_marketplace`), how do its 8 Pay-touching modules (`pay`, `commissions`, `patient-pay`, `family-hub`, `finance-documents`, `revenue-assurance`, `ops`, `enterprise-ops`) reach `PaymentIntent` and the other 19 money tables, which remain in `kiorly_platform` (W643 section 3.1, STATIC): 88 reads and 57 writes of `PaymentIntent` (W661 wave W4).

| # | Finding | Label | Effect |
|---|---|---|---|
| C1 | W661 says route R2 is "already decided" (W4 row and line 99); W769 P12-15 says the coordinator must adopt it, and P12-08 and P12-16 depend on P12-15. Both cannot hold. W643 section 6 step 1 is a PROPOSAL to the coordinator, not a record | STATIC | Treat R2 as **not yet adopted** until the register entry of section 10 exists. The recommendation below is the evidence for that entry |
| C2 | The existing `PayOwnerPort` has one read: `getIntent`, by `paymentId` or `bookingId`, tenant scoped, one row or null. It has **no list, no aggregate and no date-range read**. The Marketplace reads include aggregates and lists (revenue assurance, ops, finance documents). So "route R2" as written in W643 covers the commands and the point read, but **not the whole read path** | STATIC (backend-components `pay-owner-port.ts`) | The read path needs additive owner-side operations (section 3, option R2-b). This is new scope inside P12-16 and P12-17, not a new decision class |
| C3 | `RefundDestinationChoice` is the 20th money table. The platform map and rule D6 say PLATFORM; backend-components `ZONE_READ_OWNER` says MARKETPLACE; W783 recorded the conflict and did not decide it | STATIC | Must be decided (class A or B, a coordinator owner decision) before P12-16 starts, because it decides whether a refund-destination write is a Marketplace write or an owner write |

## 2. Money-safety invariants every option is judged against

PROPOSAL; each is stated as a test the option must be able to pass. They restate existing rules (W643 T-B1 to T-B7, `pay-owner-port.ts` header, W477 section 4.7) and add none that weaken them.

| # | Invariant | Why it matters | Existing evidence for it |
|---|---|---|---|
| I-1 | **One writer of money state.** The 19 money tables are written only by the Pay owner process, on the database that owns them | two writers on two databases is the F1 defect the Provider hit | Provider guard on 14 of 15 tables (Option B target; 14 deployed) (FIXTURE_TESTED, MEASURED TEST); W643 T-B1 *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| I-2 | **Idempotency.** One business key is one money effect; a retry after a timeout replays the first answer. A failed or unknown outcome is retried with the SAME key, never a new one | double charge, double refund, double payout | port: `idempotencyKey` required on every command, 8 to 120 safe characters; `retrySameKey` on unknown outcome; unique `LedgerTx.idempotencyKey`, `Refund.idempotencyKey`, `Payout.payoutRef` (STATIC) |
| I-3 | **Ledger balance.** Every posting is double entry, balanced per transaction and per currency; history is never edited, only compensated (`reversal:<key>`) | a read or a route must not be able to produce a half posting | W477 sections 0, 4.7 (invariants I1 to I10, nightly sweep); W643 T-B7 double-entry difference 0 |
| I-4 | **No card data.** No card number, security code, track data, PIN or expiry crosses any boundary; Luhn-valid 13 to 19 digit strings are refused | PCI scope | `carriesCardData` on both sides of the wire (STATIC); contract test required for every new op |
| I-5 | **Tenant scoping.** `product` and `tenantRef` are required; a payment of another tenant answers exactly like a missing one (404 `PAY_OWNER_NOT_FOUND`), for reads as well as commands | cross-tenant leak of amounts | `assertPayOwnerCommand` (STATIC) |
| I-6 | **Fail closed.** Owner down, slow or unknown: a typed 503, never an empty list, a zero total, a default or a locally invented intent | a silent empty read makes revenue assurance report "nothing to reconcile" | port `PayOwnerPortError`, typed 503; W769 P12-14 pattern |
| I-7 | **No cross-database atomicity is assumed.** A Marketplace transaction and an owner transaction are never one transaction. Any flow touching both (rewards, sponsorship, corporate benefit, commission) is a saga with an idempotent forward step and a compensating step | the Marketplace-owned `RewardLedgerEntry` and the intent's `rewardMinor`, `sponsoredMinor`, `corporateMinor` live on different databases after the split | W643 3.1 (`ra-finance.service.ts` transaction hazard; 3 raw-SQL hazards in `corporate-benefit.service.ts`, `reward-expiry.job.ts`, `reward-reconcile.job.ts`) |
| I-8 | **Rollback without data deletion.** Reverting the route restores today's behaviour and deletes nothing | irreversible deletion is class G | W643 3.4 step 4: unset `PAY_OWNER_PORT_REMOTE`, repoint the URL, restart |
| I-9 | **Real money stays off.** MOCK PSP only; no legal value (refund window, reserve, hold period) is set or changed by this work | founder and professional gates (classes E, F) | `FOUNDER_PENDING_DECISIONS.md` rows D-FIN-LEGAL-VALIDATION-1 and the inactive-until-validated rule |

## 3. Options for the `PaymentIntent` read path

| Option | Idea | I-1 | I-4/I-5 | I-6 | Founder class |
|---|---|---|---|---|---|
| **R1** second datasource | Marketplace Pay library gets a client and a role on `kiorly_platform` limited to the 19 tables | breaks: two writers unless every write is also guarded | credential in the wrong service | direct DB errors, not typed | **G** (weakens criteria 2 and 3, a founder-set security control). 75 Pay source files use `PrismaService`, not `DataClients`, so it also needs a port of all of them (W643 N1) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| **R2-a** port only, as written in W643 | commands and `getIntent` over the signed port; nothing else | holds | holds (existing) | holds | A (but leaves lists and aggregates unrouted, finding C2) |
| **R2-b (recommended)** R2-a plus additive owner-side read ops | add read-only ops to the `pay-owner` family: bounded list by tenant and status and period, and named aggregates the Marketplace modules need (counts and sums per tenant, currency and period), returning views, never rows of other tenants and never card data | holds | holds if the contract test is added | holds (typed 503) | A (additive minor in backend-components; mechanism already deployed on TEST for the Provider) |
| R2-c replica | owner publishes `PaymentIntent` changes into a generic replica table in the Marketplace database (W661 shape S3) | holds for writes, but puts a copy of money state in `kiorly_marketplace` | amounts and tenants copied | stale reads look like truth | A technically, but it contradicts W643 T-B1 ("0 of 19 money tables on `kiorly_marketplace`") unless the replica is exempted in the criterion; any exemption weakens a closure criterion and is a coordinator and founder-visible change. Not recommended *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| R3 ledger moves | map changed so the 19 tables are MARKETPLACE | the Provider and the kernel then need ports to the Marketplace | n/a | n/a | material ownership change against D6; not recommended (W643) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| R4 keep a full-history database and guard | Marketplace on a database that still has the tables, with guard triggers | trigger can be switched off by the session (W553 finding) | n/a | n/a | not recommended (W643) |
| R5 own Pay service now | extract the Pay owner into a separate service immediately | holds | holds | holds | A technically; it is the end state R2 prepares, but needs a new always-on service and its capacity, so it is sequenced after the Marketplace switch (W643 3.4 step 1). A paid LIVE capacity increase would be class E |

R2-b is R2 with the one correction C2 requires. It keeps W643's mechanism and adds no transport, no credential and no table.

## 4. Why R2-b, with the evidence

| # | Evidence | Label |
|---|---|---|
| E1 | The Provider is already a REMOTE client of the same owner; owner e2e `pass=10 fail=0` before and after its switch; money tables unchanged across the window (`PaymentIntent` 10, `LedgerTx` 30, `LedgerEntry` 60, `Refund` 1, `Payout` 6) | MEASURED on TEST (W550, W558, quoted from W643 and W661, not repeated) |
| E2 | The only static cross-database money read in the access report is `PaymentIntent` by `revenue-assurance`, mode OWNER_API, 0 writes: the repository already classifies that read as an owner call | STATIC (W643 3.1, `data-split-access.json`, snapshot dated 25 Dec, not freshness-checked) |
| E3 | R2 meets criteria 2 (0 services holding a foreign secret), 3 (foreign CONNECT denied) and 9 (money baseline unchanged) as written; R1 cannot | STATIC (W643 3.2) |
| E4 | The port already enforces I-2, I-4, I-5 on both sides of the wire, so R2-b only needs the same `assertPayOwnerCommand` extended to the new read ops | STATIC |
| E5 | The recovery and hold engines of the D-FIN decisions are built once, centrally, in backend-components and the Pay contract; with one owner process there is exactly one enforcement point for them (section 5) | STATIC (W477 sections 0 and 3) |
| E6 | Rollback is a flag and a URL, no data movement | STATIC (W643 3.4) |

UNVERIFIED and therefore conditions, not assumptions: (a) how the owner container stops serving Marketplace business routes after the switch, or whether it needs a new service role (W661 task T3; W643 3.2); (b) whether `commissions` reads `PaymentIntent` in process (P12-17 says UNVERIFIED); (c) the exact set of aggregate reads the 88 `PaymentIntent` reads need (an inventory, section 7, P12-16 step 1); (d) the real TEST runtime role, since the 6 unguarded tables were shown writable only by a modelled role (W643 section 7).

## 5. Interaction with the Kiorly Pay D-FIN decisions

`D-FIN-PAYOUT-REVERSAL-1` (R076) and `D-FIN-SUSPENDED-PAYOUT-1` (R082) are APPROVED_WITH_CONDITIONS (founder, 26 Dec 2026): both are platform-wide Kiorly Pay policy, implemented centrally (pure engine in the Pay contract, runtime in backend-components `src/pay/recovery` and `src/pay/holds`), the Marketplace is only a host, legal and country values are PENDING_LEGAL (`D-FIN-LEGAL-VALIDATION-1`, class F), and unvalidated operations stay INACTIVE. Units U1 to U14 are not started (STATIC, register).

| Topic | Under R2-b | Under R1 or R2-c |
|---|---|---|
| Suspended payout (R082): payouts to a suspended provider are gated, suspension never implies forfeiture | `requestPayout` executes at the owner, so the central hold check is evaluated once, where the ledger is written; the Marketplace cannot bypass it by a local code path | the Pay library would run in the Marketplace process: a second place that must carry the gate, and a second place a hold can be missed |
| Payout reversal (R076): a refund after settlement creates a recovery claim; compensating entries only; no automatic bank debit without explicit authorization | the engine, its state machines and its keys (`reversal:<key>`, recovery claim keys) live at the owner; the Marketplace only issues idempotent commands | duplicated or divergent engines, which the central-home rule (W477 section 0.1, "no second financial engine") forbids |
| Policy values (windows, reserves, hold periods) | read from the central policy store at the owner; the Marketplace never holds a copy as a decision input | a copy in `kiorly_marketplace` can go stale and decide a payout wrongly |
| What P12-16 must NOT do | not wire any recovery, hold or policy operation. Those ops arrive later as additive ops of the central units; until `D-FIN-LEGAL-VALIDATION-1` clears them they are INACTIVE and the Marketplace shows no new state for them | n/a |
| Idempotency keys | new D-FIN operations use the same discipline (W477 4.6): the key is built by the owner-side helper (`payOwnerKey`), never ad hoc in a caller | n/a |

R2-b therefore does not decide or pre-empt any D-FIN value: it is the route over which the central engine is later reached.

## 6. Failure and rollback behaviour (PROPOSAL, to be proven by tests, section 8)

| Failure | Required behaviour | Invariant |
|---|---|---|
| owner unreachable on a command | typed 503 with `retrySameKey`; the Marketplace stores the business key and retries with it; no local money row is written | I-1, I-2, I-6 |
| timeout after the owner committed | retry with the same key replays the first answer; exactly one effect | I-2 |
| owner unreachable on a read or aggregate | typed 503; dashboards show "unavailable", never a zero | I-6 |
| Marketplace reward or sponsor step succeeds, owner intent fails | compensating release of the Marketplace-side reservation by an idempotent compensating entry; intent absent at the owner | I-7 |
| Owner intent succeeds, Marketplace step after it fails | the intent exists and is returned on replay; the Marketplace completes or compensates through the owner (refund command, same key rules) | I-2, I-7 |
| bad route flag value | start-up error (existing behaviour of `payOwnerPortMode`), never a silent fall back to LOCAL on the Marketplace database | I-1 |
| roll back the switch | unset `PAY_OWNER_PORT_REMOTE`, repoint URL, restart; the `platform` copy is kept; no deletion | I-8 |
| write reaches the wrong database anyway | 42P01 (table absent on the generated database), measured in W643 T-B1; plus the guard extension 14 to 15 (Option B) for databases that still hold the tables | I-1 *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |

## 7. What each option forces on P12-16, P12-17 and P12-08

| Task | Under R2-b (recommended) | Under R1 | Under R2-c |
|---|---|---|---|
| **P12-15** | record the adoption (section 10); no code | cannot be adopted by the coordinator (class G) | coordinator plus a founder-visible criterion exemption |
| **P12-16** (Marketplace `pay-owner` remote mode, 8 modules, risk 4) | step 1: committed inventory of the 88 reads and 57 writes by module and kind (point read, list, aggregate, command, raw SQL, transaction), reproducible by script. Step 2: map each to `getIntent`, a new owner read op, or a command. Step 3: replace the 4 known hazards (1 transaction in `ra-finance.service.ts`, 3 raw-SQL sites) by port calls or sagas; no Marketplace statement on a money table. Step 4: tests T-B1 to T-B7 plus section 8. Depends on the C3 owner decision for `RefundDestinationChoice` and on P12-17 only if `commissions` reads in process | port of 75 Pay files to a second client; a platform credential in the Marketplace | replica writer and reader, staleness policy, an exemption in T-B1 |
| **P12-17** (`commission-owner` port, risk 4) | same pattern: tenant scoped, idempotent, no card data, typed 503, contract test; ops limited to what the inventory shows; may be unnecessary if `commissions` only reaches intents through `pay-owner` | same, plus credential | same |
| **P12-08** (edge path rules, risk 3) | the owner process must serve the owner and admin paths and must stop serving Marketplace business traffic after the switch; T3 (owner-process routing read) says whether that is path routing only or a new service role. **P12-08's rules on the money paths wait for T3's answer**; the public status and support-policy paths do not depend on money | the Marketplace serves its own money paths: no edge change, but the credential problem | as R2-b plus replica refresh endpoints |

Order consequence: P12-15 (record) then T3 and the P12-16 step-1 inventory in parallel, then P12-17 if needed, then P12-08 money rules, then the P12-16 wiring. No calendar wait; each step has a numeric threshold (section 8).

## 8. Evidence needed before any real-money path may be enabled

This work **never** enables one. Real money stays off, the PSP stays MOCK, MFA-gated and LAUNCH_LOCKED flags stay as they are, LIVE stays behind the launch guard and G01-G20. The list below is what must exist, with measured thresholds, before the coordinator could even ask the founder to consider real funds; it adds to, and never replaces, the four gates before real funds move in the Pay recovery and holds design (section 10.3).

| # | Evidence | Threshold | Today |
|---|---|---|---|
| V-1 | W643 T-B1: money tables on `kiorly_marketplace`, and an INSERT | 0 of 19 present; SQLSTATE 42P01 | 0 of 19, MEASURED-SCRATCH (W643) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| V-2 | W643 T-B2: guard coverage on every database that holds the tables (red first) | 15 of 15 guarded plus 5 recorded exclusions; each insert, update, delete refused with the typed error | 14 of 15 (+5 exclusions) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| V-3 | W643 T-B3: Marketplace image with `PAY_OWNER_PORT_REMOTE=true`, two-service job | rows added to the 19 tables through the Marketplace connection: 0; same key twice: 1 row at the owner; double-entry difference 0 | UNVERIFIED *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| V-4 | Read-path parity (new): every new owner read op against the old in-process query on a fixture matrix (tenants x currencies x statuses x periods) | 0 differences in value; 0 rows of another tenant; owner down gives typed 503 in 100% of cases | not written |
| V-5 | Contract tests for every new op | 0 card-data fields; unknown fields dropped; cross-tenant id answers 404 exactly like a missing id | not written |
| V-6 | Saga tests (I-7): kill the process between each pair of steps of reward, sponsorship, corporate and commission flows, then replay | 0 lost, 0 duplicated movements; compensating entries only; balance difference 0 | not written |
| V-7 | W643 T-B5 role check on TEST: the Marketplace runtime role has 0 privileges on `kiorly_platform` | 0 failures, denials at least the Provider matrix (123 per database) | Provider only (26 grants, 123 denials, 0 failures, MEASURED TEST) |
| V-8 | Pay owner e2e from the Marketplace image | `pass=10 fail=0` | Provider image 10 of 10 |
| V-9 | W643 T-B7 criterion 9 baseline before and after | hash equal; double entry 0; duplicate keys 0 | tool not written |
| V-10 | D-FIN: the suspended-payout and reversal operations behave as INACTIVE (refused with a typed code) from the Marketplace route while `D-FIN-LEGAL-VALIDATION-1` is open | 100% refused; 0 legal values present in the Marketplace code or database | not written |
| V-11 | Independent review: two distinct reviewers plus the financial checklist of `SPECIALIST_REVIEW_POLICY.md` (risk 4); authors never review their own PR | recorded by SHA | n/a |
| V-12 | Real-funds gates (PSP contract, merchant of record, legal and accounting validation, counsel, founder and MFA authorisation) | founder and professional gates, **outside this work** | PENDING_LEGAL / not started |

Evidence labels for all of V-1 to V-11 stay FIXTURE_TESTED or MEASURED-SCRATCH until a TEST window runs them; none is DEPLOYED or VERIFIED today.

## 9. Classification, and what would move it

| Item | Class | Founder-only? |
|---|---|---|
| Adopt R2-b as the Marketplace Pay route (this document) | **C** (coordinator): inside approved architecture (ADR-215, W643), no spend, no control weakened, reversible | **no** |
| Build: additive read ops, `commission-owner` port, Marketplace wiring, tests, edge rules on TEST | **A** | no |
| `RefundDestinationChoice` owner decision (C3) | A or B (owner decision, coordinator) | no |
| R1 (a platform credential in the Marketplace), or any exemption to criteria 2 or 3 or to T-B1 (R2-c) | **G** (material weakening of a founder-set security control) | **yes** |
| A second always-on container on the TEST host, within measured memory and disk | A | no |
| Any paid or larger LIVE capacity for the owner process (R5 on LIVE) | **E** (new financial commitment; cost UNKNOWN, not estimated) | **yes** |
| Any legal or country value (refund window, reserve, hold, recovery rule values, retention) | **F** (professional validation), stays INACTIVE | **yes** |
| Real funds, merchant of record, PSP contract | D, E, F, G as in the register; out of scope | **yes** |
| LIVE rollout of any of this | founder-gated as before (launch guard, manual deploy workflow) | **yes** |

The recommendation (R2-b) is class C. It does not fall into E, F or G.

## 10. Proposed register entry for P12-15 (PROPOSAL, for the coordinator to adopt or amend)

> P12-15: Route R2-b adopted as the Marketplace Pay route in Phase B: signed `pay-owner` port for all commands and point reads; additive owner-side read operations for lists and aggregates; no money table and no platform credential in the Marketplace database; owner process unchanged in Phase B; kernel Pay service split after the Marketplace switch is proven. R1 and R2-c rejected. Conditions: owner decision on `RefundDestinationChoice` before P12-16; T3 routing read before P12-08 money rules; section 8 evidence for any later enablement; D-FIN operations remain INACTIVE from the Marketplace. Class C; evidence: this document. Status: Approved by coordinator on adoption; execution Not Started.

## 11. Non-claims

0 of criteria 6 to 9 are MET. No test in section 8 was written or run by this document. Counts (88 reads, 57 writes, 8 modules, 14 of 20 guarded, 10 of 10 owner e2e) are quoted from W643, W661 and W769. Whether the read operations proposed in R2-b cover every one of the 88 reads is UNVERIFIED until the P12-16 step-1 inventory exists; if the inventory finds a read that cannot be expressed as a bounded owner view, that read returns to the coordinator as a new decision (it must not default to R2-c or R1). Nothing is DEPLOYED. LIVE untouched.

`[creative-tools]` n/a (no UI).
