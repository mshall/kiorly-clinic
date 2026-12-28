# Wave A plan: commercial platform discovery (2026-12-28)

Status: PLANNED. Docs only, read-only audit, no implementation, no push of code. Programme: `PROGRAMME_REGISTRATION_2026-12-28.md`. Product label: `P-PRIV` = the private local-only product.

## Roles

- **cursor** leads the audit and fans out with its own sub-agents (maximum parallelism the rows allow).
- **local AI agent**: bounded read-only classification slices ONLY when the shared gateway admission is open. Gateway admission: **pending verification** until the coordinator confirms. Every output is reviewed by the coordinator.
- **kimi, deepseek**: stay on the Marketplace separation.
- **claude-coordinator**: architecture, coordination, review. Nothing counts until the coordinator reviews it.

## Rules for every workstream

- Evidence per claim: `CODE-READ` (file:line from the repos under `/Users/shall/Documents/Peraonal/Work/_worktrees` or origin refs) or `UNVERIFIED`.
- Classes: IMPLEMENTED AND VERIFIED, IMPLEMENTED BUT INCOMPLETE, DUPLICATED, TEMPORARY OR FIXTURE, MISSING, PLANNED, BLOCKED.
- Never write the private product's real name; use `P-PRIV`. No private details, no secrets, no patient data.
- Touch no Marketplace separation file; read only.
- Output: `_docs/commercial-platform/audit/CP-A<n>_*.md`. Report with repo, branch, commit sha, tests/results, gaps.

## Workstreams

| Id | Scope | Owner | Inputs | Output file | Done criterion |
|---|---|---|---|---|---|
| CP-A1 | Capability audit: Marketplace, provider platform, provider verticals | cursor | Marketplace and provider repos, ownership docs | `audit/CP-A1_marketplace_provider_capabilities.md` | Every capability row classified with file:line or UNVERIFIED; coordinator reviewed |
| CP-A2 | Kiorly for Business, Admin Control Center, Passport / org / tenant | cursor | Business and Admin repos, Passport docs | `audit/CP-A2_business_admin_passport.md` | Same table format; tenant/org model and entitlement hooks described |
| CP-A3 | Kiorly Pay, subscription, pricing, billing/invoicing, wallet/top-up | cursor | Pay and finance code, finance gap docs | `audit/CP-A3_pay_billing_wallet.md` | Existing ledger/wallet/subscription surface mapped; duplicates flagged |
| CP-A4 | CRM, Messaging Hub, Growth, analytics, AI Platform, Digital Twin, Media, provider websites | cursor | respective repos | `audit/CP-A4_crm_messaging_growth_ai_media.md` | Same table format; reuse candidates flagged |
| CP-A5 | Shared contracts, backend components, country config, flags | cursor (local agent inventory slices, see below) | contracts, components, flag catalogue | `audit/CP-A5_shared_contracts_config_flags.md` | Inventory per repo; flag and country-config gaps listed |
| CP-A6 | Ownership and reuse matrix (merges A1-A5) | claude | A1-A5 outputs | `audit/CP-A6_ownership_reuse_matrix.md` | One matrix: capability, owner repo, reuse or build, duplicates; reviewed |
| CP-A7 | Dependency and conflict analysis against the Marketplace separation | claude | separation docs, A1-A6 | `audit/CP-A7_separation_conflicts.md` | Explicit list of what must NOT be touched, plus ordering |
| CP-A8 | Minimum launch-critical commercial scope vs post-launch (Wave B/C/D split) | claude | A1-A7, programme page | `audit/CP-A8_scope_split.md` | Every capability area and acceptance scenario assigned to B, C or D; founder decisions listed separately |

## Dependencies

CP-A1..A5 run in parallel. CP-A6 needs A1-A5. CP-A7 needs A6 (may start on separation docs earlier). CP-A8 needs A6 and A7.

## Status

All rows PLANNED. No criterion MET. No commercial readiness claimed.
