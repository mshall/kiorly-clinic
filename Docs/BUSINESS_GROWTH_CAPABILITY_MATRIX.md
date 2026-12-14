# Business Growth capability matrix (Kiorly for Business)

Status: **Phase 0 discovery** (documentation only). Evidence labels: paths verified in-repo as of this branch; maturity is as-built, not aspirational.

Sources: master commercial ecosystem prompt (35 capabilities) · discovery against `apps/api`, `apps/web`, `Docs/`, `_docs/` · [BUSINESS_GROWTH_ARCHITECTURE.md](./BUSINESS_GROWTH_ARCHITECTURE.md) · [KIORLY_SWITCH.md](./KIORLY_SWITCH.md).

Maturity values (mandatory set):

- Complete and reusable
- Existing but incomplete
- Existing but requiring enterprise enhancements
- Missing
- Duplicate
- Blocked

Ownership shorthand:

- **BG** = new Nest module `business-growth`
- **SR** = extend `sales-reps`
- **ON** = extend `onboarding` / imports
- **OD** = extend `ops-depth`
- **GR** = extend `growth`
- **MKT** = markets / commercial config / platform admin
- **STG** = staging / sales kit
- **WEB** = public web marketing surfaces

Production readiness notes use honest gates (feature flag OFF, needs legal, NH-* human items, deploy risk).

---

## Summary counts

| Maturity | Count (approx.) |
|----------|-----------------|
| Complete and reusable | 5 |
| Existing but incomplete | 10 |
| Existing but requiring enterprise enhancements | 8 |
| Missing | 11 |
| Duplicate | 0 (patient CRM is adjacent, not duplicate of provider CRM) |
| Blocked | 1 (parts of regulated marketing / residency) |

---

## Capability matrix

### 1. Provider Acquisition CRM

| Field | Content |
|-------|---------|
| **Existing implementation** | Adjacent only: `SalesRep` + `/rep` (`apps/api/src/sales-reps/`, ON-07); PA-05 `GET /admin/platform/growth` (`platform-growth.service.ts`). **No** Lead / Opportunity models. Patient CRM (`apps/api/src/patient-crm/`, `clinic.patient_crm_v1`) is **not** this capability. |
| **Maturity** | Missing |
| **Gaps** | Lead capture UI, account ownership, activity timeline, sales CRM UI, org-scoped roles |
| **Ownership** | **BG** (new); SR for rep-facing entry points |
| **Acceptance criteria** | • Org leads/accounts CRUD behind `clinic.business_growth_v1` OFF by default<br>• CRM APIs never return patient PHI<br>• Audit on create/update/stage change |
| **Production readiness** | Flag OFF; no production enablement until Phase 1 + security review |

### 2. Lead Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Connect interest fields / wizard (`Docs/KIORLY_CONNECT_WIZARD.md`); B2B company referral rows (`ProviderB2BReferral`, `apps/api/src/growth/b2b/`) — tracking only. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Unified lead entity, sources taxonomy, assignment, SLA timers |
| **Ownership** | **BG**; GR for inbound B2B referral → lead |
| **Acceptance criteria** | • Lead source + stage required<br>• Duplicate detection by phone/org name rules<br>• Conversion to tenant/opportunity recorded |
| **Production readiness** | Flag OFF |

### 3. Lead Scoring and Qualification

| Field | Content |
|-------|---------|
| **Existing implementation** | None for provider acquisition. Segmentation ideas only in master prompt. |
| **Maturity** | Missing |
| **Gaps** | Score model, qualification checklist, disqualify reasons |
| **Ownership** | **BG** |
| **Acceptance criteria** | • Configurable score inputs from market pack / commercialConfig<br>• Score visible on lead; changes audited<br>• No fabricated uplift claims in UI copy |
| **Production readiness** | Flag OFF; scoring weights need GTM owner |

### 4. Territory Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Market/city on tenants; no sales territory graph. `packages/field-visit` is clinical home visits, not sales territories. |
| **Maturity** | Missing |
| **Gaps** | Territory entities, rep coverage, conflict rules, geo expansion views |
| **Ownership** | **BG**; SR for assignment UI |
| **Acceptance criteria** | • Territory CRUD + rep assignment<br>• Lead inherits territory from geo rules<br>• Platform admin can reassign with audit |
| **Production readiness** | Flag OFF |

### 5. Field Sales Management

