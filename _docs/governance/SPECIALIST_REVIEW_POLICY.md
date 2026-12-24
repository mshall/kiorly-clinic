# Specialist review policy (healthcare, financial, legal): ongoing engineering governance rule

- Source: founder directive 24 Dec 2026. Standing rule until the founder supersedes it. Version 1.0.
- Applies to every agent (Claude, DeepSeek, any other) on every Kiorly repo. Related: `GLOBAL_AGENT_OPERATING_POLICY.md`, `FOUNDER_DECISION_GOVERNANCE.md`.

## 1. Plugin availability (checked 24 Dec 2026 from the Claude Code coordinator session)
| Plugin | Evidence | State |
|---|---|---|
| Anthropic Healthcare | not in `ListPlugins` (account list is empty), not in `~/.claude/plugins/installed_plugins.json`, no skill with that name in the session skill list | UNVERIFIED, not available in this session |
| Anthropic Financial Services | same three checks | UNVERIFIED, not available in this session |
| Anthropic Legal | same three checks | UNVERIFIED, not available in this session |

| Anthropic Life Sciences (`anthropics/life-sciences`, public repo, last push 22 Dec 2026) | marketplace not registered in `~/.claude/plugins/known_marketplaces.json` (only two marketplaces), no cache folder, no skills in the session list | repo exists; marketplace registration and installed skills UNVERIFIED in this session |

