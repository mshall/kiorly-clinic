# V22/V23 experience package plan

Version 0.1 (DRAFT, W208, 25 Dec 2026). Standard: `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`. Register: `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md`.
Evidence labels apply. Public repo: no secrets, no findings, no IP details.

## 0. Limits of this draft (read first)
- The text of the founder directive (its section 39 and its consolidation steps) was not available to W208. The 20 items below are a PROVISIONAL table of contents derived from the directive summary in the task brief and the standard. The coordinator replaces titles and numbering with the directive's wording; owners, sources and status columns stay.
- No V22 design exists in the repo (`_docs/aesthetics-sprint-01/KNOWLEDGE_PACKAGE_v1.md` says the same: V22 "Universal Composable Product Platform" is a future founder direction; ask the Master Session). Section 2 therefore lists experience prerequisites as DEFERRED to V22 with the dependency, and invents no V22 design.
- W207's inventory (`_docs/experience/EXPERIENCE_AUDIT_2026-12-25.md`) had not landed on origin/main when this was written (W207 claim: RUNNING). Rows link to it by name only and say so.

## 1. V23 execution package: table of contents (provisional, items 1 to 20)
Status is `not started` unless a source exists.
| # | Item | Owner (proposed) | Source evidence | Status |
|---|---|---|---|---|
| 1 | Experience inventory and audit | Claude (W207) | `_docs/experience/EXPERIENCE_AUDIT_2026-12-25.md` (not yet on main) | in progress (W207 claim) |
| 2 | Global Experience Standard | Claude (W208), coordinator adopts | `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md` | draft written, not adopted |
| 3 | Experience coordination register | Claude (W208) | `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md` | seeded, not yet reviewed |
| 4 | Brand and identity system (logo, waveform, per-product accent) | DeepSeek for canonical changes in `kiorly-ui-components` it already owns; founder for logo | `kiorly-ui-components` `src/brand`, `tokens/brand-registry.json` | not started (source exists, no plan) |
| 5 | Token and theme specification (light, dark, imaging exemption) | DeepSeek | `kiorly-ui-components` `docs/COLOUR-SYSTEM.md`, `tokens/tokens.json` | not started (source exists, no plan) |
| 6 | Component library consolidation plan (reuse classes per product) | Claude audit, DeepSeek implements canonical changes | `kiorly-ui-components` `docs/AUDIT.md` (20 Dec audit) | not started |
| 7 | Icon system decision | founder decision, coordinator prepares | register EXP-017 | not started |
| 8 | Accessibility programme (WCAG 2.2 AA, manual review protocol) | Claude (independent reviews) | `UBERDESIGNER_UI_UX_STANDARD.md` section 4; ui-components axe gate | not started |
| 9 | Language and RTL programme (en, ar, fr, es; clinical non-mirroring list) | Claude audit, DeepSeek shared packs | `Docs/UX03_ARABIC_RTL_QA.md`; Aesthetics request R4 (fr, es packs) in `_docs/agent-mailbox/20261224T0938Z-claude-aesthetics-lead-to-claude-coordinator-REQUEST-shared-gaps.md` | not started |
| 10 | Performance baselines and budgets per product | Claude (measure), owners per product | `apps/web/e2e/perf-budget.spec.ts`, `perf/lighthouse/budget.json` (Clinic web only) | not started for other products |
| 11 | Clinical human-factors guideline | Claude draft, qualified clinical review required | standard section 4 item 6 | not started |
| 12 | AI-native pattern library (five labels) | DeepSeek components, Claude review | standard section 4 item 7 | not started |
| 13 | Privacy and security interaction patterns | Claude draft | specialist review policy section 6 | not started |
| 14 | Responsive and device matrix per product | Claude audit | none | not started |
| 15 | Product switcher and navigation contract | coordinator (PRM owner) | ADR-115 | DEFERRED to V22 (see 2) |
| 16 | Help and onboarding contract | coordinator | none | DEFERRED to V22 (see 2) |
| 17 | Entitlement-aware experience hooks (locked, upsell, suspension states) | coordinator (commercial platform) | `apps/api/src/entitlements/`; Aesthetics request R3 | DEFERRED to V22 (see 2) |
| 18 | Experience quality gates plan for CI | Claude proposes, no weakening | standard section 11 | not started |
| 19 | Independent review programme and defect register | Claude | standard section 8 | not started |
| 20 | Migration and rollout roadmap, including Aesthetics extraction classification | coordinator; Aesthetics lead supplies classification | register rows tagged `pending Aesthetics mailbox note` | not started |

## 2. V22 experience-related prerequisites
| Prerequisite | Needed for | State | Dependency |
|---|---|---|---|
| Product registration manifest fields for branding, navigation and help (extend `prm.json` with optional sections) | one-folder product onboarding with consistent identity | DEFERRED to V22 | ADR-115 is accepted but only the checker is built; registry generators and `SEPARATION VERIFIED` come first (ADR-115 decision 7). PRM v1 already lists optional `brand` and `i18n` sections; nav and help sections are not defined |
| Entitlement hooks for experience (read port: org, product, plan, seats, status, suspension) | locked and suspended states in shell, switcher | DEFERRED to V22 | generic product-entitlements port (Aesthetics request R3) and entitlement owner decision |
| Product switcher contract (list of products the user may open, per-product accent, deep link, entitlement state) | one ecosystem feel across independent apps | DEFERRED to V22 | PRM brand/nav fields; Passport session across products; N and N-1 compatibility rule (standard section 1) |
| Product Development Kit (PDK) shell (app shell, sign-in shell, slots, registration helper, scaffold) | adding a product without copying | DEFERRED to V22 | `kiorly-ui-components` already ships `AppShell`, `SignInShell`, `SlotPicker`; PDK scope, name and owner come from the Master Session, not defined in the repo |

None of these blocks current work. Products stay independent and deployable without them.

## 3. Proposed responsibility split (no one outside the known agents)
| Area | Responsible | Notes |
|---|---|---|
| Canonical component, token and brand changes in `kiorly-ui-components` | DeepSeek, for the components and Control Center UI it already owns; other canonical changes by claim through the mailbox | Claims first; additive; semver |
| shall-control-center UI | DeepSeek | existing ownership, unchanged |
| Audits (inventory, accessibility, RTL, performance, duplicates) | Claude agents | read-only first, counts in public docs, detail private |
| Independent design reviews | Claude agents (reviewer is not the author); where Claude authored, DeepSeek reviews | per standard section 8 |
| Aesthetics-specific design and its extraction classification | Aesthetics lead (existing agent) | register rows stay pending until its mailbox note |
| Standard, register and package plan upkeep | Claude (W208, then the coordinator's choice) | the coordinator adopts and sets order |
| Clinical qualification and legal review | qualified humans; agents only prepare | specialist review policy |
| Founder decisions (logo, icon licences, new launch gates, spend) | founder | `FOUNDER_DECISION_GOVERNANCE.md` |
