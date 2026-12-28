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

The exact section-to-area mapping above follows the order given to the coordinator; the section numbers are UNVERIFIED until checked against the directive text.

## 3. Engineering rules (directive section 13)

- Reuse Kiorly Pay, Passport and the Messaging Hub. No duplicate ledger, no duplicate wallet.
- Shared logic goes to `kiorly-backend-components` / `kiorly-ui-components` per the shared-components rule; audit existing capabilities before creating any module, package, service or repository.
- An executable reference integration with a non-production sample product proves the integration contract before any real product is wired.
- No patient data or PHI in commercial tooling.
- Evidence labels only; never equate code with readiness.

## 4. Acceptance scenarios (25)

UNVERIFIED: the 25 scenario titles were not part of the text available to the coordinator when this page was written, and they are deliberately not invented here. The main orchestration session transcribes them verbatim into this section (one numbered line each) before Wave A closes; CP-A8 maps each scenario to a wave. Until then: scenarios = 25 (count only, UNVERIFIED), titles = PENDING.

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
