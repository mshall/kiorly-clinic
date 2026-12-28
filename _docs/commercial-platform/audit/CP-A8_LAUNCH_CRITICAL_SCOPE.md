# CP-A8: launch-critical commercial scope versus post-launch (Wave B / C / D split), 28 Dec 2026

Status: **PLANNED / DISCOVERED, docs only, INERT.** Row Q-554 (CP-A8). Proposal for the coordinator to review; nothing here is reviewed, decided or implemented. **0 capabilities implemented, 0 scenarios passed, nothing commercially ready.** Product label: `P-PRIV` = the private local-only product. No price, tax rule, commission rate or legal term appears in this file; every "value" is a founder decision (section 4).

Labels: **DISCOVERED** (read in the cited file at Clinic `origin/main` on 28 Dec 2026), **PLANNED** (this file's proposal, nothing built), **UNVERIFIED** (not read, or depends on an audit that is not on `main`).

Inputs read: queue row Q-554 (`_docs/agent-queue/WORK_QUEUE.md`), `WAVE_A_PLAN_2026-12-28.md`, `PROGRAMME_REGISTRATION_2026-12-28.md` (sections 2, 4, 5, 7), `audit/CP-A7_SEPARATION_CONFLICT_ANALYSIS.md`. **Not on `main` at read time: CP-A1 to CP-A6** (only CP-A7 exists under `audit/`). Every statement below about what Clinic or Marketplace already ships is therefore taken from CP-A7 section 2 and 5 (itself CODE-READ of directory and model names, behaviour UNVERIFIED). The reuse-versus-build call for each capability is **UNVERIFIED until CP-A6 lands**; this file assigns waves, not code ownership.

## 0. Launch-blocker list (first)

Capabilities that must exist, and pass their scenarios, before the coordinated launch (Marketplace + Business + `P-PRIV`, Egypt first) can honestly be called commercially complete. All PLANNED.

1. Product and service catalog, with country restriction (Egypt only configured at launch).
2. Pricing engine (rules, no price baked in; values come from founder-approved configuration).
3. Package composer, minimum form: declarative bundle and add-on definitions (no self-serve composer UI).
4. Subscription lifecycle (trial, convert, renew, fail, recover, upgrade, downgrade, cancel one product in a bundle, expire).
5. Entitlement engine with a versioned snapshot, a fail-closed local replica, and the "paid but clinically disabled" rule.
6. Product provisioning (grant and revoke per product, idempotent, interrupted-run safe).
7. Billing through Kiorly Pay (no second ledger or wallet), including duplicate payment notification handling.
8. `P-PRIV` commercial integration contracts for the four models (contract only, no `P-PRIV` code in any shared repo).
9. Essential administration: read, override with audit, support view of a subscription (inside the Admin Control Center track, not a new admin app).
10. End-to-end subscription workflows (the lifecycle, provisioning, billing and entitlement parts proven together on a real local database).
11. Usage counting with idempotent ingestion and recovery (scenarios 13, 14). Rating, overage and AI monetisation are NOT blockers.

Conditional blocker: **minimal partner attribution and duplicate-commission prevention plus refund reversal (scenarios 21, 22)** is a blocker only if the founder activates any commission or partner arrangement at launch (decision D4). If not, 21 and 22 move to Wave C with the partner platform.

Not blockers: CRM, product-led growth beyond trial conversion, revenue intelligence, partner platform, enterprise licensing tooling, advanced commissions, white-label, API monetisation, multi-currency and non-Egypt countries.

## 1. Capability table

Columns: Wave (B launch-critical, C growth, D international) | Launch blocker and why | Scenarios it must pass (numbers from `PROGRAMME_REGISTRATION` section 4) | Dependency on separation (CP-A7) or `P-PRIV` | Verifiable first slice (real local database, no mocks as proof) | Founder decision needed (see section 4). Every cell is PLANNED unless it says DISCOVERED or UNVERIFIED.

| Capability | Wave | Launch blocker? | Scenarios | Dependency | Verifiable first slice | Founder decision |
|---|---|---|---|---|---|---|
| Catalog (products, services, add-ons, country availability) | B | **Yes.** Nothing can be sold or entitled without it; country restriction is a launch scenario | 1, 2, 15, 20, 25 | Separation: new tables must live in a NEW repo and database after `SEPARATION_CLOSED` (CP-A7 K1). Existing Clinic `Plan`, `PlanPrice`, `PlanEntitlement` exist (DISCOVERED, CP-A7 section 2); extend-or-extract call is CP-A6 (UNVERIFIED). `P-PRIV`: appears only as a synthetic catalog entry | Local Postgres in a container, own migration prefix, a NEW local directory: create product, add-on and country rules; test that an Egypt-only item is refused for another country and that a new product registers with no change to existing rows (scenario 25 shape) | D1 (which products and packages are on sale at launch) |
| Pricing engine | B | **Yes.** Scenario 20 and every charge need it. Engine is a blocker; the price values are not engineering | 5, 6, 8, 9, 10, 20 | Separation: none for pure math (CP-A7 S4). Clinic already has a pure rule engine, `trial-config.ts` and `PlanPrice` (DISCOVERED, CP-A7 K15); reuse decision is CP-A6 (UNVERIFIED) | Pure library, integer minor units, red-first tests: proration, seat and location add-on, grandfathered versus new price version. Persisted price versions in the local database prove existing subscribers keep their price version | **D2** (price lists, currency, discounts: all values) |
| Package composer | B (minimum), C (self-serve composer UI) | **Minimum yes**: bundles and the `P-PRIV` bundle model need a declarative definition. UI no | 3, 4, 5, 6, 7 | `P-PRIV`: bundle definition references a product id only. Separation: same as catalog | Bundle definition schema plus tests: a bundle resolves to the per-product entitlement set, and removing one product leaves the others (scenario 7) | D1 |
| Subscription lifecycle | B | **Yes.** Core of every commercial scenario | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 20, 24 | Separation: no schema in Clinic or Marketplace until closure. Existing Clinic `Subscription`, `SubscriptionEvent`, dunning, proration (DISCOVERED, CP-A7 section 2); owner zone UNVERIFIED | State machine as a pure library first (trial to active to past due to cancelled, expiry), then persisted with an event log in the local database; tests drive each transition and the failed-renewal-then-recovery path | D5 (trial length, grace and dunning periods: policy values) |
| Entitlement engine | B | **Yes.** It is what products read; it decides 16, 17, 19, 24 | 1 to 7, 16, 17, 18, 19, 23, 24 | Separation: entitlements are consumed through a contract plus a local fail-closed replica; Business must run with the Marketplace disabled (C12) and verticals must survive a commercial outage (C11), CP-A7 K5. Existing `PlanEntitlement`, `TenantEntitlementOverride` (owner PLATFORM, DISCOVERED) stay as they are | Snapshot publisher and a reader library in a NEW directory; reference sample product reads a replica; tests: stale or missing replica gives the free floor, a paid entitlement with a clinical capability disabled stays denied, tenant A never reads tenant B (real database, two tenants) | None (engineering) |
| Product provisioning | B | **Yes.** Without grant and revoke, a paid subscription changes nothing | 1 to 7, 14, 18, 25 | `P-PRIV`: via an entitlement contract only (CP-A7 K14). Separation: none beyond the entitlement contract | Idempotent provision and revoke commands with a provisioning log in the local database; test an interrupted run resumes without double grant; sample product onboarded with no change to the core | None |
| Billing integration via Kiorly Pay | B | **Yes.** Money must go through the single Pay writer; no commercial ledger or wallet (programme registration section 3) | 5, 6, 8, 9, 10, 11, 12, 22 | **Hard separation dependency**: only the signed `pay-owner` port, every command with `idempotencyKey`, wiring waits for C9 evidence and Pay owner ops (CP-A7 K2, W5). Pay never imports commercial | Before closure: the contract (commands, events, idempotency rules) and a contract test double, labelled as a double, never as proof. After closure: a real Pay owner call on a local database proves 11, 12 and 22. **Wave B end-to-end proof is blocked until then** | D3 (tax and invoicing treatment of Kiorly's own invoices), D2 |
| `P-PRIV` commercial integration contracts (standalone, Business subscription, add-on, bundle or enterprise) | B | **Yes.** It is one of the three launch products and scenarios 1 to 7 are `P-PRIV` flows | 1, 2, 3, 4, 5, 6, 7, 17 | `P-PRIV` stays local-only, architecturally independent, never importing platform code (CP-A7 section 2, K14). Contract-only until founder authorisation (D6). No `P-PRIV` name, file or data in any shared repo | Four models expressed as entitlement compositions of a synthetic product "SAMPLE-A" and tested with the same engine, plus a written contract page for `P-PRIV` to implement on its own side. No `P-PRIV` code touched | **D6** (authorise commercial exposure of a local-only product, and which of the four models are enabled at launch) |
| Essential administration | B | **Yes, minimum**: operators must see, override with audit and support a subscription. Full console no | 16, 23, 24 | Admin Control Center is its own repo, track C of separation, not yet created (CP-A7 section 2). Admin reads commercial through a contract and writes through owner ports | A read model and an audited override command in the commercial service with role checks; tests with an unauthorised caller (scenario 16). UI is delivered inside the Admin programme later | None (GitHub repo creation for the commercial service needs D7) |
| End-to-end subscription workflows | B | **Yes.** This is the proof; unit pieces alone are not completion | 1 to 14, 16 to 20, 24, 25 | Needs the Pay wiring (above) for real E2E; before closure only INTEGRATION_TESTED on a local database | A local E2E script: sign up, trial, convert, upgrade, downgrade, fail, recover, cancel one product, expire; each step asserted in the database and in the entitlement replica | None |
| Usage metering (counting, dedupe, recovery) | B (counting, dedupe, quota), C (rating, overage, AI monetisation) | Counting and idempotent ingestion **yes** (13, 14). Rating and AI price **no** | 13, 14, 8, 9 | Reuse the Q-394 to Q-399 AI budget and call ledger contract; no second AI meter or wallet (CP-A7 section 5). Clinic `UsageCounter`, `UsageMeterDedup` exist (DISCOVERED) | Event ingestion with a dedupe key in the local database; tests replay the same event twice (13) and replay an interrupted batch (14) and assert identical totals | D2 for any AI price (value only) |
| CRM and commercial intelligence | C | No. Launch can run on admin views and exports | none required | Clinic patient CRM branches exist but are a different thing (UNVERIFIED, CP-A7 section 5). No separation dependency | Wave C slice: lead and account records keyed by the opaque org reference, no patient data | None |
| Product-led growth (beyond trial conversion) | C | No. Trial conversion itself is inside lifecycle | 10 (basic only) | Messaging Hub reuse (programme registration section 3) | Wave C: in-product upgrade prompts driven by entitlement events | None |
| Revenue intelligence and unit economics | C | No. The event log of Wave B is enough to compute later | none required | Reads Pay and subscription events | Wave C: MRR and churn views derived from the event log; reconcile to Pay totals | None |
| Partner and reseller platform | C | **Not by itself.** Only the attribution and reversal minimum (below) can block | 21, 22 (minimum) | Commission policy and owner are being built by separation (CP-A7 K13, T4); commercial records a partner reference only and never computes a commission | Minimum slice inside B if D4 says partners are live: attribution record with a unique key per subscription, duplicate prevention, reversal event on refund, real local database. Full platform in C | **D4** (partner agreements, commission percentage, activation) |
| Enterprise licensing tooling | C | No. The enterprise bundle is a model of the `P-PRIV` contract row above; negotiated tooling is later | none beyond 3 and 5 | Same as bundle | Wave C: contract record with seats, locations, term, linked to a subscription | D2, D3 (terms) |
| Advanced commissions | C | No | none required | Commissions owner, class F values INACTIVE until validated (CP-A7 K13) | Wave C: tiered or recurring rules inside the commissions owner behind its port | **D4** |
| White-label | D | No | none | Brand and domain layer; provider sites are CP-A4 (UNVERIFIED) | Wave D | D7 if paid hosting is needed |
| API monetisation | D | No | none | Needs the metering rating from Wave C | Wave D | D2 |
| International (non-Egypt countries, extra currencies, languages, local tax) | D | No (Egypt primary) | 15 (Egypt configuration only in B) | Tax and legal handled only by validated configuration, never invented (programme registration section 2) | Wave D: country configuration records, each with a validation reference | D3, D2 |

## 2. Acceptance scenarios by wave

Wave shown is where the scenario must first pass. "Real proof" means a real local database test; the Pay-dependent ones need the real Pay owner and are not E2E_VERIFIED before separation closes.

| # | Scenario | Wave | Needs real Pay owner for E2E |
|---|---|---|---|
| 1 | Standalone `P-PRIV` subscription without Business | B | yes |
| 2 | Standalone `P-PRIV` without an active Marketplace | B | yes |
| 3 | Business customer adds `P-PRIV` | B | yes |
| 4 | `P-PRIV` customer adopts Business | B | yes |
| 5 | Upgrade including `P-PRIV` | B | yes |
| 6 | Downgrade removing `P-PRIV` | B | yes |
| 7 | Cancel one product in a bundle | B | yes |
| 8 | Additional practitioner seats | B | yes |
| 9 | Additional clinic locations | B | yes |
| 10 | Trial conversion | B | yes |
| 11 | Failed renewal and recovery | B | yes |
| 12 | Duplicate payment notification | B | yes |
| 13 | Duplicate usage events | B | no |
| 14 | Interrupted reconstruction and usage restoration | B | no |
| 15 | Country-specific catalog restrictions | B (Egypt config) | no |
| 16 | Unauthorized organization or practitioner access | B | no |
| 17 | Disabled clinical capability despite paid entitlement | B | no |
| 18 | Product outage without unrelated disruption | B | no |
| 19 | Commercial outage with safe degradation | B | no |
| 20 | Price change for existing versus new customers | B | no |
| 21 | Partner attribution and duplicate commission prevention | B only if D4 activates partners, else C | yes |
| 22 | Refund and commission reversal | B only if D4 activates partners (refund part B), else C | yes |
| 23 | Cross-tenant isolation | B | no |
| 24 | Expired subscription and record access | B | no |
| 25 | Independent onboarding of a future sample product | B | no |

Totals (PLANNED): 23 scenarios in B unconditionally, 2 conditional (21, 22). 12 of the 25 need the real Pay owner for end-to-end proof, so they stay INTEGRATION_TESTED at most until the Pay owner and C9 are closed.

## 3. Minimum viable commercial launch (one paragraph)

The minimum viable commercial launch is a single Egypt-first commercial service, built in a new repository and database after `SEPARATION_CLOSED`, that can list the Marketplace, Business and `P-PRIV` offers from founder-approved configuration, sell each one standalone or as an add-on or bundle, run a trial-to-renewal-to-cancel lifecycle with failed-payment recovery, charge only through Kiorly Pay with idempotency, publish a versioned entitlement snapshot that every product reads from a fail-closed local replica (so a commercial or product outage degrades safely and a disabled clinical capability stays disabled), count usage idempotently, give operators an audited override and read view, and onboard a new synthetic product with no change to the core. It excludes CRM, growth tooling, revenue dashboards, a partner platform, advanced commissions, white-label, API monetisation and every country other than Egypt. Status: PLANNED; none of it is implemented, tested or ready.

## 4. Founder decisions genuinely required

Only items that are founder-level. Ordinary engineering (schema, state machine, replica design, dedupe, admin read model, test strategy) is decided by the coordinator and owners and is not listed. Every row is PLANNED and should be registered as a Pending row per the register rule before it is shown to the founder (coordinator's step).

| Id | Decision | Options | Recommendation | Impact if not decided |
|---|---|---|---|---|
| D1 | Which products, packages and add-ons are on sale at launch | (a) all three standalone plus Business-with-`P-PRIV` add-on and one bundle; (b) Business and Marketplace only, `P-PRIV` later; (c) `P-PRIV` standalone only | (a), provided D6 allows it, because scenarios 1 to 7 are written for all models | Catalog and bundle definitions cannot be filled; engineering can still build with synthetic data |
| D2 | Price lists, currency, discounts, add-on and AI usage prices | (a) founder supplies EGP price list and unit prices; (b) delegated to a named pricing owner with the founder approving the final list | (a) or (b); engineering ships with illustrative values labelled as such | **Blocks launch**, not the build: nothing can be charged. Scenario 20 can be proven with test values |
| D3 | Tax and legal terms for Kiorly's own invoices and subscription terms (VAT or equivalent treatment, invoice format, terms of service, cancellation and refund policy) | (a) route through professional validation (class F, as for money rules) before any activation; (b) launch on a single validated Egypt configuration | (a), inactive until validated, same pattern as the existing financial validation decision | **Blocks launch** of paid sales; build and test continue |
| D4 | Partner agreements and commission percentage, and whether any partner is live at launch | (a) no partners at launch, scenarios 21 and 22 move to Wave C; (b) one partner model live, values validated first | (a) unless a partner is already contracted; values never invented | Decides whether 21 and 22 are launch blockers; commission values stay INACTIVE meanwhile |
| D5 | Trial length, grace and dunning periods, post-expiry record access window | (a) engineering proposes defaults as configuration, founder approves; (b) founder specifies | (a) | Defaults ship as illustrative; unapproved values cannot be activated. Retention periods tied to law need D3 |
| D6 | Authorise commercial exposure of a local-only product and choose the enabled models among the four | (a) all four models; (b) standalone and Business add-on only; (c) none, contracts stay on paper | (b) for launch, because it needs the least cross-product coupling; this is a recommendation, not a ruling | `P-PRIV` stays contract-on-paper (CP-A7 K14, W8); scenarios 1 to 7 cannot be end-to-end proven |
| D7 | Paid infrastructure and repository creation for the commercial service (hosting, database, GitHub repo) | (a) approve a minimal single-instance cost cap; (b) stay local until Egypt production, per the cloud-agnostic, deferred-activation rule | (b) now; revisit at closure | No paid service and no GitHub repo creation without it (`AGENTS.md`, CP-A7 W9) |

## 5. Wave B first-slice ordering that does not touch separation-protected paths

Rule set (CP-A7 sections 1, 4, 5): everything below is a NEW directory in a local worktree, ideally a new local repo, with its own migration prefix; nothing is pushed before `SEPARATION_CLOSED`; no edit to `apps/api/prisma/**`, `scripts/separation/**`, `_docs/separation/**`, the manifest, `.github/`, any contracts or `@kiorly/pay-contract` pin, the generated flag catalogue, Marketplace, provider-services or backend-components; no Pay or identity wiring; no `P-PRIV` code. Docs go only under `_docs/commercial-platform/**` (CP-A7 K9). All steps PLANNED.

| Order | Slice | Why this order | Allowed now (CP-A7) | Done when (evidence) |
|---|---|---|---|---|
| 0 | Land CP-A1 to CP-A6, then fix the reuse decision for `Plan`, `Subscription`, `PlanEntitlement`, `UsageCounter`, `CreditWallet` | Avoids building a duplicate catalog, wallet or meter (CP-A7 section 0 item 4) | docs (S1, S2) | CP-A6 matrix on `main`, coordinator reviewed |
| 1 | Draft additive contracts: offer and catalog, entitlement snapshot, subscription event, usage event, Pay command and event shapes | Everything else depends on the contract shapes | S3, local only, no pin bump | Types compile in the new directory; round-trip test with sample payloads |
| 2 | Pure libraries: money in minor units, price-rule evaluation, proration, subscription state machine, entitlement resolution, dedupe-key logic | No database or network, cheapest to prove | S4 | Red-first tests pass; scenario 20 math and 7 resolution covered |
| 3 | Local scratch schema and persistence: catalog, price versions, subscription and event log, entitlement snapshot, usage inbox with dedupe, provisioning log | First use of a real database | S6 (never applied to a shared database) | Integration tests on a labelled local Postgres: scenarios 13, 14, 15, 20, 23, 24 |
| 4 | Entitlement publisher plus fail-closed replica reader, and a reference integration with a synthetic sample product | Proves independence and safe degradation | S5 | Scenarios 16, 17, 18, 19, 25 pass against the local database; sample product onboarded with zero core change |
| 5 | Lifecycle and provisioning flows, `P-PRIV` four models as compositions of the synthetic product | Needs 2 to 4 | S4, S5 | Scenarios 1 to 10 at INTEGRATION_TESTED using a labelled Pay contract double (never counted as proof) |
| 6 | Operator read model and audited override | Needs 3 and 4 | local only | Scenario 16 negative paths pass |
| 7 | Conditional: partner attribution and reversal minimum | Only if D4 = (b) | local only | Scenarios 21, 22 contract tests |
| After closure | Real Pay owner wiring, identity port wiring, new repo and CI template, flags, deploy to TEST then the deployment directive | Everything in W1 to W9 | no | Scenarios 11, 12, 22 and the E2E run pass against the real Pay owner; independent verification |

## 6. Non-claims and open items

- This file assigns waves; it does not decide owners, reuse, or the B/C/D split. The coordinator reviews and may amend it.
- Anything about existing code is from CP-A7 and is DISCOVERED at directory or model level only; behaviour is UNVERIFIED until CP-A1 to CP-A6 are on `main`.
- The directive text is not stored in this repo (programme registration, Source line); any detail beyond the registration page is UNVERIFIED.
- No criterion is MET, no scenario passed, no commercial capability implemented, tested, merged, deployed or ready. No price, tax value, commission value or legal term is stated.
- Separation remains the highest priority; nothing here takes a separation owner off the critical path and no protected path is touched.