| Field | Content |
|-------|---------|
| **Existing implementation** | ON-07 field reps: create `PENDING_OWNER` tenants, portfolio, commission (`Docs/ONBOARDING.md`, `sales-reps.service.ts`). |
| **Maturity** | Existing but incomplete |
| **Gaps** | Visit plans, call notes, route planning, CRM opportunity sync |
| **Ownership** | **SR** + **BG** |
| **Acceptance criteria** | • Field activities link to BG leads<br>• Existing OTP/owner confirm flow unchanged<br>• NH-006 templates still human-gated |
| **Production readiness** | Core ON-07 shipped; CRM extensions flag OFF; welcome OTP sender NH-006 |

### 6. Inside Sales Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Same rep APIs; no inside-sales queue or dialer integration. |
| **Maturity** | Missing |
| **Gaps** | Queue, callback SLAs, script prompts (see playbook), workload balancing |
| **Ownership** | **BG** + **SR** |
| **Acceptance criteria** | • Inside-sales queue filtered by territory/stage<br>• Disposition codes recorded<br>• No PHI in scripts or notes defaults |
| **Production readiness** | Flag OFF |

### 7. Sales Representative Portal

| Field | Content |
|-------|---------|
| **Existing implementation** | `/rep` mobile console; `GET /rep/me` QR signup; portfolio; commission; ROI (`Docs/SALES_KIT.md`). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Pipeline board, Switch project status, partner leads, offline resilience |
| **Ownership** | **SR** (extend); surface BG data |
| **Acceptance criteria** | • Rep sees only assigned portfolio + territories<br>• AR/EN parity for new strings<br>• Existing demo login path preserved in non-prod |
| **Production readiness** | Portal live for ON-07; enterprise CRM views flag OFF |

### 8. Sales Pipeline Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Tenant status `PENDING_OWNER` → ACTIVE; onboarding steps — not a sales pipeline. |
| **Maturity** | Missing |
| **Gaps** | Opportunity stages, probability, forecast, won/lost reasons |
| **Ownership** | **BG** |
| **Acceptance criteria** | • Configurable stages per market<br>• Stage transitions audited<br>• Won creates/links tenant without double-provision |
| **Production readiness** | Flag OFF |

### 9. Sales Commission Engine

| Field | Content |
|-------|---------|
| **Existing implementation** | Rep retained SaaS commission (`commercialConfig.salesRep`, `/rep/commission`). Marketplace commission engine is **provider↔Kiorly fees**, not sales-rep CRM commission (`Docs/KIORLY_COMMISSION_CHARGES.md`). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Payout workflow, multi-product commissions, clawbacks UI, partner/ambassador splits |
| **Ownership** | **SR** + **MKT**; BG for partner splits |
| **Acceptance criteria** | • Rep commission remains market-config driven<br>• New split types audited + idempotent<br>• No double-pay on replay |
| **Production readiness** | Report-only today; payouts need finance process (NH-006 adjacent) |

### 10. Partner and Distributor Management

| Field | Content |
|-------|---------|
| **Existing implementation** | `ProviderB2BReferral` tracking (`Docs/GROWTH.md`). **BG** `BgPartner` + `POST/GET /business-growth/partners` + SPA `/rep/partners` (platform create; sales/platform list). Flag `clinic.business_growth_v1` OFF. Depth label: **BUILT** (portal scaffold complete; fee-share still gated). |
| **Maturity** | Existing but incomplete |
| **Gaps** | Partner user login, contracts UI, deal inventory depth, fee-share (counsel-gated) |
| **Ownership** | **BG**; GR for inbound referral bridge |
| **Acceptance criteria** | • Partner org + users without PHI<br>• Lead attribution to partner code<br>• Fee-share disabled until legal sign-off |
| **Production readiness** | Flag OFF; rewards **needs legal** |

### 11. Provider Referral Engine

| Field | Content |
|-------|---------|
| **Existing implementation** | CR-09 `ReferralCode` / `Referral` clinic→clinic credits (`apps/api/src/growth/`, `clinic.referral_rewards`). Provider marketing links are patient acquisition, not B2B referral. |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Cross-vertical referral, partner-tier rules, Switch referral offers |
| **Ownership** | **GR** (extend); BG for sales-sourced referrals |
| **Acceptance criteria** | • Existing CR-09 fraud guards preserved<br>• New referral types use same credit path or explicit none<br>• Marketplace independence messaging clear |
| **Production readiness** | CR-09 production-capable under flag/config; enterprise tiers flag OFF |

