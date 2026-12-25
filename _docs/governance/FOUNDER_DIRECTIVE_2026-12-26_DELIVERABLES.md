# Founder unified directive of 26 Dec 2026: deliverables map (W480)

Source: the founder's unified directive of 26 Dec 2026 (seven decisions plus a delegation matrix, tracks A to F). This file is an INDEX: each deliverable points to its authoritative document or to an owner and status. It creates no report that already exists elsewhere.

Honesty note: W480 worked from the coordinator's recorded summary of the directive, not from the founder's original numbered text. The 24 rows below group the directive's requirements; the numbering is W480's and the coordinator reconciles it with the founder's list (REQUEST in the mailbox FYI). Status uses the register vocabulary and evidence labels; `NOT_STARTED` means no artefact exists yet. Nothing here is Verified retroactively.

| # | Deliverable | Authoritative document, or owner and status |
|---|---|---|
| 1 | Seven decisions recorded with separate approval, implementation, tests, merge, deploy, runtime, commercial and legal statuses | `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` (rows and the status blocks at the end). DONE by W480 (docs) |
| 2 | New register status vocabulary | `FOUNDER_DECISION_GOVERNANCE.md` section 9. DONE |
| 3 | Founder Decision Delegation Matrix | `FOUNDER_DECISION_DELEGATION_MATRIX.md`. DONE |
| 4 | Evidence ladder CODE_READ to LEGALLY_VALIDATED | `GLOBAL_AGENT_OPERATING_POLICY.md` section 14. DONE |
| 5 | Agent instruction updates (approval is not completion, dependency-aware parallelism, audit before creating, hands off Aesthetics and Shall Control Center) | policy section 14 plus the pointer in `AGENTS.md`; the scratchpad common rules file is the coordinator's local copy. DONE |
| 6 | Country legal and accounting validation register | `COUNTRY_LEGAL_VALIDATION_REGISTER.md` (stub, every row PENDING_LEGAL, no values). Counsel and accountant engagement is a founder action. IN PROGRESS |
| 7 | External action rows (iOS NFC entitlement, wallet accounts and certificates cost matrix) | register rows `KUXF-NFC-ENTITLEMENT-1` (NEEDS_FOUNDER_ACTION), `KUXF-WALLET-ACCOUNTS-1` (PENDING_FINANCE). DONE (rows); founder action open |
| 8 | Initial consolidated status report | owner: coordinator (consolidates this map, the register and the TRACKER; W480 does not edit the TRACKER). NOT_STARTED by W480 |
| 9 | D-AR provider-side market availability policy (AH-C3 slice 2) | design `_docs/architecture-hardening/AH-C3-DESIGN-availability-marketstate-2026-12-24.md`; implementation owner DeepSeek; slice 2 NOT_STARTED, slice 1 merged |
| 10 | CI-12C selective PR CI, Phase C proof with shadow full suite, non-bypassable security, secret, boundary, financial, migration and contract checks, missed-regression rule, metrics | `_docs/ci-speed/CI_SPEED_LOG.md`, `_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.md`; owner coordinator (CI); Phase C proof IN PROGRESS, not complete |
| 11 | Wallet and pass issuance shared design (Apple, Google, Huawei, capability matrix, opaque revocable references, `in_app_code` fallback) | `_docs/kuxf/CAPABILITY_REGISTRY.md` (CAP-17), `_docs/agent-knowledge/w423.md`; owner W423 line; issuer service NOT_STARTED |
| 12 | Wallet cost and account matrix | register row `KUXF-WALLET-ACCOUNTS-1`; owner coordinator; NOT_STARTED (matrix not written), PENDING_FINANCE |
| 13 | Native NFC and wallet adapters with device verification matrix | `_docs/kuxf/CAPABILITY_REGISTRY.md` (CAP-17, CAP-19), `_docs/kuxf/PLATFORM_FACTS.md`; matrix NOT_STARTED; needs physical devices |
| 14 | Shared Accounting Period Engine design and audit of `RevenueAmendmentHistory` | `_docs/g01-finance-gaps/08-posted-revenue-history-and-period-close.md` (design); shared engine and all-products design NOT_STARTED |
| 15 | Period state machine, maker-checker reopening, immutable posted entries | part of deliverable 14; NOT_STARTED |
| 16 | Local accounting validation per country | `COUNTRY_LEGAL_VALIDATION_REGISTER.md`; register row `D-FIN-ACCOUNTING-VALIDATION-1`; PENDING_LEGAL |
| 17 | Central Kiorly Pay recovery and holds design (R076, R082), audit of existing Pay | `_docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md`. DONE (design, CODE-READ) |
| 18 | Pay implementation units U1 to U14 (ledger, state machines, policy engine, APIs and SDK, reconciliation, aging) | same design, section 12; owners per unit; NOT_STARTED |
| 19 | Provider and admin views (balances, holds, statements, disputes) with `[creative-tools]` plan | same design, section 9; NOT_STARTED |
| 20 | Pay legal and country parameter validation (Egypt, then Saudi Arabia, then UAE) | register row `D-FIN-LEGAL-VALIDATION-1`, `COUNTRY_LEGAL_VALIDATION_REGISTER.md`; PENDING_LEGAL |
| 21 | Pay verification: real Postgres, mutation, concurrency, webhooks, reconciliation tests; quality target with evidence | design acceptance A-1 to A-25; NOT_STARTED |
| 22 | Independent review (Track F) of the approved decisions and their evidence | owner: coordinator assigns a reviewer who is not the implementer; NOT_STARTED |
| 23 | Marketplace separation priority kept (Track A, no blocking by these decisions) | `_docs/separation/`, `_docs/architecture-hardening/TRACKER.md` (coordinator-owned); unchanged |
| 24 | Emergency authority and escalation format in force | delegation matrix sections 5 and 6. DONE |

Rules that apply to every row: no unspecified external spend; no real-money operation or unvalidated policy activated; flags never replace legal, security or clinical controls; wallet and NFC never block the initial launch; the Aesthetics track and Shall Control Center are not touched.
