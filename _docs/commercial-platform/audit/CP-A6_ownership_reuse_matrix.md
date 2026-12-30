# CP-A6: commercial-platform ownership and reuse matrix (30 Dec 2026)

Status: **ARCHITECTURE MATRIX, docs only, READ-ONLY, INERT.** Row **Q-552** (CP-A6), programme `commercial-platform`, plan `WAVE_A_PLAN_2026-12-28.md`. Author: claude (kiorly-master). It merges CP-A1 to CP-A5 (read in this worktree at `origin/main`); it adds no new code reading, so every row inherits the evidence label of its source row (CODE-READ in the source file, or UNVERIFIED). No code, schema, migration, flag, gate, deploy or data change. `P-PRIV` = the private local-only product; its name and details do not appear here and it was not audited.

Nothing here is a readiness claim: **0 criteria MET, 0 capabilities commercially ready.** "Owner" and "Decision" columns are **PROPOSAL** for the coordinator; none is a ruling. Anything that needs the founder is listed in section 6 and not decided.

Decision vocabulary: **REUSE** (use as is), **REUSE+EXTEND** (use through a documented extension point), **CONSOLIDATE** (pick one of several existing implementations), **BUILD** (nothing usable exists), **DEFER** (wait for `SEPARATION_CLOSED`, see CP-A7), **DO NOT REUSE** (name collision or wrong domain).

## 0. Answer in eight lines