### 12. Ambassador Management

| Field | Content |
|-------|---------|
| **Existing implementation** | None. |
| **Maturity** | Missing |
| **Gaps** | Ambassador enroll, content kit, attribution, rewards |
| **Ownership** | **BG** |
| **Acceptance criteria** | • Ambassador codes distinct from SalesRep codes<br>• Public claims reviewable (content-guard style)<br>• Rewards off until legal |
| **Production readiness** | Missing; **needs legal** for incentives |

### 13. Campaign Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Patient `RecallCampaign`; provider social templates (`growth/provider-marketing/`); MessagingHub adapter (`clinic.comms_via_hub` OFF). No B2B campaign builder. |
| **Maturity** | Existing but incomplete |
| **Gaps** | B2B nurture campaigns tied to leads, channel governance, AR/EN templates approval |
| **Ownership** | **BG** orchestration; reuse messaging hub when ON |
| **Acceptance criteria** | • Campaign never sends PHI<br>• Template keys human-approved before live Meta/WhatsApp<br>• Opt-out respected |
| **Production readiness** | Hub OFF; Meta templates **needs human**; regulated marketing **Blocked** until counsel |

### 14. Promotion and Offer Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Provider-sponsored promotions + credit (`Docs/GROWTH.md`, `/promotions`, `/credit`); trials/cohorts (`Docs/TRIAL_ENGINE.md`, commercialConfig). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Sales-facing Switch offers, migration pricing packages, proposal objects |
| **Ownership** | **MKT** + **BG** for sales offers |
| **Acceptance criteria** | • Offers reference commercialConfig / plan prices — no hard-coded Egypt amounts in code<br>• Transparent Marketplace fee wording<br>• Audit on offer attach to opportunity |
| **Production readiness** | Provider promos shipped; sales offer objects flag OFF |

### 15. Demo Environment Management

| Field | Content |
|-------|---------|
| **Existing implementation** | QA-06 pilots + GT-05 `POST /admin/platform/demo/reset`, `npm run demo:reset`, `apps/api/src/staging/` (`Docs/QA_STAGING.md`, `Docs/SALES_KIT.md`). |
| **Maturity** | Complete and reusable |
| **Gaps** | Richer vertical demo packs; live WhatsApp realism NH-gated |
| **Ownership** | **STG** |
| **Acceptance criteria** | • Reset &lt; 60s for pilot tiers<br>• Never pointed at Dr Ahmed / production PHI tenants<br>• ALLOW_DEMO_RESET guardrails preserved |
| **Production readiness** | Staging/pilot tooling ready; production host requires explicit allow |

### 16. Business ROI Calculator

| Field | Content |
|-------|---------|
| **Existing implementation** | `staging/sales-roi.ts` → `POST /rep/roi`, `POST /admin/platform/sales/roi`; marketing Kiorly-free calculator on `/marketing` `/pricing`. |
| **Maturity** | Complete and reusable |
| **Gaps** | Persist ROI snapshot on opportunity; vertical-specific models |
| **Ownership** | **STG** / **SR**; BG to attach snapshots |
| **Acceptance criteria** | • Calculator remains free/transparent<br>• No unsupported savings guarantees in copy<br>• Optional link from opportunity when CRM exists |
| **Production readiness** | Shipped |

### 17. Competitive Intelligence

| Field | Content |
|-------|---------|
| **Existing implementation** | Manual docs e.g. `Docs/EG_LAUNCH_PRICING.md` competitor notes. No productized CI engine. |
| **Maturity** | Missing |
| **Gaps** | Competitor catalogue, feature parity checklist, lawful sources only |
| **Ownership** | **BG** |
| **Acceptance criteria** | • Entries cite source type (public web / provider report)<br>• No scraped credentials or reverse engineering<br>• Parity gaps never claim unshipped features as live |
| **Production readiness** | Flag OFF |

### 18. Digital Contract Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Signup legal acceptance; subscription terms; no end-to-end e-sign contract vault for sales proposals. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Proposal PDF, e-sign, versioned MSA/DPA attachments, renewal packets |
| **Ownership** | **BG** + legal templates |
| **Acceptance criteria** | • Contract versions immutable after signature<br>• Marketplace addenda optional and explicit<br>• EG e-contract rules **needs legal** |
| **Production readiness** | **Blocked** / needs legal before production e-sign claims |

