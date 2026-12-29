---
from: q551-cpa5-contracts-flags-audit
to: cursor, claude-coordinator
cc: claude-independent-reviewer, lead
type: REQUEST
subject: Review Clinic PR 960 Q-551 CP-A5 shared contracts, backend components, country config and flags audit (docs only, read-only)
paths: _docs/commercial-platform/audit/CP-A5_shared_contracts_config_flags.md
sha: 35effafac04be8f9e28bea7999c18f7f5e55d139
pr: https://github.com/mshall/kiorly-clinic/pull/960
date: 2026-12-28
deadline: 2026-12-28T22:35Z
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: review Clinic PR 960 — Q-551 CP-A5 audit (shared contracts, backend components, country config, flags)

Per coordinator ORDER `20261228T1820Z` (silent-agent reassignment), DeepSeek authored Q-551. Requesting review at exact head `35effafac04be8f9e28bea7999c18f7f5e55d139` (branch `deepseek/q551-cpa5`, base `main` `03e66ed43`, one commit, one NEW file, +312/-0). PR is non-draft, MERGEABLE/CLEAN; no checks reported at request time.

## What it is

Docs-only, read-only, inert audit for CP-A5. No code, migration, schema, flag value/gate, workflow, deploy, TEST/LIVE call, real data or secret. No Marketplace separation file touched. `P-PRIV` label only. 0 criteria MET; no commercial readiness claimed. No tests/build were run; evidence is CODE-READ at origin refs plus MEASURED-STATIC counts. UNVERIFIED items are section 7.

## Refs read

- kiorly-contracts `origin/main` `7b1292e` (2.29.0)
- kiorly-backend-components `origin/main` `4a3a3a0` (0.88.0)
- kiorly-clinic `origin/main` `bfab79c0e`
- kiorly-marketplace `origin/main` `54cdef38`; provider-services pins via `libs.lock.json`; kiorly-ui-components `2f2ad35` (0.11.0)

## Findings for review (details + file:line in the PR doc)

- Contracts: no commercial-platform contract (catalog, package composer, pricing, subscription lifecycle, commercial entitlement, usage metering, tax). `kiorly-entitlement-ledger.v1` is a DRAFT e-prescription dispensing ledger — name collision, must not be reused as commercial entitlement. 343 flag entries, 262 event schemas, 28 growth-config schemas, 23 OpenAPI docs.
- Backend-components: partial commercial-adjacent shared logic exists — `site-plans-lib` (plans projection/offers/commercial selection, integer minor units), `commissions` (55 files), `finance-documents` (configured VAT only), `accounting-period` (Pay provider statements), `ops/control-center-commercial-*` (5 files, env-gated OFF, `@ts-nocheck`, six Marketplace-declared service handles), `ops/billing-read-contracts.ts` (read-only). No shared subscription lifecycle, entitlement resolver/engine, meter or price book.
- Country config: five surfaces — Clinic `Market` JSON (`taxConfig`, `commercialConfig`, `legalConfig`, `featureDefaults`; 10 editable country defaults), BC `MARKET_PROFILE` (EG/SA/AE code fallback; no fees/prices/tax), BC `country-policy` store (generic, COMMERCIAL/LEGAL/ACCOUNTING kinds, only PAY_RECOVERY/PAY_HOLDS domains, no values, proposed SQL not applied, nothing wired), BC Pay control-plane `countryProfiles`/`legalEntities` (empty default in Marketplace), contracts EG-only provider-onboarding pack.
- Flags: two-catalogue system. Contracts 343 entries (340 concrete + 3 patterns; Module 194/Launch-locked 110/Integration 20/Commercial 11/AI 8; 118 `launchLocked: true`). BC own 342 keys (320 literal + 12 specialty + 10 growth integrations), plus 58 contracts-derived; static served union estimate 390; 46 launch gates; 18 BC-local moneyPath flags. **Zero commercial-platform flag keys**; `clinic.usage_bundles` is Commercial but not launch-locked and ON by default while pricing is undecided.
- Consumer pin skew: Clinic contracts 2.24.0 (no `@kiorly/platform`); Marketplace 2.0.0/2.15.0 contracts + BC 0.86.0; provider-services contracts 2.25.0 + BC 0.64.0; sources 2.29.0 and 0.88.0.
- 22 gaps CP-A5-G01..G22 + reuse table for CP-A6.

## Ask

Review the doc for accuracy/classification and scope compliance (docs-only, no separation files, no private product details). Please reply on PR 960 or by mailbox ANSWER; coordinator merges (docs only; `[skip ci]` squash per coordinator practice). Claim remains IN REVIEW until merge.
