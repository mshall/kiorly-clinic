# NEEDS_NATIVE_REVIEW queue (fr and es)

Counts read from the real catalogue files on `origin/main` of each product repo on 22 Dec 2026, re-verified 23 Dec 2026 (held counts unchanged; totals refreshed for Clinic web 6,819 and radiology 1,265; revisions in the evidence pack section 7) (revisions in `FOUNDER_GATE_EVIDENCE_PACK.md` section 7). Every fr/es string is `MACHINE_DRAFT`. "Held" means clinical, consent, financial or legal (tier T3): written in fr/es for the reviewer, never served, the approved English source shows instead.

Two kinds of count, labelled per row:

- **BUILT (explicit)**: the repo ships its own held list or mask; the count is the length of that list.
- **UNVERIFIED (rule-derived)**: the repo filters by the shared T3 rule (surface namespaces plus the universal token classes consent, financial, clinical, legal from workspace `critical-keys.json`). The count re-applies that rule to the catalogue keys. It is a static recount, not a runtime probe, and may differ from what the product filter drops (inline modules, prefixes). One cross-check agrees exactly: the lab explicit mask is 272 and the rule gives 272 of 3,657.

Read as **held N of M catalogue keys**. fr and es have identical key sets in every catalogue, so each locale carries the same N of M.

## 1. Per product and locale

| Product (owner repo) | Catalogue file (fr / es) | Locale | Held | Of keys | Method | Label |
|---|---|---|---|---|---|---|
| Clinic web (`kiorly-clinic`) | `apps/web/src/locales/fr.json` / `es.json` | fr | 947 | 6,819 | rule (clinic-web namespaces) | UNVERIFIED |
| | | es | 947 | 6,819 | rule | UNVERIFIED |
| Lab web (`kiorly-lab`) | `apps/web/src/locales/{fr,es}.json`; mask `held-keys.json` | fr | 272 | 3,657 | explicit mask | BUILT |
| | | es | 272 | 3,657 | explicit mask | BUILT |
| Pharmacy web (`kiorly-pharmacy`) | `apps/web/src/locales/{fr,es}.json`; filter `apps/web/src/lib/i18n-critical.ts` | fr | 626 | 3,464 | rule (pharmacy-web namespaces) | UNVERIFIED |
| | | es | 626 | 3,464 | rule | UNVERIFIED |
| Radiology web (`kiorly-radiology`) | `apps/web/public/i18n/catalog-fr.js` / `catalog-es.js` (`HELD_FR`, `HELD_ES`) | fr | 93 | 1,265 | explicit list | BUILT |
| | | es | 93 | 1,265 | explicit list | BUILT |
| Dental web (`kiorly-dental`) | `apps/dental-web/public/js/dict-fr.js` / `dict-es.js` (`HELD_FR`, `HELD_ES`) | fr | 120 | 1,418 | explicit list | BUILT |
| | | es | 120 | 1,418 | explicit list | BUILT |
| Passport UI (`kiorly-account`) | `apps/passport-ui/src/i18n/fr/held.ts` / `es/held.ts` (plus 8 live modules, 711 keys served) | fr | 51 | 762 (51 held + 711 live) | explicit file | BUILT |
| | | es | 51 | 762 | explicit file | BUILT |
| Keycloak login theme (`kiorly-account`) | `identity/keycloak/themes/kiorly/login/held/messages_fr.held.txt` / `messages_es.held.txt` | fr, es | 4 each | 4 | explicit file (terms and recovery wording, whole surface T3) | BUILT |
| Public site (`kiorly-account`, `apps/kiorly-site`) | `src/i18n/review.ts`, `src/i18n/locales.ts` | fr, es | 8 pages held (`pricing/`, `privacy/`, `terms/`, `support/`, `complaints/`, `refunds/`, `data-access/`, `status/`) | n/a (page-level hold) | explicit list | BUILT |
| Marketplace web (`kiorly-marketplace`) | `apps/web/src/i18n/held-keys.fr-es.json` | fr | 1,918 | not counted: list spans inline modules beyond the 1,485 keys in `locales/{fr,es}.json` | explicit list | BUILT |
| | | es | 1,918 | same | explicit list | BUILT |
| Marketplace web (JSON locales only) | `apps/web/src/i18n/locales/{fr,es}.json` | fr, es | 388 each | 1,485 | rule | UNVERIFIED |
| Marketplace mobile | `apps/mobile/src/i18n/locales/{fr,es}.json`; held filter `apps/mobile/src/i18n/critical.ts` | fr, es | 526 each | 2,063 | rule (booking, payment, consent, passport) | UNVERIFIED |
| Marketplace ops console | `apps/ops/src/i18n/{fr,es}/*.json` (55 files per locale); filter `apps/ops/src/i18n/critical.ts` | fr, es | 2,090 each | 8,747 | rule (pay, commissions, revenueAssurance, kiorlyPrices, internalRoles, identityGovernance) | UNVERIFIED |

Marketplace web appears twice because the explicit list (1,918) is authoritative for what is held; the 388 of 1,485 is only the JSON file recount and is shown to expose the gap: the explicit list is broader than the JSON locales (it covers inline modules).

### Totals (derived; both rows are per locale, fr and es equal)

