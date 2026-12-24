# Kiorly Global Experience Standard

Version 1.0 (DRAFT for coordinator and founder review). Source: founder directive 24 Dec 2026. Written 25 Dec 2026 by W208. Status: normative once the coordinator marks it adopted; until then every rule here is a proposal and no CI gate is added (section 11).
This is the ONE canonical copy. Other repos point to this file and never restate it. Companion files: `_docs/experience/V22_V23_EXPERIENCE_PACKAGE_PLAN.md`, `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md`. Related: `UBERDESIGNER_UI_UX_STANDARD.md` (design references and acceptance gate), `SPECIALIST_REVIEW_POLICY.md`, `GLOBAL_AGENT_OPERATING_POLICY.md`, `FOUNDER_DECISION_GOVERNANCE.md`, ADR-115 (product registration), `Docs/UX03_ARABIC_RTL_QA.md`.
Evidence labels apply (BUILT, FIXTURE_TESTED, MEASURED, CODE-READ, UNVERIFIED, DEPLOYED). Public repo: no secrets, no findings, no IP details.

## 1. Principle
- One ecosystem, one brand, one design language, several specialised product experiences. A product may specialise layout, density and workflow; it does not own its own tokens, brand, or primitives.
- No competing design system: `kiorly-ui-components` is the only one. No frontend monolith: products stay separate apps. No lockstep releases: a shared change must work for consumers on version N and N-1 (additive first, deprecate with a window, major version plus migration note when breaking). Each product deploys and rolls back independently.
- Shared experience code is consumed by pinned version or SHA (shared-components rule in `AGENTS.md`), never copied.

## 2. Canonical ownership
| Capability | Canonical owner (repo) | Extension point | Reviewer |
|---|---|---|---|
| Design tokens (`--kx-*`, `--kui-*` hooks), colour roles, per-product accent | `kiorly-ui-components` (`tokens/`, generated files never hand-edited) | theme overrides, per-component hooks (`docs/EXTENDING.md` sections 1 and 2) | Experience owner plus one independent reviewer |
| Components and patterns (headless, react, patterns, cards, shell, dashboard, charts, toast) | `kiorly-ui-components` | variants, slots, `asChild`, plugin registry, headless primitives | same |
| Icons | `kiorly-ui-components` (target). Current state: no shared icon set (CONTRIBUTING rule 7 forbids adding icons); decision needed, see register row EXP-017 | none yet | founder decision if a licensed set is involved |
| Themes (light, dark, per-product accent, clinical-imaging exemption) | `kiorly-ui-components` | `applyTheme`, `data-kiorly-product` | Experience owner |
| Accessibility primitives (focus, dialog, field wiring, live regions) | `kiorly-ui-components` headless layer | headless primitives | independent reviewer, manual pass per section 4 |
| i18n and RTL primitives (direction, numerals, date-time, common strings) | `kiorly-ui-components` (`core`, `i18n`, `strings`). Domain words stay in the product's own locale files | overridable string packs per product | language reviewer for ar, fr, es |
| Visual baselines and gallery | `kiorly-ui-components` (`visual/`, `gallery/`). Product-level screenshots stay in the product repo | none | reviewer not the author |
| Docs (architecture, extending, migration, a11y and visual rules) | `kiorly-ui-components` `docs/`; this standard governs rules across repos | n/a | Experience owner |
| Brand assets (logo, waveform mark, per-product accent registry) | `kiorly-ui-components` (`src/brand`, `tokens/brand-registry.json`); approved originals under founder control | accent per product via registry | founder for any logo change |
| Licensed marketing effects | private `kiorly-premium-components`, built on published tokens | n/a | founder |
| Contracts for registration, branding, navigation, help (when they exist) | `kiorly-contracts` and the PRM registry (ADR-115) | additive manifest sections | coordinator |

Who owns the person-level role: the Experience owner is the agent the coordinator names in the register; DeepSeek owns the canonical component and Control Center UI changes it already owns; Claude agents own audits and independent reviews. No person outside the known agents is assigned by this document.

## 3. Proportionality rule
- A trivial change (copy, spacing using existing tokens, a screen assembled only from existing components) needs only: reuse existing components, existing tests green, no new gate. No design review, no register row.
- Heavyweight process (sections 4 to 9 in full, independent review, register row) applies only to risk-bearing UI: clinical data entry or display, medication and dose, consent and privacy, payment, identity and access, AI output, patient-facing flows, anything touching shared components, tokens or a public export.
- When unsure, the author states the risk class in the PR (trivial or risk-bearing); the reviewer may raise it, never lower it.

