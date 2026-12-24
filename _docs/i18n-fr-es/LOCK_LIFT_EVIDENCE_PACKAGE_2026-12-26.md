# Four-language chain and lock-lift evidence package (`platform.i18n_fr`, `platform.i18n_es`)

Prepared by W347, 26 Dec 2026. Docs only. This file records no gate, flips no flag and deploys nothing. Evidence labels: BUILT, FIXTURE_TESTED, CODE-READ, UNVERIFIED, BLOCKED (human gate).
Founder decision 24 Dec 2026: Arabic, English, French and Spanish are approved across the ecosystem and must end implemented, deployed, enabled and operational on TEST and LIVE. Human linguistic, medical and legal review runs in parallel and gates only the exposure of clinical and legal copy.

## 1. Where the lock lives (CODE-READ, contracts main `c91c1da`, backend-components main `c0512da`)

| Layer | Definition | Effect |
|---|---|---|
| contracts `flags/catalogue.json` | class `Launch-locked`, `launchLocked: true`, product `all` | source of the class for every consumer; default OFF in code |
| backend-components `flag-catalogue.ts` lines 60-61 | local definitions, `LAUNCH_LOCKED`, gate hint | win over the contracts-derived block |
| backend-components `gate-catalogue.ts` | gate `PLATFORM-LANGUAGE-ROLLOUT` (approver `FOUNDER_SUPER_ADMIN`), assigned to both keys | evaluator answers `AWAITING_GATE` until evidence exists |
| marketplace `FlagDefinition` rows | seeded by `20271217190000_flag_definitions_passport_catalogue`, updated at boot by `FlagDefinitionSyncService` | the control plane the products read |
| Clinic `feature-flag-keys.ts`, `UNMANAGED_DEFAULT_ON`, `LAUNCH_LOCKED_PRODUCT_BASELINE.json` | key mirror, unmanaged TEST unlock (#423, #471), frozen baseline | unlocks only when no control plane is configured on a declared non-production stack |

Two independent ways to turn the languages ON everywhere. Both are human decisions; no agent takes either.

| Path | What happens | Who | Reversible | Code needed |
|---|---|---|---|---|
| A. Record the gate | One MFA step-up call `PUT /admin/gates/PLATFORM-LANGUAGE-ROLLOUT` (approver, approved-on date, document URL or ticket id) writes one audited evidence row per flag; the flags then evaluate ON at the scope the founder chooses | founder, human only | yes (close per scope in the Control Center) | none |
| B. Remove the lock in code | contracts 2.5.0 + backend-components 0.9.0 + consumer pins + additive `UPDATE FlagDefinition` migration; both keys resolve ON everywhere once a consumer pins it, live included | coordinator ruling that the code path is the approved one (the 24 Dec decision text asks for the lock removal, but the lift rule says gate evidence is human-only) | yes (pin back and reverse UPDATE) | PRs below, all DRAFT |

Recommendation: path A is the fastest and needs no release train; path B removes a coordination artefact and keeps the founder's per-scope close/reopen. They are compatible: B first and A is then moot; A first and B later only simplifies the catalogue. The decision between them is the coordinator's and is raised as a REQUEST in the mailbox.

## 2. Chain status (26 Dec 2026)

| # | Step | Repo / PR | State | Label | Blocked by |
|---|---|---|---|---|---|
| 1 | contracts minor 2.5.0: class Module, default ON, tests, docs, regenerated `flags.ts`, changelog | `kiorly-contracts` PR 40 (draft) | built, local gates green (lint, 862 tests, build, pack, repro), CI pending | FIXTURE_TESTED | path decision above; not merged by design |
| 2 | backend-components 0.9.0: catalogue and gate record, new spec | `kiorly-backend-components` PR 141 (draft) | built, typecheck and tree gate green, 250 of 251 unit suites (the one failure reads a developer sibling checkout, environment-only) | FIXTURE_TESTED | step 1 merge for the vendored contracts bump |
| 3 | consumer pins, one pilot first (marketplace: additive `UPDATE "FlagDefinition"`; Clinic: key mirror, remove from `UNMANAGED_DEFAULT_ON`, regenerate inventory, shrink baseline by 2; then lab, pharmacy, radiology, dental, account, provider-services) | each repo owner | not started (pins must be merged release SHAs) | OPEN | steps 1 and 2 merged |
| 4 | shared localization infrastructure | contracts `/i18n` (1.90.0: registry, negotiation, fallback, `DOMAIN_POLICY`, coverage matrix, pseudo-locale), ui-components `/format` (W323, PR 42) | registry, review-status model, fail-closed support map and coverage tooling BUILT and tested; Latin digits via PR 42 OPEN | BUILT / FIXTURE_TESTED | PR 42 merge (W323) |
| 4a | no hardcoded strings, no silent untranslated fallback in clinical/financial/legal/onboarding flows as CI gates | per product repo | gate per consumer UNVERIFIED (Clinic has `i18n-critical`, held-key filters; other repos differ); one shared gate script is a gap | OPEN | owner per repo; proposed as W220 follow-on (see section 5) |
| 5 | translation resources and review queue | `_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_QUEUE.md`, per-repo held lists | all fr/es text `MACHINE_DRAFT`; held counts per repo recorded; LIVE exposure of clinical/legal copy blocked by `DOMAIN_POLICY` in code | BUILT | native reviewers (human) |
| 6 | automated localization tests | contracts `test/i18n-*.test.ts` plus new `i18n-unlock-2.5.test.ts`; Clinic `i18n-flags-effective`, `i18n-latin`, thermal, RTL body-chart guard | FIXTURE_TESTED per repo | FIXTURE_TESTED | none |

## 3. What the lift changes, and what it never changes

Changes when a consumer pins contracts 2.5.0 and backend-components 0.9.0: French and Spanish become selectable in the language switchers, accepted from URL, preference and `Accept-Language`, at every environment including live pilot.
Never changes (code-enforced, tested in `i18n-unlock-2.5.test.ts`):
- clinical, consent, financial and legal copy is served only from `NATIVE_CRITICAL_APPROVED` or `SOURCE_APPROVED` text, so fr/es users see the approved English or Arabic source with a localized notice until native plus domain-owner sign-off;
- outbound messages in fr/es need a human-reviewed template and the separate `I18N_MESSAGING_FR_ES` switch (default OFF); `MACHINE_DRAFT` is never sent;
- fr/es stay `noindex` and outside the sitemap until review (`SITE_INDEXABLE_LOCALES` unset);
- a failing flag evaluator fails closed to ar and en; an explicit OFF at global, market or org scope still wins;
- emergency keyword lists in fr/es (CMO, native clinical reviewer), WhatsApp templates (vendor approval), Keycloak terms and recovery pages stay held.

## 4. Preconditions checklist to record the gate (path A) or approve path B

| # | Precondition | State | Owner |
|---|---|---|---|
| 1 | T3 hold works on every surface that gets the language (7 of 7 repos have a mechanism) | BUILT; runtime probe per surface UNVERIFIED | W220 / repo owners |
| 2 | TEST first; `SITE_SERVED_LOCALES=fr,es` on TEST API (infra setting, not a flag) | unset | coordinator |
| 3 | Mobile builds declare `EXPO_PUBLIC_I18N_FR` / `_ES` | OFF | marketplace mobile owner |
| 4 | Native review of T1/T2 copy, or founder accepts MACHINE_DRAFT for non-critical UI (founder decision of 24 Dec covers this) | 0 of 2 locales reviewed | founder, reviewers |
| 5 | fr emergency keywords (CMO), es (native clinical reviewer) | not approved, stays held | clinical |
| 6 | WhatsApp fr/es templates | `VENDOR_APPROVAL_PENDING`; messaging switch stays OFF | vendor step |
| 7 | Provider-served pages read the locale flag from the signed snapshot with LKG | UNVERIFIED | provider owner |
| 8 | Rollback rehearsed: `ROLLBACK_NOTE.md` | documented | W347 |

## 5. Ready-to-flip procedure (the moment the gate or ruling arrives)

Path A: founder records the gate (Control Center, MFA step-up, scope GLOBAL on TEST first, then LIVE). Coordinator runs the plan-row-4 probe (`/fr`, `/es`, `Accept-Language`, ar/en unchanged). No code step.
Path B, in order, one small PR per repo, each merged on exact-head green `ci-required`:
1. mark contracts PR 40 ready, merge, release 2.5.0 (private artifact, routine); 2. vendor-bump commit in backend-components PR 141, merge, 0.9.0; 3. pilot consumer: marketplace (additive `UPDATE "FlagDefinition" SET "class"='MODULE',"launchLocked"=false,"gateHint"=NULL,"gateIds"=ARRAY[]::text[] WHERE "key" IN ('platform.i18n_fr','platform.i18n_es');`, spec expectations from `FLAG_PATCH_DESCRIPTIONS_2026-12-24.md` part b); 4. Clinic (key mirror, remove from `UNMANAGED_DEFAULT_ON`, `scripts/export-flag-effective-state.ts`, two node tests, `flag-categories.ts`, regenerate `FLAG_INVENTORY.*`, shrink the locked baseline 117 to 115 in the master and 2 in the product baseline); 5. lab, pharmacy, radiology, dental, account, provider-services; 6. TEST verify, then LIVE per the deploy policy (live pilot stack: restore point, same SHA verified on TEST, smoke after, no data rewrite).
Rollback: pin the previous versions, reverse `UPDATE` (class `LAUNCH_LOCKED`, `launchLocked` true), or close the flags per scope in the Control Center.

## 6. Open items and owners

| Item | Owner | Note |
|---|---|---|
| Choose path A or B | coordinator (founder for the MFA step) | mailbox REQUEST sent |
| Shared "no hardcoded user-facing string, no silent fallback in critical flows" CI gate, one script consumed by product repos | proposed: W220 (fr/es locale packs) with ui-components owner | not started here; would be an additive script in contracts or ui-components, consumed by pin |
| Latin-digit formatting contract release | W323, W321 | PR 42 open |
| Native review sign-off | founder with reviewers | human; never an agent |