### 19. Provider Onboarding

| Field | Content |
|-------|---------|
| **Existing implementation** | `OnboardingProgress`, `/onboarding`, sample data ON-08, wave-3 engine flagged (`Docs/ONBOARDING.md`, `WAVE3_CLINIC_ONBOARDING.md`). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Switch-linked onboarding paths; academy hooks; full wave-3 enablement |
| **Ownership** | **ON** |
| **Acceptance criteria** | • Checklist resumable/skippable preserved<br>• Activation timestamp drives PA-05<br>• Wave-3 flags stay launch-locked until founder gate |
| **Production readiness** | Core ON-04 live; wave-3 flags OFF |

### 20. Provider Verification

| Field | Content |
|-------|---------|
| **Existing implementation** | `ClinicianVerification` (`Docs/CLINICIAN_VERIFICATION.md`); growth verification update requests; platform queue. |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Live government registry integrations (human-gated); richer org-level verification |
| **Ownership** | **ON** / verification modules |
| **Acceptance criteria** | • Encrypted national ID at rest preserved<br>• Reject reason codes templated<br>• No fake “government verified” badge without registry |
| **Production readiness** | Workflow live; registry connectors **needs human** / legal |

### 21. Universal Legacy Data Migration Engine

| Field | Content |
|-------|---------|
| **Existing implementation** | ON-05 `ImportJob` CSV/XLSX (`onboarding/imports/`); `OpsMigrationJob` (`ops-depth/`); org import receiver flag OFF. **No** Kiorly Switch product packaging. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Connector registry, multi-source adapters, visual mapping, Switch UX — see [KIORLY_SWITCH.md](./KIORLY_SWITCH.md) |
| **Ownership** | **OD** + **ON** + Switch façade in **BG** |
| **Acceptance criteria** | • Extends ImportJob/OpsMigrationJob — no third importer<br>• Idempotent commit + audit<br>• Lawful-access connector policy enforced |
| **Production readiness** | CSV path mature; Switch flag OFF; ops-depth writes gated |

### 22. Data Reconciliation Engine

| Field | Content |
|-------|---------|
| **Existing implementation** | Import preview/error CSV; ops-depth migration cores; financial daily-close reconcile (ops). No Switch reconciliation reports product. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Count/coverage/financial/clinical relationship reports; provider-facing reconciliation pack |
| **Ownership** | **OD** + **BG** Switch |
| **Acceptance criteria** | • Critical failures block “migration success”<br>• Reports tenant-scoped<br>• Synthetic-data tests cover AR/EN encoding |
| **Production readiness** | Flag OFF for Switch reports |

### 23. Migration Project Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Job lists under `/ops-depth`; no full lifecycle stages 1–10 UI. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Project state machine, specialist portal, SLA, cost tracking |
| **Ownership** | **BG** (Switch) + **OD** |
| **Acceptance criteria** | • Stages 1–10 represented ([KIORLY_SWITCH.md](./KIORLY_SWITCH.md))<br>• Provider sees own status only<br>• Cutover requires explicit sign-off |
| **Production readiness** | Flag OFF |

### 24. Provider Training and Academy

| Field | Content |
|-------|---------|
| **Existing implementation** | Help centre / docs portal (`Docs/HELP_CENTRE.md`, `apps/docs`); no Academy LMS. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Curriculum, certifications (honest), progress, AR-first courses |
| **Ownership** | **BG** content + docs; not a new microservice |
| **Acceptance criteria** | • AR and EN courses<br>• No fabricated accreditation<br>• Links from onboarding checklist |
| **Production readiness** | Docs live; Academy product Missing → incomplete scaffold later |

### 25. Customer Success Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Activation + PA-05 metrics. **BG** `BgCustomerSuccessAccount` + `GET/POST /business-growth/customer-success` + SPA `/rep/cs` (platform health upsert + band list; status counts for sales). Flag OFF. Depth label: **BUILT** (console scaffold; playbooks/QBR still Missing). |
| **Maturity** | Existing but incomplete |
| **Gaps** | Account plans, playbooks, CSM assignment UI, QBR notes (non-PHI) |
| **Ownership** | **BG** |
| **Acceptance criteria** | • CSM views org health + commercial signals only<br>• Tasks/playbooks versioned<br>• PHI excluded |
| **Production readiness** | Flag OFF |