## 4. Requirements checklist per new screen or feature (risk-bearing UI)
1. **Brand:** Kiorly name only, approved logo and waveform, per-product accent for presentation only (never severity or status). No new colours, fonts or spacing scales outside the tokens; a need becomes an additive token proposal.
2. **Tokens and components:** built from `kiorly-ui-components`; searched first; extension points before any new component.
3. **Accessibility:** WCAG 2.2 AA with an automated pass (axe) AND a manual review (keyboard path, focus order and visible focus, target size, screen-reader labels, no colour-only meaning, error identification, status messages). Automated results alone never close this item.
4. **Languages and direction:** en, ar, fr, es; RTL mirrored layout for ar; string expansion fits; no text in images; numbers, codes and Latin terms in their own spans. **Never mirrored:** clinical left/right (laterality labels such as left eye or right ear, anatomical orientation), image orientation and annotations tied to image sides, phone numbers and codes (left-to-right inside RTL text). Mirror the UI chrome, not the clinical meaning.
5. **Performance:** budgets only from measured baselines (the existing mobile-profile budget file is the model); no invented numbers; a screen without a baseline records a first measurement before a budget is set.
6. **Clinical human factors** (for clinical screens): patient identity always visible and verified before an action; two identifiers; allergy and critical alerts persistent, not dismissible by accident; units and decimal formats unambiguous (no trailing-zero or leading-zero ambiguity); high-risk actions need confirmation that names the object; undo or recovery where the action is reversible, explicit warning where not; no unsafe defaults; look-alike names distinguished; interruption-safe forms (draft preserved); time shown with timezone context; no critical information only on hover.
7. **AI-native pattern labels:** every AI-influenced element carries exactly one visible label: `Deterministic` (rule-based, reproducible), `AI suggestion` (model output, not yet reviewed), `Clinically qualified` (output validated for the stated use by qualified review, with scope), `Experimental` (not for clinical decisions), `Human-approved` (a named human accepted it; who and when recorded). AI output never auto-applies to a clinical record; label state is part of the audit trail. Labelling a model output `Clinically qualified` needs recorded qualified review (specialist review policy).
8. **Privacy and security interactions:** consent capture and revocation, masked sensitive fields, step-up authentication prompts, session expiry without data loss, no PHI in URLs, titles, analytics or logs, copy and export warnings, tenant context always visible where a user can switch.
9. **Responsive:** per device category in scope for the product (phone, tablet, desktop, kiosk or reception display where applicable); native constraints for the mobile apps.
10. **Light and dark:** both supported; clinical imaging viewers are exempt from theming (neutral surface, no tinting of diagnostic pixels); contrast checked for both.
11. **Reduced motion:** `prefers-reduced-motion` respected; no motion carries meaning alone.
12. **Evidence:** PR records which items were checked, how, and the evidence label. Synthetic data only.
13. **Document capture:** any screen that captures a paper document uses the shared Document Capture SDK in the right capture mode (never a new camera, scanner or picker); clinical photographs are never transformed. See `_docs/document-capture/README.md`.
14. **Shared device and experience capabilities (KUXF):** barcode/QR, biometrics, offline, sync, media, forms, printing, deep links, sharing, consent, voice, search, clipboard, notification actions and the rest come from the shared capability packages, never a screen-local copy. Registry, ownership and tracker: `_docs/kuxf/README.md`.

## 5. Shared-component consolidation procedure
Applies when two products carry the same capability. (Condensed reconstruction of the directive steps; the coordinator confirms the numbering, see open questions in the package plan.)
1. Register the capability (register row, source product, current repo). 2. Search `kiorly-ui-components`, `kiorly-backend-components` and every product repo for duplicates. 3. Classify the reuse class: use as is, extend an extension point, extract and generalise, keep product-specific, retire. 4. Name the canonical owner and target package or subpath. 5. Write the API sketch (props, slots, variants, states, RTL and accessibility behaviour) before code. 6. Check clinical and security requirements are enforceable in the shared version. 7. Add it additively with tests, axe gallery entry, contrast pairs and a CHANGELOG line. 8. Publish a release; verify the packed tarball smoke. 9. Migrate the first consumer on its own PR with a pinned version; keep the old path working (N and N-1). 10. Migrate remaining consumers on their own cadence; no lockstep. 11. Delete the duplicate only after every consumer has moved and a release has soaked. 12. Mailbox FYI with migration note. 13. Update the register row evidence and status. 14. Independent review of the result in rendered form (section 8).

## 6. Extraction criteria for components that originate in Aesthetics (and any product)
Extract to the shared library only if ALL hold: a real second consumer exists (a named product or screen, not a hypothetical); the semantics are generic (no product vocabulary in the API); there is a clear owner; the API is stable enough to semver; extraction reduces total maintenance; it does not compromise any product's independence (no required peer product, no shared runtime state); security and clinical requirements remain enforceable in the shared form; and no IP exposure. Nothing patent-sensitive becomes public: shared libraries and this repo are public; such material stays in its private product repo or the private premium repo behind a generic port until the founder decides. Classification of Aesthetics rows waits for its lead's mailbox note (register: `pending Aesthetics mailbox note`).