Likely cause: the plugins were installed in another Claude surface (desktop chat or Cowork, or enabled only for the account's web sessions) and are not enabled in Claude Code sessions. Founder action if they should be usable here: enable them for Claude Code (`/plugin`), then ask the coordinator to re-run the check. Until then no agent may claim plugin access; skill names, connectors and limits cannot be listed because nothing could be read. Locally enabled partial substitutes (advisory only, US/EU oriented, not jurisdiction-complete): `ra-qm-skills:gdpr-dsgvo-expert`, `ra-qm-skills:mdr-745-specialist`, `ra-qm-skills:dora-readiness`, `c-level-skills:general-counsel-advisor`, `finance-skills:financial-analyst`.

## 2. How the rule works
1. Specialist skills are used only when their documented capability matches the task. Never load a plugin by default, never for unrelated work.
2. Plugins are advisory development aids. They are never a runtime dependency of any Kiorly product, never a required CI step, and never a substitute for qualified clinical, legal or financial review.
3. An agent without the plugin follows sections 4 to 6 below as engineering requirements and acceptance criteria, and says "plugin not used" instead of implying access.
4. No actual patient records, financial credentials, confidential contracts or production secrets go to any external connector. Synthetic or properly anonymised data only. No production integrations, no purchases.
5. No extra CI weight or tokens without a measurable quality gain; reusable rules live in this repo as documents and, where cheap, as existing test fixtures.
6. Findings that touch a launch gate go to the gap register (section 7) with an owner; legal and clinical conclusions are marked "needs qualified review".

### 2a. Life Sciences addendum (founder, 24 Dec 2026)
- Use selectively for: scientific research planning, clinical evidence evaluation, AI validation methodology, clinical outcomes measurement, research feasibility and risk, future Digital Twin validation, future Aesthetics scientific validation. Combine with Healthcare when designing clinical evaluation methods; do not duplicate a capability Healthcare already provides (check the Healthcare skill list first once it is readable).
- Never for unrelated engineering, CI/CD or infrastructure tasks. No new research workstream and no Aesthetics work until the agreed priorities are complete. No runtime dependency, no real patient data, no extra token use without a quality gain.
- Until the marketplace is registered and its skills listed, agents follow section 4 (AI evaluation bullet) and mark life-sciences guidance "plugin not used".

## 3. Jurisdiction rule (legal)
Priority: Egypt, then Saudi Arabia, UAE, other GCC, MENA, later EU. Never assume a US rule (for example HIPAA) applies elsewhere, and never assume an EU rule applies to Egypt or the GCC without checking. Every legal finding names its jurisdiction and its source; anything not read from a primary source is UNVERIFIED. Starting points to verify with local counsel (not conclusions): Egypt Personal Data Protection Law 151/2020 and its executive regulation; Saudi PDPL and SDAIA rules; UAE federal PDPL (Decree-Law 45/2021) plus emirate health-data rules; cross-border transfer conditions in each.

## 4. Healthcare engineering requirements (checklist for agents without the plugin)
- Interoperability: map clinical objects to FHIR resources (Patient, Practitioner, Encounter, Observation, MedicationRequest, DiagnosticReport, Consent, Provenance) and keep the mapping in one shared place; do not invent parallel shapes.
- Terminology and coding: coded fields carry system plus code plus display (for example SNOMED CT, LOINC, ICD-10, ATC or RxNorm where the market uses them); free text never replaces a required code; units use UCUM.
- Medication: dose, route, frequency, duration and quantity are structured; allergy and interaction checks are explicit decisions, never silent defaults; no automatic substitution.
- Consent and provenance: every shared clinical datum records who, when, source system and the consent it relied on; revocation stops new sharing and is auditable; data minimisation on every port (see the pharmacy `patientRef` note).
- Migration and extraction: lossless mapping reports, rejected-row counts, no silent truncation, synthetic fixtures only.
- AI evaluation: clinical AI output is labelled decision support, evaluated on synthetic or anonymised sets with a recorded rubric before any pilot use.

## 5. Financial engineering requirements
- Money is integer minor units plus an ISO 4217 currency; no floating point; one documented rounding mode and one place where it is applied; cross-currency amounts keep the rate and its source.
- One payment authority per payment: intents, links, payer association, status, settlement, refunds and chargebacks are owned by the Pay owner (see `AH-C1_PAYMENT_AUTHORITY_DESIGN_2026-12-24.md`); every write path is idempotent with a key that includes the payer; unknown state fails closed and is reconciled, never guessed.
- Ledger discipline: every money movement posts balanced entries; refunds cannot exceed captured amounts; chargebacks and partial refunds are first-class states; settlements and commissions are derived from ledger entries, never recomputed from presentation data.
- Reconciliation: a scheduled job compares provider, ledger and product records and alarms on drift (existing pay metrics alarm is the pattern).
- Subscriptions, invoices, wallets and top-ups: state machines with explicit terminal states, proration rules written down, tax and fee lines separate, nothing deleted (void or reverse instead).
- Duplicate prevention: concurrency tests for repeated, parallel and retried requests are mandatory acceptance criteria (see the AH-C1 E2E matrix).

## 6. Legal and privacy engineering requirements
- Consent, revocation, retention, deletion and export are product features with tests, not documents only; revocation targets follow the Provider Sites design (60 s content, 10 s consent).
- Data inventory per product (what, where, which jurisdiction, which processor); no cross-border processing outside the approved regions without a recorded transfer basis.
- Third-party and vendor use (including AI providers) is listed with the data class each one sees; none receives patient-identifiable data unless the agreement and region allow it.
- Terms, privacy notices and provider or marketplace agreements are drafts for counsel; agents do not publish legal text.
- Licensing: third-party assets and code keep their licence records; no copying of licensed assets into public repos.

## 7. Comprehensive audit (planned, starts at a stable milestone)
Trigger: after product separation and the P0 hardening items reach a stable milestone (tracked as `AH-S1`, status PLANNED, owner claude with deepseek as independent reviewer; it does not interrupt current work, and Growth and Aesthetics stay out of scope). Three audits reuse existing evidence first (W78, W82, W103, W105, W107 documents, `AH-C2`, `AH-C4`, `AH-C6`): healthcare standards and interoperability, financial integrity and accounting, legal, privacy and regulatory readiness. Output: one gap register with columns: product and repository, finding and evidence, severity and launch impact, jurisdiction, remediation, responsible agent, acceptance criteria, verification status. Public repo rule: findings with security or legal sensitivity go to the private findings folder and are cited by id only.