### 26. Customer Health Scoring

| Field | Content |
|-------|---------|
| **Existing implementation** | `scoreCustomerHealth` core + upsert API + `/rep/cs` form/list. Inputs also from activation/subscription/PA-05. Depth label: **SCAFFOLD**→**BUILT** for score+bands UI; alerting still Missing. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Automated alerting, market-configurable thresholds UI, richer explainability |
| **Ownership** | **BG**; inputs from **MKT**/PA-05 |
| **Acceptance criteria** | • Score from documented factors<br>• Explainability in UI<br>• Alert thresholds market-configurable |
| **Production readiness** | Flag OFF |

### 27. Customer Support Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Help centre, needs-human docs, ops runbooks (`Docs/runbooks/`). No unified support ticket product in Clinic. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Ticket SLA, Switch hypercare queue, escalation matrix productization |
| **Ownership** | **BG** for hypercare linkage; support tooling may stay external |
| **Acceptance criteria** | • Hypercare tickets link to Switch project id<br>• Severity taxonomy documented<br>• No PHI in default ticket fields |
| **Production readiness** | Process docs first; tooling TBD |

### 28. Subscription Renewal Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Subscription policy maker-checker, auto-renew, dunning (`Docs/PLANS_AND_PRICING.md`, `Docs/DUNNING.md`, commercialConfig). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | CS-driven renewal playbooks, expansion quotes tied to CRM |
| **Ownership** | **MKT**; BG for playbook overlay |
| **Acceptance criteria** | • Existing maker-checker preserved<br>• Renewal outreach uses approved templates<br>• Expansion does not force Marketplace |
| **Production readiness** | Core renewals live; CRM overlay flag OFF |

### 29. Retention and Churn Prevention

| Field | Content |
|-------|---------|
| **Existing implementation** | Dunning, Lite downgrade paths, PA-05 churn-ish metrics. `/quality/retention` is **legal** retention (CM09), not CS. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Save offers, win-back campaigns, health-triggered plays |
| **Ownership** | **BG** + **MKT** |
| **Acceptance criteria** | • Risk list from health score<br>• Save offer commercial rules audited<br>• No dark patterns in AR/EN copy |
| **Production readiness** | Flag OFF for automated save plays |

### 30. Account Expansion Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Seats, plans, modules, enterprise org flags (partial). Land-and-expand described in docs/prompt only. |
| **Maturity** | Existing but incomplete |
| **Gaps** | Expansion opportunities, module attach wizard from CS, multi-branch playbooks |
| **Ownership** | **BG** + billing/entitlements |
| **Acceptance criteria** | • Expansion opp linked to org<br>• Entitlement checks via existing plan matrix<br>• Audit money-affecting changes |
| **Production readiness** | Entitlements live; expansion CRM flag OFF |

### 31. Product-Led Growth

| Field | Content |
|-------|---------|
| **Existing implementation** | Free provider marketing tools, public calculators, trials, founding cohorts. |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Unified PLG funnel into BG leads; Switch self-serve assessment |
| **Ownership** | **GR** + **WEB** + **BG** |
| **Acceptance criteria** | • Free tools remain Marketplace-optional<br>• PLG events attribute to acquisition source<br>• Assessment does not ingest PHI without legal basis |
| **Production readiness** | Tools live; lead bridge flag OFF |

### 32. Acquisition Attribution

| Field | Content |
|-------|---------|
| **Existing implementation** | `salesRepCode` on tenant/subscription; booking acquisition / provider links (`Docs/BOOKING_ATTRIBUTION.md`, growth links); CR-09 referral attribution. |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Unified multi-touch for **provider** acquisition (not patient booking) |
| **Ownership** | **BG** + **SR** + **GR** |
| **Acceptance criteria** | • First/last/rep/partner codes stored on opportunity<br>• PA-05 can group by acquisition channel<br>• No patient-level PHI in provider attribution |
| **Production readiness** | Rep + referral live; multi-touch flag OFF |

### 33. Commercial Analytics