## 7. Reuse classes (register vocabulary)
`USE_AS_IS`, `EXTEND_EXTENSION_POINT`, `EXTRACT_GENERALISE`, `KEEP_PRODUCT_SPECIFIC`, `RETIRE_DUPLICATE`, `DECISION_NEEDED`.

## 8. Independent design review
- The reviewer is not the author and does not report to the author's PR. Review is on rendered evidence (screenshots or a running preview in LTR and RTL, light and dark, narrow and wide, with synthetic data), not on code or description alone.
- Reviewer signs the section 4 checklist in the PR. Pass, pass with defects, or fail.
- Defect record fields: id, severity (P0 to P3), product and screen, checklist item, reproduction (state, language, direction, theme, viewport), expected, actual, evidence link, owner, status (section 10), found-by, date. Security or clinical-safety defects go to the private findings folder and are cited by id only.
- UberDesigner references follow `UBERDESIGNER_UI_UX_STANDARD.md` section 4; the two gates are one review, not two.

## 9. Priority scale
| Level | Meaning |
|---|---|
| P0 | Clinical-safety or privacy defect, inaccessible critical path, data shown for the wrong patient or tenant, mirrored clinical orientation. Blocks release of that screen |
| P1 | Core workflow broken or unusable for a language, direction or assistive technology; brand or token violation on a shared component |
| P2 | Degraded but workable experience; inconsistent pattern across sibling screens; missing manual review item |
| P3 | Polish, documentation, minor visual drift |

## 10. Evidence-status ladder
Discovered, Planned, In progress, Implemented, Locally tested, CI passed, Merged, Deployed to TEST, Verified in TEST, Independently reviewed, Clinically qualified (where applicable), Release qualified, Blocked. A status is claimed only with its evidence (PR, run id, screenshot set, review record). Higher statuses never imply lower ones were skipped; "Implemented" is never "Verified". Release qualified is set by the coordinator.

## 11. Experience quality gates for CI (future additions; none added by this document)
No existing check is weakened, removed or slowed; any addition follows the CI speed rule (change detection, caching, cheap checks first, free minutes only, required only after stable green runs).
| Gate | State (checked 25 Dec 2026) |
|---|---|
| Tokens generated from source, typecheck, unit tests, public API snapshot, packed-tarball smoke, naming gate, gitleaks, `ci-required` in `kiorly-ui-components` | exists (CODE-READ of its `ci.yml`) |
| axe in LTR, RTL, light, dark plus token contrast pairs, in `kiorly-ui-components` | exists |
| Visual regression gallery in `kiorly-ui-components` | exists as workflows and gallery; baselines minimal, not yet in `ci-required` (per its own plan): bootstrap |
| Performance budget spec with measured budgets in Clinic web (`apps/web/e2e/perf-budget.spec.ts`, `perf/lighthouse/budget.json`) | exists as a spec; whether it runs as a required check is UNVERIFIED |
| Arabic RTL QA | exists as a manual procedure (`Docs/UX03_ARABIC_RTL_QA.md`), no automated gate |
| axe in product apps' own e2e (Clinic web has the dependency) | partial; per-product coverage is a W207 audit item, UNVERIFIED |
| String-pack completeness for fr and es in shared components | future (shared packs are en and ar only) |
| Hard-coded colour, font, spacing and px-literal detector in product repos (token drift) | future |
| Duplicate-component detector against the shared library (consumer-check exists in ui-components) | partial; product-side duplicate scan is future |
| Logical-property lint (no physical left/right in product CSS) | future |
| Clinical-orientation guard (no mirroring on tagged imaging and laterality elements) | future |
| AI label presence check on tagged AI components | future |
| Reduced-motion check on animated components | future |
| Visual baselines for key product screens (synthetic data) | future |
| Manual-review record present in PR for risk-bearing UI (checklist section in PR template, not a CI gate) | future |

## 12. Launch protection
This standard adds NO launch gate. A new launch gate or a change to an existing one needs founder approval (`FOUNDER_DECISION_GOVERNANCE.md`). Findings that affect launch are recorded in the register and escalated through the coordinator; they never silently block a product.

## 13. Cost rules
- Zero new spend: no new subscription, paid runner, plan or credit; GitHub Free and existing accounts only.
- UberDesigner only as `UBERDESIGNER_UI_UX_STANDARD.md` allows (references, never production code, never real data, no hosting).
- No runtime dependency on any external design platform, font service, icon CDN or generated-asset host in shipped code; everything used is vendored with a licence record.
- No extra tokens or CI time without a measurable quality gain (specialist review policy section 2).

## 14. Change control
This file changes by PR with `[skip ci]`, an independent reviewer, and a mailbox FYI. Version bumps are recorded below.
| Version | Date | Change |
|---|---|---|
| 1.0 draft | 25 Dec 2026 | First draft (W208) |