1. **No commercial-platform engine exists.** CP-A1 to CP-A5 agree: catalog, package composer, cross-product pricing, shared subscription lifecycle, product-neutral entitlements, metering and usage rating are MISSING or split across owners. What exists is adjacent building blocks.
2. **Four money-adjacent duplicates dominate:** two provider-credit wallets (Clinic `CreditWallet`, Pharmacy `WalletEntry`), five value-lot ledgers, four SaaS subscription integrations on a drifting vendored kernel (plus Clinic's native engine), and a planned Business Balance seed that would add a sixth lot ledger (CP-A3 D1, D2, D5, D6).
3. **One ledger owner is already decided:** Kiorly Pay (platform kernel, decision D-FIN). The matrix keeps it and forbids any commercial ledger or wallet table elsewhere.
4. **One entitlement engine exists, and it is Clinic-only and per tenant** (`EntitlementsService`, CP-A2 section 6.1). The proposal keeps it as source of truth until a product-neutral contract exists.
5. **Organisation identity has four representations** (Clinic `Tenant`, Passport `organizations`, provider-services `MasterOrganization`, Admin workspaces). Proposal: a reference-only binding contract, no new org table (CP-A2-G01).
6. **Country config has five surfaces.** Best reuse: Clinic `Market.commercialConfig` shape plus the unwired `country-policy` store (CP-A5 section 3, 6).
7. **Every new table, contract, flag or pin bump is DEFER** until `SEPARATION_CLOSED` (CP-A7 section 1). Only docs and local-only drafts are safe now.
8. **Seven ownership conflicts need a coordinator or founder call**, listed in section 5.

## 1. Owner proposal by layer

| Layer | Proposed owner of record | Basis | Must not own |
|---|---|---|---|
| Money ledger, payments, refunds, payouts | Kiorly Pay in the platform package (`kiorly-backend-components`) | D-FIN single ledger owner; provider-services trigger blocks local Pay writes (CP-A3 section 0 line 1) | Any commercial, Admin, Business, Passport or vertical-local balance table |
| Shared contracts (events, OpenAPI, flags, i18n) | `kiorly-contracts` | CP-A5 section 2.1 | Engines or numeric rates |
| Shared backend logic | `kiorly-backend-components` | CP-A5 section 2.2; shared-components rule | Product-specific tables |
| Plan, entitlement state today | Clinic (tenant scope) | CP-A2 section 6.1 | Passport, Admin, Business app |
| Entitlement state, target | New commercial service or backend-components module, after `SEPARATION_CLOSED` | CP-A2-G03 | Clinic-style table copied into other products (CP-A2-G07) |
| Identity and organisation hints | Passport (`kiorly-account`) | CP-A2 section 0 line 6 | Plans, entitlements, authorisation decisions |
| Provider onboarding, registry, public plan catalogue, provisioning | `kiorly-provider-services` | CP-A1 section 0 line 2 | Pay ledger writes |
| Operator console | Admin (today embedded in Marketplace `apps/ops`) | CP-A2 section 3.1 | Plan, entitlement, wallet or ledger state; it calls owner ports |
| Staff client | `kiorly-business-mobile` | CP-A2-G09 | Commercial rules; it renders normalised plans |
| Messaging | Shared MessagingHub plus comms owner port in backend-components | CP-A4 R3; single communication layer decision | Direct reads of hub tables |
| AI budget and gateway | Shared backend-components AI module (Q-397 onward, in review) | CP-A4 R2 | A third gateway |
| Provider websites | provider-services runtime of record; `kiorly-provider-sites` as packages | CP-A4 R5 (PROPOSAL, needs ruling) | Two deploy paths |
| Design system | `kiorly-ui-components` | project rule | Generated or template UI in production |

## 2. Capability matrix

Columns: Source = CP-A row (A1 to A5 section or id). Class is the source class. Decision is a PROPOSAL.

### 2.1 Catalog, packaging, pricing, offers

| # | Capability | Existing implementation (owner repo) | Class | Duplicates | Decision | Notes | Source |
|---|---|---|---|---|---|---|---|
| M01 | Public plan catalogue | provider-services `site-plans` (Clinic, Pharmacy, Lab, Dental; Radiology and Nurse empty) | IMPLEMENTED BUT INCOMPLETE | per-product price tables | REUSE+EXTEND | Base for the unified catalog; fill Radiology and Nurse | A1 C-01 |
| M02 | Unified product and service catalog | none | MISSING | none | BUILD (DEFER) | Must include country availability; no P-PRIV model exists to reuse | A1 section 6 |
| M03 | Package and bundle composer, cross-product add-ons | only per-vertical `addOns` field | MISSING | none | BUILD (DEFER) | Do not repurpose treatment-plan `plans.ts` | A1 section 6, 7.2 |
| M04 | Plan price proposals with maker-checker and step-up | provider-services `plan-price-proposals` plus per-vertical `plan_prices` | DUPLICATED | publish path differs per product | CONSOLIDATE | Keep the approval pattern, one publish path | A1 C-02 |
| M05 | Discount offers for new subscriptions | provider-services `site-plans/offers` plus `site-plans-lib` eligibility | IMPLEMENTED BUT INCOMPLETE | name collides with M06, M20 | REUSE+EXTEND | Rename in glossary, not in code | A1 C-03; A5 section 6 |
| M06 | Contract offers (price-terms change with acceptance) | provider-services `commercial-offers` (flag fail-closed) | IMPLEMENTED BUT INCOMPLETE | name collision | REUSE | Reusable state machine, no UI | A1 C-04 |
| M07 | Server-side price recalculation, integer minor-unit money | backend-components `site-plans-lib` | IMPLEMENTED BUT INCOMPLETE | product-local tax and currency | REUSE | Pure logic; not a package composer | A5 section 6 |
| M08 | Pricing rule engine (proration, seat, location, overage, bundle) | simulator only (SIMULATED) | MISSING | per-product price tables | BUILD (DEFER) | A pricing-engine audit exists (26 Dec); cite it before design | A1 section 6; A7 section 0 line 4 |
| M09 | Quotation or price simulator | Marketplace commercial-simulate | TEMPORARY OR FIXTURE | none | REUSE as reference only | Not a source of price truth | A1 section 6 |

### 2.2 Subscription, entitlement, organisation

| # | Capability | Existing implementation (owner repo) | Class | Duplicates | Decision | Notes | Source |
|---|---|---|---|---|---|---|---|
| M10 | SaaS subscription lifecycle | Clinic native engine; commerce-kernel vendored in Dental, Radiology, Pharmacy, Lab (0.1.2 and 0.1.3; workspace source 0.1.5) | DUPLICATED | 5 integrations, version drift | CONSOLIDATE (needs ruling, section 5 C1) | One shared lifecycle owner and one kernel version; no third engine | A1 C-05; A3 D6 |
| M11 | Billing mode, renewals through Pay | per-vertical adapters, Pay renewals off or unconfigured | IMPLEMENTED BUT INCOMPLETE | per-vertical | CONSOLIDATE with M10 | | A1 section 0 line 3 |
| M12 | Downgrade unused-value credit | provider-services `SubscriptionCreditLedgerEntry` (ledger only, not wired) vs Clinic `DOWNGRADE_PRORATION` credit | DUPLICATED | two representations | CONSOLIDATE (needs ruling, C2) | Must not become a second authoritative ledger | A1 C-06; A3 D7 |
| M13 | Entitlement engine | Clinic `EntitlementsService` per tenant; commerce-kernel plan capabilities; site-plan matrix | DUPLICATED | `mobile_staff_app` read by 3 paths | REUSE Clinic as SoT now; BUILD neutral contract (DEFER) | Fail-closed local replica and snapshot are MISSING | A2 section 6.1, G03, G07; A1 C-07 |
| M14 | Entitlement overrides, operator write path | Clinic `/admin/platform/*` and signed Marketplace-to-Clinic plans door | DUPLICATED | Admin console overlaps | CONSOLIDATE: Admin calls the owner plane | No third override path | A2-G05 |
| M15 | Flag layer as second gate | contracts flags plus Clinic registry | IMPLEMENTED BUT INCOMPLETE | two catalogues | REUSE | Flags may only switch OFF over entitlements | A2 section 6.1; A5 section 4 |
| M16 | Organisation and tenant identity | Clinic `Tenant`, Passport `organizations`, provider-services `MasterOrganization`, Admin workspaces | DUPLICATED | 4 representations | BUILD binding contract (references only, DEFER) | No new org table | A2-G01, G02 |
| M17 | Role vocabulary mapping | Passport hints, Clinic `UserRole`, provider-services relationship types, seat roles, Admin roles | DUPLICATED | 5 vocabularies | BUILD mapping (DEFER) | | A2-G11 |
| M18 | Provider provisioning on subscription | provider-services `provider-provisioning` (mock port, flag-gated) | IMPLEMENTED BUT INCOMPLETE | none | REUSE+EXTEND | Not yet subscription-driven | A1 C-08 |

### 2.3 Money, wallet, billing, revenue

| # | Capability | Existing implementation (owner repo) | Class | Duplicates | Decision | Notes | Source |
|---|---|---|---|---|---|---|---|
| M19 | Double-entry money ledger | Pay kernel (`LedgerTx`, `LedgerEntry`, idempotent posting) | IMPLEMENTED BUT INCOMPLETE | product-side mirrors | REUSE (sole owner) | Forbid all other balances | A3 section 0 line 1 |
| M20 | Product-side payment mirrors | Clinic `KiorlyPayment`, `PatientDeposit`, `KiorlyPayout`; Marketplace surgical payment state | DUPLICATED (declared projections) | reconciliation partial | KEEP as projections; fix reconciliation before Wave B reads | | A3 D4 |
| M21 | Provider credit wallet | Clinic `CreditWallet` vs Pharmacy `WalletEntry` | DUPLICATED | 2 wallets | CONSOLIDATE (needs ruling, C3) | HIGH risk | A3 D1 |
| M22 | Value lots and credits | Marketplace rewards, corporate benefit, loyalty; provider-services credit; Clinic credit; Pay control accounts | DUPLICATED | 5 ledgers | CONSOLIDATE under Pay accounts (design in Wave B) | | A3 D2, D3 |
| M23 | Business Balance and top-up | commerce-kernel seed `business-balance.ts` (no consumer) | PLANNED | would be 6th lot ledger | DO NOT BUILD before ruling C3 | Name "wallet" means five things; glossary first | A3 D5, D9 |
| M24 | Commissions and acquisition fees | backend-components `commissions` (55 files), Clinic `KiorlyCommission*` records | IMPLEMENTED BUT INCOMPLETE | records in Clinic, engine in components | REUSE+EXTEND | Real money blocked by counsel; reconciliation unproven | A1 C-09; A3 D10 |
| M25 | Invoice and receipt rendering | backend-components `finance-documents` | IMPLEMENTED BUT INCOMPLETE | Clinic `KiorlyInvoice` | REUSE | No subscription invoicing yet | A5 section 6 |
| M26 | Billing read and revenue projections | backend-components `billing-read-*`, renewal-retention | IMPLEMENTED BUT INCOMPLETE | none | REUSE | Zero per-org rows until product projections are signed | A1 C-10 |
| M27 | Usage metering and rating, AI monetisation | per-vertical `usage()` counts; assistant usage store; AI budget work Q-394 to Q-404 | IMPLEMENTED BUT INCOMPLETE | partial | BUILD ingestion and rating (DEFER) | Reuse AI budget reserve primitive | A1 C-12; A4 section 2 |
| M28 | Pay contract version | Marketplace 2.2.0, others 2.0.0 | DUPLICATED (drift) | | CONSOLIDATE pins (DEFER) | | A3 D11 |

### 2.4 Admin, CRM, messaging, growth, AI, media, sites

| # | Capability | Existing implementation (owner repo) | Class | Duplicates | Decision | Notes | Source |
|---|---|---|---|---|---|---|---|
| M29 | Commercial management console | Marketplace ops `/control-center/commercial-management` (COM-01 to COM-15, env OFF) | IMPLEMENTED BUT INCOMPLETE | Admin repo shell is fixtures | REUSE as shell only | Not counted as capability (A2-G10) | A1 C-11; A2-G10 |
| M30 | Independent Admin runtime | `kiorly-admin-control-center` local fixture shell; backend-components `admin` role | PLANNED | embedded Admin | DEFER to separation drills | | A2-G04 |
| M31 | Provider-acquisition CRM | Clinic `business-growth` (`Bg*`, 15 models, flag NO-GO) vs Marketplace `GrowthProviderProspect` | DUPLICATED | 2 stores | CONSOLIDATE (needs ruling, C4) | Do not extend `Bg*` schema (frozen) | A4 R1; A2-G08 |
| M32 | Subscriber and commercial CRM | none | MISSING | none | BUILD (Wave C) | | A1 section 6 |
| M33 | Partner lead intake | Marketplace `partner-leads` (signed, idempotent) | IMPLEMENTED BUT INCOMPLETE | none | REUSE | | A4 section 2 |
| M34 | Reseller and partner platform | commission partner statements only | MISSING | none | BUILD (Wave C) | | A1 C-13 |
| M35 | Messaging for commercial notifications | shared MessagingHub plus comms owner port | IMPLEMENTED BUT INCOMPLETE | Clinic legacy `OutboundMessage` | REUSE via owner port only | No reads of hub tables | A4 R3 |
| M36 | Growth: referral, rewards, promotions | Marketplace `growth/*` vs Clinic `growth-referral`, `promotions` | DUPLICATED | 2 stacks | CONSOLIDATE (needs ruling, C5) | | A4 R4 |
| M37 | Analytics and k-anonymity | Marketplace `growth/analytics`; Clinic reports; provider onboarding KPIs | DUPLICATED (definitions) | 3 definitions | REUSE k-anonymity; define commercial metric owner | MRR and churn engine MISSING | A4 R7 |
| M38 | AI gateway and budget | Clinic `providers/ai`, Marketplace `ai-gateway`; shared module in review | DUPLICATED | 2 gateways | CONSOLIDATE onto shared module | Commercial AI consumes it | A4 R2 |
| M39 | AI policy and eval engines | workspace `platform/engines` (unwired) | IMPLEMENTED BUT INCOMPLETE | none | REUSE+EXTEND after wiring | | A4 section 2 |
| M40 | Media purge and ingest | backend-components `media-purge` (unexported); Clinic ingest pattern; dental local purger | DUPLICATED | 2 purgers | CONSOLIDATE (needs export) | | A4 R6 |
| M41 | Provider websites | provider-services provider-site runtime vs `kiorly-provider-sites` packages | DUPLICATED | 2 codebases | CONSOLIDATE (needs ruling, C6) | | A4 R5 |

### 2.5 Contracts, config, flags, global readiness

| # | Capability | Existing implementation (owner repo) | Class | Duplicates | Decision | Notes | Source |
|---|---|---|---|---|---|---|---|
| M42 | Commercial contracts (catalog, composer, pricing, lifecycle, entitlement, metering) | none in `kiorly-contracts` 2.29.0 | MISSING | none | BUILD (DEFER; additive, semver) | | A5 section 0 line 1 |
| M43 | `kiorly-entitlement-ledger` OpenAPI | dispensing quantities draft | n/a | name collision | DO NOT REUSE | | A5 section 0 line 2, 6 |
| M44 | Wallet-pass, commission-rate vocabulary, reference-catalogue, partners, admin-* | contracts | n/a | name collisions | DO NOT REUSE as engines | | A5 section 6 |
| M45 | Country commercial config | Clinic `Market.commercialConfig` and `taxConfig` | IMPLEMENTED BUT INCOMPLETE | 5 surfaces | REUSE shape; lift to shared contract (DEFER) | Clinic-owned JSON, not multi-product | A5 section 3, 6 |
| M46 | Versioned country policy store | backend-components `country-policy` (Pay domains only, SQL not applied, no values) | IMPLEMENTED BUT INCOMPLETE | none | REUSE+EXTEND with a commercial domain (DEFER) | Not wired | A5 section 0 line 6 |
| M47 | Market facts profile | contracts `MARKET_PROFILE`, backend-components `market-profile`, Clinic defaults | IMPLEMENTED BUT INCOMPLETE | 3 copies | REUSE | Code fallback only EG, SA, AE | A5 section 6 |
| M48 | Flags and gates | contracts catalogue (343), backend-components control plane, Clinic registry | IMPLEMENTED BUT INCOMPLETE | 2 catalogues | REUSE; new commercial flags are generated-file changes (DEFER) | No commercial-platform flag exists today | A5 section 4 |
| M49 | i18n ar, en, fr, es | contracts `src/i18n` | IMPLEMENTED BUT INCOMPLETE | none | REUSE | fr and es launch-locked | A5 section 6 |
| M50 | Tax authority reporting | explicitly never (ADR-011) | n/a | n/a | DO NOT BUILD | Providers file their own | A1 section 6 |
| M51 | Pin skew (contracts 2.0.0 to 2.25.0, components 0.64.0 to 0.88.0) | consumers | DUPLICATED (drift) | | CONSOLIDATE (DEFER) | Any new contract must be adopted at every pin | A5 section 0 line 11; A1 7.5 |

## 3. Reuse shortlist (cheapest safe path)

1. Pay ledger and posting (M19), as the only money owner.
2. `site-plans` plus `site-plans-lib` plus offers (M01, M05, M07) as the catalog and pricing seed.
3. Clinic entitlement engine as source of truth (M13), with a product-neutral contract designed beside it.
4. commerce-kernel lifecycle (M10) as the shared lifecycle candidate, after version alignment.
5. `finance-documents`, `billing-read`, `commissions` (M24 to M26).
6. Clinic `Market.commercialConfig` shape plus `country-policy` governance (M45, M46).
7. MessagingHub owner port, shared AI module, k-anonymity analytics (M35, M37, M38).

## 4. Hard rules the matrix imposes on Wave B design

1. One money ledger (Pay). No ledger, wallet, balance or lot table in Admin, Business, Passport, the commercial service or any vertical.
2. One entitlement source of truth per scope; operator writes go through the owner plane (M14).
3. Organisation binding by reference only (M16).
4. Business Growth `Bg*` and Clinic `apps/api/prisma/**` are frozen (A2-G08, A7 section 1.1).
5. Shared logic is written once in contracts or backend-components and consumed by pin; never copied into a product.
6. Glossary first: "offer", "wallet", "entitlement", "business" each mean several things today (A1 7.2, A3 D9, A5 G15, A2-G06).

## 5. Ownership conflicts needing a ruling (PROPOSAL, none decided)

| Id | Conflict | Options | Recommended | Depends on |
|---|---|---|---|---|
| C1 | Owner and version of the shared subscription lifecycle | (a) commerce-kernel shared service, (b) Clinic native engine generalised, (c) status quo | (a), aligned to one kernel version | M10, M11 |
| C2 | Downgrade credit representation | (a) fold into Pay accounts, (b) keep `SubscriptionCreditLedgerEntry` as subledger with Pay posting | (a) | M12, M22 |
| C3 | Provider credit wallet and Business Balance | (a) Clinic `CreditWallet` as sole, (b) Pharmacy design, (c) new on Pay accounts | (c) built on Pay accounts, retire both after migration | M21, M23 |
| C4 | CRM source of truth | (a) Marketplace Growth, (b) Clinic business-growth | (a) for provider acquisition; Clinic limited to B2B sales | M31 |
| C5 | Referral, rewards and promotions stack | Marketplace or Clinic | Marketplace for patient-facing, Clinic provider-side only | M36 |
| C6 | Provider website runtime of record | provider-services or `kiorly-provider-sites` | provider-services runtime; repo as packages | M41 |
| C7 | Where the commercial service lives | new repo, or backend-components module plus provider-services | Not a new repo before the founder's OK; audit existing modules first (policy section 14) | M02, M13, M42 |

## 6. Founder decisions (listed apart, not decided here)

| Id | Decision | Why founder-level | Blocks |
|---|---|---|---|
| F1 | New repository or service for the commercial platform | New financial and architectural commitment; repo creation needs the founder's OK | C7, M02, M13 |
| F2 | Real-money activation of commissions and any stored-value top-up | Counsel-blocked, financial and legal validation | M23, M24 |
| F3 | Whether enterprise identity features (SCIM, SSO) are entitlement-gated | Commercial strategy change | A2-G12 |
| F4 | Counsel and tax review of any country-specific price or tax configuration | Legal and regulatory | M45, M46 |

## 7. Limits

- This is a merge of five audits. Their UNVERIFIED lists stand (A1 section 8, A2 section 8, A3 section 8, A4 section 12, A5 section 7); nothing was re-run, no test, build, database or TEST/LIVE call.
- Source pins differ per audit (fetched 28 Dec); later merges may have moved them. Re-verify a row against its source before Wave B design.
- A6 was written while A1 to A5 are reviewed by the coordinator only on return; this matrix is not reviewed yet.
- `P-PRIV` commercial integration is PLANNED in CP-A8 and absent here by rule.

## 8. Status

Row Q-552: matrix produced, awaiting coordinator review. 0 criteria MET. No commercial readiness claimed.
