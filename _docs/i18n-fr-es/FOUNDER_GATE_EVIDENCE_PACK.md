# French / Spanish founder gate evidence pack (`KIORLY_I18N_FR_ES`)

Compiled 22 Dec 2026 for Phase 2 plan section 6, "Start now" row 3 (`_docs/service-separation/phase2-plan-2026-12-21.md`).
Docs only. This pack is **not** a gate. Nothing here flips, requests or records a flag. The founder records the gate; agents never do.

Evidence labels: BUILT, FIXTURE_TESTED, UNVERIFIED (plus BLOCKED for the gate itself). Source revisions read: see section 7.

## 1. Summary

| Item | State | Label |
|---|---|---|
| `platform.i18n_fr` | effective OFF: `LAUNCH_LOCKED`, awaiting gate `PLATFORM-LANGUAGE-ROLLOUT` (section 2A) | BUILT (flag definition seeded; migration `20271217190000_flag_definitions_passport_catalogue`) |
| `platform.i18n_es` | effective OFF: same gate (section 2A) | BUILT (same migration) |
| fr/es catalogues | 7 of 7 product surfaces have fr and es catalogues; every string is `MACHINE_DRAFT` | BUILT; unit gates per repo FIXTURE_TESTED (not re-run for this pack) |
| T3 copy (clinical, consent, financial, legal) | held: users see the approved English source, with a localized notice | BUILT (held lists / filters exist); see `NEEDS_NATIVE_REVIEW_QUEUE.md` |
| Native review sign-off | 0 of 5 reviewer roles engaged | UNVERIFIED (workspace `critical-keys.json` note: "None is engaged yet") |
| WhatsApp fr/es templates | `VENDOR_APPROVAL_PENDING`, nothing submitted | BUILT (status column and check constraint); approval itself UNVERIFIED |
| The founder gate | not recorded | **BLOCKED** (waiting for the founder) |

## 2. What the founder records to turn the flags on

Founder only (see 2A for the one action), in the admin console (Control Center feature flags), with MFA step-up. An agent must not do any of this, must not bypass step-up, and no migration or seed may flip these flags.

Per flag definition the effect when OFF is: French (Spanish) is not offered anywhere (not in language switchers, not accepted from a URL, saved preference or `Accept-Language`, and no outbound message is rendered in it). Arabic and English behave exactly as today. The definition's own rollout note: "Founder enables per environment (TEST first)".

### 2.1 Preconditions (check each before recording; N of M)

| # | Precondition | Today | Label |
|---|---|---|---|
| 1 | Target is **TEST** first; no production, no Huawei, no live pilot clinics | required | rule |
| 2 | Native review of T1/T2 copy for the locale is done, or the founder accepts MACHINE_DRAFT on TEST only | 0 of 2 locales reviewed | UNVERIFIED |
| 3 | T3 hold confirmed working for the surfaces switched on (held keys fall back to English, not shown in fr/es) | 7 of 7 surfaces have a hold mechanism; runtime behaviour per surface not re-probed | BUILT |
| 4 | Locale gate on the public site: `SITE_SERVED_LOCALES` listing `fr` and/or `es` on the TEST API. Unset today, so `/fr` and `/es` still serve Arabic | unset | BUILT (config read in `apps/api/src/public-site/site.config.ts`); live value UNVERIFIED from this pack |
| 5 | Mobile: `EXPO_PUBLIC_I18N_FR` / `EXPO_PUBLIC_I18N_ES` set **at build time** to declare fr/es locales in a build (default OFF) | OFF | BUILT (`apps/mobile/src/i18n/review-status.json`) |
| 6 | fr emergency keywords approved by the CMO; es by a native clinical reviewer (section 5) | not done | UNVERIFIED |
| 7 | WhatsApp fr/es templates approved by the vendor (section 6), or WhatsApp stays on ar/en | pending | UNVERIFIED |
| 8 | Provider-served pages (specialties, care types, provider sites, widget, onboarding, provider notifications): their fr/es catalogues exist in the provider repo and read the locale flag from the signed snapshot with LKG cache | Phase 2 P3 rows 2 and 6, owned by `ab6e41e2`; not part of this pack | UNVERIFIED |
| 9 | Plan row 4 verification (`api.test.kiorly.com` routed probe, ar/en/fr/es, attribution) is planned only after `SEPARATION VERIFIED` and the gate | not started | BLOCKED |

