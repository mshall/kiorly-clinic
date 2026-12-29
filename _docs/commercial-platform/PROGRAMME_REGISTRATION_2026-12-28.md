# Programme registration: Kiorly Global Commercial Architecture, Unified Monetization, Product Ecosystem and International Growth

- Registered: 2026-12-28 by claude-coordinator (docs only, `[skip ci]`).
- Source: founder directive "KIORLY GLOBAL COMMERCIAL ARCHITECTURE, UNIFIED MONETIZATION, PRODUCT ECOSYSTEM & INTERNATIONAL GROWTH", summarised faithfully from the instruction relayed to the coordinator. The directive text itself is not stored in this repo; where this page lacks a detail it says UNVERIFIED.
- Class: strategic P0/P1 parallel initiative. Owner: main orchestration session.
- Status of every item below: **PLANNED** or **DISCOVERED**. Nothing here claims a criterion MET or any commercial readiness.
- Naming rule: the private local-only product is written `P-PRIV` (the private local-only product) in every file of this programme.

## 1. Intent (summary)

- Coordinated launch of Marketplace + Business + `P-PRIV`.
- `P-PRIV` is independently sellable AND available through Business subscriptions, add-ons, bundles and enterprise agreements.
- Products stay architecturally independent, commercially composable and operationally isolated.
- One Kiorly ecosystem, many independently sellable products.

## 2. Revenue Platform capability areas (directive sections 4 to 12)

Each area is PLANNED. Wave A only discovers what already exists (see `WAVE_A_PLAN_2026-12-28.md`).

| Section | Capability area | Status |
|---|---|---|
| 4 | Product and service catalog | PLANNED |
| 5 | Package composer | PLANNED |
| 5 | Pricing engine (no price hardcoded; all prices illustrative until founder approval) | PLANNED |
| 6 | Subscription lifecycle | PLANNED |
| 6 | Entitlement engine | PLANNED |
| 7 | `P-PRIV` commercial integration, four models: standalone sale, Business subscription, add-on, bundle/enterprise | PLANNED |
| 8 | Usage metering and AI monetisation | PLANNED |
| 9 | Commercial intelligence and CRM | PLANNED |
| 10 | Product-led growth | PLANNED |
| 10 | Partner and reseller platform | PLANNED |
| 11 | Revenue intelligence | PLANNED |
| 11 | Admin Control Center integration | PLANNED |
| 12 | Global readiness (countries, currencies, languages, tax and legal handled only by validated configuration, never invented here) | PLANNED |

### Directive section map (sections 1 to 17)

This map is the reference for directive section numbers. Where the capability table above shows a different number for an area, this map governs. Status: DISCOVERED (section titles as relayed to the coordinator); no section is implemented.

| Section | Topic |
|---|---|
| 1 | Product decisions |
| 2 | Non-disruption and orchestration |
| 3 | Discovery and reuse first |
| 4 | Revenue platform, parts A to E: catalog, package composer, pricing engine, subscription lifecycle, entitlement engine |
| 5 | `P-PRIV` commercial integration (four models) |
| 6 | Usage metering and AI monetisation |
| 7 | Commercial intelligence and CRM |
| 8 | Product-led growth and conversion |
| 9 | Partner and reseller platform |
| 10 | Revenue intelligence and unit economics |
| 11 | Admin Control Center integration |
| 12 | Global commercial readiness |
| 13 | Architecture and engineering requirements |
| 14 | Acceptance scenarios |
| 15 | Delivery waves A to D |
| 16 | Execution authority |
| 17 | Reporting and definition of done |

### Initial-report checklist (directive section 17), to be filled by the CP-A6 deliverable

| # | Item | CP-A6 content | Status |
|---|---|---|---|
| 1 | Current architecture | | PLANNED |
| 2 | Reusable components | | PLANNED |
| 3 | Missing capabilities | | PLANNED |
| 4 | Ownership conflicts | | PLANNED |
| 5 | Workstreams | | PLANNED |
| 6 | Assigned agents | | PLANNED |
| 7 | Parallel plan | | PLANNED |
| 8 | Dependencies on separation and on `P-PRIV` | | PLANNED |
| 9 | Critical launch requirements | | PLANNED |
| 10 | Expected acceptance evidence | | PLANNED |