| Scope | Held | Basis |
|---|---|---|
| Explicit lists only (lab, radiology, dental, Passport, Keycloak, marketplace web) | 272 + 93 + 120 + 51 + 4 + 1,918 = 2,458 per locale | BUILT; 6 of 10 table rows; Clinic, Pharmacy, marketplace mobile and ops have no explicit list and are not in this sum |
| Adding the rule-derived rows for Clinic, Pharmacy, mobile, ops | + 947 + 626 + 526 + 2,090 = 4,189, giving 6,647 per locale | UNVERIFIED (mix of methods; use for sizing only) |

Do not read 6,647 as a precise review workload. It is a sizing figure from mixed methods.

## 2. Held but not in the catalogue counts

| Product | What | Where | Label |
|---|---|---|---|
| Clinic server output | clinical documents, invoices and consent produced by the server (`clinic-api`, wholly T3) | `apps/api/src/billing-platform/thermal-templates.ts`, `apps/api/src/integrations/integration-failure-hints-i18n.ts` | not counted; UNVERIFIED |
| Clinic inline modules | `*-i18n.ts` / `*-strings.ts` modules under `apps/web/src/features/**` (lab-orders, radiology-referrals, pay, credits, plan-billing, identity and others, 19 files carry the draft marker) | same folder | counted in the rule recount only if merged into `locales/*.json`; otherwise UNVERIFIED |
| Pharmacy receipts and labels | fiscal receipt and label wording (`pharmacy-receipts`, wholly T3) | pharmacy API | not counted; UNVERIFIED |
| Lab reports | result flags, reference ranges, report wording and specimen labels (`lab-reports`, wholly T3) | lab API | not counted; UNVERIFIED |
| Radiology server documents | report templates, sealed report documents, referral wording (`radiology-api`) | `apps/api/src/sealed-document.ts`, `apps/api/src/sealed-labels-i18n.ts` | not counted; UNVERIFIED |
| Dental documents | document wording | `apps/dental-api/src/documents-i18n.ts` | not counted; UNVERIFIED |
| Digital twin | anatomy names, left/right wording, "not clinically reviewed" notice | digital-twin surface | T3; not counted |
| Platform engines | generated documents (PDF, forms, wording engine) | workspace `platform/i18n` | T3; not counted |
| Marketplace patient trust, CMS and content | `ContentTranslation` rows, trust centre content | marketplace API | MACHINE_DRAFT; not counted |
| Provider-served pages | specialties, care types, provider sites, widget, onboarding, provider notifications | `kiorly-provider-services` | plan row 2; not counted here |

## 3. Review queue (who reviews what, in order)

| Order | Queue | Reviewer | Items (per locale) |
|---|---|---|---|
| 1 | Emergency keyword lists | fr: CMO; es: native clinical reviewer | `safety-lexicons` (count not available: lexicon files are not in the product repos read) |
| 2 | Consent, privacy, deletion, guardian, majority | counsel plus native reader | Passport held 51, Keycloak held 4, site held pages (privacy, terms, data-access, complaints, refunds), plus consent-token keys inside the rule rows |
| 3 | Clinical wording | clinical lead plus native reader | radiology 93, dental clinical share of 120, lab 272 (results, flags, reference, report), pharmacy dispensing/controlled/label |
| 4 | Financial wording | finance plus native reader | pay, billing, commissions and price keys (ops 2,090 rule-derived, Clinic pay/credits/plan-billing, site pricing page) |
| 5 | Legal | counsel | licence, liability, compliance, terms keys |
| 6 | WhatsApp and outbound templates | native reader, then vendor | `FOUNDER_GATE_EVIDENCE_PACK.md` section 6 |
| 7 | T1/T2 copy (UI, errors, marketing) | native reader | remainder: total keys minus held; reviewed only after the T3 queues |

## 4. Reproduce the counts

Static, read-only. For each file: `git show origin/main:<path>`, flatten the key tree, then (a) rule-based rows: a key is held when its first path segment (lower-cased, alphanumerics only) matches a surface namespace, or any camel/dash/dot token (or its singular) matches one of the consent, financial, clinical, legal token lists in workspace `_docs/i18n-fr-es/critical-keys.json`; (b) explicit rows: count the entries of `HELD_FR` / `HELD_ES`, `held-keys.fr-es.json` (`fr`, `es` arrays), the leaves of the lab `held-keys.json` mask, the keys of the Passport `held.ts` files, and the `key=` lines of the Keycloak held files. Surface namespaces used:

| Surface | Namespaces |
|---|---|
| clinic-web | lab-orders, radiology-referrals, identity, plan-billing, pay, credits, labOrders, radiologyReferrals, pid, planBilling |
| lab-web | results, flags, reference, report |
| pharmacy-web | dispensing, controlled, label, receipt, disp, dispStatus, ctl |
| marketplace-mobile | booking, payment, consent, passport |
| marketplace-web | dx, rxc, rxw, care, careHub, continuity, mt, idn, ra, passport |
| ops-console | pay, commissions, revenueAssurance, kiorlyPrices, internalRoles, identityGovernance |

Re-run after any catalogue change; counts here are a snapshot at the revisions in the evidence pack.
