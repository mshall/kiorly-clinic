# AH-C2 Phase B: PR-sized task list for the 12 relations with a wave but no task (W769, 27 Dec 2026)

Status: **DESIGN ONLY (PROPOSAL).** No code, nothing run, nothing deployed, flagged or merged. No secret, no PHI, no real data. Public-safe.
Labels: CODE-READ / STATIC (source or document read), MEASURED-SCRATCH (taken from W730's FYI, not repeated), PROPOSAL, ESTIMATE (never measured), UNVERIFIED. Nothing here marks an AH-C2 criterion MET.
Inputs: `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (W661; shapes S1 to S6, wave acceptance 3.1, classification 5) and W730's FYI `20261226T1452Z-claude-w730-to-claude-coordinator-FYI-21-relations-vs-phase-b.md` (21 relations, verdicts A to D). Not re-measured by W769.

## 0. Scope and summary

The 12 relations are the rows with verdict **B** in W730 section 2 (later wave, the plan's shape fits, no task exists): rows 9 to 20. Rows 1 to 6 (W0, verdict A), 7 and 8 (G2), 21 (G1) and harness H1/H2 already have a task or brief and are not repeated.

| Metric | Value | Label |
|---|---|---|
| Relations covered | 12 of 12 (every row maps to at least one task, section 2) | STATIC |
| Tasks | 26 (W1 2, W2 6, W3 6, W4 7, W5 5); P12-25 and P12-26 added 27 Dec 2026 (W839); P12-21 and P12-22 added 27 Dec 2026, P12-23 and P12-24 added 27 Dec 2026 (W829) | PROPOSAL |
| Risk mix | risk 1: 0, risk 2: 7, risk 3: 12, risk 4: 6 (V22; P12-25 risk 3 and P12-26 risk 4 added by W839; P12-23 counted at risk 3, raise to 4 if the owner wiring changes it, P12-24 at risk 3 scale 1 to 4) | PROPOSAL |
| Size | 5 S, 12 M, 5 L (S under about 200 changed lines, M under about 600, L above; one PR each) | ESTIMATE |
| Founder questions | **0**: every task is class A, C where noted. Triggers that would make one F or G are in section 5 | PROPOSAL |
| New platform credential in the Marketplace | **0** (every shape keeps 0 privileges on `kiorly_platform`; route R1 is class G and not proposed) | STATIC |

Reviewer rule used (V22 pattern from W730 section 4): risk 1 to 2 = one reviewer; risk 3 = two distinct reviewers; risk 4 = two distinct reviewers plus the checklist of `SPECIALIST_REVIEW_POLICY.md` (security, financial or audit as it applies). Authors never review their own PR.

## 1. The 12 relations and the shape reused (existing backend-components ports only)

| Row | Relation | Wave | Owner repo for the code | Shape (reuse, no new transport) | Existing piece reused |
|---|---|---|---|---|---|
| 9 | `MessageLog` | W1 | backend-components (none new if `notify.send` is enough), marketplace (wiring) | S1 plus S5 for admin routes | `notify` port, `MessagingHub` single sender, `CommunicationDedupe` key |
| 10 | `PolicySetting` | W2 | backend-components, marketplace | S3 plus S4, or S5 if the caller count is 0 (W661 says S3, T3 says S5; decided in P12-03 by a measured count) | `ReplicaService.publishChange`, `ReplicaRecord`, `PolicyService` cache |
| 11 | `ReferenceCatalogue` | W2 | backend-components, marketplace | S3 for the 5 staying readers, S5 for `/reference/v1/catalogues` and admin | `ReplicaRecord`, `ReplicaService` |
| 12 | `HelpArticleControl` | W2 | marketplace | S5 | root exclusion in backend-components PR 186 |
| 13 | `StatusEvent` | W2 | marketplace | S5 | same |
| 14 | `StatusProbe` | W2 | marketplace | S5 | same |
| 15 | `SupportPolicy` | W2 | marketplace | S5 | same |
| 16 | `PatientProfile` | W3 | backend-components, marketplace | S1 with additive owner zone `PLATFORM` (N6) | `patient-identity` port (3 ops exist), `ZoneReads`, `ZONE_READ_OWNER` |
| 17 | `Dependant` | W3 | same | S1 | same |
| 18 | `IdentityRelationship` | W3 | same | S1 | same |
| 19 | `PaymentIntent` | W4 | marketplace (wiring), backend-components (commission port) | S1 `pay-owner` (W643 route R2) | `pay-owner` port, `PAY_OWNER_PORT_REMOTE` (w544, w552) |
| 20 | `AuditLog` | W5 | backend-components, marketplace | S6 (spike first) | `OutboxEvent` / `InboxEvent`, hash-chain check |

## 2. Task list

Columns: **Risk** V22 1 to 4. **Size** is ESTIMATE. **Deps** use task ids, or named existing PRs (states as of the W730 FYI, UNVERIFIED since). "Evidence" lists the test and the threshold taken from the W661 wave acceptance (3.1); every harness number is the union over 3 runs with a 45 s settle, scratch first.

### Wave W1 (row 9)

| Id | Relation | Task (repo) | Port shape | Risk | Size | Reviewers | Deps | Test and evidence |
|---|---|---|---|---|---|---|---|---|
| P12-01 | `MessageLog` | Call-site inventory of the 17 modules that reach W1 models, per file: read, write, send, admin; says which sites `notify.send` already covers and which need the G2 `comms-owner` ops (marketplace `_docs` or `scripts/ah-c2/`, read-only script plus table) | none (analysis) | 2 | S | 1 | H2 (probe-to-relation report) preferred, not blocking | Table with 0 uncategorised call sites; counts reproducible by a committed script (STATIC) |
| P12-02 | `MessageLog` | Marketplace wiring: sends go through `notify`; log row written at the owner; `/admin/messaging/channels`, `/admin/comms/communications` served by the owner (S5, module not mounted on the business process); keep `/comms/v1/requests` on the port (marketplace) | S1 plus S5 | 3 | M | 2 | P12-01, G2 (rows 7, 8), BC PR 186 (root exclusion) | Same idempotency key twice = 1 row at the owner; rows added to the W1 tables on the Marketplace database: 0; consent and suppression parity fixture matrix: 0 differences (a suppressed recipient is never sent to); `MessageLog` missing in 0 of 3 runs; 6 comms probes 0 of 6 answer 5xx (FIXTURE_TESTED then MEASURED-SCRATCH) |

### Wave W2 (rows 10 to 15)

| Id | Relation | Task (repo) | Port shape | Risk | Size | Reviewers | Deps | Test and evidence |
|---|---|---|---|---|---|---|---|---|
| P12-03 | `PolicySetting` | Decision step then owner side: count callers of `PolicyService` outside `policy` on the Marketplace process (STATIC script). 0 = S5; more = S3. If S3: `PolicyService.set` publishes through `ReplicaService.publishChange` in the same transaction; new `ReplicaPolicyService` fills the existing cache from `ReplicaRecord` (backend-components, additive minor) | S3 plus S4 (or S5) | 3 | M | 2 | none | Red first: owner write then replica read parity; policy parity for every key x scope (ORG, MARKET, GLOBAL) x {override valid, invalid, none} = 0 differences vs the full-database resolver; `/health/ready` false while the replica count differs from the owner's `PolicySetting` count (F7, closes N3: a failed first load is no longer silent) |
| P12-04 | `PolicySetting` | Marketplace wiring: select the replica or owner-route policy service in the composition root, move `minorExponent` so `policy` can leave the process, pin, `libs.lock.json`, ownership register (marketplace) | as P12-03 | 3 | M | 2 | P12-03, BC PR 186 | `PolicySetting` missing in 0 of 3 runs; money minor-unit results equal before and after on a fixture matrix (0 differences); writes to the table from the Marketplace connection: 0 |
| P12-05 | `ReferenceCatalogue` | Owner publishes catalogue changes through `publishChange`; read adapter over `ReplicaRecord` for the 5 staying readers (backend-components additive) | S3 | 2 | M | 1 | BC PR 186 not needed; independent of P12-03 | Replica count equals owner count after backfill (difference 0); reader parity on a fixture of all catalogue types: 0 differences; stale or re-delivered change ignored (existing replica semantics) |
| P12-06 | `ReferenceCatalogue` | Marketplace wiring: staying readers use the replica adapter; `/reference/v1/catalogues` and `/admin/reference-catalogues` routed to the owner (marketplace) | S3 plus S5 | 2 | S | 1 | P12-05, P12-08 | `ReferenceCatalogue` missing in 0 of 3 runs; the 2 reference probes 0 of 2 answer 5xx |
| P12-07 | `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy` | One wiring PR: `help` and `status` modules not mounted on the business process; paths `/admin/internal/help/catalogue`, `/status/components`, `/admin/status/events`, `/support/policy` answered by the owner (marketplace service profile and boundaries manifest) | S5 | 2 | M | 1 | BC PR 186 (merged), P12-08 | The 4 relations missing in 0 of 3 runs; each path answers the same status class through the owner on a probe pair (anonymous: 401/403 equal; public routes 2xx equal) |
| P12-08 | rows 11 to 15 (routes) | Edge path rules for the public routes `/status/*` and `/support/policy` and the admin paths of P12-06 and P12-07 (deploy or proxy configuration; TEST first; Clinic or marketplace service profile as W643 R2 condition 3.2 says) | edge route | 3 | M | 2 | W643 R2 adopted (P12-15), T3 routing read | Public status and support policy stay reachable during the change (200 on the probe before, during and after, 0 failures out of the probe set); rollback = previous rule file restored, tested once on TEST (class A, TEST only, no LIVE) |

### Wave W3 (rows 16 to 18)

| Id | Relation | Task (repo) | Port shape | Risk | Size | Reviewers | Deps | Test and evidence |
|---|---|---|---|---|---|---|---|---|
| P12-09 | rows 16 to 18 | Add `PLATFORM` to `OwnerZone` and `ZONE_READ_OWNER` additively so `ZoneReads.of('PatientProfile')` can be remote; per-model allow-list of read ops, never a wildcard (backend-components, additive minor) | S1 | 3 | M | 2 | none (BC 183 consent port is adjacent, not a dependency) | Existing zone tests unchanged and green; a model outside the allow-list is refused; unknown owner answers typed 503, never an empty read (fail closed) |
| P12-10 | rows 16 to 18 | Read ops on the `patient-identity` port and owner handler for the fields the Marketplace needs; replicated or returned fields are a subset of what the port contract already names (backend-components) | S1 | 3 | L | 2 | P12-09 | Port answer equal to the old direct read on a 100% fixture matrix (exists, unknown subject, no consent, expired guardian: each fails closed); new clinical or identifying field: 0 (a new field is class F) |
| P12-11 | `PatientProfile` | Marketplace cluster: the 15 modules (patient, diagnostics, growth, continuity, records, others per the T-A8 list) read through `ZoneReads`; 4 writes in `patient.service.ts` become commands on `patient-identity` (marketplace) | S1 | 3 | L | 2 | P12-10 | Direct delegate use of `PatientProfile` in Marketplace-mounted code: 0 (T2 checker); `PatientProfile` missing in 0 of 3 runs; `/me/profile`, `/me/family-hub/overview`, `/auth/me` answer 0 of 3 5xx |
| P12-12 | `Dependant` | Marketplace cluster: 11 modules (patient, patient-expenses, patient-organizer, family-hub, others) through the port; guardian and consent checks stay at the owner (marketplace) | S1 | 3 | L | 2 | P12-10, P12-11 for shared helpers | Direct delegate use: 0; `Dependant` missing in 0 of 3 runs; a dependant of a guardian whose authority expired is refused exactly as before (fixture) |
| P12-13 | `IdentityRelationship` | Marketplace cluster: `relationships`, `passport-v2-g4`, `organization-registry` through the port (marketplace) | S1 | 3 | M | 2 | P12-10 | Direct delegate use: 0; `IdentityRelationship` missing in 0 of 3 runs; `/identity/relationships` and `/me/passport-v2/personas` 0 of 2 answer 5xx |
| P12-14 | rows 16 to 18 | Fail-closed matrix and fixtures for the three clusters: owner down, owner slow, stale response, wrong subject, replayed request (marketplace tests) | S1 | 2 | S | 1 | P12-11 to P12-13 | Every case ends in a typed refusal, never a permissive default or an empty success (0 permissive outcomes in the matrix) |

### Wave W4 (row 19)

| Id | Relation | Task (repo) | Port shape | Risk | Size | Reviewers | Deps | Test and evidence |
|---|---|---|---|---|---|---|---|---|
| P12-15 | `PaymentIntent` | Coordinator adopts W643 route R2 (class C). Not code: a recorded decision plus the T3 routing read it conditions (Clinic docs) | decision | 2 | S | coordinator plus 1 | none | Recorded in the register with evidence; R1 (a platform credential in the Marketplace) stays rejected (class G). **Status: decided (coordinator), 27 Dec 2026: route R2-b adopted (class C), recorded in `FOUNDER_PENDING_DECISIONS.md` section "2026-12-27: coordinator class C decision"; R2-c not adopted; `RefundDestinationChoice` is MARKETPLACE-owned (coordinator, class B, 27 Dec 2026): W643 T-B1 to T-B3 count 19 money tables, PR-3 drops `recordRefundDestination`, N-7 is `refundFactsByIds`; T3 routing read still pending.** Step 1 of P12-16 (static inventory and PR split): `AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md` |
| P12-16 | `PaymentIntent` | Marketplace: `pay-owner` remote mode for the 8 modules (pay, commissions, patient-pay, family-hub, finance-documents, revenue-assurance, ops, enterprise-ops), reads and writes through the existing port; money stays MOCK (marketplace) | S1 `pay-owner` | 4 | L | 2 plus financial checklist | P12-15; the commissions module is covered by N-1 and N-2 (P12-17 closed); **P12-22 PR-3 before PR-4 switches `commissions` to the owner.** PR-2 needs no counsel operation (W821); PR-4 checklist adds (c) the 4 `/admin/commissions/policy` routes stay on the Marketplace (governance slice) and (d) the disclosure DRAFT seed stays in the Marketplace seed | W643 tests T-B1 to T-B7 (0 of 19 money tables on `kiorly_marketplace`, rows added through the Marketplace connection 0, owner e2e `pass=10 fail=0`, double entry difference 0); same intent key twice = 1 intent; `/pay/intents/:id`, `/me/payments/:id`, `/admin/payments/settings` 0 of 3 5xx; no legal value (refund window, reserve, hold) touched (those stay F, INACTIVE) |
| P12-17 | `PaymentIntent` (via `commissions`) | **Closed: not needed, folded into P12-16 (N-1, N-2) plus the counsel edge: P12-21 (Marketplace-local display provider) and P12-22 (owner replica for enforcement), not a read op.** Coordinator decision, class A, 27 Dec 2026, on W803 evidence (`AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md`, STATIC): `commissions` has 2 `PaymentIntent` sites, both reads, both covered by the Pay-owned `payReads` ops; the Marketplace has 0 call sites into the commission services. Old text, kept as history: `commission-owner` port on the `pay-owner` pattern | n/a | n/a | n/a | n/a | n/a | none (closed; N-1 and N-2 are tested under P12-16) |
| P12-21 | `GrowthConfigVersion` counsel kind (W4 module `commissions`; corrected by W814: not `CommissionPolicy`) | Marketplace-local `CounselGatePort` provider over `GrowthConfigService.resolve` and the pure `gateDecision`, so the Integrations Control Center block survives the unmount of `CommissionsModule`. Design `AH_C2_P12_21_COUNSEL_GATE_READ_DESIGN_2026-12-27.md` (W814). No owner operation. P12-22 PR-3 may share the local counsel read; the second to merge rebases | none (Marketplace-local) | 2 | S | 2 | none (before the commissions unmount) | Class A. The page shows the counsel block with 0 of 3 5xx; 0 W4 model reads on the integrations-center path; existing `commission-policy.int.spec.ts:223-232` unchanged and also green with the commissions module not mounted; no legal value changed |
| P12-22 | `GrowthConfigVersion` counsel and disclosure kinds (W4 owner reads and gates; F-2 of W814) | Design `AH_C2_P12_22_COUNSEL_CONFIG_EDGE_DESIGN_2026-12-27.md` (W821). 3 PRs plus owner wiring inside P12-16 PR-4: PR-1 backend-components: `COUNSEL_RECORD_SOURCE` port, service split, pure in-force function, additive reason code; PR-2 backend-components: replica source (`ReplicaService` S3), allow-listed snapshot, heartbeat and age bound, boot assertion for real mode (F-4); PR-3 Marketplace: publish hook at the 4 write sites in the same transaction, heartbeat, `republish-all`, governance slice (4 routes), seed split. Marketplace stays the single writer; owner never writes or reads `kiorly_marketplace` | S3 replica (fallback: existing reverse `owner-read-marketplace`) | 3 | M (3 PRs: M, M, M) | 2 plus financial and security checklists | PR-1 none; PR-2 PR-1; PR-3 PR-2 and a BC release; P12-16 PR-4 needs PR-3 | Class A (mechanism); every counsel value and disclosure text is class F, INACTIVE until validated, none set here. Parity matrix >= 500 cases 0 differences; closed on missing, deleted, unparsable, stale (real mode) and unbound source (boot fails); contract test pins the allow-list; scratch pair: replica lag p99 <= 30 s over >= 200 changes, 0 reads of `GrowthConfigVersion` over the owner connection, owner role 0 privileges on `kiorly_marketplace`, closed after the Marketplace is stopped longer than the age bound; existing int and e2e tests unchanged | **Decision (27 Dec 2026, coordinator, class A, risk 3): option B ADOPTED** (Marketplace single writer, allow-listed per-market snapshot through `publishChange` in the same transaction, owner reads its own `ReplicaRecord` through `COUNSEL_RECORD_SOURCE`); option A (reverse signed read) is the rollback by rebinding; option C later. **Notes from W821 findings:** F-6 `rowInForce` activates versions on read through `activateDue`, so the replica source must not rely on that side effect: the snapshot includes `APPROVED` rows, the parity test covers due activation, and the Marketplace runs `activateDue` on its job tick (PR-2 and PR-3). F-7 replica event delivery in single-database mode (`DATA_SPLIT_ENABLED` off) is UNVERIFIED: PR-2 tests both modes, in the monolith and in the scratch pair. F-4 is row P12-23, F-5 is row P12-24 |
| P12-23 | `GrowthConfigVersion` counsel gates (F-4 of W821): `PAYOUT_ROUTE_GATE_PORT` and the commissions policy | Both enforcing consumers are `@Optional` and treat an absent gate as open (`pay.service.ts:809` `if (this.routeGate)`, `commission-collection.service.ts:77` `if (this.policy)`). At the owner a wiring slip would pay out unchecked in real mode. Add a boot assertion: when `pspMode` is real and no `COUNSEL_RECORD_SOURCE` (and no payout route gate) is bound, application boot fails; in mock mode a logged warning. Lives in P12-22 PR-2 (library) and the owner composition check inside P12-16 PR-4 | boot assertion, no new port | 3 to 4 (fail-open path on money; use 4 for the independent-reviewer rule if the owner wiring PR changes it) | S | 2 plus financial and security checklists | P12-22 PR-1 (port exists); verified at P12-16 PR-4 | Class A. A test proves it: real mode with no source bound exits non-zero at boot; real mode with the source bound boots; mock mode with none boots with one warning; a gate exception still fails the run closed. No legal value set |
| P12-24 | `GrowthConfigVersion` kinds `PAY_CONTROL_PLANE` and `MARKET_PROFILE` (F-5 of W821) | `pay/orchestration/pay-control-plane.service.ts:38, 100` and `market/market-profile.service.ts:43` read the same Marketplace table in the same direction as the counsel kinds. Decide replica or signed read for each; default is to reuse the P12-22 PR-2 snapshot builder with its own allow-list per kind and the same closed-on-stale rule. Until decided the boundary scanner lists them OPEN. Design note first (docs), then code only if the decision is replica | S3 replica (fallback: reverse `owner-read-marketplace`) | 3 | M (design S, code M) | 2 plus security checklist | P12-22 PR-2 (snapshot builder) | Class A (mechanism); no value, default or wording added. Boundary scan: 0 owner reads of `GrowthConfigVersion` for these 2 kinds after the switch; parity and closed-on-stale tests as for P12-22; the 2 services' existing tests unchanged |

### Wave W5 (row 20)

| Id | Relation | Task (repo) | Port shape | Risk | Size | Reviewers | Deps | Test and evidence |
|---|---|---|---|---|---|---|---|---|
| P12-18 | `AuditLog` | Spike (scratch only): Prisma client extension on the `auditLog` delegate that turns `create` and `createMany` into an `OutboxEvent` in the caller's transaction; list every exception among the 80 files and 282 writes (raw SQL, wrappers). Output is a report, no merge into runtime code (backend-components branch plus Clinic docs) | S6 | 4 | M | 2 plus audit checklist | none. **Note (W839, 27 Dec 2026, from W831):** the 80 files and 282 writes were measured on the CLINIC checkout, not the standalone Marketplace; the Marketplace caller counts are 81 non-test files, 151 `auditLog.create`, 0 `createMany`, 1 array `$transaction` containing a create (`feedback/feedback.service.ts:512`) (STATIC) | Report: share of the 282 writes that go through the delegate (STATIC count) and a list of exceptions; falls back to per-module wrappers if the exceptions are not 0; **no audit write becomes best effort** |
| P12-19 | `AuditLog` | Implement the chosen mechanism: write path in backend-components, owner applies the event idempotently into `AuditLog` and the hash chain; Marketplace wiring behind the composition root (backend-components, marketplace) | S6 | 4 | L | 2 plus audit checklist | P12-18; **the actor profile** (PR A, PR B and the C-part become profile-shaped before any merge; W833 prepares it locally, coordinator decision 27 Dec 2026); P12-25 and P12-26 before activation | N >= 1000 injected audit-bearing writes (scratch): events lost 0; business write committed without its audit event 0 (same transaction); per-aggregate order kept on 100% |
| P12-20 | `AuditLog` | Replay and chain test: kill and restart the owner mid-run, replay, chain check (marketplace scratch plus owner) | S6 | 4 | M | 2 plus audit checklist | P12-19 | After replay audit count equals N and the chain check reports 0 breaks; `AuditLog` missing in 0 of 3 runs; `/admin/audit-integrity/verify` answers 0 of 3 5xx |
| P12-25 | `AuditLog` (C0: Marketplace readers of its own audit rows) | Coordinator decision 27 Dec 2026 on W834 (`AH_C2_P12_19_C0_C1_MARKETPLACE_INVENTORY_2026-12-27.md`, 17 read sites, STATIC). Guard and business-input reads never go to the owner: they read a Marketplace-owned row written in the same transaction as the audit event and backfilled (with a count check) before cutover. Display reads (4 sites) go through an owner read port `AuditReadPort` that answers 503 when the owner is down, never an empty list. 66 test files audited and the guard tests rewritten. Row-writing changes can land with mode `off` (the local write stays) (marketplace, backend-components) | S6 | 3 | M | 2 plus audit checklist | actor profile; before P12-19 PR C | 0 guard, replay-window or report results change when the owner is empty or unreachable (tests per class G, I, D site); display reads return 503 not `[]` in 100% of owner-down cases; backfill count equals source count |
| P12-26 | `AuditLog` (C1: SQL functions and rollup join) | Coordinator decision 27 Dec 2026, option B on W834: `growth_erase_subject`, `growth_purge_expired` and `growth_purge_expired_v2` insert an `OutboxEvent` row (additive `CREATE OR REPLACE`, mode switch, `off` default) instead of an `AuditLog` row; new Marketplace table `GrowthTouchQuarantine` (`touchId` key) written in the same transaction as the quarantine audit event, with 5 TypeScript readers and the 3 rollup `NOT EXISTS` clauses (`rollup.service.ts:80, 98, 143`) moved onto it; one-off backfill with count check. Options A and D rejected, C is the fallback. Platform copy of the functions untouched (marketplace) | S6 | 4 | M | 2 plus audit checklist | P12-25 row design; actor profile; before P12-19 activation | Erase and purge atomicity tests: function rolls back whole when the outbox insert fails (0 partial erasures); rollup excludes quarantined touches with an empty `AuditLog` and a populated marker table; the two purge audit rows per retention run stay two (merging them is a PENDING class F row, not done here) |

## 3. Coverage check (every relation has at least one task)

| Row | Relation | Tasks |
|---|---|---|
| 9 | `MessageLog` | P12-01, P12-02 |
| 10 | `PolicySetting` | P12-03, P12-04 |
| 11 | `ReferenceCatalogue` | P12-05, P12-06, P12-08 |
| 12 | `HelpArticleControl` | P12-07, P12-08 |
| 13 | `StatusEvent` | P12-07, P12-08 |
| 14 | `StatusProbe` | P12-07, P12-08 |
| 15 | `SupportPolicy` | P12-07, P12-08 |
| 16 | `PatientProfile` | P12-09, P12-10, P12-11, P12-14 |
| 17 | `Dependant` | P12-09, P12-10, P12-12, P12-14 |
| 18 | `IdentityRelationship` | P12-09, P12-10, P12-13, P12-14 |
| 19 | `PaymentIntent` | P12-15, P12-16, P12-17 (closed, folded into P12-16), P12-21, P12-22, P12-23, P12-24 (counsel edge of the same wave) |
| 20 | `AuditLog` | P12-18, P12-19, P12-20, P12-25, P12-26 (the C-part: Marketplace readers and SQL functions; decided 27 Dec 2026, W839) |

## 4. Order and dependencies

| Step | Tasks | Why |
|---|---|---|
| 1 (no deps, start now) | P12-03, P12-05, P12-09, P12-18 | disjoint files, no prerequisite; P12-18 first because risk 4 has the longest review |
| 2 | P12-10, P12-15 (decision), P12-01 | P12-15 gates every route change and W4 |
| 3 | P12-04, P12-06, P12-07, P12-08, P12-11 to P12-13, P12-21, P12-22 | wiring after the owner side exists and after BC PR 186 |
| 4 | P12-02, P12-14, P12-16, P12-19 (after the actor profile, P12-25 and P12-26) | need G2, the clusters, `pay-owner` adoption, the spike; P12-25 and P12-26 (W5) come first within this wave |
| 5 | P12-20 | needs P12-19 |

External prerequisites (not tasks here): BC PR 185 (0.36.1) and PR 186 (0.37.0), G2 (rows 7 and 8, W730 section 4), H2 (probe-to-relation trace; makes every "missing in 0 of 3 runs" line measured rather than inferred), and the W0 wiring (rows 1 to 6). backend-components versions collided before (W579): only the first backend-components task of a batch bumps the minor, the rest merge `origin/main` and take the next one; union rule for `package.json`, `CHANGELOG`, `libs.lock.json`.

Critical path (ESTIMATE, in PRs not days): P12-15 then P12-08 then P12-07 for W2; P12-09 then P12-10 then P12-11 for W3; P12-18 then P12-19 then P12-20 for W5. Longest chain is four sequential PRs (W3: P12-09, P12-10, P12-11, P12-14); W4 and W5 have three.

## 5. Classification and what would change it

| Item | Class | What would change it |
|---|---|---|
| All code tasks, shapes, routing rules on TEST | A | a flag default, class or gate change (D/G, founder-only) |
| P12-15 adopt R2 (decided 27 Dec 2026 as R2-b) | C (coordinator) | R2 rejected: re-plan; R1 is G and not proposed |
| P12-10 replicated or returned patient fields | A if a subset of the existing port contract | any new clinical or identifying field: F |
| P12-22 to P12-24 counsel edge | A (mechanism); counsel records and disclosure texts: F, INACTIVE until validated | adding any amount, rate, window or wording to the payload, a cross-database grant, or relaxing the fail-closed table: F or G |
| P12-16, P12-17 money routing | A (mechanism, MOCK money) | any legal value (refund window, reserve, hold): F, stays INACTIVE; real funds: out of scope |
| P12-18 to P12-20, P12-25, P12-26 audit (decided 27 Dec 2026: standalone Marketplace is the producer, actor profile, seal rule `upTo = min(now - margin, oldest pending or dead audit event)`) | A with risk 4 and an independent reviewer | any droppable audit write or changed retention: F or G |
| Any LIVE rollout of a task | founder-gated as before (launch guard, MFA-gated flags unchanged) | none |

## 6. Not claimed

No criterion is MET. No relation is removed by this document. Sizes and counts of tasks are ESTIMATE. Shapes marked "UNVERIFIED" (for example whether `commissions` reads `PaymentIntent` in process, whether the 282 audit writes go through the delegate) are decided by the first step of the task that names them, not here. W730's states of PRs 185, 186 and 596/601 were not re-read.