## 3. Engineering rules (directive section 13)

- Reuse Kiorly Pay, Passport and the Messaging Hub. No duplicate ledger, no duplicate wallet.
- Shared logic goes to `kiorly-backend-components` / `kiorly-ui-components` per the shared-components rule; audit existing capabilities before creating any module, package, service or repository.
- An executable reference integration with a non-production sample product proves the integration contract before any real product is wired.
- No patient data or PHI in commercial tooling.
- Evidence labels only; never equate code with readiness.

## 4. Acceptance scenarios (25)

The 25 critical end-to-end acceptance scenarios (directive section 14). `P-PRIV` is the private local-only product. Status of every scenario: PLANNED; CP-A8 maps each to a wave.

1. Standalone `P-PRIV` subscription without Business.
2. Standalone `P-PRIV` without an active Marketplace.
3. Existing Business customer adding `P-PRIV`.
4. `P-PRIV` customer adopting Business.
5. Package upgrade including `P-PRIV`.
6. Package downgrade removing `P-PRIV`.
7. Cancelling only one product in a bundle.
8. Purchasing additional practitioner seats.
9. Purchasing additional clinic locations.
10. Trial conversion.
11. Failed renewal and recovery.
12. Duplicate payment notification.
13. Duplicate usage events.
14. Interrupted reconstruction and usage restoration.
15. Country-specific catalog restrictions.
16. Unauthorized organization or practitioner access.
17. Disabled clinical capability despite paid entitlement.
18. Product outage without unrelated service disruption.
19. Commercial service outage with safe degradation.
20. Price changes for existing versus new customers.
21. Partner attribution and duplicate commission prevention.
22. Refund and commission reversal.
23. Cross-tenant isolation.
24. Expired subscription and appropriate record access.
25. Independent onboarding of a future sample product.

Evidence rule: use real local databases and genuine integration tests where appropriate. Mocks, fixtures or screenshots alone are never proof of operational completion.

## 5. Delivery waves

| Wave | Content | Status |
|---|---|---|
| A | Discovery and audit (read-only, docs only): `WAVE_A_PLAN_2026-12-28.md` | PLANNED (rows queued) |
| B | Launch-critical commercial scope as decided by CP-A8 | PLANNED |
| C | Post-launch commercial scope as decided by CP-A8 | PLANNED |
| D | International growth and partner scale | PLANNED |

The B/C/D split is decided by CP-A8, not here.

## 6. Evidence statuses

`DISCOVERED`, `PLANNED`, `IMPLEMENTED`, `INTEGRATION_TESTED`, `E2E_VERIFIED`, `COMMERCIALLY_READY`, `BLOCKED`. Audit claims additionally carry `CODE-READ` or `UNVERIFIED`. Code existing is never evidence of readiness; `COMMERCIALLY_READY` needs the founder-approved criteria and independent verification.

## 7. Not authorised (directive section 16, as relayed)

- No paid infrastructure, no external commitments, no real campaigns or messages.
- No tax or legal invention; no price hardcoded (all prices illustrative until founder approval).
- No patient data in commercial tooling.
- No change to launch guard, G01-G20, MFA-gated or LAUNCH_LOCKED flags.
- No touching of Marketplace separation files, migrations, ownership boundaries or critical path.
- No push, PR, `workflow_dispatch` or CI trigger for implementation work until the coordinator posts SEPARATION_CLOSED. Docs-only `[skip ci]` pushes are allowed (admission exit 0). Implementation happens locally in own worktrees and branches.
- Any section-16 item beyond this list: UNVERIFIED, ask the coordinator.

## 8. Priority

Marketplace separation remains the highest priority. kimi and deepseek stay on separation. This programme never takes a separation owner off the critical path.