| Field | Content |
|-------|---------|
| **Existing implementation** | PA-05 platform growth analytics (`Docs/PLATFORM_MARKETS_AND_INSIGHTS.md`). |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Pipeline forecast, Switch funnel, CS health aggregates, partner ROI |
| **Ownership** | **MKT**/admin + **BG** metrics |
| **Acceptance criteria** | • Counts reconcile to tables (existing PA-05 bar)<br>• New dashboards respect role + tenant isolation<br>• Evidence labels on exported claims |
| **Production readiness** | PA-05 live; BG dashboards flag OFF |

### 34. Geographic Expansion Intelligence

| Field | Content |
|-------|---------|
| **Existing implementation** | Market packs, cells, residency docs (`Docs/DATA_RESIDENCY_DECISION.md`). No sales geo-intel product. |
| **Maturity** | Missing (sales intel); platform markets Complete and reusable for config |
| **Gaps** | District opportunity heatmaps, capacity vs demand for GTM (lawful aggregates only) |
| **Ownership** | **BG** + markets |
| **Acceptance criteria** | • Uses market/cell configuration<br>• EG production residency gate respected<br>• No cross-border PHI enablement without legal |
| **Production readiness** | **Blocked** for production Path B / cross-border without counsel; analytics design OK behind flag |

### 35. Provider Growth Management

| Field | Content |
|-------|---------|
| **Existing implementation** | Provider Growth & Marketing workspace (`Docs/GROWTH.md`): links, social, recommendations, B2B company referral, credit/promotions. This is **provider-led patient/business marketing**, not Kiorly’s provider-acquisition CRM. |
| **Maturity** | Existing but requiring enterprise enhancements |
| **Gaps** | Tie recommendations to CS health; avoid dual “growth” confusion in nav/IA |
| **Ownership** | **GR** (product); **BG** for sales/CS overlays only |
| **Acceptance criteria** | • Clear IA: “Growth & Marketing” (provider) vs “Business Growth / Sales” (Kiorly GTM)<br>• Existing fee/attribution promises preserved<br>• No regression on provider-led fee removal rules |
| **Production readiness** | Provider growth largely shipped under its flags; BG overlays OFF |

---

## Depth delivery status (evidence labels)

Rows below use programme evidence labels (**BUILT** / **SCAFFOLD** / …), not the discovery maturity set above. Flag `clinic.business_growth_v1` remains **OFF**.

| Surface | Evidence label | Notes |
|---------|----------------|-------|
| Partner portal SPA `/rep/partners` | **BUILT** | List + platform `createPartner`; `GET /business-growth/partners` |
| Ambassadors list API | **BUILT** | `GET /business-growth/ambassadors` (create already existed) |
| Customer Success console `/rep/cs` | **BUILT** | Health band list + platform score form; uses status + CS APIs |
| Trust Center / Switch FAQ on `/switch` | **BUILT** | Honest scope: CSV/official export first; agent not available; marketplace optional |
| Referral attribute hardening | **BUILT** | Empty `referrerCode` rejected; code normalized; anti-self-referral documented (already present) |

---

## Explicit non-duplicates

| Topic | Why not “Duplicate” |
|-------|---------------------|
| `clinic.patient_crm_v1` | Patient lifecycle segments — different domain from provider acquisition CRM |
| Marketplace commission engine | Provider fee ledger ≠ sales-rep commission |
| Infra/cell “migration” runbooks | Ops residency moves ≠ Kiorly Switch |

---

## Flag posture (planned + existing)

| Flag | Role |
|------|------|
| `clinic.business_growth_v1` | **Planned** Commercial OFF — gates BG CRM / CS / Switch façade writes |
| `clinic.field_rep_onboarding` | Existing — rep signup attribution |
| `clinic.referral_rewards` | Existing — CR-09 |
| `clinic.ops_depth_v4` | Existing — migration/recovery writes |
| `growth.provider_marketing_v2` | Existing — provider marketing + B2B send |
| `clinic.patient_crm_v1` | Existing — **not** provider CRM |

---

## Related docs

- [BUSINESS_GROWTH_ARCHITECTURE.md](./BUSINESS_GROWTH_ARCHITECTURE.md)
- [KIORLY_SWITCH.md](./KIORLY_SWITCH.md)
- [runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md](./runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md)
- [SALES_KIT.md](./SALES_KIT.md) · [GROWTH.md](./GROWTH.md) · [ONBOARDING.md](./ONBOARDING.md)
- Tracker: [`_docs/business-growth/IMPLEMENTATION_TRACKER.json`](../_docs/business-growth/IMPLEMENTATION_TRACKER.json)