### 2.2 Steps for the founder (TEST)

1. Confirm preconditions 1 to 3 and 6 to 8 above; decide per locale whether the flag may be turned on with MACHINE_DRAFT on TEST.
2. Open the admin console feature flags page and complete MFA step-up. (Exact page path and the gate record form: UNVERIFIED here; the Control Center docs in `kiorly-marketplace` are the reference.)
3. For `platform.i18n_fr` and/or `platform.i18n_es`, choose scope **GLOBAL** on the TEST environment only (scopes available: GLOBAL, MARKET, ORG) and record the gate with a reason. Turn on one locale first if you prefer a staged start.
4. Ask the coordinator to set `SITE_SERVED_LOCALES` to the matching locale list on the TEST API (an infrastructure setting, not a flag). Keep fr/es `noindex` (the site's own rule: fr and es stay noindex until signed off).
5. Tell the coordinator; the coordinator runs the plan row 4 probe after `SEPARATION VERIFIED` and reports PASS, FAIL or BLOCKED per route family and locale.
6. To undo: `ROLLBACK_NOTE.md`.

### 2.3 What stays held regardless (protected readiness, not a default-off policy)

| Stays | Why |
|---|---|
| Production, Huawei, any live clinic (including Dr Ahmed's data) | standing rule, TEST only |
| T3 copy in fr/es (clinical, consent, financial, legal) | only after native reviewer **and** the domain owner (clinical lead, finance, counsel) sign |
| fr and es search indexing (`noindex`, outside the sitemap) | until sign-off |
| fr/es WhatsApp and other outbound fr/es messages with vendor templates | `VENDOR_APPROVAL_PENDING` |
| fr/es safety (emergency) keyword detection | needs CMO (fr) / native clinical reviewer (es) |
| Keycloak fr/es login pages for terms and recovery wording | wholly T3 (`keycloak-realms`); held files `messages_fr.held.txt`, `messages_es.held.txt` |
| `PROVIDER_SITES_ENABLED`, `LAUNCH_LOCKED` flags other than these two, MFA-gated gates | separate founder gates |
| The Egypt emergency number `123` | data, never translated |

## 2A. Why the two flags are not enabled by default today, and the single founder action

Founder rule (19-20 Dec 2026, final): flags that surface in the Control Center are created and seeded **enabled** by default; the founder does not approve each flag by hand. Security controls and readiness prerequisites stay protected. The two language flags are not "off by design"; they are blocked by exactly one mechanism, read from the real definition and gate code (`kiorly-backend-components` `src/control-plane/`, revision read 22 Dec 2026):

| # | Blocker | Evidence in code | Label |
|---|---|---|---|
| 1 | Class `LAUNCH_LOCKED`, `launchLocked: true` for `platform.i18n_fr` and `platform.i18n_es` | `flag-catalogue.ts` lines 60-61; seeded rows in marketplace migration `20271217190000_flag_definitions_passport_catalogue` | BUILT |
| 2 | Both flags map to one gate id, `PLATFORM-LANGUAGE-ROLLOUT`, approver `FOUNDER_SUPER_ADMIN` ("Founder super-admin with MFA step-up records the evidence") | `gate-catalogue.ts` lines 74 and 111 | BUILT |
| 3 | Until evidence exists for that gate the evaluator returns `AWAITING_GATE` (effective OFF) | `flag-evaluator.ts` (default branch) | BUILT |
| 4 | Recording evidence is a human-only route guarded by `@SuperAdminOnly()` and `@StepUp()`; application code, migrations and seeds never record a gate | `control-plane.controller.ts` (`PUT admin/gates/:gateId`, `PUT admin/flags/:key/gate`), `flags.service.ts` `recordGate` / `recordGateForAll` | BUILT |

**The single founder action** (a human step-up is the only path while the flags stay launch-locked): one MFA step-up call records gate `PLATFORM-LANGUAGE-ROLLOUT` for both flags at once (`PUT /admin/gates/PLATFORM-LANGUAGE-ROLLOUT` with approver, approved-on date and a document URL or approval ticket id; one audited evidence row per flag). Via the Control Center gate board this is one action, not two. Whether a separate value write is also needed after the gate is satisfied is UNVERIFIED (the evaluator only reports `AWAITING_GATE` before evidence). Agents must not call it.

What an agent may **not** do here: record or bypass the gate, edit the launch lock out of a definition without the founder's decision, or let a migration or seed flip either flag.

### 2A.1 Everything that is NOT a security gate: what must change to be enabled by default

| # | Item | Today | Change needed so it is created/seeded enabled | Owner (repo) | File | PR size (estimate) |
|---|---|---|---|---|---|---|
| 1 | Public-site locale list | `SITE_SERVED_LOCALES` unset, so `/fr` `/es` serve Arabic | Set `fr,es` as the TEST API default in the deployed environment config (keep `SITE_INDEXABLE_LOCALES` unset: fr/es stay `noindex`) | coordinator (TEST infra config) plus marketplace | `apps/api/src/public-site/site.config.ts` default, TEST env config | XS config; S if the code default changes |
| 2 | Mobile build declarations | `EXPO_PUBLIC_I18N_FR` / `_ES` unset (OFF) | Build workflow for TEST builds sets both to on | marketplace mobile | `apps/mobile` build config (`review-status.json` flag literals also say OFF) | XS |
| 3 | Mobile and web "OFF by default" comments and fail-closed fallback | `languages.ts`, `LanguageMenu.tsx`, `support.ts` | No code change needed while the platform flag governs; once the gate is recorded they follow the flag | marketplace | same | none |
| 4 | Language preference and per-language "offer" behaviour in other products (Clinic, lab, pharmacy, radiology, dental, Passport) | follow the platform flags through each product's snapshot (UNVERIFIED per product) | verify each consumer reads `platform.i18n_*` from the snapshot, not from a local env default | each product owner | per-product `i18n` entry | S each, 6 products |
| 5 | Provider-served pages (plan rows 2 and 6) | catalogues and flag consumer not built yet | build with the flag read from the signed snapshot with LKG; no new local flag | `ab6e41e2` (provider repo) | provider repo | M (already planned) |
| 6 | Any NEW flag a fix needs (for example a per-surface fr/es kill switch) | n/a | create with `enabled: true`, `defaultEnabled: true` and owner metadata, class not `LAUNCH_LOCKED` | the author | `flag-catalogue.ts` plus matching seed migration | XS each |
| 7 | Reclassification of the two flags out of `LAUNCH_LOCKED` | locked | **Founder decision, not an agent change.** Possible because T3 hold (clinical, consent, financial, legal copy) is enforced by the critical-key filters in every product independent of these flags. Remaining readiness items (emergency keywords, WhatsApp vendor approval, native review) would then rest on their own held lists, not on the lock | founder, then contracts owner | contracts flag definition, `flag-catalogue.ts`, gate catalogue entry, migration | M (cross-repo: contracts, backend-components, marketplace seed, tests that assert the locked class) |

Items that stay protected (readiness prerequisites, not default-on): T3 copy hold, fr/es emergency keyword lists (CMO and native clinical reviewer), WhatsApp vendor approval status, `noindex` for fr/es, TEST-only scope.

## 3. Catalogue state

All fr/es text is `MACHINE_DRAFT`; register fr = vous, es = usted. Per-product held counts and file paths: `NEEDS_NATIVE_REVIEW_QUEUE.md`.

## 4. Review ownership (none engaged yet)

| Role | Reviews | Source |
|---|---|---|
| Native fr reader and native es reader | T1/T2 copy, glossary, register | workspace `PLAN.md` section 9 |
| Clinical lead (fr CMO, es native clinical reviewer) | clinical and safety copy, emergency keywords | `critical-keys.json` |
| Finance | price and payment copy | `critical-keys.json` |
| Counsel | consent, terms, privacy, deletion | `critical-keys.json` |

## 5. Emergency keyword reviewers

| Locale | Reviewer needed | Surface | State |
|---|---|---|---|
| fr | CMO (ADR-025 safety control, CMO approval) | `safety-lexicons`: emergency detection keyword lists, wholly T3 | UNVERIFIED, not approved |
| es | native clinical reviewer | same | UNVERIFIED, not approved |

Until approved, fr/es users get no machine-translated emergency keyword list. The product emergency wording stays in the approved source language.

## 6. WhatsApp and notification template review items

| # | Item | Where | State |
|---|---|---|---|
| 1 | WhatsApp template bodies for fr/es: Meta approval is a vendor step; nothing is submitted from the product | marketplace `ContentTranslation.vendorStatus` (`VENDOR_APPROVAL_PENDING`, `VENDOR_APPROVED`, `VENDOR_REJECTED`) | `VENDOR_APPROVAL_PENDING`; a human records APPROVED |
| 2 | Lab operational message templates (report export, OTP, collection reminder, SLA alert, password reset): 5 templates have fr and es drafts | `apps/api/src/adapters/message-templates.ts` in the lab repo | MACHINE_DRAFT; review the 5 |
| 3 | Lab clinical, financial and safety templates (report delivery and correction, result ready, critical alerts, recollection, safety prompts, invoices, receipts, payment links): deliberately **not** translated; recipients get English and the provider is told it is English | same file | held, NEEDS_NATIVE_REVIEW |
| 4 | Marketplace content/CMS/templates translations (fr/es rows) | `ContentTranslation` table and CMS | MACHINE_DRAFT; template rows VENDOR_APPROVAL_PENDING |
| 5 | Pay and receipt thermal templates (Clinic) | `apps/api/src/billing-platform/thermal-templates.ts` | financial, held |
| 6 | Patient identity invite templates (Clinic) | `apps/api/src/patient-identity/invite-templates.ts` | not counted; UNVERIFIED whether fr/es exist |
| 7 | Mobile iOS usage strings: camera and microphone (privacy claims, T3) | marketplace `apps/mobile/src/i18n/infoplist/{fr,es}.json`, status in `review-status.json` | 2 of 3 strings NEEDS_NATIVE_REVIEW, photo library MACHINE_DRAFT |

## 7. Sources read (origin/main, 22 Dec 2026; re-verified 23 Dec 2026)

| Repo | Revision |
|---|---|
| `mshall/kiorly-clinic` | `c1e5f68d` |
| `mshall/kiorly-marketplace` | `a0753ac5` |
| `mshall/kiorly-radiology` | `08eeb439` |
| `mshall/kiorly-dental` | `fb133b01` |
| `mshall/kiorly-account` | `c095060c` |
| `mshall/kiorly-lab` (local `kfb-lab`) | `adb6314f` |
| `mshall/kiorly-pharmacy` (local `kfb-pharmacy`) | `a058697a` |
| `mshall/kiorly-workspace` | `_docs/i18n-fr-es/critical-keys.json`, `CONTRACT.md` (read via API, `main`) |

Denominator note: this pack covers the 7 listed product repos. The provider repo (`kiorly-provider-services`) catalogue inventory belongs to plan row 2 and is out of scope here.

### 7.1 Re-verification, 23 Dec 2026 (against the 23 Dec architecture update)

| Check | Result | Label |
|---|---|---|
| Flag definitions still `LAUNCH_LOCKED`, gate `PLATFORM-LANGUAGE-ROLLOUT` still assigned to both flags | 2 of 2 flags unchanged in `kiorly-backend-components` | BUILT |
| Held counts per product | unchanged on all 6 re-read surfaces (Clinic 947, pharmacy 626, mobile 526, ops 2,090, radiology 93, dental 120, Passport 51 per locale); only totals moved (Clinic web 6,812 to 6,819, radiology 1,259 to 1,265) | BUILT / UNVERIFIED as labelled in the queue |
| Marketplace and provider are separate services | provider-owned public pages (provider sites, SEO) read `SITE_SERVED_LOCALES` in their own service; setting it for TEST means checking which service owns each route before probing (plan row 4) | BUILT (route ownership); live value UNVERIFIED |
| One physical TEST database for all services | does not affect these flags: they live in the control-plane flag tables and snapshots; per-service data isolation must not be assumed (AH-C2) | UNVERIFIED |
| Gate and flags | not recorded, not touched; the single founder action in section 2A is unchanged | BLOCKED (founder) |
