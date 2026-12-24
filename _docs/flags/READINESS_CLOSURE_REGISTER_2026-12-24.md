# Readiness closure register: onboarding flags (founder decision, 24 Dec 2026)

Evidence labels: CODE-READ (provider-services and marketplace `origin/main`, read-only), UNVERIFIED (anything not run), OPEN (not started). This file is a register and work breakdown. It deploys nothing, edits no other repo and activates no flag. Owners named "coordinator to assign" are placeholders: this session cannot assign other agents.

## 1. Decisions recorded (founder, 24 Dec 2026)

| # | Decision | Execution state |
|---|---|---|
| 1 | Passport flags `clinic.passport_signin_v1`, `_identity_v1`, `_consent_v1` stay in the merged unmanaged unlock (#423, #471); MFA, step-up, authorization, privacy, security untouched | Nothing to do; confirmed unchanged |
| 2 | `kiorly.provider_applicant_portal`: enable in TEST, deploy code to LIVE under its protected state, close readiness gaps as P0 engineering | OPEN: tables below |
| 3 | `kiorly.onboarding_document_intelligence`: enable in TEST in explicitly labelled FIXTURE mode, deploy to LIVE with unqualified processing unavailable, build a provider-agnostic production architecture | OPEN: section 4 |
| 4 | `kiorly.onboarding_ai_consultant` keeps its own AI gate; the portal never activates it implicitly | Guard to add: section 5 |
| 5 | French and Spanish: sequencing only, not a deferral; chain tracked | Section 6 |
| 6 | Standing directive: deploy all qualified changes to TEST and LIVE; a locked flag is not a reason to withhold compatible code | Section 7 |

## 2. Where the code lives (CODE-READ)

Applicant portal and document intelligence code is in `kiorly-provider-services`: `apps/api/src/applicant-portal/` (service, controller, consultant), `provider-applications/`, `partner-onboarding/` (`:id/document-intelligence` route, fixture advice stored on `readiness.documents`), `onboarding-import/` (scan and sniff library). The web page is in marketplace `apps/web/src/features/provider-application/ApplyPage.tsx` behind `<FeatureGate flag="kiorly.provider_applicant_portal">`. Flag definitions are in backend-components `src/control-plane/flag-catalogue.ts` (lines for both flags and `kiorly.onboarding_ai_consultant`, which lists the portal as `dependsOn`). Contracts hold the flag mirror.

Enabling a flag in TEST: "enabled" means the lock removed or gate evidence recorded by the founder with MFA step-up in the Control Center; no agent records gate evidence. The engineering route is the catalogue change in note `flags-lift-lock-notes-onboarding-2026-12-24.md` (shared notes folder) applied on TEST only by pin timing, or the founder's own gate record on TEST. The choice is the coordinator's; both keep LIVE protected.

## 3. `kiorly.provider_applicant_portal` readiness gates (OB-14)

Risk class for the whole flag: HIGH (public intake of personal data and documents). Accountable owner for all rows: coordinator to assign one provider-services owner; verification by a second agent.

| Gate | Blocking condition | Current state (CODE-READ) | Remediation | Acceptance criteria | Status |
|---|---|---|---|---|---|
| Arabic copy and localization review | Arabic copy of the portal not reviewed by a native reviewer | not evidenced in code; copy exists | native Arabic review of apply flow; fr/es follow the language chain (section 6) | reviewer sign-off recorded (NEEDS_HUMAN), no hardcoded English, RTL screenshots | OPEN |
| Accessibility validation | no recorded WCAG 2.2 AA result | `apps/web/e2e/apply/apply.spec.ts` exists, no a11y run found | automated axe run plus manual keyboard and screen-reader pass per `KIORLY_GLOBAL_EXPERIENCE_STANDARD.md` | zero serious axe findings, manual checklist attached | OPEN |
| Malware scanning | portal upload uses `MockMalwareScanner` (`applicant-portal.service.ts` line 45; scanner interface `MALWARE_SCANNER` in `@kiorly/platform/common/malware-scan`) | mock only | local open-source scanner (ClamAV) behind the existing `MALWARE_SCANNER` interface, fail-closed (`scanOrRefuse` already refuses on a bad or failed scan); no external provider | integration test with the EICAR test string refused and a scanner outage refusing uploads | OPEN (P0) |
| File type, size, content validation | needs verification | type sniffed from bytes (`sniff`), allowed PDF/JPEG/PNG/HEIC, declared mime must match, size checked | review limits, add decompression and page-count bounds, polyglot test | tests for spoofed extension, oversize, polyglot, zero-byte | PARTIAL (built, UNVERIFIED) |
| Secure document storage | storage backend and encryption at rest not evidenced here | `providerApplicantDocument` rows with a storage reference | confirm private bucket, KMS encryption, no public URL, signed short-lived reads | storage config evidence and a negative test for direct access | OPEN |
| Applicant authorization and data isolation | needs verification | draft access by `AuthUser`; helper access audited with `onBehalfOf` | tenant/draft isolation tests (applicant A cannot read B), enumeration-neutral errors | negative tests for cross-applicant read, write, upload | PARTIAL (UNVERIFIED) |
| Public API abuse prevention and rate limiting | portal routes not shown to use the limiter | `partner-onboarding` uses `SlidingWindowLimiter` / `PgRateLimiter` (429 `RATE_LIMITED`); not seen in `applicant-portal` | apply the same limiter to draft start, upload and status routes; body size cap | 429 tests per route, upload size cap test | OPEN (P0) |
| Consent, privacy, retention, deletion | no retention or deletion policy found in portal code | none found | written policy (counsel input NEEDS_HUMAN for wording), purge job for abandoned drafts and rejected applications, applicant withdrawal deletes documents | policy doc, purge test, withdrawal test | OPEN |
| Audit logging without sensitive data | audit exists | `applicant.*` audit rows with metadata (task key, document id, size) | verify no names, file names, or document content in audit metadata; PHI/secret scan | audit metadata test, scan clean | PARTIAL (UNVERIFIED) |
| End-to-end applicant onboarding tests | e2e exists | `apps/web/e2e/apply/apply.spec.ts`, `applicant-portal.int.spec.ts` | run both in CI on the TEST stack with the real scanner | green run id attached | PARTIAL |

Activation eligibility: TEST yes once the P0 rows (scanner, rate limit) are closed; LIVE public intake stays protected until every row is evidence-backed and the founder's activation requirements (including the MFA-gated launch gate) are satisfied.

## 4. `kiorly.onboarding_document_intelligence`

Risk class: HIGH (applicant documents, possible PHI/PDPL). Owner: coordinator to assign (provider-services owner plus the canonical AI/Compute/Media owners).

Hard rules from the decision: FIXTURE output is always labelled `FIXTURE` in API and UI and never shown as real extraction, verification or an authentic result; extraction is separate from authenticity verification and provider approval; no real applicant document to an unapproved external provider; no duplicate engine, no new paid service.

Target architecture (design only, to be confirmed with the canonical owners before code):

| Layer | Design | Reuse first |
|---|---|---|
| Port | `DocumentProcessor` interface: `quality`, `classify`, `ocr`, `extract`, each returning `{ result, confidence, engine, engineVersion, mode: FIXTURE or LOCAL or APPROVED_EXTERNAL, provenance }` | existing AI / Compute / Media / Document-processing capabilities in backend-components; search before writing anything |
| Engines | replaceable adapters: FIXTURE (today), local OCR (Tesseract with Arabic and English models, French and Spanish models are extensions), local classifier and rule-based extractors; an external adapter is possible only after a recorded approval | evaluate open-source options (Tesseract, PaddleOCR, docTR) on licence, Arabic quality and CPU cost before choosing |
| Quality | blur, skew, resolution, completeness score before OCR | |
| Review | human review and correction queue; corrections stored beside the machine value, never overwriting it | existing ops review screens |
| Provenance | every field keeps engine, version, input hash, time, reviewer | audit service |
| Residency and retention | processing in the region of the applicant's market; retention follows the portal policy (section 3) | |
| Separation | extraction results never set a task to VERIFIED: only a Kiorly person does (already the portal rule) | |

Work breakdown: (1) FIXTURE labelling audit and tests (small, first); (2) port and provenance schema (design with AI/Compute owners); (3) local OCR adapter behind the port, Arabic/English evaluation set with synthetic documents only; (4) quality and classification; (5) review and correction UI; (6) residency and retention wiring. Acceptance per step: tests plus an evaluation report with confidence calibration; no real applicant data in any test. Status: all OPEN; step 1 is the TEST enablement prerequisite.

## 5. `kiorly.onboarding_ai_consultant`

Gate unchanged (AI-FOUNDER). The portal is its `dependsOn` parent, so lifting the parent must not make the consultant effective: the catalogue class `AI` is always launch-locked (contracts rule 1.70.1), which already holds. Remediation: add a regression test in backend-components or provider-services asserting that with the portal ON and no AI gate evidence the consultant resolves OFF; keep PHI guard and human approval tests green. Status (W348, 24 Dec): the guard is covered by an integration test (portal ON, consultant gate absent, consultant OFF whatever the applicant sends) in provider-services PR 137, together with explicit AI consent, a confidence gate with a human-review pointer, four-language locale (ar/en/fr/es), a text-free audit row and cross-applicant isolation tests; the UI side is marketplace PR 543. Remaining AI gate and counsel approval stay human. Continue qualifying the underlying functionality; no gate weakening.

## 6. French and Spanish chain (sequencing, tracked)

| Step | Repo | Owner | Depends on | Window | Status |
|---|---|---|---|---|---|
| 1. Native French and Spanish review of critical copy (NEEDS_HUMAN) | Clinic gate pack (PR #414 done), contracts | fr-es-gate-pack session and founder | reviewers | schedule with founder | OPEN |
| 2. contracts minor: `platform.i18n_fr/_es` class Module, not launch-locked, regenerate, tests | contracts | contracts owner (coordinator to assign) | step 1 evidence | after current contracts releases settle | OPEN |
| 3. backend-components: catalogue, gate record, sync spec | backend-components | its owner | step 2 | one window, no parallel CI storms | OPEN |
| 4. consumer pin bumps and additive `UPDATE FlagDefinition` migration | marketplace, Clinic, provider-services, others | each repo owner | step 3 | TEST first, then LIVE per section 7 | OPEN |
| 5. TEST verification then LIVE deploy | all | deploy owner | step 4 | shared deploy window | OPEN |

Detail: `FLAG_PATCH_DESCRIPTIONS_2026-12-24.md` part (b). Not started in this session by instruction; the coordinator sets the execution window.

## 7. Deployment status model (standing directive)

Seven separate statuses are tracked per feature, never merged: code implemented, CI validated, merged, TEST deployed, TEST verified, LIVE deployed, public activation (and clinical or commercial authorization as its own field). A locked flag does not block deploying compatible code to LIVE; the launch guard, migration and rollback gates, MFA-gated flags and G01-G20 are unchanged and founder-only, and the Clinic launch guard still refuses LIVE targets until the coordinator authorizes it.

| Feature | Code | CI | Merged | TEST deployed | TEST verified | LIVE deployed | Public activation |
|---|---|---|---|---|---|---|---|
| Applicant portal | built (CODE-READ) | UNVERIFIED | merged (in provider-services main) | UNVERIFIED | no | UNVERIFIED | locked |
| Document intelligence (FIXTURE) | built (fixture) | UNVERIFIED | merged | UNVERIFIED | no | UNVERIFIED | locked |
| Document intelligence (production architecture) | not started | n/a | n/a | n/a | n/a | n/a | locked |
| Onboarding AI consultant | built (CODE-READ) | UNVERIFIED | merged | UNVERIFIED | no | UNVERIFIED | AI-gated |

## 8. Escalations (only genuine founder, legal, clinical, commercial or external-account items)

1. Native French and Spanish reviewers (external people).
2. Counsel wording for applicant consent, retention and deletion (legal).
3. Approval of any external document-processing provider (none proposed; local-first).
4. Founder's MFA gate record or LIVE public activation of the portal (protected, never by an agent).

Everything else in sections 3 to 6 is engineering and proceeds without further approval once owners are assigned. Work distribution between Claude, DeepSeek and specialists is the coordinator's; this register is the shared task list.
